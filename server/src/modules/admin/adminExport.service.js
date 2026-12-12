import { Booking } from '../../models/Booking.js';
import { Dispute } from '../../models/Dispute.js';
import { RentalItem } from '../../models/RentalItem.js';
import { Review } from '../../models/Review.js';
import { Service } from '../../models/Service.js';
import { ServiceOrder } from '../../models/ServiceOrder.js';
import { User } from '../../models/User.js';
import { recordAuditLog } from './adminAudit.service.js';
import { resolveAnalyticsWindow } from './adminAnalytics.validation.js';
import { applyScopeMatch, buildCsvDocument, resolveAdminCollegeScope } from './adminScope.js';

const MAX_EXPORT_ROWS = 5000;

function formatIsoIst(dateVal) {
  if (!dateVal) return '';
  return new Date(dateVal).toISOString();
}

export async function exportDatasetAsCsv(adminUser, dataset, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  const window = resolveAnalyticsWindow(query);
  const createdRange = { $gte: window.fromUtc, $lt: window.toUtc };

  let headers = [];
  let rows = [];

  if (dataset === 'students') {
    const docs = await User.find(applyScopeMatch({ role: 'STUDENT', createdAt: createdRange }, scope))
      .select('fullName department academicYear verificationStatus accountStatus createdAt')
      .populate('collegeId', 'name')
      .sort({ createdAt: -1 })
      .limit(MAX_EXPORT_ROWS)
      .lean();

    headers = [
      'User ID',
      'Display Name',
      'College',
      'Department',
      'Academic Year',
      'Verification Status',
      'Account Status',
      'Registered At (UTC)',
    ];
    rows = docs.map((u) => [
      String(u._id),
      u.fullName,
      u.collegeId?.name || '',
      u.department || '',
      u.academicYear || '',
      u.verificationStatus,
      u.accountStatus,
      formatIsoIst(u.createdAt),
    ]);
  } else if (dataset === 'rentals') {
    const docs = await RentalItem.find(applyScopeMatch({ createdAt: createdRange }, scope))
      .select('title category condition status pricing depositPaise pickupLocation createdAt')
      .sort({ createdAt: -1 })
      .limit(MAX_EXPORT_ROWS)
      .lean();

    headers = [
      'Listing ID',
      'Title',
      'Category',
      'Condition',
      'Status',
      'Daily Rate (Paise)',
      'Deposit (Paise)',
      'Pickup Point',
      'Created At (UTC)',
    ];
    rows = docs.map((r) => [
      String(r._id),
      r.title,
      r.category,
      r.condition,
      r.status,
      r.pricing?.perDayPaise ?? 0,
      r.depositPaise ?? 0,
      r.pickupLocation || '',
      formatIsoIst(r.createdAt),
    ]);
  } else if (dataset === 'services') {
    const docs = await Service.find(applyScopeMatch({ createdAt: createdRange }, scope))
      .select('title category status pricing deliveryDays revisionsIncluded createdAt')
      .sort({ createdAt: -1 })
      .limit(MAX_EXPORT_ROWS)
      .lean();

    headers = [
      'Service ID',
      'Title',
      'Category',
      'Status',
      'Fixed Price (Paise)',
      'Delivery Days',
      'Revisions Included',
      'Created At (UTC)',
    ];
    rows = docs.map((s) => [
      String(s._id),
      s.title,
      s.category,
      s.status,
      s.pricing?.fixedPricePaise ?? 0,
      s.deliveryDays ?? 1,
      s.revisionsIncluded ?? 0,
      formatIsoIst(s.createdAt),
    ]);
  } else if (dataset === 'bookings') {
    const docs = await Booking.find(applyScopeMatch({ requestedAt: createdRange }, scope))
      .select('bookingNumber status startDate endDate rentalDays priceSnapshot requestedAt completedAt')
      .sort({ requestedAt: -1 })
      .limit(MAX_EXPORT_ROWS)
      .lean();

    headers = [
      'Booking Number',
      'Status',
      'Start Date',
      'End Date',
      'Rental Days',
      'Simulated Rental Paise',
      'Simulated Deposit Paise',
      'Requested At (UTC)',
      'Completed At (UTC)',
    ];
    rows = docs.map((b) => [
      b.bookingNumber,
      b.status,
      b.startDate,
      b.endDate,
      b.rentalDays,
      b.priceSnapshot?.rentalTotalPaise ?? 0,
      b.priceSnapshot?.depositPaise ?? 0,
      formatIsoIst(b.requestedAt),
      formatIsoIst(b.completedAt),
    ]);
  } else if (dataset === 'service-orders') {
    const docs = await ServiceOrder.find(applyScopeMatch({ requestedAt: createdRange }, scope))
      .select('orderNumber serviceTitleSnapshot serviceCategorySnapshot status priceSnapshot revisionCount requestedAt completedAt')
      .sort({ requestedAt: -1 })
      .limit(MAX_EXPORT_ROWS)
      .lean();

    headers = [
      'Order Number',
      'Service Title',
      'Category',
      'Status',
      'Simulated Total (Paise)',
      'Revisions Used',
      'Requested At (UTC)',
      'Completed At (UTC)',
    ];
    rows = docs.map((o) => [
      o.orderNumber,
      o.serviceTitleSnapshot,
      o.serviceCategorySnapshot,
      o.status,
      o.priceSnapshot?.totalPaise ?? 0,
      o.revisionCount ?? 0,
      formatIsoIst(o.requestedAt),
      formatIsoIst(o.completedAt),
    ]);
  } else if (dataset === 'reviews') {
    const docs = await Review.find(applyScopeMatch({ createdAt: createdRange }, scope))
      .select('targetType rating comment isHidden createdAt')
      .sort({ createdAt: -1 })
      .limit(MAX_EXPORT_ROWS)
      .lean();

    headers = ['Review ID', 'Target Type', 'Rating', 'Comment Excerpt', 'Hidden By Moderator', 'Created At (UTC)'];
    rows = docs.map((rv) => [
      String(rv._id),
      rv.targetType,
      rv.rating,
      String(rv.comment || '').slice(0, 200),
      rv.isHidden ? 'YES' : 'NO',
      formatIsoIst(rv.createdAt),
    ]);
  } else {
    // disputes
    const docs = await Dispute.find(applyScopeMatch({ createdAt: createdRange }, scope))
      .select('reason status resolution depositSettlement createdAt resolvedAt')
      .sort({ createdAt: -1 })
      .limit(MAX_EXPORT_ROWS)
      .lean();

    headers = [
      'Dispute ID',
      'Reason',
      'Status',
      'Resolution',
      'Refund To Renter (Paise)',
      'Forfeit To Owner (Paise)',
      'Created At (UTC)',
      'Resolved At (UTC)',
    ];
    rows = docs.map((dp) => [
      String(dp._id),
      dp.reason,
      dp.status,
      dp.resolution || '',
      dp.depositSettlement?.refundToRenterPaise ?? 0,
      dp.depositSettlement?.forfeitToOwnerPaise ?? 0,
      formatIsoIst(dp.createdAt),
      formatIsoIst(dp.resolvedAt),
    ]);
  }

  const csv = buildCsvDocument(headers, rows);
  const safeStamp = window.endDate.replace(/[^0-9]/g, '');
  const filename = `campusx-${dataset}-${safeStamp}.csv`;

  await recordAuditLog({
    actorUser: adminUser,
    action: 'CSV_EXPORT_GENERATED',
    targetType: 'EXPORT',
    targetId: dataset,
    collegeId: scope.collegeId,
    reason: `Exported ${rows.length} rows of ${dataset} (${window.startDate} to ${window.endDate})`,
    metadata: {
      dataset,
      rowCount: rows.length,
      startDate: window.startDate,
      endDate: window.endDate,
      isGlobal: scope.isGlobal,
    },
  });

  return {
    csv,
    filename,
    rowCount: rows.length,
  };
}
