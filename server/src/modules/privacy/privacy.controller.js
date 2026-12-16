import { sendSuccess } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as consentService from './consent.service.js';
import * as privacyAdminService from './privacyAdmin.service.js';
import * as privacyRightsService from './privacyRights.service.js';
import * as retentionService from './retention.service.js';

export const getCurrentNotice = asyncHandler(async (_req, res) => {
  const data = await consentService.getCurrentPrivacyNotice();
  return sendSuccess(res, { data, message: 'Current CampusX privacy notice loaded.' });
});

export const getNoticeHistory = asyncHandler(async (_req, res) => {
  const notices = await consentService.listPrivacyNoticeHistory();
  return sendSuccess(res, { data: { notices }, message: 'Privacy notice version history loaded.' });
});

export const getPrivacyOverview = asyncHandler(async (req, res) => {
  const data = await privacyRightsService.getPrivacyOverviewForUser(req.user.id);
  return sendSuccess(res, { data, message: 'Privacy Center overview loaded.' });
});

export const getMyConsents = asyncHandler(async (req, res) => {
  const data = await consentService.listUserConsents(req.user.id);
  return sendSuccess(res, { data, message: 'Consent preferences loaded.' });
});

export const saveMyConsents = asyncHandler(async (req, res) => {
  const data = await consentService.recordConsentChoices({
    user: req.user,
    choices: req.body.choices,
    noticeVersion: req.body.noticeVersion,
    collectionMethod: req.body.collectionMethod,
    reason: req.body.reason,
  });
  return sendSuccess(res, { data, message: 'Consent preferences updated.' });
});

export const withdrawMyConsent = asyncHandler(async (req, res) => {
  const data = await consentService.withdrawConsent({
    user: req.user,
    purposeKey: req.body.purposeKey,
    reason: req.body.reason,
  });
  return sendSuccess(res, { data, message: 'Consent withdrawn successfully.' });
});

export const exportMyPersonalData = asyncHandler(async (req, res) => {
  const exportData = await privacyRightsService.buildUserPersonalDataExport(req.user.id);
  return sendSuccess(res, {
    data: { exportData },
    message: 'Personal data summary and processor disclosure generated (DPDP Section 11).',
  });
});

export const listMyRequests = asyncHandler(async (req, res) => {
  const requests = await privacyRightsService.listUserRequests(req.user.id);
  return sendSuccess(res, { data: { requests }, message: 'Privacy requests loaded.' });
});

export const createMyRequest = asyncHandler(async (req, res) => {
  const request = await privacyRightsService.createDataPrincipalRequest({
    user: req.user,
    payload: req.body,
  });
  return sendSuccess(res, {
    statusCode: 201,
    data: { request },
    message: 'Data Principal request submitted.',
  });
});

export const getMyRequestById = asyncHandler(async (req, res) => {
  const request = await privacyRightsService.getUserRequestById(req.user.id, req.params.id);
  return sendSuccess(res, { data: { request }, message: 'Privacy request details loaded.' });
});

export const submitAccountDeletion = asyncHandler(async (req, res) => {
  const outcome = await privacyRightsService.requestAccountDeletion({
    user: req.user,
    reason: req.body.reason,
    confirmDeletion: req.body.confirmDeletion,
  });
  return sendSuccess(res, {
    data: outcome,
    message: outcome.erased
      ? 'Account anonymized cleanly while preserving legally required audit and financial ledgers.'
      : 'Account deletion request recorded; pending legal hold or open transaction resolution.',
  });
});

export const getMyNomination = asyncHandler(async (req, res) => {
  const nomination = await privacyRightsService.getUserNomination(req.user.id);
  return sendSuccess(res, { data: { nomination }, message: 'Data nomination loaded.' });
});

export const upsertMyNomination = asyncHandler(async (req, res) => {
  const nomination = await privacyRightsService.upsertUserNomination({
    user: req.user,
    payload: req.body,
  });
  return sendSuccess(res, { data: { nomination }, message: 'DPDP Section 14 nominee saved.' });
});

export const revokeMyNomination = asyncHandler(async (req, res) => {
  const nomination = await privacyRightsService.revokeUserNomination(req.user);
  return sendSuccess(res, { data: { nomination }, message: 'DPDP Section 14 nomination revoked.' });
});

export const listMyGrievances = asyncHandler(async (req, res) => {
  const grievances = await privacyRightsService.listUserGrievances(req.user.id);
  return sendSuccess(res, { data: { grievances }, message: 'Privacy grievances loaded.' });
});

export const createMyGrievance = asyncHandler(async (req, res) => {
  const grievance = await privacyRightsService.createGrievance({
    user: req.user,
    payload: req.body,
  });
  return sendSuccess(res, {
    statusCode: 201,
    data: { grievance },
    message: 'Privacy grievance submitted.',
  });
});

export const getMyGrievanceById = asyncHandler(async (req, res) => {
  const grievance = await privacyRightsService.getUserGrievanceById(req.user.id, req.params.id);
  return sendSuccess(res, { data: { grievance }, message: 'Privacy grievance loaded.' });
});

export const getMyParentalConsent = asyncHandler(async (req, res) => {
  const data = await privacyRightsService.getParentalConsentStatus(req.user.id);
  return sendSuccess(res, { data, message: 'Parental consent status loaded.' });
});

export const submitMyParentalConsent = asyncHandler(async (req, res) => {
  const record = await privacyRightsService.submitParentalConsent({
    user: req.user,
    payload: req.body,
  });
  return sendSuccess(res, {
    statusCode: 201,
    data: { record },
    message: 'Parental consent request submitted.',
  });
});

// ---- Admin Privacy Governance Endpoints ----

export const adminGetPrivacyOverview = asyncHandler(async (req, res) => {
  const data = await privacyAdminService.getAdminPrivacyOverview({
    adminUser: req.user,
    requestedCollegeId: req.query.collegeId || null,
  });
  return sendSuccess(res, { data, message: 'Admin privacy overview loaded.' });
});

export const adminListRequests = asyncHandler(async (req, res) => {
  const requests = await privacyAdminService.listAdminPrivacyRequests({
    adminUser: req.user,
    status: req.query.status || 'ALL',
    requestType: req.query.requestType || 'ALL',
    collegeId: req.query.collegeId || null,
  });
  return sendSuccess(res, { data: { requests }, message: 'Admin privacy requests loaded.' });
});

export const adminReviewRequest = asyncHandler(async (req, res) => {
  const data = await privacyAdminService.reviewAdminPrivacyRequest({
    adminUser: req.user,
    requestId: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, { data, message: 'Privacy request updated.' });
});

export const adminListGrievances = asyncHandler(async (req, res) => {
  const grievances = await privacyAdminService.listAdminGrievances({
    adminUser: req.user,
    status: req.query.status || 'ALL',
    collegeId: req.query.collegeId || null,
  });
  return sendSuccess(res, { data: { grievances }, message: 'Admin grievances loaded.' });
});

export const adminUpdateGrievance = asyncHandler(async (req, res) => {
  const grievance = await privacyAdminService.updateAdminGrievance({
    adminUser: req.user,
    grievanceId: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, { data: { grievance }, message: 'Grievance updated.' });
});

export const adminListIncidents = asyncHandler(async (req, res) => {
  const incidents = await privacyAdminService.listBreachIncidents({
    adminUser: req.user,
    status: req.query.status || 'ALL',
  });
  return sendSuccess(res, { data: { incidents }, message: 'Breach incidents loaded.' });
});

export const adminCreateIncident = asyncHandler(async (req, res) => {
  const incident = await privacyAdminService.createBreachIncident({
    adminUser: req.user,
    payload: req.body,
  });
  return sendSuccess(res, {
    statusCode: 201,
    data: { incident },
    message: 'Breach incident recorded.',
  });
});

export const adminUpdateIncident = asyncHandler(async (req, res) => {
  const incident = await privacyAdminService.updateBreachIncident({
    adminUser: req.user,
    incidentId: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, { data: { incident }, message: 'Breach incident updated.' });
});

export const adminListVendors = asyncHandler(async (req, res) => {
  const data = await privacyAdminService.listVendorProcessors({ adminUser: req.user });
  return sendSuccess(res, { data, message: 'Third-party processor register loaded.' });
});

export const adminUpsertVendor = asyncHandler(async (req, res) => {
  const vendor = await privacyAdminService.upsertVendorProcessor({
    adminUser: req.user,
    payload: req.body,
  });
  return sendSuccess(res, { data: { vendor }, message: 'Processor register updated.' });
});

export const adminListRetentionPolicies = asyncHandler(async (_req, res) => {
  const [policies, runs] = await Promise.all([
    retentionService.listRetentionPolicies(),
    retentionService.listRetentionJobRuns(20),
  ]);
  return sendSuccess(res, { data: { policies, runs }, message: 'Retention schedule loaded.' });
});

export const adminUpdateRetentionPolicy = asyncHandler(async (req, res) => {
  const policy = await retentionService.updateRetentionPolicy({
    adminUser: req.user,
    categoryKey: req.params.categoryKey,
    payload: req.body,
  });
  return sendSuccess(res, { data: { policy }, message: 'Retention policy updated.' });
});

export const adminRunRetention = asyncHandler(async (req, res) => {
  const dryRun = req.body?.dryRun !== false;
  const run = await retentionService.runRetentionEvaluation({
    dryRun,
    trigger: dryRun ? 'MANUAL_DRY_RUN' : 'MANUAL_EXECUTE',
    triggeredById: req.user.id,
    adminUser: req.user,
  });
  return sendSuccess(res, {
    data: { run },
    message: dryRun ? 'Retention dry-run completed.' : 'Retention cleanup job executed.',
  });
});

export const adminPublishNotice = asyncHandler(async (req, res) => {
  const data = await consentService.publishPrivacyNoticeVersion({
    adminUser: req.user,
    payload: req.body,
  });
  return sendSuccess(res, {
    statusCode: 201,
    data,
    message: `Privacy notice v${data.notice.version} published.`,
  });
});

export const adminSetUserLegalHold = asyncHandler(async (req, res) => {
  const data = await privacyAdminService.setUserLegalHold({
    adminUser: req.user,
    userId: req.params.userId,
    active: req.body.active,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    data,
    message: data.legalHoldActive ? 'Legal hold placed.' : 'Legal hold released.',
  });
});

export const adminReviewParentalConsent = asyncHandler(async (req, res) => {
  const record = await privacyAdminService.reviewParentalConsentByAdmin({
    adminUser: req.user,
    childUserId: req.params.userId,
    status: req.body.status,
    note: req.body.note,
  });
  return sendSuccess(res, { data: { record }, message: 'Parental consent review recorded.' });
});

export const adminSetPrivacyPermissions = asyncHandler(async (req, res) => {
  const user = await privacyAdminService.updateAdminPrivacyPermissions({
    superAdminUser: req.user,
    targetUserId: req.params.userId,
    permissions: req.body,
  });
  return sendSuccess(res, { data: { user }, message: 'Administrator privacy permissions updated.' });
});
