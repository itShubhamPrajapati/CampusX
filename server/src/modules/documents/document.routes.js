import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { exportRateLimiter } from '../../middleware/authRateLimiter.js';
import { authorize } from '../../middleware/authorize.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { sendCsvResponse, sendPdfResponse } from '../../services/pdf/pdfBuilder.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as documentService from './document.service.js';

const router = Router();

router.use(authenticate, exportRateLimiter);

router.get(
  '/purchase-orders/:id/pdf',
  asyncHandler(async (req, res) => {
    const doc = await documentService.generatePurchaseOrderPdf(req.user, req.params.id);
    return sendPdfResponse(res, doc.filename, doc.buffer);
  })
);

router.get(
  '/bookings/:id/pdf',
  asyncHandler(async (req, res) => {
    const doc = await documentService.generateBookingPdf(req.user, req.params.id);
    return sendPdfResponse(res, doc.filename, doc.buffer);
  })
);

router.get(
  '/service-orders/:id/pdf',
  asyncHandler(async (req, res) => {
    const doc = await documentService.generateServiceOrderPdf(req.user, req.params.id);
    return sendPdfResponse(res, doc.filename, doc.buffer);
  })
);

router.get(
  '/privacy-requests/:id/pdf',
  asyncHandler(async (req, res) => {
    const doc = await documentService.generatePrivacyRequestPdf(req.user, req.params.id);
    return sendPdfResponse(res, doc.filename, doc.buffer);
  })
);

router.get(
  '/seller/sales-summary/pdf',
  requireVerifiedStudent,
  asyncHandler(async (req, res) => {
    const doc = await documentService.generateSellerSalesPdf(req.user, req.query);
    return sendPdfResponse(res, doc.filename, doc.buffer);
  })
);

router.get(
  '/seller/sales/csv',
  requireVerifiedStudent,
  asyncHandler(async (req, res) => {
    const csv = await documentService.generateSellerSalesCsv(req.user, req.query);
    return sendCsvResponse(res, csv.filename, csv.headers, csv.rows);
  })
);

router.get(
  '/seller/my-listings/pdf',
  requireVerifiedStudent,
  asyncHandler(async (req, res) => {
    const doc = await documentService.generateSellerListingsPdf(req.user);
    return sendPdfResponse(res, doc.filename, doc.buffer);
  })
);

router.get(
  '/admin/reports/:reportType/pdf',
  authorize('ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const doc = await documentService.generateAdminReportPdf(
      req.user,
      req.params.reportType,
      req.query
    );
    return sendPdfResponse(res, doc.filename, doc.buffer);
  })
);

router.get(
  '/admin/reports/:reportType/csv',
  authorize('ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const csv = await documentService.generateAdminReportCsv(
      req.user,
      req.params.reportType,
      req.query
    );
    return sendCsvResponse(res, csv.filename, csv.headers, csv.rows);
  })
);

export default router;
