import { Booking } from '../../models/Booking.js';
import { Conversation, sanitizeConversation } from '../../models/Conversation.js';
import { Message, sanitizeMessage } from '../../models/Message.js';
import { PurchaseOrder } from '../../models/PurchaseOrder.js';
import { ServiceOrder } from '../../models/ServiceOrder.js';
import { emitToConversation, emitToUser } from '../../realtime/socketEmitter.js';
import { ApiError } from '../../utils/ApiError.js';
import { createAndEmitNotification } from '../notifications/notification.service.js';
import { assertConsentNotWithdrawn } from '../privacy/consent.service.js';
import { DPDP_PURPOSE_KEYS } from '../privacy/privacy.config.js';
import { sanitizePlainMessageText } from './chat.validation.js';

const SAFE_USER_POPULATE = 'fullName department academicYear profileImage';

async function loadPopulatedConversation(id, currentUserId = null) {
  const doc = await Conversation.findById(id)
    .populate('participants', SAFE_USER_POPULATE)
    .populate({
      path: 'bookingId',
      select: 'bookingNumber status startDate endDate itemId',
      populate: { path: 'itemId', select: 'title' },
    })
    .populate('serviceOrderId', 'orderNumber status serviceTitleSnapshot')
    .populate('purchaseOrderId', 'orderNumber orderStatus sellerType items');
  return sanitizeConversation(doc, currentUserId);
}

export async function assertConversationAccess(user, conversationId) {
  const conv = await Conversation.findById(conversationId);
  if (!conv) {
    throw new ApiError(404, 'Conversation not found.', 'CONVERSATION_NOT_FOUND');
  }

  if (
    !user.collegeId ||
    conv.collegeId.toString() !== user.collegeId.toString()
  ) {
    throw new ApiError(
      403,
      'You cannot access conversations outside your own college.',
      'COLLEGE_SCOPE_DENIED'
    );
  }

  const isParticipant = conv.participants.some((p) => p.toString() === user.id);
  if (!isParticipant) {
    throw new ApiError(
      403,
      'You are not a participant of this conversation.',
      'CONVERSATION_ACCESS_DENIED'
    );
  }

  return conv;
}

export async function getOrCreateConversation({
  user,
  contextType,
  bookingId = null,
  serviceOrderId = null,
  purchaseOrderId = null,
}) {
  if (!user.collegeId) {
    throw new ApiError(403, 'College membership is required for chat.', 'COLLEGE_MEMBERSHIP_REQUIRED');
  }

  await assertConsentNotWithdrawn(
    user.id,
    DPDP_PURPOSE_KEYS.PEER_CHAT_AND_NOTIFICATIONS,
    'Peer chat and real-time notification consent is currently withdrawn. Re-enable it in Privacy Center to start conversations.'
  );

  let collegeId;
  let participantIds = [];
  let filter = {};

  if (contextType === 'BOOKING') {
    const booking = await Booking.findById(bookingId).select('renterId ownerId collegeId').lean();
    if (!booking) {
      throw new ApiError(404, 'Associated booking not found.', 'BOOKING_NOT_FOUND');
    }
    if (booking.collegeId.toString() !== user.collegeId.toString()) {
      throw new ApiError(403, 'Cross-college chat access is denied.', 'COLLEGE_SCOPE_DENIED');
    }
    const renterStr = booking.renterId.toString();
    const ownerStr = booking.ownerId.toString();
    if (user.id !== renterStr && user.id !== ownerStr) {
      throw new ApiError(
        403,
        'Only the renter and owner of this booking can chat here.',
        'NOT_TRANSACTION_PARTY'
      );
    }
    collegeId = booking.collegeId;
    participantIds = [renterStr, ownerStr].sort();
    filter = { bookingId: booking._id };
  } else if (contextType === 'PURCHASE_ORDER') {
    const po = await PurchaseOrder.findById(purchaseOrderId)
      .select('buyerId sellerId collegeId sellerType')
      .lean();
    if (!po) {
      throw new ApiError(404, 'Associated purchase order not found.', 'PURCHASE_ORDER_NOT_FOUND');
    }
    if (po.collegeId.toString() !== user.collegeId.toString()) {
      throw new ApiError(403, 'Cross-college chat access is denied.', 'COLLEGE_SCOPE_DENIED');
    }
    const buyerStr = po.buyerId.toString();
    const sellerStr = po.sellerId.toString();
    if (user.id !== buyerStr && user.id !== sellerStr) {
      throw new ApiError(
        403,
        'Only the buyer and seller of this purchase order can chat here.',
        'NOT_TRANSACTION_PARTY'
      );
    }
    collegeId = po.collegeId;
    participantIds = [buyerStr, sellerStr].sort();
    filter = { purchaseOrderId: po._id };
  } else {
    const order = await ServiceOrder.findById(serviceOrderId)
      .select('buyerId providerId collegeId')
      .lean();
    if (!order) {
      throw new ApiError(404, 'Associated service order not found.', 'SERVICE_ORDER_NOT_FOUND');
    }
    if (order.collegeId.toString() !== user.collegeId.toString()) {
      throw new ApiError(403, 'Cross-college chat access is denied.', 'COLLEGE_SCOPE_DENIED');
    }
    const buyerStr = order.buyerId.toString();
    const providerStr = order.providerId.toString();
    if (user.id !== buyerStr && user.id !== providerStr) {
      throw new ApiError(
        403,
        'Only the buyer and provider of this service order can chat here.',
        'NOT_TRANSACTION_PARTY'
      );
    }
    collegeId = order.collegeId;
    participantIds = [buyerStr, providerStr].sort();
    filter = { serviceOrderId: order._id };
  }

  let existing = await Conversation.findOne(filter);
  let created = false;

  if (!existing) {
    try {
      existing = await Conversation.create({
        participants: participantIds,
        collegeId,
        contextType,
        bookingId: contextType === 'BOOKING' ? bookingId : null,
        serviceOrderId: contextType === 'SERVICE_ORDER' ? serviceOrderId : null,
        purchaseOrderId: contextType === 'PURCHASE_ORDER' ? purchaseOrderId : null,
        unreadCounts: {
          [participantIds[0]]: 0,
          [participantIds[1]]: 0,
        },
      });
      created = true;
    } catch (error) {
      if (error?.code === 11000) {
        existing = await Conversation.findOne(filter);
      } else {
        throw error;
      }
    }
  }

  return {
    conversation: await loadPopulatedConversation(existing._id, user.id),
    created,
  };
}

export async function listMyConversations(user, query) {
  if (!user.collegeId) {
    throw new ApiError(403, 'College membership is required.', 'COLLEGE_MEMBERSHIP_REQUIRED');
  }

  const filter = {
    participants: user.id,
    collegeId: user.collegeId,
  };
  if (!query.includeArchived) {
    filter.archivedBy = { $ne: user.id };
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    Conversation.find(filter)
      .populate('participants', SAFE_USER_POPULATE)
      .populate({
        path: 'bookingId',
        select: 'bookingNumber status startDate endDate itemId',
        populate: { path: 'itemId', select: 'title' },
      })
      .populate('serviceOrderId', 'orderNumber status serviceTitleSnapshot')
      .populate('purchaseOrderId', 'orderNumber orderStatus sellerType items')
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .skip(skip)
      .limit(query.limit),
    Conversation.countDocuments(filter),
  ]);

  return {
    conversations: docs.map((d) => sanitizeConversation(d, user.id)),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getConversationById(user, conversationId) {
  await assertConversationAccess(user, conversationId);
  return loadPopulatedConversation(conversationId, user.id);
}

export async function listConversationMessages(user, conversationId, query) {
  await assertConversationAccess(user, conversationId);

  const filter = { conversationId };
  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    Message.find(filter)
      .populate('senderId', 'fullName profileImage')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit),
    Message.countDocuments(filter),
  ]);

  return {
    messages: docs.reverse().map(sanitizeMessage),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function sendMessage({ user, conversationId, text, clientMessageId = null }) {
  await assertConsentNotWithdrawn(
    user.id,
    DPDP_PURPOSE_KEYS.PEER_CHAT_AND_NOTIFICATIONS,
    'Peer chat and real-time notification consent is currently withdrawn. Re-enable it in Privacy Center to send messages.'
  );

  const cleanText = sanitizePlainMessageText(text);
  if (!cleanText) {
    throw new ApiError(400, 'Message cannot be empty.', 'EMPTY_MESSAGE');
  }
  if (cleanText.length > 2000) {
    throw new ApiError(400, 'Message cannot exceed 2000 characters.', 'MESSAGE_TOO_LONG');
  }

  const conv = await assertConversationAccess(user, conversationId);

  const cleanClientMsgId =
    typeof clientMessageId === 'string' && clientMessageId.trim()
      ? clientMessageId.trim().slice(0, 128)
      : null;

  if (cleanClientMsgId) {
    const dup = await Message.findOne({
      conversationId: conv._id,
      senderId: user.id,
      clientMessageId: cleanClientMsgId,
    }).populate('senderId', 'fullName profileImage');
    if (dup) {
      return {
        message: sanitizeMessage(dup),
        conversation: await loadPopulatedConversation(conv._id, user.id),
        duplicate: true,
      };
    }
  }

  const otherId = conv.participants.find((p) => p.toString() !== user.id)?.toString();
  const now = new Date();
  let createdMsg;

  try {
    createdMsg = await Message.create({
      conversationId: conv._id,
      senderId: user.id,
      collegeId: conv.collegeId,
      messageType: 'TEXT',
      text: cleanText,
      clientMessageId: cleanClientMsgId,
    });
  } catch (error) {
    if (error?.code === 11000 && cleanClientMsgId) {
      const dup = await Message.findOne({
        conversationId: conv._id,
        senderId: user.id,
        clientMessageId: cleanClientMsgId,
      }).populate('senderId', 'fullName profileImage');
      if (dup) {
        return {
          message: sanitizeMessage(dup),
          conversation: await loadPopulatedConversation(conv._id, user.id),
          duplicate: true,
        };
      }
    }
    throw error;
  }

  const previewText = cleanText.slice(0, 300);
  const updateFields = {
    $set: {
      lastMessage: previewText,
      lastMessageAt: now,
      lastMessageSenderId: user.id,
      isArchived: false,
      archivedBy: [],
    },
  };
  if (otherId) {
    updateFields.$inc = { [`unreadCounts.${otherId}`]: 1 };
  }

  await Conversation.updateOne({ _id: conv._id }, updateFields);

  await createdMsg.populate('senderId', 'fullName profileImage');
  const sanitizedMessage = sanitizeMessage(createdMsg);
  const updatedConversation = await loadPopulatedConversation(conv._id, user.id);

  // Real-time room broadcast to active sockets
  emitToConversation(conv._id, 'message:new', {
    conversationId: conv._id.toString(),
    message: sanitizedMessage,
  });

  // Notify recipient ONLY (never notify the sender)
  if (otherId) {
    emitToUser(otherId, 'conversation:updated', {
      conversationId: conv._id.toString(),
      lastMessage: previewText,
      lastMessageAt: now,
    });

    await createAndEmitNotification({
      recipientId: otherId,
      collegeId: conv.collegeId,
      actorId: user.id,
      type: 'NEW_MESSAGE',
      title: `New message from ${user.fullName}`,
      message: previewText.slice(0, 140),
      entityType: 'CONVERSATION',
      entityId: conv._id,
      idempotencyKey: `new-msg-${createdMsg._id.toString()}`,
    });
  }

  return {
    message: sanitizedMessage,
    conversation: updatedConversation,
    duplicate: false,
  };
}

export async function markConversationRead({ user, conversationId }) {
  const conv = await assertConversationAccess(user, conversationId);
  const now = new Date();

  const msgResult = await Message.updateMany(
    {
      conversationId: conv._id,
      senderId: { $ne: user.id },
      readAt: null,
    },
    {
      $set: {
        readAt: now,
        readById: user.id,
      },
    }
  );

  await Conversation.updateOne(
    { _id: conv._id },
    { $set: { [`unreadCounts.${user.id}`]: 0 } }
  );

  emitToConversation(conv._id, 'message:read', {
    conversationId: conv._id.toString(),
    readerId: user.id,
    readAt: now,
  });

  return {
    modifiedCount: msgResult.modifiedCount || 0,
    readAt: now,
  };
}

export async function archiveConversation(user, conversationId) {
  const conv = await assertConversationAccess(user, conversationId);
  await Conversation.updateOne(
    { _id: conv._id },
    {
      $addToSet: { archivedBy: user.id },
    }
  );
  return loadPopulatedConversation(conv._id, user.id);
}
