import { Booking } from '../../models/Booking.js';
import { DepositHold } from '../../models/DepositHold.js';
import { Dispute } from '../../models/Dispute.js';
import { Payment, PAID_PAYMENT_STATUSES } from '../../models/Payment.js';
import { PurchaseOrder } from '../../models/PurchaseOrder.js';
import { Refund } from '../../models/Refund.js';
import { RentalItem } from '../../models/RentalItem.js';
import { Report } from '../../models/Report.js';
import { Review } from '../../models/Review.js';
import { Service } from '../../models/Service.js';
import { ServiceOrder } from '../../models/ServiceOrder.js';
import { User } from '../../models/User.js';
import { applyScopeMatch, resolveAdminCollegeScope } from './adminScope.js';
import { resolveAnalyticsWindow } from './adminAnalytics.validation.js';

function computeComparison(currentValue, previousValue) {
  if (!Number.isFinite(previousValue) || previousValue <= 0) {
    return {
      current: currentValue,
      previous: previousValue || 0,
      percentChange: null,
    };
  }
  const delta = ((currentValue - previousValue) / previousValue) * 100;
  return {
    current: currentValue,
    previous: previousValue,
    percentChange: Math.round(delta * 10) / 10,
  };
}

function buildDailySeriesPipeline({ baseMatch, dateField, fromUtc, toUtc, timeZone }) {
  return [
    {
      $match: {
        ...baseMatch,
        [dateField]: { $gte: fromUtc, $lt: toUtc },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: `$${dateField}`,
            timezone: timeZone,
          },
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, date: '$_id', count: 1 } },
  ];
}

function buildGroupCountPipeline({ baseMatch, field }) {
  return [
    { $match: baseMatch },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $project: { _id: 0, key: { $ifNull: ['$_id', 'UNSPECIFIED'] }, count: 1 } },
  ];
}

export const ANALYTICS_METRIC_DEFINITIONS = Object.freeze({
  registeredStudents: 'Student accounts (`role: STUDENT`) in the authorized scope.',
  verifiedStudents: 'Student accounts whose `verificationStatus` is `VERIFIED`.',
  pendingVerifications: 'Student accounts awaiting approval (`PENDING_VERIFICATION`).',
  activeRentals: 'Rental listings currently in `ACTIVE` status.',
  activeServices: 'Student service listings currently in `ACTIVE` status.',
  totalBookings: 'All rental booking requests recorded in scope.',
  completedBookings: 'Rental bookings that reached `COMPLETED` lifecycle status.',
  totalServiceOrders: 'All micro-service orders recorded in scope.',
  completedServiceOrders: 'Micro-service orders approved and marked `COMPLETED`.',
  openDisputes: 'Rental disputes currently in `OPEN` or `UNDER_REVIEW` status.',
  openReports: 'Safety moderation reports in `OPEN` or `UNDER_REVIEW` status.',
  totalReviews: 'Transaction-backed reviews (`isHidden: false`) in scope.',
  simulatedPaymentVolumePaise:
    'Sum of `totalPayablePaise` for `MOCK` `SUCCEEDED` simulated payments (academic demo ledger only; no real money).',
});

export async function getOverviewAnalytics(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  const window = resolveAnalyticsWindow(query);

  const studentMatch = applyScopeMatch({ role: 'STUDENT' }, scope);
  const rentalMatch = applyScopeMatch({}, scope);
  const serviceMatch = applyScopeMatch({}, scope);
  const bookingMatch = applyScopeMatch({}, scope);
  const orderMatch = applyScopeMatch({}, scope);
  const disputeMatch = applyScopeMatch({}, scope);
  const reportMatch = applyScopeMatch({}, scope);
  const reviewMatch = applyScopeMatch({ isHidden: false }, scope);
  const paymentMatch = applyScopeMatch({ status: { $in: PAID_PAYMENT_STATUSES } }, scope);
  const refundMatch = applyScopeMatch({ status: 'PROCESSED' }, scope);
  const depositMatch = applyScopeMatch({ status: { $in: ['HELD', 'DISPUTE_WITHHELD'] } }, scope);

  const curRange = { $gte: window.fromUtc, $lt: window.toUtc };
  const prevRange = { $gte: window.prevFromUtc, $lt: window.prevToUtc };

  const [
    registeredStudents,
    verifiedStudents,
    pendingVerifications,
    activeRentals,
    activeServices,
    totalBookings,
    completedBookings,
    totalServiceOrders,
    completedServiceOrders,
    openDisputes,
    openReports,
    totalReviews,
    newStudentsCur,
    newStudentsPrev,
    verifiedCur,
    verifiedPrev,
    bookingsCur,
    bookingsPrev,
    completedBookingsCur,
    completedBookingsPrev,
    ordersCur,
    ordersPrev,
    completedOrdersCur,
    completedOrdersPrev,
    disputesCur,
    disputesPrev,
    reviewsCur,
    reviewsPrev,
    paymentAgg,
    refundAgg,
    depositHeldAgg,
    totalPurchaseOrders,
    completedPurchaseOrders,
    purchaseGrossAgg,
  ] = await Promise.all([
    User.countDocuments(studentMatch),
    User.countDocuments({ ...studentMatch, verificationStatus: 'VERIFIED' }),
    User.countDocuments({ ...studentMatch, verificationStatus: 'PENDING_VERIFICATION' }),
    RentalItem.countDocuments({ ...rentalMatch, status: 'ACTIVE' }),
    Service.countDocuments({ ...serviceMatch, status: 'ACTIVE' }),
    Booking.countDocuments(bookingMatch),
    Booking.countDocuments({ ...bookingMatch, status: 'COMPLETED' }),
    ServiceOrder.countDocuments(orderMatch),
    ServiceOrder.countDocuments({ ...orderMatch, status: 'COMPLETED' }),
    Dispute.countDocuments({ ...disputeMatch, status: { $in: ['OPEN', 'UNDER_REVIEW'] } }),
    Report.countDocuments({ ...reportMatch, status: { $in: ['OPEN', 'UNDER_REVIEW'] } }),
    Review.countDocuments(reviewMatch),

    User.countDocuments({ ...studentMatch, createdAt: curRange }),
    User.countDocuments({ ...studentMatch, createdAt: prevRange }),
    User.countDocuments({
      ...studentMatch,
      verificationStatus: 'VERIFIED',
      verificationReviewedAt: curRange,
    }),
    User.countDocuments({
      ...studentMatch,
      verificationStatus: 'VERIFIED',
      verificationReviewedAt: prevRange,
    }),
    Booking.countDocuments({ ...bookingMatch, requestedAt: curRange }),
    Booking.countDocuments({ ...bookingMatch, requestedAt: prevRange }),
    Booking.countDocuments({ ...bookingMatch, status: 'COMPLETED', completedAt: curRange }),
    Booking.countDocuments({ ...bookingMatch, status: 'COMPLETED', completedAt: prevRange }),
    ServiceOrder.countDocuments({ ...orderMatch, requestedAt: curRange }),
    ServiceOrder.countDocuments({ ...orderMatch, requestedAt: prevRange }),
    ServiceOrder.countDocuments({ ...orderMatch, status: 'COMPLETED', completedAt: curRange }),
    ServiceOrder.countDocuments({ ...orderMatch, status: 'COMPLETED', completedAt: prevRange }),
    Dispute.countDocuments({ ...disputeMatch, createdAt: curRange }),
    Dispute.countDocuments({ ...disputeMatch, createdAt: prevRange }),
    Review.countDocuments({ ...reviewMatch, createdAt: curRange }),
    Review.countDocuments({ ...reviewMatch, createdAt: prevRange }),

    Payment.aggregate([
      { $match: paymentMatch },
      {
        $group: {
          _id: '$provider',
          totalVolumePaise: { $sum: '$totalPayablePaise' },
          totalCount: { $sum: 1 },
        },
      },
    ]),
    Refund.aggregate([
      { $match: refundMatch },
      {
        $group: {
          _id: null,
          totalRefundedPaise: { $sum: '$amountPaise' },
          refundCount: { $sum: 1 },
        },
      },
    ]),
    DepositHold.aggregate([
      { $match: depositMatch },
      {
        $group: {
          _id: null,
          heldAmountPaise: { $sum: '$heldAmountPaise' },
          holdCount: { $sum: 1 },
        },
      },
    ]),
    PurchaseOrder.countDocuments(orderMatch),
    PurchaseOrder.countDocuments({ ...orderMatch, orderStatus: 'COMPLETED' }),
    PurchaseOrder.aggregate([
      {
        $match: {
          ...orderMatch,
          paymentStatus: 'PAID',
          orderStatus: { $in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED'] },
        },
      },
      {
        $group: {
          _id: '$sellerType',
          grossSalesPaise: { $sum: '$totalPaise' },
          ordersCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const mockStats = paymentAgg.find((p) => p._id === 'MOCK') || { totalVolumePaise: 0, totalCount: 0 };
  const rzpStats = paymentAgg.find((p) => p._id === 'RAZORPAY') || {
    totalVolumePaise: 0,
    totalCount: 0,
  };
  const refundStats = refundAgg[0] || { totalRefundedPaise: 0, refundCount: 0 };
  const totalSimulatedVolume =
    (mockStats.totalVolumePaise || 0) + (rzpStats.totalVolumePaise || 0);
  const totalSimulatedCount = (mockStats.totalCount || 0) + (rzpStats.totalCount || 0);
  const depositSummary = depositHeldAgg[0] || { heldAmountPaise: 0, holdCount: 0 };
  const collegeGrossStats = purchaseGrossAgg.find((p) => p._id === 'COLLEGE') || {
    grossSalesPaise: 0,
    ordersCount: 0,
  };
  const studentGrossStats = purchaseGrossAgg.find((p) => p._id === 'STUDENT') || {
    grossSalesPaise: 0,
    ordersCount: 0,
  };

  return {
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    window: {
      preset: window.preset,
      startDate: window.startDate,
      endDate: window.endDate,
      timeZone: window.timeZone,
      spanDays: window.spanDays,
    },
    currentSnapshot: {
      registeredStudents,
      verifiedStudents,
      pendingVerifications,
      activeRentals,
      activeServices,
      totalBookings,
      completedBookings,
      totalServiceOrders,
      completedServiceOrders,
      totalPurchaseOrders,
      completedPurchaseOrders,
      openDisputes,
      openReports,
      totalReviews,
    },
    periodComparisons: {
      newStudentRegistrations: computeComparison(newStudentsCur, newStudentsPrev),
      newlyVerifiedStudents: computeComparison(verifiedCur, verifiedPrev),
      newBookingRequests: computeComparison(bookingsCur, bookingsPrev),
      completedBookings: computeComparison(completedBookingsCur, completedBookingsPrev),
      newServiceOrders: computeComparison(ordersCur, ordersPrev),
      completedServiceOrders: computeComparison(completedOrdersCur, completedOrdersPrev),
      newDisputes: computeComparison(disputesCur, disputesPrev),
      newReviews: computeComparison(reviewsCur, reviewsPrev),
    },
    simulatedFinanceSummary: {
      isSimulated: true,
      disclaimer:
        'CAMPUSX DEMO & TEST GATEWAY LEDGER — Razorpay Test Mode and Mock transactions are simulated and do not represent real collected funds.',
      simulatedPaymentVolumePaise: totalSimulatedVolume,
      simulatedSuccessfulPaymentCount: totalSimulatedCount,
      mockSimulatedPaymentVolumePaise: mockStats.totalVolumePaise || 0,
      mockSuccessfulPaymentCount: mockStats.totalCount || 0,
      razorpayTestPaymentVolumePaise: rzpStats.totalVolumePaise || 0,
      razorpayTestCapturedCount: rzpStats.totalCount || 0,
      razorpayTestRefundedVolumePaise: refundStats.totalRefundedPaise || 0,
      razorpayTestRefundCount: refundStats.refundCount || 0,
      simulatedActiveDepositHeldPaise: depositSummary.heldAmountPaise || 0,
      simulatedActiveDepositHoldCount: depositSummary.holdCount || 0,
      collegeStoreGrossSalesPaise: collegeGrossStats.grossSalesPaise || 0,
      collegeStorePaidOrders: collegeGrossStats.ordersCount || 0,
      studentMarketplaceGrossSalesPaise: studentGrossStats.grossSalesPaise || 0,
      studentMarketplacePaidOrders: studentGrossStats.ordersCount || 0,
    },
    metricDefinitions: ANALYTICS_METRIC_DEFINITIONS,
  };
}

export async function getUserAnalytics(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  const window = resolveAnalyticsWindow(query);
  const baseMatch = applyScopeMatch({ role: 'STUDENT' }, scope);

  const [registrationsSeries, verifiedSeries, verificationBreakdown, academicYearBreakdown, departmentBreakdown] =
    await Promise.all([
      User.aggregate(
        buildDailySeriesPipeline({
          baseMatch,
          dateField: 'createdAt',
          fromUtc: window.fromUtc,
          toUtc: window.toUtc,
          timeZone: window.timeZone,
        })
      ),
      User.aggregate(
        buildDailySeriesPipeline({
          baseMatch: { ...baseMatch, verificationStatus: 'VERIFIED' },
          dateField: 'verificationReviewedAt',
          fromUtc: window.fromUtc,
          toUtc: window.toUtc,
          timeZone: window.timeZone,
        })
      ),
      User.aggregate(buildGroupCountPipeline({ baseMatch, field: 'verificationStatus' })),
      User.aggregate(buildGroupCountPipeline({ baseMatch, field: 'academicYear' })),
      User.aggregate([
        { $match: { ...baseMatch, department: { $nin: [null, ''] } } },
        { $group: { _id: '$department', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 10 },
        { $project: { _id: 0, key: '$_id', count: 1 } },
      ]),
    ]);

  return {
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    window: { startDate: window.startDate, endDate: window.endDate, timeZone: window.timeZone },
    charts: {
      registrationsOverTime: registrationsSeries,
      verifiedGrowthOverTime: verifiedSeries,
      verificationStatusDistribution: verificationBreakdown,
      academicYearDistribution: academicYearBreakdown,
      topDepartments: departmentBreakdown,
    },
  };
}

export async function getRentalAnalytics(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  const window = resolveAnalyticsWindow(query);
  const itemMatch = applyScopeMatch({}, scope);
  const bookingMatch = applyScopeMatch({}, scope);

  const [statusDistribution, categoryDistribution, conditionDistribution, topTrendingRentals, categoryUsageInPeriod] =
    await Promise.all([
      RentalItem.aggregate(buildGroupCountPipeline({ baseMatch: itemMatch, field: 'status' })),
      RentalItem.aggregate(buildGroupCountPipeline({ baseMatch: itemMatch, field: 'category' })),
      RentalItem.aggregate(buildGroupCountPipeline({ baseMatch: itemMatch, field: 'condition' })),
      Booking.aggregate([
        {
          $match: {
            ...bookingMatch,
            requestedAt: { $gte: window.fromUtc, $lt: window.toUtc },
          },
        },
        {
          $group: {
            _id: '$itemId',
            bookingRequests: { $sum: 1 },
            completedCount: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
          },
        },
        { $sort: { bookingRequests: -1, completedCount: -1 } },
        { $limit: 8 },
        {
          $lookup: {
            from: 'rentalitems',
            localField: '_id',
            foreignField: '_id',
            as: 'item',
          },
        },
        { $unwind: { path: '$item', preserveNullAndEmptyArrays: false } },
        {
          $project: {
            _id: 0,
            itemId: { $toString: '$_id' },
            title: '$item.title',
            category: '$item.category',
            status: '$item.status',
            perDayPaise: '$item.pricing.perDayPaise',
            bookingRequests: 1,
            completedCount: 1,
          },
        },
      ]),
      Booking.aggregate([
        {
          $match: {
            ...bookingMatch,
            requestedAt: { $gte: window.fromUtc, $lt: window.toUtc },
          },
        },
        {
          $lookup: {
            from: 'rentalitems',
            localField: 'itemId',
            foreignField: '_id',
            as: 'item',
          },
        },
        { $unwind: { path: '$item', preserveNullAndEmptyArrays: false } },
        { $group: { _id: '$item.category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $project: { _id: 0, key: '$_id', count: 1 } },
      ]),
    ]);

  return {
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    window: { startDate: window.startDate, endDate: window.endDate, timeZone: window.timeZone },
    signalNote: 'Trending rental listings are ranked strictly by recent booking requests and completions (no synthetic view tracking).',
    charts: {
      statusDistribution,
      categoryDistribution,
      conditionDistribution,
      mostUsedCategories: categoryUsageInPeriod,
    },
    trendingRentals: topTrendingRentals,
  };
}

export async function getServiceAnalytics(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  const window = resolveAnalyticsWindow(query);
  const serviceMatch = applyScopeMatch({}, scope);
  const orderMatch = applyScopeMatch({}, scope);

  const [statusDistribution, categoryDistribution, topTrendingServices, activeContributors] =
    await Promise.all([
      Service.aggregate(buildGroupCountPipeline({ baseMatch: serviceMatch, field: 'status' })),
      Service.aggregate(buildGroupCountPipeline({ baseMatch: serviceMatch, field: 'category' })),
      ServiceOrder.aggregate([
        {
          $match: {
            ...orderMatch,
            requestedAt: { $gte: window.fromUtc, $lt: window.toUtc },
          },
        },
        {
          $group: {
            _id: '$serviceId',
            orderCount: { $sum: 1 },
            completedCount: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
          },
        },
        { $sort: { orderCount: -1, completedCount: -1 } },
        { $limit: 8 },
        {
          $lookup: {
            from: 'services',
            localField: '_id',
            foreignField: '_id',
            as: 'service',
          },
        },
        { $unwind: { path: '$service', preserveNullAndEmptyArrays: false } },
        {
          $project: {
            _id: 0,
            serviceId: { $toString: '$_id' },
            title: '$service.title',
            category: '$service.category',
            status: '$service.status',
            fixedPricePaise: '$service.pricing.fixedPricePaise',
            orderCount: 1,
            completedCount: 1,
          },
        },
      ]),
      ServiceOrder.aggregate([
        {
          $match: {
            ...orderMatch,
            status: 'COMPLETED',
            completedAt: { $gte: window.fromUtc, $lt: window.toUtc },
          },
        },
        {
          $group: {
            _id: '$providerId',
            completedOrders: { $sum: 1 },
          },
        },
        { $sort: { completedOrders: -1 } },
        { $limit: 6 },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'provider',
          },
        },
        { $unwind: { path: '$provider', preserveNullAndEmptyArrays: false } },
        {
          $project: {
            _id: 0,
            providerId: { $toString: '$_id' },
            fullName: '$provider.fullName',
            department: { $ifNull: ['$provider.department', ''] },
            completedOrders: 1,
          },
        },
      ]),
    ]);

  return {
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    window: { startDate: window.startDate, endDate: window.endDate, timeZone: window.timeZone },
    signalNote: 'Popular services and active contributors are computed exclusively from recorded orders and completions.',
    charts: {
      statusDistribution,
      categoryDistribution,
    },
    trendingServices: topTrendingServices,
    activeContributors,
  };
}

export async function getBookingAnalytics(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  const window = resolveAnalyticsWindow(query);
  const bookingMatch = applyScopeMatch({}, scope);

  const [activitySeries, statusDistribution, durationAgg] = await Promise.all([
    Booking.aggregate(
      buildDailySeriesPipeline({
        baseMatch: bookingMatch,
        dateField: 'requestedAt',
        fromUtc: window.fromUtc,
        toUtc: window.toUtc,
        timeZone: window.timeZone,
      })
    ),
    Booking.aggregate(buildGroupCountPipeline({ baseMatch: bookingMatch, field: 'status' })),
    Booking.aggregate([
      {
        $match: {
          ...bookingMatch,
          requestedAt: { $gte: window.fromUtc, $lt: window.toUtc },
        },
      },
      {
        $group: {
          _id: null,
          totalRequestsInWindow: { $sum: 1 },
          avgRentalDays: { $avg: '$rentalDays' },
          acceptedCount: {
            $sum: {
              $cond: [
                {
                  $in: [
                    '$status',
                    ['ACCEPTED', 'PAYMENT_PENDING', 'CONFIRMED', 'ACTIVE', 'RETURN_REQUESTED', 'DISPUTED', 'COMPLETED'],
                  ],
                },
                1,
                0,
              ],
            },
          },
          cancelledOrRejectedCount: {
            $sum: { $cond: [{ $in: ['$status', ['CANCELLED', 'REJECTED']] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  const summary = durationAgg[0] || {
    totalRequestsInWindow: 0,
    avgRentalDays: 0,
    acceptedCount: 0,
    cancelledOrRejectedCount: 0,
  };

  return {
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    window: { startDate: window.startDate, endDate: window.endDate, timeZone: window.timeZone },
    timestampBasis: 'requestedAt',
    summary: {
      totalRequestsInWindow: summary.totalRequestsInWindow || 0,
      averageRentalDays: summary.avgRentalDays ? Math.round(summary.avgRentalDays * 10) / 10 : 0,
      acceptedOrProgressedCount: summary.acceptedCount || 0,
      cancelledOrRejectedCount: summary.cancelledOrRejectedCount || 0,
    },
    charts: {
      bookingsOverTime: activitySeries,
      statusDistribution,
    },
  };
}

export async function getServiceOrderAnalytics(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  const window = resolveAnalyticsWindow(query);
  const orderMatch = applyScopeMatch({}, scope);

  const [activitySeries, statusDistribution, summaryAgg] = await Promise.all([
    ServiceOrder.aggregate(
      buildDailySeriesPipeline({
        baseMatch: orderMatch,
        dateField: 'requestedAt',
        fromUtc: window.fromUtc,
        toUtc: window.toUtc,
        timeZone: window.timeZone,
      })
    ),
    ServiceOrder.aggregate(buildGroupCountPipeline({ baseMatch: orderMatch, field: 'status' })),
    ServiceOrder.aggregate([
      {
        $match: {
          ...orderMatch,
          requestedAt: { $gte: window.fromUtc, $lt: window.toUtc },
        },
      },
      {
        $group: {
          _id: null,
          totalOrdersInWindow: { $sum: 1 },
          totalRevisions: { $sum: '$revisionCount' },
          cancelledOrRejectedCount: {
            $sum: { $cond: [{ $in: ['$status', ['CANCELLED', 'REJECTED']] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  const summary = summaryAgg[0] || {
    totalOrdersInWindow: 0,
    totalRevisions: 0,
    cancelledOrRejectedCount: 0,
  };

  return {
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    window: { startDate: window.startDate, endDate: window.endDate, timeZone: window.timeZone },
    timestampBasis: 'requestedAt',
    summary,
    charts: {
      serviceOrdersOverTime: activitySeries,
      statusDistribution,
    },
  };
}

export async function getDisputeAnalytics(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  const window = resolveAnalyticsWindow(query);
  const disputeMatch = applyScopeMatch({}, scope);

  const [trendSeries, statusDistribution, resolutionDistribution] = await Promise.all([
    Dispute.aggregate(
      buildDailySeriesPipeline({
        baseMatch: disputeMatch,
        dateField: 'createdAt',
        fromUtc: window.fromUtc,
        toUtc: window.toUtc,
        timeZone: window.timeZone,
      })
    ),
    Dispute.aggregate(buildGroupCountPipeline({ baseMatch: disputeMatch, field: 'status' })),
    Dispute.aggregate(
      buildGroupCountPipeline({
        baseMatch: { ...disputeMatch, status: 'RESOLVED' },
        field: 'resolution',
      })
    ),
  ]);

  return {
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    window: { startDate: window.startDate, endDate: window.endDate, timeZone: window.timeZone },
    timestampBasis: 'createdAt',
    charts: {
      disputeTrendsOverTime: trendSeries,
      statusDistribution,
      resolutionBreakdown: resolutionDistribution,
    },
  };
}

export async function getReviewAnalytics(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  const window = resolveAnalyticsWindow(query);
  const reviewMatch = applyScopeMatch({ isHidden: false }, scope);

  const [trendSeries, ratingDistribution, hiddenCount, summaryAgg] = await Promise.all([
    Review.aggregate(
      buildDailySeriesPipeline({
        baseMatch: reviewMatch,
        dateField: 'createdAt',
        fromUtc: window.fromUtc,
        toUtc: window.toUtc,
        timeZone: window.timeZone,
      })
    ),
    Review.aggregate([
      { $match: reviewMatch },
      { $group: { _id: '$rating', count: { $sum: 1 } } },
      { $sort: { _id: -1 } },
      { $project: { _id: 0, rating: '$_id', count: 1 } },
    ]),
    Review.countDocuments(applyScopeMatch({ isHidden: true }, scope)),
    Review.aggregate([
      { $match: reviewMatch },
      {
        $group: {
          _id: null,
          totalVisibleReviews: { $sum: 1 },
          averageRating: { $avg: '$rating' },
        },
      },
    ]),
  ]);

  const summary = summaryAgg[0] || { totalVisibleReviews: 0, averageRating: 0 };

  return {
    scope: { isGlobal: scope.isGlobal, collegeId: scope.collegeIdStr },
    window: { startDate: window.startDate, endDate: window.endDate, timeZone: window.timeZone },
    summary: {
      totalVisibleReviews: summary.totalVisibleReviews || 0,
      hiddenByModerators: hiddenCount,
      averageRating: summary.averageRating ? Math.round(summary.averageRating * 100) / 100 : 0,
    },
    charts: {
      reviewsOverTime: trendSeries,
      ratingDistribution,
    },
  };
}
