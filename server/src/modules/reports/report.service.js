import { Conversation } from '../../models/Conversation.js';
import { Message, sanitizeMessage } from '../../models/Message.js';
import { Report, sanitizeReport } from '../../models/Report.js';
import { Review, sanitizeReview } from '../../models/Review.js';
import { User } from '../../models/User.js';
import { ApiError } from '../../utils/ApiError.js';
import { sanitizePlainText } from '../../utils/sanitizeText.js';
import { runInTransaction } from '../../utils/transaction.js';
import {
  createNotification,
  emitNotificationEvent,
} from '../notifications/notification.service.js';
import { NOTIFICATION_TYPE } from '../notifications/notificationTypes.js';
import { recordAuditLog } from '../admin/adminAudit.service.js';
import { applyScopeMatch, resolveAdminCollegeScope } from '../admin/adminScope.js';

const SAFE_REPORT_USER_POPULATE = 'fullName department';

const ALLOWED_REPORT_TRANSITIONS = Object.freeze({
  OPEN: ['UNDER_REVIEW', 'RESOLVED', 'DISMISSED'],
  UNDER_REVIEW: ['RESOLVED', 'DISMISSED'],
  RESOLVED: [],
  DISMISSED: [],
});

async function resolveReportTarget({ reporterUser, targetType, targetId }) {
  const reporterIdStr = String(reporterUser.id);
  const collegeStr = reporterUser.collegeId ? String(reporterUser.collegeId) : '';

  if (targetType === 'USER') {
    const targetUser = await User.findById(targetId).select(
      '_id fullName department academicYear collegeId role'
    );
    if (!targetUser) {
      throw new ApiError(404, 'Reported user not found.', 'TARGET_NOT_FOUND');
    }
    if (targetUser._id.toString() === reporterIdStr) {
      throw new ApiError(400, 'You cannot report yourself.', 'SELF_REPORT_NOT_ALLOWED');
    }
    if (collegeStr && targetUser.collegeId?.toString() !== collegeStr) {
      throw new ApiError(
        403,
        'You can only submit reports within your verified college.',
        'CROSS_COLLEGE_ACCESS'
      );
    }

    return {
      reportedUserId: targetUser._id,
      collegeId: targetUser.collegeId || reporterUser.collegeId,
      targetSnapshot: {
        type: 'USER',
        fullName: targetUser.fullName,
        department: targetUser.department || '',
        academicYear: targetUser.academicYear || '',
      },
    };
  }

  if (targetType === 'MESSAGE') {
    const message = await Message.findById(targetId);
    if (!message) {
      throw new ApiError(404, 'Reported message not found.', 'TARGET_NOT_FOUND');
    }

    const conversation = await Conversation.findById(message.conversationId);
    if (!conversation) {
      throw new ApiError(404, 'Parent conversation not found.', 'CONVERSATION_NOT_FOUND');
    }

    if (collegeStr && conversation.collegeId.toString() !== collegeStr) {
      throw new ApiError(
        403,
        'You can only report messages within your verified college.',
        'CROSS_COLLEGE_ACCESS'
      );
    }

    const isParticipant = conversation.participants.some((p) => p.toString() === reporterIdStr);
    if (!isParticipant) {
      throw new ApiError(
        403,
        'You can only report messages in conversations you participate in.',
        'NOT_CONVERSATION_PARTICIPANT'
      );
    }

    if (message.senderId && message.senderId.toString() === reporterIdStr) {
      throw new ApiError(400, 'You cannot report your own message.', 'SELF_REPORT_NOT_ALLOWED');
    }

    return {
      reportedUserId: message.senderId || null,
      collegeId: conversation.collegeId,
      targetSnapshot: {
        type: 'MESSAGE',
        conversationId: conversation._id.toString(),
        messageTextExcerpt: String(message.text || '').slice(0, 240),
        messageCreatedAt: message.createdAt,
      },
    };
  }

  // targetType === 'REVIEW'
  const review = await Review.findById(targetId);
  if (!review) {
    throw new ApiError(404, 'Reported review not found.', 'TARGET_NOT_FOUND');
  }

  if (collegeStr && review.collegeId.toString() !== collegeStr) {
    throw new ApiError(
      403,
      'You can only report reviews within your verified college.',
      'CROSS_COLLEGE_ACCESS'
    );
  }

  if (review.reviewerId.toString() === reporterIdStr) {
    throw new ApiError(400, 'You cannot report your own review.', 'SELF_REPORT_NOT_ALLOWED');
  }

  return {
    reportedUserId: review.reviewerId,
    collegeId: review.collegeId,
    targetSnapshot: {
      type: 'REVIEW',
      reviewTargetType: review.targetType,
      rating: review.rating,
      commentExcerpt: String(review.comment || '').slice(0, 240),
      reviewCreatedAt: review.createdAt,
    },
  };
}

export async function submitReport(reporterUser, payload) {
  const { targetType, targetId, reason, description } = payload;

  const targetMeta = await resolveReportTarget({ reporterUser, targetType, targetId });

  const existingOpen = await Report.findOne({
    reporterId: reporterUser.id,
    targetType,
    targetId,
    status: { $in: ['OPEN', 'UNDER_REVIEW'] },
  }).select('_id status');

  if (existingOpen) {
    throw new ApiError(
      409,
      'You already have an open report for this item pending moderator review.',
      'DUPLICATE_OPEN_REPORT'
    );
  }

  const cleanDescription = sanitizePlainText(description);
  const now = new Date();

  let created;
  try {
    created = await Report.create({
      reporterId: reporterUser.id,
      targetType,
      targetId,
      reportedUserId: targetMeta.reportedUserId,
      collegeId: targetMeta.collegeId,
      reason,
      description: cleanDescription,
      targetSnapshot: targetMeta.targetSnapshot,
      status: 'OPEN',
      auditLog: [
        {
          action: 'REPORT_SUBMITTED',
          fromStatus: null,
          toStatus: 'OPEN',
          actorId: reporterUser.id,
          note: `Submitted ${targetType} report (${reason})`,
          createdAt: now,
        },
      ],
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(
        409,
        'You already have an open report for this item pending moderator review.',
        'DUPLICATE_OPEN_REPORT'
      );
    }
    throw error;
  }

  const populated = await Report.findById(created._id)
    .populate('reporterId', SAFE_REPORT_USER_POPULATE)
    .populate('reportedUserId', SAFE_REPORT_USER_POPULATE);

  return sanitizeReport(populated);
}

export async function listMyReports(user, query) {
  const filter = { reporterId: user.id };
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }
  if (query.targetType && query.targetType !== 'ALL') {
    filter.targetType = query.targetType;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    Report.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('reporterId', SAFE_REPORT_USER_POPULATE)
      .populate('reportedUserId', SAFE_REPORT_USER_POPULATE)
      .populate('reviewedBy', SAFE_REPORT_USER_POPULATE),
    Report.countDocuments(filter),
  ]);

  return {
    reports: docs.map(sanitizeReport),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function adminListReports(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser);
  const filter = applyScopeMatch({}, scope);
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }
  if (query.targetType && query.targetType !== 'ALL') {
    filter.targetType = query.targetType;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    Report.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('reporterId', SAFE_REPORT_USER_POPULATE)
      .populate('reportedUserId', SAFE_REPORT_USER_POPULATE)
      .populate('reviewedBy', SAFE_REPORT_USER_POPULATE),
    Report.countDocuments(filter),
  ]);

  return {
    reports: docs.map(sanitizeReport),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function adminGetReportDetails(adminUser, reportId) {
  const report = await Report.findById(reportId)
    .populate('reporterId', SAFE_REPORT_USER_POPULATE)
    .populate('reportedUserId', SAFE_REPORT_USER_POPULATE)
    .populate('reviewedBy', SAFE_REPORT_USER_POPULATE);

  if (!report) {
    throw new ApiError(404, 'Report not found.', 'REPORT_NOT_FOUND');
  }

  const scope = resolveAdminCollegeScope(adminUser);
  if (!scope.isGlobal && report.collegeId.toString() !== scope.collegeIdStr) {
    throw new ApiError(
      403,
      'You can only moderate reports within your assigned college.',
      'CROSS_COLLEGE_ADMIN_FORBIDDEN'
    );
  }

  let targetContext = null;
  if (report.targetType === 'MESSAGE') {
    const msg = await Message.findById(report.targetId).populate(
      'senderId',
      'fullName department profileImage'
    );
    if (msg) {
      const recentMessages = await Message.find({ conversationId: msg.conversationId })
        .sort({ createdAt: -1 })
        .limit(8)
        .populate('senderId', 'fullName department profileImage');
      targetContext = {
        type: 'MESSAGE',
        reportedMessage: sanitizeMessage(msg),
        conversationExcerpt: recentMessages.reverse().map(sanitizeMessage),
      };
    }
  } else if (report.targetType === 'REVIEW') {
    const review = await Review.findById(report.targetId)
      .populate('reviewerId', 'fullName department academicYear profileImage')
      .populate('revieweeId', 'fullName department academicYear profileImage');
    if (review) {
      targetContext = {
        type: 'REVIEW',
        review: sanitizeReview(review, { includeModeration: true }),
      };
    }
  } else if (report.targetType === 'USER') {
    const targetUser = await User.findById(report.targetId).select(
      'fullName department academicYear verificationStatus accountStatus createdAt'
    );
    if (targetUser) {
      targetContext = {
        type: 'USER',
        user: {
          id: targetUser._id.toString(),
          fullName: targetUser.fullName,
          department: targetUser.department || '',
          academicYear: targetUser.academicYear || '',
          verificationStatus: targetUser.verificationStatus,
          accountStatus: targetUser.accountStatus,
        },
      };
    }
  }

  return {
    report: sanitizeReport(report),
    targetContext,
  };
}

export async function adminUpdateReportStatus(
  adminUser,
  reportId,
  { status, resolutionNote = '', hideTargetReview = false }
) {
  const now = new Date();
  const cleanNote = sanitizePlainText(resolutionNote);

  const txResult = await runInTransaction(async (session) => {
    const report = await Report.findById(reportId).session(session);
    if (!report) {
      throw new ApiError(404, 'Report not found.', 'REPORT_NOT_FOUND');
    }

    const scope = resolveAdminCollegeScope(adminUser);
    if (!scope.isGlobal && report.collegeId.toString() !== scope.collegeIdStr) {
      throw new ApiError(
        403,
        'You can only moderate reports within your assigned college.',
        'CROSS_COLLEGE_ADMIN_FORBIDDEN'
      );
    }

    const allowedNext = ALLOWED_REPORT_TRANSITIONS[report.status] || [];
    if (!allowedNext.includes(status)) {
      throw new ApiError(
        409,
        `Cannot transition report from ${report.status} to ${status}.`,
        'INVALID_REPORT_TRANSITION'
      );
    }

    const fromStatus = report.status;
    let hiddenReview = null;

    if (hideTargetReview && report.targetType === 'REVIEW' && status === 'RESOLVED') {
      hiddenReview = await Review.findByIdAndUpdate(
        report.targetId,
        {
          $set: {
            isHidden: true,
            hiddenAt: now,
            hiddenById: adminUser.id,
            hiddenReason: cleanNote || 'Hidden by campus moderator after report review',
          },
        },
        { new: true, session }
      );
    }

    const updatedReport = await Report.findOneAndUpdate(
      { _id: report._id, status: fromStatus },
      {
        $set: {
          status,
          reviewedBy: adminUser.id,
          reviewedAt: now,
          ...(cleanNote ? { resolutionNote: cleanNote } : {}),
        },
        $push: {
          auditLog: {
            action:
              hideTargetReview && hiddenReview
                ? 'REPORT_RESOLVED_AND_REVIEW_HIDDEN'
                : `REPORT_MARKED_${status}`,
            fromStatus,
            toStatus: status,
            actorId: adminUser.id,
            note: cleanNote || `Status changed to ${status}`,
            createdAt: now,
          },
        },
      },
      { new: true, session }
    );

    if (!updatedReport) {
      throw new ApiError(
        409,
        'Report was updated concurrently by another moderator.',
        'REPORT_CONCURRENT_MODIFICATION'
      );
    }

    const notifications = [];
    if (status === 'RESOLVED' || status === 'DISMISSED') {
      const notifRes = await createNotification({
        recipientId: updatedReport.reporterId,
        collegeId: updatedReport.collegeId,
        actorId: adminUser.id,
        type: NOTIFICATION_TYPE.SYSTEM_ANNOUNCEMENT,
        title: `Moderation report ${status.toLowerCase()}`,
        message: `Your ${updatedReport.targetType.toLowerCase()} report has been reviewed and marked ${status}.`,
        entityType: 'REPORT',
        entityId: updatedReport._id,
        idempotencyKey: `report_status:${updatedReport._id.toString()}:${status}`,
        session,
      });
      if (notifRes.created) {
        notifications.push(notifRes.notification);
      }
    }

    await recordAuditLog({
      actorUser: adminUser,
      action:
        hideTargetReview && hiddenReview
          ? 'REPORT_RESOLVED_AND_REVIEW_HIDDEN'
          : `REPORT_MARKED_${status}`,
      targetType: 'REPORT',
      targetId: updatedReport._id,
      collegeId: updatedReport.collegeId,
      reason: cleanNote || `Status changed to ${status}`,
      metadata: {
        fromStatus,
        toStatus: status,
        hideTargetReview: Boolean(hideTargetReview && hiddenReview),
      },
      session,
    });

    return {
      report: updatedReport,
      hiddenReview,
      notifications,
    };
  });

  for (const notif of txResult.notifications) {
    emitNotificationEvent(notif);
  }

  const populated = await Report.findById(txResult.report._id)
    .populate('reporterId', SAFE_REPORT_USER_POPULATE)
    .populate('reportedUserId', SAFE_REPORT_USER_POPULATE)
    .populate('reviewedBy', SAFE_REPORT_USER_POPULATE);

  return {
    report: sanitizeReport(populated),
    reviewModerated: Boolean(txResult.hiddenReview),
  };
}

export async function adminSetReviewVisibility(adminUser, reviewId, { isHidden, reason = '' }) {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw new ApiError(404, 'Review not found.', 'REVIEW_NOT_FOUND');
  }

  const scope = resolveAdminCollegeScope(adminUser);
  if (!scope.isGlobal && review.collegeId.toString() !== scope.collegeIdStr) {
    throw new ApiError(
      403,
      'You can only moderate reviews within your assigned college.',
      'CROSS_COLLEGE_ADMIN_FORBIDDEN'
    );
  }

  const now = new Date();
  const cleanReason = sanitizePlainText(reason);

  review.isHidden = Boolean(isHidden);
  review.hiddenAt = isHidden ? now : null;
  review.hiddenById = isHidden ? adminUser.id : null;
  review.hiddenReason = isHidden ? cleanReason || 'Hidden by campus moderator' : '';

  await review.save();

  await recordAuditLog({
    actorUser: adminUser,
    action: isHidden ? 'REVIEW_HIDDEN_BY_MODERATOR' : 'REVIEW_RESTORED_BY_MODERATOR',
    targetType: 'REVIEW',
    targetId: review._id,
    collegeId: review.collegeId,
    reason: review.hiddenReason || (isHidden ? 'Hidden' : 'Restored'),
  });

  const populated = await Review.findById(review._id)
    .populate('reviewerId', 'fullName department academicYear profileImage')
    .populate('revieweeId', 'fullName department academicYear profileImage');

  return sanitizeReview(populated, { includeModeration: true });
}
