import { Router } from 'express';
import { College } from '../../models/College.js';
import { authenticate } from '../../middleware/authenticate.js';
import { exportRateLimiter } from '../../middleware/authRateLimiter.js';
import { authorize } from '../../middleware/authorize.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as disputeController from '../disputes/dispute.controller.js';
import {
  disputeIdParamSchema,
  resolveDisputeSchema,
} from '../disputes/dispute.validation.js';
import * as reportController from '../reports/report.controller.js';
import {
  listReportsQuerySchema,
  reportIdParamSchema,
  reportReviewIdParamSchema,
  setReviewVisibilitySchema,
  updateReportStatusSchema,
} from '../reports/report.validation.js';
import * as adminController from './admin.controller.js';
import * as adminPhase8Controller from './adminPhase8.controller.js';
import {
  adminAuditLogsQuerySchema,
  adminModerateListingApprovalSchema,
  adminModerateListingStatusSchema,
  adminRentalsQuerySchema,
  adminServicesQuerySchema,
  adminSettingsQuerySchema,
  adminTransactionsQuerySchema,
  adminUsersQuerySchema,
  analyticsQuerySchema,
  exportDatasetParamSchema,
  exportQuerySchema,
  resourceIdParamSchema,
  updateAdminSettingsSchema,
  updateUserAccountStatusSchema,
} from './adminAnalytics.validation.js';
import { rejectVerificationSchema, userIdParamSchema } from './admin.validation.js';
import { resolveAdminCollegeScope } from './adminScope.js';

const router = Router();

router.use(authenticate, authorize('ADMIN', 'SUPER_ADMIN'));

router.get('/verifications', asyncHandler(adminController.listVerifications));

router.get(
  '/verifications/:userId',
  validateParams(userIdParamSchema),
  asyncHandler(adminController.getVerificationDetails)
);

router.patch(
  '/verifications/:userId/approve',
  validateParams(userIdParamSchema),
  asyncHandler(adminController.approveVerification)
);

router.patch(
  '/verifications/:userId/reject',
  validateParams(userIdParamSchema),
  validateBody(rejectVerificationSchema),
  asyncHandler(adminController.rejectVerification)
);

router.get('/disputes', asyncHandler(disputeController.adminListDisputes));

router.get(
  '/disputes/:id',
  validateParams(disputeIdParamSchema),
  asyncHandler(disputeController.adminGetDispute)
);

router.patch(
  '/disputes/:id/review',
  validateParams(disputeIdParamSchema),
  asyncHandler(disputeController.adminMarkUnderReview)
);

router.post(
  '/disputes/:id/resolve',
  validateParams(disputeIdParamSchema),
  validateBody(resolveDisputeSchema),
  asyncHandler(disputeController.adminResolveDispute)
);

router.get(
  '/reports',
  validateQuery(listReportsQuerySchema),
  asyncHandler(reportController.adminListReports)
);

router.get(
  '/reports/:id',
  validateParams(reportIdParamSchema),
  asyncHandler(reportController.adminGetReport)
);

router.patch(
  '/reports/:id/status',
  validateParams(reportIdParamSchema),
  validateBody(updateReportStatusSchema),
  asyncHandler(reportController.adminUpdateReportStatus)
);

router.patch(
  '/reviews/:id/visibility',
  validateParams(reportReviewIdParamSchema),
  validateBody(setReviewVisibilitySchema),
  asyncHandler(reportController.adminSetReviewVisibility)
);

// Phase 8 Analytics, Management, Audit Logs, Exports & Settings
router.get(
  '/colleges',
  asyncHandler(async (req, res) => {
    const scope = resolveAdminCollegeScope(req.user);
    const filter = scope.isGlobal ? { status: 'ACTIVE' } : { _id: scope.collegeId };
    const colleges = await College.find(filter).select('name code status').sort({ name: 1 }).lean();
    return sendSuccess(res, {
      message: 'Colleges retrieved.',
      data: {
        colleges: colleges.map((c) => ({
          id: String(c._id),
          name: c.name,
          code: c.code || '',
          status: c.status,
        })),
      },
    });
  })
);

router.get('/analytics/overview', validateQuery(analyticsQuerySchema), asyncHandler(adminPhase8Controller.getOverviewAnalytics));
router.get('/analytics/users', validateQuery(analyticsQuerySchema), asyncHandler(adminPhase8Controller.getUserAnalytics));
router.get('/analytics/rentals', validateQuery(analyticsQuerySchema), asyncHandler(adminPhase8Controller.getRentalAnalytics));
router.get('/analytics/services', validateQuery(analyticsQuerySchema), asyncHandler(adminPhase8Controller.getServiceAnalytics));
router.get('/analytics/bookings', validateQuery(analyticsQuerySchema), asyncHandler(adminPhase8Controller.getBookingAnalytics));
router.get('/analytics/service-orders', validateQuery(analyticsQuerySchema), asyncHandler(adminPhase8Controller.getServiceOrderAnalytics));
router.get('/analytics/disputes', validateQuery(analyticsQuerySchema), asyncHandler(adminPhase8Controller.getDisputeAnalytics));
router.get('/analytics/reviews', validateQuery(analyticsQuerySchema), asyncHandler(adminPhase8Controller.getReviewAnalytics));

router.get('/users', validateQuery(adminUsersQuerySchema), asyncHandler(adminPhase8Controller.listUsers));
router.get('/users/:userId', validateParams(userIdParamSchema), asyncHandler(adminPhase8Controller.getUserDetails));
router.patch(
  '/users/:userId/status',
  validateParams(userIdParamSchema),
  validateBody(updateUserAccountStatusSchema),
  asyncHandler(adminPhase8Controller.updateUserAccountStatus)
);

router.get('/rentals', validateQuery(adminRentalsQuerySchema), asyncHandler(adminPhase8Controller.listRentals));
router.patch(
  '/rentals/:id/status',
  validateParams(resourceIdParamSchema),
  validateBody(adminModerateListingStatusSchema),
  asyncHandler(adminPhase8Controller.moderateRentalStatus)
);
router.patch(
  '/rentals/:id/moderation',
  validateParams(resourceIdParamSchema),
  validateBody(adminModerateListingApprovalSchema),
  asyncHandler(adminPhase8Controller.moderateRentalApproval)
);

router.get('/services', validateQuery(adminServicesQuerySchema), asyncHandler(adminPhase8Controller.listServices));
router.patch(
  '/services/:id/status',
  validateParams(resourceIdParamSchema),
  validateBody(adminModerateListingStatusSchema),
  asyncHandler(adminPhase8Controller.moderateServiceStatus)
);

router.get('/transactions', validateQuery(adminTransactionsQuerySchema), asyncHandler(adminPhase8Controller.listTransactions));
router.get('/audit-logs', validateQuery(adminAuditLogsQuerySchema), asyncHandler(adminPhase8Controller.listAuditLogs));

router.get(
  '/exports/:dataset',
  exportRateLimiter,
  validateParams(exportDatasetParamSchema),
  validateQuery(exportQuerySchema),
  asyncHandler(adminPhase8Controller.exportDatasetCsv)
);

router.get('/settings', validateQuery(adminSettingsQuerySchema), asyncHandler(adminPhase8Controller.getSettings));
router.patch('/settings', validateBody(updateAdminSettingsSchema), asyncHandler(adminPhase8Controller.updateSettings));

export default router;
