import { sendSuccess } from '../../utils/ApiResponse.js';
import * as analyticsService from './adminAnalytics.service.js';
import * as auditService from './adminAudit.service.js';
import * as exportService from './adminExport.service.js';
import * as managementService from './adminManagement.service.js';
import * as settingsService from './platformSettings.service.js';

export async function getOverviewAnalytics(req, res) {
  const data = await analyticsService.getOverviewAnalytics(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, { message: 'Overview analytics fetched.', data });
}

export async function getUserAnalytics(req, res) {
  const data = await analyticsService.getUserAnalytics(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, { message: 'User analytics fetched.', data });
}

export async function getRentalAnalytics(req, res) {
  const data = await analyticsService.getRentalAnalytics(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, { message: 'Rental analytics fetched.', data });
}

export async function getServiceAnalytics(req, res) {
  const data = await analyticsService.getServiceAnalytics(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, { message: 'Service analytics fetched.', data });
}

export async function getBookingAnalytics(req, res) {
  const data = await analyticsService.getBookingAnalytics(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, { message: 'Booking analytics fetched.', data });
}

export async function getServiceOrderAnalytics(req, res) {
  const data = await analyticsService.getServiceOrderAnalytics(
    req.user,
    req.validatedQuery || req.query
  );
  return sendSuccess(res, { message: 'Service order analytics fetched.', data });
}

export async function getDisputeAnalytics(req, res) {
  const data = await analyticsService.getDisputeAnalytics(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, { message: 'Dispute analytics fetched.', data });
}

export async function getReviewAnalytics(req, res) {
  const data = await analyticsService.getReviewAnalytics(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, { message: 'Review analytics fetched.', data });
}

export async function listUsers(req, res) {
  const data = await managementService.listAdminUsers(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, { message: 'Students retrieved successfully.', data });
}

export async function getUserDetails(req, res) {
  const data = await managementService.getAdminUserDetails(req.user, req.params.userId);
  return sendSuccess(res, { message: 'Student summary retrieved successfully.', data });
}

export async function updateUserAccountStatus(req, res) {
  const user = await managementService.updateAdminUserAccountStatus(
    req.user,
    req.params.userId,
    req.validatedBody || req.body
  );
  return sendSuccess(res, {
    message: `Account status updated to ${user.accountStatus}.`,
    data: { user },
  });
}

export async function listRentals(req, res) {
  const data = await managementService.listAdminRentals(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, { message: 'Rental catalog retrieved successfully.', data });
}

export async function moderateRentalStatus(req, res) {
  const listing = await managementService.moderateAdminRentalStatus(
    req.user,
    req.params.id,
    req.validatedBody || req.body
  );
  return sendSuccess(res, {
    message: `Rental listing marked ${listing.status}.`,
    data: { listing },
  });
}

export async function moderateRentalApproval(req, res) {
  const listing = await managementService.moderateAdminMarketplaceApproval(
    req.user,
    req.params.id,
    req.validatedBody || req.body
  );
  return sendSuccess(res, {
    message: `Listing moderation updated to ${listing.moderationStatus}.`,
    data: { listing },
  });
}

export async function listServices(req, res) {
  const data = await managementService.listAdminServices(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, { message: 'Service catalog retrieved successfully.', data });
}

export async function moderateServiceStatus(req, res) {
  const service = await managementService.moderateAdminServiceStatus(
    req.user,
    req.params.id,
    req.validatedBody || req.body
  );
  return sendSuccess(res, {
    message: `Service listing marked ${service.status}.`,
    data: { service },
  });
}

export async function listTransactions(req, res) {
  const data = await managementService.listAdminTransactions(
    req.user,
    req.validatedQuery || req.query
  );
  return sendSuccess(res, { message: 'Transaction oversight records retrieved.', data });
}

export async function listAuditLogs(req, res) {
  const data = await auditService.listAuditLogs(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, { message: 'Audit logs retrieved successfully.', data });
}

export async function exportDatasetCsv(req, res) {
  const { csv, filename } = await exportService.exportDatasetAsCsv(
    req.user,
    req.params.dataset,
    req.validatedQuery || req.query
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(200).send(csv);
}

export async function getSettings(req, res) {
  const q = req.validatedQuery || req.query;
  const data = await settingsService.getAdminPlatformSettings(req.user, q.collegeId || null);
  return sendSuccess(res, { message: 'Platform settings retrieved.', data });
}

export async function updateSettings(req, res) {
  const setting = await settingsService.updateAdminPlatformSettings(
    req.user,
    req.validatedBody || req.body
  );
  return sendSuccess(res, { message: 'Platform settings updated.', data: { setting } });
}
