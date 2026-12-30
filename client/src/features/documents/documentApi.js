import { api } from '../../services/api.js';

function parseFilenameFromHeader(disposition, fallbackFilename) {
  if (!disposition || typeof disposition !== 'string') {
    return fallbackFilename;
  }
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match && utf8Match[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim()).replace(/[\\/:*?"<>|]/g, '-');
    } catch {
      return fallbackFilename;
    }
  }
  const asciiMatch = disposition.match(/filename="?([^";]+)"?/i);
  if (asciiMatch && asciiMatch[1]) {
    return asciiMatch[1].trim().replace(/[\\/:*?"<>|]/g, '-');
  }
  return fallbackFilename;
}

function mapDownloadError(err) {
  const status = err?.status;
  if (status === 401) return new Error('Please sign in again to download this document.');
  if (status === 403) return new Error('You do not have permission to download this document.');
  if (status === 404) return new Error('Requested record could not be found.');
  if (status === 429) return new Error('Too many download requests. Please wait a moment and try again.');
  if (status === 400) return new Error(err?.message || 'Invalid download request parameters.');
  return new Error(err?.message || 'Unable to download document right now.');
}

export async function downloadProtectedFile({ url, params = {}, fallbackFilename = 'campusx-document.pdf' }) {
  try {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, val]) => val !== undefined && val !== null && String(val).trim() !== '')
    );

    const response = await api.get(url, {
      params: cleanParams,
      responseType: 'blob',
      timeout: 30000,
    });

    const contentDisposition =
      response.headers?.['content-disposition'] ?? response.headers?.['Content-Disposition'];
    const filename = parseFilenameFromHeader(contentDisposition, fallbackFilename);
    const contentType =
      response.headers?.['content-type'] ??
      response.headers?.['Content-Type'] ??
      (fallbackFilename.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'application/pdf');

    const blob = response.data instanceof Blob ? response.data : new Blob([response.data], { type: contentType });
    const objectUrl = URL.createObjectURL(blob);

    try {
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } finally {
      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 1500);
    }

    return { filename };
  } catch (err) {
    throw mapDownloadError(err);
  }
}

export const documentApi = {
  downloadPurchaseOrderPdf(orderId, orderNumber) {
    return downloadProtectedFile({
      url: `/documents/purchase-orders/${orderId}/pdf`,
      fallbackFilename: `campusx-order-${orderNumber || orderId}.pdf`,
    });
  },
  downloadBookingPdf(bookingId, bookingNumber) {
    return downloadProtectedFile({
      url: `/documents/bookings/${bookingId}/pdf`,
      fallbackFilename: `campusx-booking-${bookingNumber || bookingId}.pdf`,
    });
  },
  downloadServiceOrderPdf(orderId, orderNumber) {
    return downloadProtectedFile({
      url: `/documents/service-orders/${orderId}/pdf`,
      fallbackFilename: `campusx-service-order-${orderNumber || orderId}.pdf`,
    });
  },
  downloadPrivacyRequestPdf(requestId, requestNumber) {
    return downloadProtectedFile({
      url: `/documents/privacy-requests/${requestId}/pdf`,
      fallbackFilename: `campusx-privacy-request-${requestNumber || requestId}.pdf`,
    });
  },
  downloadSellerSalesPdf(params = {}) {
    return downloadProtectedFile({
      url: '/documents/seller/sales-summary/pdf',
      params,
      fallbackFilename: 'campusx-seller-sales-summary.pdf',
    });
  },
  downloadSellerSalesCsv(params = {}) {
    return downloadProtectedFile({
      url: '/documents/seller/sales/csv',
      params,
      fallbackFilename: 'campusx-seller-sales.csv',
    });
  },
  downloadSellerListingsPdf() {
    return downloadProtectedFile({
      url: '/documents/seller/my-listings/pdf',
      fallbackFilename: 'campusx-my-listings.pdf',
    });
  },
  downloadAdminReportPdf(reportType, params = {}) {
    return downloadProtectedFile({
      url: `/documents/admin/reports/${reportType}/pdf`,
      params,
      fallbackFilename: `campusx-admin-${reportType}.pdf`,
    });
  },
  downloadAdminReportCsv(reportType, params = {}) {
    return downloadProtectedFile({
      url: `/documents/admin/reports/${reportType}/csv`,
      params,
      fallbackFilename: `campusx-admin-${reportType}.csv`,
    });
  },
};
