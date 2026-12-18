import { Router } from 'express';
import { env } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { createAuthLimiter } from '../../middleware/authRateLimiter.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import * as privacyController from './privacy.controller.js';
import {
  accountDeletionSchema,
  consentChoicesSchema,
  createGrievanceSchema,
  createPrivacyRequestSchema,
  idParamSchema,
  submitParentalConsentSchema,
  upsertNominationSchema,
  withdrawConsentSchema,
} from './privacy.validation.js';

const router = Router();

const privacyWriteLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 25 : 100,
  message: 'Too many privacy updates or requests. Please try again shortly.',
});

const privacyExportLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 10 : 50,
  message: 'Too many personal data export requests. Please wait before trying again.',
});

// Public standalone DPDP Privacy Notices (versioned & immutable history)
router.get('/notices/current', privacyController.getCurrentNotice);
router.get('/notices/history', privacyController.getNoticeHistory);

// Authenticated Data Principal Privacy Center endpoints
router.use(authenticate);

router.get('/overview', privacyController.getPrivacyOverview);
router.get('/consents', privacyController.getMyConsents);
router.post('/consents', privacyWriteLimiter, validateBody(consentChoicesSchema), privacyController.saveMyConsents);
router.post('/consents/withdraw', privacyWriteLimiter, validateBody(withdrawConsentSchema), privacyController.withdrawMyConsent);

router.get('/export', privacyExportLimiter, privacyController.exportMyPersonalData);

router.get('/requests', privacyController.listMyRequests);
router.post('/requests', privacyWriteLimiter, validateBody(createPrivacyRequestSchema), privacyController.createMyRequest);
router.get('/requests/:id', validateParams(idParamSchema), privacyController.getMyRequestById);

router.post('/account-deletion', privacyWriteLimiter, validateBody(accountDeletionSchema), privacyController.submitAccountDeletion);

router.get('/nomination', privacyController.getMyNomination);
router.put('/nomination', privacyWriteLimiter, validateBody(upsertNominationSchema), privacyController.upsertMyNomination);
router.delete('/nomination', privacyWriteLimiter, privacyController.revokeMyNomination);

router.get('/grievances', privacyController.listMyGrievances);
router.post('/grievances', privacyWriteLimiter, validateBody(createGrievanceSchema), privacyController.createMyGrievance);
router.get('/grievances/:id', validateParams(idParamSchema), privacyController.getMyGrievanceById);

router.get('/parental-consent', privacyController.getMyParentalConsent);
router.post(
  '/parental-consent',
  privacyWriteLimiter,
  validateBody(submitParentalConsentSchema),
  privacyController.submitMyParentalConsent
);

export default router;
