import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import * as privacyController from './privacy.controller.js';
import { requirePrivacyPermission } from './privacyPermissions.middleware.js';
import {
  adminPrivacyPermissionsSchema,
  adminReviewParentalConsentSchema,
  adminReviewRequestSchema,
  adminUpdateGrievanceSchema,
  categoryKeyParamSchema,
  createBreachIncidentSchema,
  idParamSchema,
  legalHoldSchema,
  publishNoticeSchema,
  runRetentionSchema,
  updateBreachIncidentSchema,
  updateRetentionRuleSchema,
  upsertVendorSchema,
  userIdParamSchema,
} from './privacy.validation.js';

const router = Router();

router.use(authenticate, authorize('ADMIN', 'SUPER_ADMIN'));

router.get('/overview', requirePrivacyPermission(), privacyController.adminGetPrivacyOverview);

router.get(
  '/requests',
  requirePrivacyPermission('canManagePrivacyRequests'),
  privacyController.adminListRequests
);
router.patch(
  '/requests/:id',
  requirePrivacyPermission('canManagePrivacyRequests'),
  validateParams(idParamSchema),
  validateBody(adminReviewRequestSchema),
  privacyController.adminReviewRequest
);

router.get(
  '/grievances',
  requirePrivacyPermission('canManagePrivacyRequests'),
  privacyController.adminListGrievances
);
router.patch(
  '/grievances/:id',
  requirePrivacyPermission('canManagePrivacyRequests'),
  validateParams(idParamSchema),
  validateBody(adminUpdateGrievanceSchema),
  privacyController.adminUpdateGrievance
);

router.get(
  '/incidents',
  requirePrivacyPermission('canManageIncidents'),
  privacyController.adminListIncidents
);
router.post(
  '/incidents',
  requirePrivacyPermission('canManageIncidents'),
  validateBody(createBreachIncidentSchema),
  privacyController.adminCreateIncident
);
router.patch(
  '/incidents/:id',
  requirePrivacyPermission('canManageIncidents'),
  validateParams(idParamSchema),
  validateBody(updateBreachIncidentSchema),
  privacyController.adminUpdateIncident
);

router.get(
  '/vendors',
  requirePrivacyPermission('canViewSensitivePrivacyData'),
  privacyController.adminListVendors
);
router.post(
  '/vendors',
  authorize('SUPER_ADMIN'),
  validateBody(upsertVendorSchema),
  privacyController.adminUpsertVendor
);

router.get(
  '/retention',
  requirePrivacyPermission('canManageRetention'),
  privacyController.adminListRetentionPolicies
);
router.patch(
  '/retention/:categoryKey',
  authorize('SUPER_ADMIN'),
  validateParams(categoryKeyParamSchema),
  validateBody(updateRetentionRuleSchema),
  privacyController.adminUpdateRetentionPolicy
);
router.post(
  '/retention/run',
  authorize('SUPER_ADMIN'),
  validateBody(runRetentionSchema),
  privacyController.adminRunRetention
);

router.post(
  '/notices',
  authorize('SUPER_ADMIN'),
  validateBody(publishNoticeSchema),
  privacyController.adminPublishNotice
);

router.patch(
  '/users/:userId/legal-hold',
  requirePrivacyPermission('canManageRetention'),
  validateParams(userIdParamSchema),
  validateBody(legalHoldSchema),
  privacyController.adminSetUserLegalHold
);

router.patch(
  '/users/:userId/parental-consent',
  requirePrivacyPermission('canManagePrivacyRequests'),
  validateParams(userIdParamSchema),
  validateBody(adminReviewParentalConsentSchema),
  privacyController.adminReviewParentalConsent
);

router.patch(
  '/admins/:userId/permissions',
  authorize('SUPER_ADMIN'),
  validateParams(userIdParamSchema),
  validateBody(adminPrivacyPermissionsSchema),
  privacyController.adminSetPrivacyPermissions
);

export default router;
