import mongoose from 'mongoose';
import { AuditLog } from '../../models/AuditLog.js';
import { Booking } from '../../models/Booking.js';
import { DataPrincipalRequest } from '../../models/DataPrincipalRequest.js';
import { DepositHold } from '../../models/DepositHold.js';
import { Payment } from '../../models/Payment.js';
import { PurchaseOrder } from '../../models/PurchaseOrder.js';
import { Refund } from '../../models/Refund.js';
import { RentalItem } from '../../models/RentalItem.js';
import { ServiceOrder } from '../../models/ServiceOrder.js';
import {
  buildCampusXPdf,
  formatPdfIST,
  formatPdfPaise,
  TEST_MODE_WATERMARK,
} from '../../services/pdf/pdfBuilder.js';
import { ApiError } from '../../utils/ApiError.js';
import { resolveAdminCollegeScope } from '../admin/adminScope.js';

function assertValidObjectId(id, label = 'document ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}.`, 'INVALID_ID');
  }
}

function parseDateWindow(query = {}) {
  const filter = {};
  if (query.from) {
    const start = new Date(`${query.from}T00:00:00.000+05:30`);
    if (!Number.isNaN(start.getTime())) filter.$gte = start;
  }
  if (query.to) {
    const end = new Date(`${query.to}T23:59:59.999+05:30`);
    if (!Number.isNaN(end.getTime())) filter.$lte = end;
  }
  return Object.keys(filter).length > 0 ? filter : null;
}

function assertCollegeMatchForAdmin(user, targetCollegeId) {
  const scope = resolveAdminCollegeScope(user);
  if (scope.isGlobal) return;
  if (String(targetCollegeId || '') !== String(scope.collegeId || '')) {
    throw new ApiError(
      403,
      'You cannot download records outside your assigned college scope.',
      'COLLEGE_ACCESS_DENIED'
    );
  }
}

function isAdminUser(user) {
  return user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
}

export async function generatePurchaseOrderPdf(user, orderId) {
  assertValidObjectId(orderId, 'purchase order ID');

  const order = await PurchaseOrder.findById(orderId)
    .populate('buyerId', 'fullName')
    .populate('sellerId', 'fullName')
    .populate('collegeId', 'name storeName');

  if (!order) {
    throw new ApiError(404, 'Purchase order not found.', 'ORDER_NOT_FOUND');
  }

  const isBuyer = String(order.buyerId?._id || order.buyerId) === String(user.id);
  const isStudentSeller =
    order.sellerType === 'STUDENT' &&
    String(order.sellerId?._id || order.sellerId) === String(user.id);

  if (!isBuyer && !isStudentSeller) {
    if (isAdminUser(user)) {
      assertCollegeMatchForAdmin(user, order.collegeId?._id || order.collegeId);
    } else {
      throw new ApiError(403, 'You do not have access to this purchase order summary.', 'FORBIDDEN');
    }
  }

  const sellerDisplay =
    order.sellerType === 'COLLEGE'
      ? order.storeNameSnapshot || order.collegeId?.storeName || 'OFFICIAL COLLEGE STORE'
      : order.sellerId?.fullName || 'Verified Student Seller';

  // Strictly use immutable PurchaseOrder.items snapshots (never read current listing prices!)
  const itemRows = (order.items || []).map((line) => [
    line.title,
    line.sellerType === 'COLLEGE' ? 'OFFICIAL COLLEGE STORE' : 'STUDENT',
    String(line.quantity),
    formatPdfPaise(line.unitPricePaise),
    formatPdfPaise(line.lineTotalPaise),
  ]);

  const pdfBuffer = buildCampusXPdf({
    title: 'Purchase Order Summary',
    subtitle: 'CampusX Hybrid Marketplace — Order Confirmation (Test Mode)',
    referenceId: order.orderNumber,
    watermark: TEST_MODE_WATERMARK,
    metaRows: [
      { label: 'Order Number', value: order.orderNumber },
      { label: 'Order Date (IST)', value: formatPdfIST(order.createdAt) },
      { label: 'Buyer', value: order.buyerId?.fullName || 'Verified Student' },
      { label: 'Seller', value: sellerDisplay },
      { label: 'Seller Type', value: order.sellerType === 'COLLEGE' ? 'OFFICIAL COLLEGE STORE' : 'STUDENT' },
      { label: 'Fulfilment Method', value: String(order.fulfillmentMethod || 'CAMPUS_PICKUP').replace(/_/g, ' ') },
      { label: 'Payment Status', value: order.paymentStatus },
      { label: 'Order Status', value: order.orderStatus },
      { label: 'Subtotal', value: formatPdfPaise(order.subtotalPaise) },
      { label: 'Total Payable (Test Mode)', value: formatPdfPaise(order.totalPaise) },
      ...(order.refundedAmountPaise > 0
        ? [{ label: 'Refunded Amount', value: formatPdfPaise(order.refundedAmountPaise) }]
        : []),
    ],
    tables: [
      {
        heading: 'Order Items (Immutable Price Snapshot)',
        columns: [
          { label: 'Product', width: 3.2 },
          { label: 'Seller Type', width: 1.8 },
          { label: 'Qty', width: 0.7 },
          { label: 'Unit Price', width: 1.3 },
          { label: 'Line Total', width: 1.3 },
        ],
        rows: itemRows,
      },
    ],
    sections: [
      ...(order.pickupDetails?.location || order.pickupDetails?.instructions || order.pickupDetails?.note
        ? [
            {
              heading: 'Pickup Instructions',
              paragraphs: [
                order.pickupDetails?.location ? `Pickup Point: ${order.pickupDetails.location}` : '',
                order.pickupDetails?.instructions ? `Instructions: ${order.pickupDetails.instructions}` : '',
                order.pickupDetails?.note ? `Note: ${order.pickupDetails.note}` : '',
              ],
            },
          ]
        : []),
      {
        heading: 'Academic Demonstration Notice',
        paragraphs: [
          'This document is generated strictly from immutable order snapshot records for CampusX academic demonstration. No real money, tax invoice, or bank settlement is represented.',
        ],
      },
    ],
  });

  return {
    filename: `campusx-order-${order.orderNumber}.pdf`,
    buffer: pdfBuffer,
  };
}

export async function generateBookingPdf(user, bookingId) {
  assertValidObjectId(bookingId, 'booking ID');

  const booking = await Booking.findById(bookingId)
    .populate('itemId', 'title pickupLocation pickupInstructions')
    .populate('ownerId', 'fullName')
    .populate('renterId', 'fullName')
    .populate('collegeId', 'name storeName');

  if (!booking) {
    throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }

  const isRenter = String(booking.renterId?._id || booking.renterId) === String(user.id);
  const isOwner =
    booking.sellerType !== 'COLLEGE' &&
    String(booking.ownerId?._id || booking.ownerId) === String(user.id);

  if (!isRenter && !isOwner) {
    if (isAdminUser(user)) {
      assertCollegeMatchForAdmin(user, booking.collegeId?._id || booking.collegeId);
    } else {
      throw new ApiError(403, 'You do not have access to this booking summary.', 'FORBIDDEN');
    }
  }

  const deposit = await DepositHold.findOne({ bookingId: booking._id })
    .select('status heldAmountPaise refundedAmountPaise forfeitedAmountPaise')
    .lean();

  const ownerDisplay =
    booking.sellerType === 'COLLEGE'
      ? booking.collegeId?.storeName || 'Official College Store'
      : booking.ownerId?.fullName || 'Verified Student Owner';

  const snap = booking.priceSnapshot || {};
  const pickupLocation = booking.itemId?.pickupLocation || 'On-Campus Pickup Point';

  // SECURITY: Never include raw QR tokens, handover codes, or secrets in PDFs!
  const pdfBuffer = buildCampusXPdf({
    title: 'Rental Booking Summary',
    subtitle: 'CampusX Peer & Store Rental Record (Test Mode)',
    referenceId: booking.bookingNumber,
    watermark: TEST_MODE_WATERMARK,
    metaRows: [
      { label: 'Booking Number', value: booking.bookingNumber },
      { label: 'Booking Status', value: booking.status },
      { label: 'Product Title', value: booking.itemId?.title || 'Rental Item' },
      { label: 'Product Owner', value: ownerDisplay },
      { label: 'Renter', value: booking.renterId?.fullName || 'Verified Student' },
      { label: 'Rental Dates', value: `${booking.startDate} to ${booking.endDate} (${booking.timeZone || 'Asia/Kolkata'})` },
      { label: 'Rental Duration', value: `${booking.rentalDays} day(s)` },
      { label: 'Daily Rate', value: `${formatPdfPaise(snap.perDayPaise)}/day` },
      { label: 'Rental Total', value: formatPdfPaise(snap.rentalTotalPaise) },
      { label: 'Refundable Deposit', value: formatPdfPaise(snap.depositPaise) },
      { label: 'Estimated Total Payable', value: formatPdfPaise(snap.estimatedTotalPaise) },
      { label: 'Deposit Ledger Status', value: deposit?.status || 'NOT_HELD' },
      { label: 'Pickup & Return Point', value: pickupLocation },
    ],
    sections: [
      ...(booking.itemId?.pickupInstructions
        ? [{ heading: 'Booking & Pickup Instructions', paragraphs: [booking.itemId.pickupInstructions] }]
        : []),
      {
        heading: 'Handover & Security Notice',
        paragraphs: [
          'Pickup and return verification requires live one-time QR codes or short manual codes shown exclusively inside the authenticated CampusX Handover screen. For security, no QR tokens or handover secrets are printed in this PDF.',
          'Return date is exclusive [startDate, endDate). Security deposits shown here are virtual simulated ledger holds for academic demonstration only.',
        ],
      },
    ],
  });

  return {
    filename: `campusx-booking-${booking.bookingNumber}.pdf`,
    buffer: pdfBuffer,
  };
}

export async function generateServiceOrderPdf(user, orderId) {
  assertValidObjectId(orderId, 'service order ID');

  const order = await ServiceOrder.findById(orderId)
    .populate('buyerId', 'fullName')
    .populate('providerId', 'fullName')
    .populate('collegeId', 'name');

  if (!order) {
    throw new ApiError(404, 'Service order not found.', 'SERVICE_ORDER_NOT_FOUND');
  }

  const isBuyer = String(order.buyerId?._id || order.buyerId) === String(user.id);
  const isProvider = String(order.providerId?._id || order.providerId) === String(user.id);

  if (!isBuyer && !isProvider) {
    if (isAdminUser(user)) {
      assertCollegeMatchForAdmin(user, order.collegeId?._id || order.collegeId);
    } else {
      throw new ApiError(403, 'You do not have access to this service order summary.', 'FORBIDDEN');
    }
  }

  const priceSnap = order.priceSnapshot || {};
  const deliverablesCount = Array.isArray(order.deliveryHistory) ? order.deliveryHistory.length : 0;
  // SECURITY: Never include private deliverable URLs, storage keys, or confidential chat messages!
  const deliverableSummary =
    deliverablesCount > 0
      ? `${deliverablesCount} deliverable submission(s) recorded securely inside CampusX (private download links omitted from PDF).`
      : 'No deliverables submitted yet.';

  const pdfBuffer = buildCampusXPdf({
    title: 'Service Order Summary',
    subtitle: 'CampusX Skills — Student Micro-Service Record (Test Mode)',
    referenceId: order.orderNumber,
    watermark: TEST_MODE_WATERMARK,
    metaRows: [
      { label: 'Service Order Number', value: order.orderNumber },
      { label: 'Order Status', value: order.status },
      { label: 'Service Name', value: order.serviceTitleSnapshot || 'Student Service' },
      { label: 'Provider', value: order.providerId?.fullName || 'Verified Provider' },
      { label: 'Buyer', value: order.buyerId?.fullName || 'Verified Buyer' },
      { label: 'Agreed Price (Test Mode)', value: formatPdfPaise(priceSnap.totalPaise ?? priceSnap.servicePricePaise) },
      {
        label: 'Delivery Due Date',
        value: order.expectedDeliveryAt
          ? formatPdfIST(order.expectedDeliveryAt)
          : `${order.deliveryDaysSnapshot || 1} day(s) after start`,
      },
      {
        label: 'Revision Allowance',
        value: `${order.revisionCount ?? 0} used / ${order.revisionsAllowedSnapshot ?? 0} allowed`,
      },
    ],
    sections: [
      {
        heading: 'Scope of Work',
        paragraphs: [order.requirements?.description || 'Agreed scope recorded on CampusX service order.'],
      },
      {
        heading: 'Deliverable Summary',
        paragraphs: [deliverableSummary],
      },
      {
        heading: 'Confidentiality & Demonstration Notice',
        paragraphs: [
          'Private deliverable URLs and chat messages are excluded from downloadable summaries. All amounts reflect simulated academic Test Mode records only.',
        ],
      },
    ],
  });

  return {
    filename: `campusx-service-order-${order.orderNumber}.pdf`,
    buffer: pdfBuffer,
  };
}

export async function generatePrivacyRequestPdf(user, requestId) {
  assertValidObjectId(requestId, 'privacy request ID');

  const request = await DataPrincipalRequest.findById(requestId);
  if (!request) {
    throw new ApiError(404, 'Privacy request not found.', 'REQUEST_NOT_FOUND');
  }

  // Strictly owner-only!
  if (String(request.userId) !== String(user.id)) {
    throw new ApiError(403, 'You can only download confirmations for your own privacy requests.', 'FORBIDDEN');
  }

  const pdfBuffer = buildCampusXPdf({
    title: 'Privacy Request Confirmation',
    subtitle: 'DPDP Act 2023 & Rules 2025 — Request Receipt (Not Full Data Export)',
    referenceId: request.requestNumber,
    metaRows: [
      { label: 'Request Number', value: request.requestNumber },
      { label: 'Request Type', value: request.requestType },
      { label: 'Current Status', value: request.status },
      { label: 'Submitted At (IST)', value: formatPdfIST(request.createdAt) },
      { label: 'Statutory Response Due (IST)', value: formatPdfIST(request.dueAt) },
      { label: 'Legal Hold Blocked', value: request.legalHoldBlocked ? 'Yes' : 'No' },
    ],
    sections: [
      ...(request.responseSummary
        ? [{ heading: 'Recorded Officer Summary', paragraphs: [request.responseSummary] }]
        : []),
      {
        heading: 'Important Note',
        paragraphs: [
          'This confirmation PDF summarizes your request metadata only. It does NOT replace the complete structured JSON personal data export available via "Export My Data" inside Privacy Center.',
        ],
      },
    ],
  });

  return {
    filename: `campusx-privacy-request-${request.requestNumber}.pdf`,
    buffer: pdfBuffer,
  };
}

async function fetchSellerSalesData(user, query = {}) {
  const filter = { sellerId: user.id, sellerType: 'STUDENT' };
  const dateWindow = parseDateWindow(query);
  if (dateWindow) filter.createdAt = dateWindow;

  const orders = await PurchaseOrder.find(filter)
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();

  const orderIds = orders.map((o) => o._id);
  const refunds = orderIds.length
    ? await Refund.find({ purchaseOrderId: { $in: orderIds }, status: 'PROCESSED' }).lean()
    : [];
  const refundByOrder = new Map();
  for (const ref of refunds) {
    const k = String(ref.purchaseOrderId);
    refundByOrder.set(k, (refundByOrder.get(k) || 0) + ref.amountPaise);
  }

  let grossSalesPaise = 0;
  let totalRefundsPaise = 0;
  const rows = orders.map((ord) => {
    const isGross = ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED', 'REFUND_PENDING', 'REFUNDED', 'DISPUTED'].includes(ord.orderStatus);
    const gross = isGross ? ord.totalPaise : 0;
    const refunded = refundByOrder.get(String(ord._id)) ?? (ord.refundedAmountPaise || 0);
    grossSalesPaise += gross;
    totalRefundsPaise += refunded;
    const itemList = Array.isArray(ord.items) ? ord.items : [];
    const totalQty = itemList.reduce((acc, line) => acc + (line.quantity || 1), 0) || 1;
    const summaryTitle =
      itemList.length > 1
        ? `${itemList[0].title} (+${itemList.length - 1} more)`
        : itemList[0]?.title || 'Item';
    return {
      orderNumber: ord.orderNumber,
      date: formatPdfIST(ord.createdAt),
      title: summaryTitle,
      qty: totalQty,
      status: ord.orderStatus,
      grossPaise: gross,
      refundedPaise: refunded,
      netPaise: Math.max(0, gross - refunded),
    };
  });

  return {
    rows,
    grossSalesPaise,
    totalRefundsPaise,
    netRecordedPaise: Math.max(0, grossSalesPaise - totalRefundsPaise),
  };
}

export async function generateSellerSalesPdf(user, query = {}) {
  const data = await fetchSellerSalesData(user, query);
  const pdfBuffer = buildCampusXPdf({
    title: 'Student Seller Sales Summary',
    subtitle: 'Gross Sales vs Refunds (Test Mode — Not Settled Bank Payouts)',
    watermark: TEST_MODE_WATERMARK,
    metaRows: [
      { label: 'Seller', value: user.fullName || 'Verified Student' },
      { label: 'Date Filter', value: query.from || query.to ? `${query.from || 'Start'} to ${query.to || 'Today'}` : 'All recorded dates' },
      { label: 'Recorded Orders', value: String(data.rows.length) },
      { label: 'Gross Sales (Test Mode)', value: formatPdfPaise(data.grossSalesPaise) },
      { label: 'Recorded Refunds', value: formatPdfPaise(data.totalRefundsPaise) },
      { label: 'Net Recorded After Refunds', value: formatPdfPaise(data.netRecordedPaise) },
    ],
    tables: [
      {
        heading: 'Order Breakdown',
        columns: [
          { label: 'Order #', width: 1.8 },
          { label: 'Listing', width: 2.4 },
          { label: 'Qty', width: 0.6 },
          { label: 'Gross', width: 1.1 },
          { label: 'Refund', width: 1.1 },
          { label: 'Net', width: 1.1 },
          { label: 'Status', width: 1.4 },
        ],
        rows: data.rows.map((r) => [
          r.orderNumber,
          r.title,
          String(r.qty),
          formatPdfPaise(r.grossPaise),
          formatPdfPaise(r.refundedPaise),
          formatPdfPaise(r.netPaise),
          r.status,
        ]),
      },
    ],
    sections: [
      {
        heading: 'Important Financial Distinction',
        paragraphs: [
          'Gross sales and net-after-refund totals reflect simulated/Test Mode CampusX records only. They do NOT represent bank payouts, settled earnings, or tax invoices.',
        ],
      },
    ],
  });

  return { filename: 'campusx-seller-sales-summary.pdf', buffer: pdfBuffer };
}

export async function generateSellerSalesCsv(user, query = {}) {
  const data = await fetchSellerSalesData(user, query);
  return {
    filename: 'campusx-seller-sales.csv',
    headers: ['Order Number', 'Date (IST)', 'Listing Title', 'Qty', 'Status', 'Gross (INR)', 'Refunded (INR)', 'Net Recorded (INR)'],
    rows: data.rows.map((r) => [
      r.orderNumber,
      r.date,
      r.title,
      r.qty,
      r.status,
      (r.grossPaise / 100).toFixed(2),
      (r.refundedPaise / 100).toFixed(2),
      (r.netPaise / 100).toFixed(2),
    ]),
  };
}

export async function generateSellerListingsPdf(user) {
  const listings = await RentalItem.find({ ownerId: user.id, sellerType: 'STUDENT' })
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();

  const pdfBuffer = buildCampusXPdf({
    title: 'My Listings Summary',
    subtitle: 'Personal CampusX Student Inventory Report',
    metaRows: [
      { label: 'Owner', value: user.fullName || 'Verified Student' },
      { label: 'Total Listings', value: String(listings.length) },
    ],
    tables: [
      {
        heading: 'Your Sale, Rent & Hybrid Listings',
        columns: [
          { label: 'Title', width: 2.8 },
          { label: 'Type', width: 1.3 },
          { label: 'Sold Qty', width: 0.9 },
          { label: 'Avail Qty', width: 0.9 },
          { label: 'Status', width: 1.2 },
          { label: 'Moderation', width: 1.4 },
        ],
        rows: listings.map((item) => [
          item.title,
          item.listingType || 'RENT',
          String(item.soldQuantity ?? 0),
          String(item.availableQuantity ?? 0),
          item.status,
          item.moderationStatus || 'APPROVED',
        ]),
      },
    ],
  });

  return { filename: 'campusx-my-listings.pdf', buffer: pdfBuffer };
}

export const ADMIN_REPORT_TYPES = [
  'marketplace-summary',
  'purchase-orders',
  'rental-transactions',
  'college-store-inventory',
  'moderation-activity',
  'financial-summary',
];

async function buildAdminReportData(user, reportType, query = {}) {
  if (!ADMIN_REPORT_TYPES.includes(reportType)) {
    throw new ApiError(400, 'Unsupported report type.', 'INVALID_REPORT_TYPE');
  }

  const scope = resolveAdminCollegeScope(user, query.collegeId || null);
  const baseScope = scope.isGlobal ? {} : { collegeId: scope.collegeId };
  const dateWindow = parseDateWindow(query);
  const datedFilter = dateWindow ? { ...baseScope, createdAt: dateWindow } : { ...baseScope };
  const scopeLabel = scope.isGlobal ? 'Global (SUPER_ADMIN)' : `College ID ${String(scope.collegeId)}`;

  if (reportType === 'marketplace-summary') {
    const [activeListings, pendingListings, orders, bookings, serviceOrders] = await Promise.all([
      RentalItem.countDocuments({ ...baseScope, status: 'ACTIVE', moderationStatus: 'APPROVED' }),
      RentalItem.countDocuments({ ...baseScope, moderationStatus: 'PENDING_APPROVAL' }),
      PurchaseOrder.countDocuments(datedFilter),
      Booking.countDocuments(datedFilter),
      ServiceOrder.countDocuments(datedFilter),
    ]);
    return {
      title: 'Marketplace Summary Report',
      watermark: '',
      scopeLabel,
      metaRows: [
        { label: 'Scope', value: scopeLabel },
        { label: 'Active Approved Listings', value: String(activeListings) },
        { label: 'Pending Listing Approvals', value: String(pendingListings) },
        { label: 'Purchase Orders (Period)', value: String(orders) },
        { label: 'Rental Bookings (Period)', value: String(bookings) },
        { label: 'Service Orders (Period)', value: String(serviceOrders) },
      ],
      headers: ['Metric', 'Value'],
      rows: [
        ['Active Approved Listings', String(activeListings)],
        ['Pending Listing Approvals', String(pendingListings)],
        ['Purchase Orders', String(orders)],
        ['Rental Bookings', String(bookings)],
        ['Service Orders', String(serviceOrders)],
      ],
      columns: [
        { label: 'Metric', width: 3 },
        { label: 'Recorded Value', width: 1.5 },
      ],
    };
  }

  if (reportType === 'purchase-orders') {
    const orders = await PurchaseOrder.find(datedFilter).sort({ createdAt: -1 }).limit(300).lean();
    return {
      title: 'Purchase Orders Report',
      watermark: TEST_MODE_WATERMARK,
      scopeLabel,
      metaRows: [
        { label: 'Scope', value: scopeLabel },
        { label: 'Orders Included', value: String(orders.length) },
      ],
      headers: ['Order #', 'Seller Type', 'Item', 'Qty', 'Total (INR)', 'Payment', 'Status'],
      rows: orders.map((o) => [
        o.orderNumber,
        o.sellerType,
        o.items?.[0]?.title || 'Item',
        String(o.items?.[0]?.quantity || 1),
        (o.totalPaise / 100).toFixed(2),
        o.paymentStatus,
        o.orderStatus,
      ]),
      columns: [
        { label: 'Order #', width: 1.8 },
        { label: 'Seller', width: 1.0 },
        { label: 'Item', width: 2.3 },
        { label: 'Qty', width: 0.6 },
        { label: 'Total (INR)', width: 1.1 },
        { label: 'Payment', width: 1.2 },
        { label: 'Status', width: 1.2 },
      ],
    };
  }

  if (reportType === 'rental-transactions') {
    const bookings = await Booking.find(datedFilter)
      .populate('itemId', 'title')
      .sort({ createdAt: -1 })
      .limit(300)
      .lean();
    return {
      title: 'Rental Transactions Report',
      watermark: TEST_MODE_WATERMARK,
      scopeLabel,
      metaRows: [
        { label: 'Scope', value: scopeLabel },
        { label: 'Bookings Included', value: String(bookings.length) },
      ],
      headers: ['Booking #', 'Item', 'Start Date', 'End Date', 'Rental (INR)', 'Deposit (INR)', 'Status'],
      rows: bookings.map((b) => [
        b.bookingNumber,
        b.itemId?.title || 'Item',
        b.startDate,
        b.endDate,
        ((b.priceSnapshot?.rentalTotalPaise || 0) / 100).toFixed(2),
        ((b.priceSnapshot?.depositPaise || 0) / 100).toFixed(2),
        b.status,
      ]),
      columns: [
        { label: 'Booking #', width: 1.8 },
        { label: 'Item', width: 2.1 },
        { label: 'Start', width: 1.0 },
        { label: 'End', width: 1.0 },
        { label: 'Rental', width: 1.0 },
        { label: 'Deposit', width: 1.0 },
        { label: 'Status', width: 1.2 },
      ],
    };
  }

  if (reportType === 'college-store-inventory') {
    const items = await RentalItem.find({ ...baseScope, sellerType: 'COLLEGE' })
      .sort({ availableQuantity: 1 })
      .limit(300)
      .lean();
    const lowStockCount = items.filter((i) => i.availableQuantity <= (i.lowStockThreshold ?? 3)).length;
    return {
      title: 'Official College Store Inventory Report',
      watermark: '',
      scopeLabel,
      metaRows: [
        { label: 'Scope', value: scopeLabel },
        { label: 'Store Products', value: String(items.length) },
        { label: 'Low Stock Products', value: String(lowStockCount) },
      ],
      headers: ['Title', 'Type', 'Avail Qty', 'Reserved', 'Sold', 'Status'],
      rows: items.map((i) => [
        i.title,
        i.listingType || 'SALE',
        String(i.availableQuantity ?? 0),
        String(i.reservedQuantity ?? 0),
        String(i.soldQuantity ?? 0),
        i.status,
      ]),
      columns: [
        { label: 'Title', width: 3.0 },
        { label: 'Type', width: 1.3 },
        { label: 'Avail', width: 0.8 },
        { label: 'Rsvd', width: 0.8 },
        { label: 'Sold', width: 0.8 },
        { label: 'Status', width: 1.1 },
      ],
    };
  }

  if (reportType === 'moderation-activity') {
    const logs = await AuditLog.find(datedFilter).sort({ createdAt: -1 }).limit(300).lean();
    return {
      title: 'Moderation Activity Report',
      watermark: '',
      scopeLabel,
      metaRows: [
        { label: 'Scope', value: scopeLabel },
        { label: 'Audit Entries Included', value: String(logs.length) },
      ],
      headers: ['Timestamp (IST)', 'Action', 'Target Type', 'Reason'],
      rows: logs.map((l) => [
        formatPdfIST(l.createdAt),
        l.action || 'ACTION',
        l.targetType || '-',
        l.reason || '-',
      ]),
      columns: [
        { label: 'Timestamp', width: 1.6 },
        { label: 'Action', width: 2.0 },
        { label: 'Target', width: 1.1 },
        { label: 'Reason', width: 2.6 },
      ],
    };
  }

  // financial-summary
  const [payments, refunds] = await Promise.all([
    Payment.find({ ...datedFilter, status: 'SUCCEEDED' }).lean(),
    Refund.find({ ...datedFilter, status: 'PROCESSED' }).lean(),
  ]);
  const totalVolumePaise = payments.reduce((sum, p) => sum + (p.totalPayablePaise || 0), 0);
  const totalRefundPaise = refunds.reduce((sum, r) => sum + (r.amountPaise || 0), 0);
  return {
    title: 'Test Mode Financial Summary',
    watermark: TEST_MODE_WATERMARK,
    scopeLabel,
    metaRows: [
      { label: 'Scope', value: scopeLabel },
      { label: 'Simulated Succeeded Payments', value: String(payments.length) },
      { label: 'Gross Simulated Volume', value: formatPdfPaise(totalVolumePaise) },
      { label: 'Processed Refunds (Test Mode)', value: formatPdfPaise(totalRefundPaise) },
      { label: 'Net Simulated After Refunds', value: formatPdfPaise(Math.max(0, totalVolumePaise - totalRefundPaise)) },
    ],
    headers: ['Provider', 'Environment', 'Target Type', 'Amount (INR)', 'Timestamp (IST)'],
    rows: payments.slice(0, 200).map((p) => [
      p.provider || 'MOCK',
      p.providerEnvironment || 'TEST',
      p.targetType || 'BOOKING',
      ((p.totalPayablePaise || 0) / 100).toFixed(2),
      formatPdfIST(p.createdAt),
    ]),
    columns: [
      { label: 'Provider', width: 1.2 },
      { label: 'Env', width: 0.9 },
      { label: 'Target', width: 1.5 },
      { label: 'Amount (INR)', width: 1.3 },
      { label: 'Timestamp', width: 1.9 },
    ],
  };
}

export async function generateAdminReportPdf(user, reportType, query = {}) {
  const data = await buildAdminReportData(user, reportType, query);
  const pdfBuffer = buildCampusXPdf({
    title: data.title,
    subtitle: `Authorized Scope: ${data.scopeLabel}`,
    watermark: data.watermark,
    metaRows: data.metaRows,
    tables: [{ heading: 'Report Details', columns: data.columns, rows: data.rows }],
    sections: data.watermark
      ? [
          {
            heading: 'Test Mode Disclosure',
            paragraphs: [
              'All financial values reflect simulated or Razorpay Test Mode transactions only. No real bank settlement, payout, or tax invoice is represented.',
            ],
          },
        ]
      : [],
  });
  return { filename: `campusx-admin-${reportType}.pdf`, buffer: pdfBuffer };
}

export async function generateAdminReportCsv(user, reportType, query = {}) {
  const data = await buildAdminReportData(user, reportType, query);
  return {
    filename: `campusx-admin-${reportType}.csv`,
    headers: data.headers,
    rows: data.rows,
  };
}
