import { sendSuccess } from '../../utils/ApiResponse.js';
import * as paymentService from './payment.service.js';
import { listPaymentsQuerySchema } from './payment.validation.js';
import * as razorpayService from './razorpay.service.js';

export async function initiateCheckout(req, res) {
  const idempotencyKey = req.get('Idempotency-Key') || req.get('x-idempotency-key') || null;
  const result = await paymentService.initiateBookingCheckout({
    renterUser: req.user,
    bookingId: req.params.id,
    paymentMethod: req.body?.paymentMethod,
    idempotencyKey,
  });

  const isRazorpay = result.payment?.provider === 'RAZORPAY';
  return sendSuccess(res, {
    statusCode: result.idempotent ? 200 : 201,
    message: isRazorpay
      ? result.idempotent
        ? 'Returned existing Razorpay Test Mode order.'
        : 'Razorpay Test Mode order created (simulated test gateway — no real money).'
      : result.idempotent
        ? 'Returned existing mock checkout session.'
        : 'Mock checkout session initiated (CampusX Demo Simulation).',
    data: result,
  });
}

export async function initiateServiceOrderCheckout(req, res) {
  const idempotencyKey = req.get('Idempotency-Key') || req.get('x-idempotency-key') || null;
  const result = await paymentService.initiateServiceOrderCheckout({
    buyerUser: req.user,
    serviceOrderId: req.params.id,
    paymentMethod: req.body?.paymentMethod,
    idempotencyKey,
  });

  const isRazorpay = result.payment?.provider === 'RAZORPAY';
  return sendSuccess(res, {
    statusCode: result.idempotent ? 200 : 201,
    message: isRazorpay
      ? result.idempotent
        ? 'Returned existing Razorpay Test Mode service order.'
        : 'Razorpay Test Mode service order created (simulated test gateway — no real money).'
      : result.idempotent
        ? 'Returned existing mock service checkout session.'
        : 'Service order checkout session initiated (CampusX Demo Simulation).',
    data: result,
  });
}

export async function mockCompletePayment(req, res) {
  const result = await paymentService.mockCompletePayment({
    renterUser: req.user,
    paymentId: req.params.paymentId,
    outcome: req.body.outcome,
    failureReason: req.body.failureReason,
  });

  const isServiceOrder = result.payment?.targetType === 'SERVICE_ORDER';
  return sendSuccess(res, {
    message:
      result.payment.status === 'SUCCEEDED'
        ? isServiceOrder
          ? 'SERVICE ORDER PAYMENT SIMULATED — NO REAL MONEY WAS CHARGED. Order is now IN_PROGRESS.'
          : 'Mock payment succeeded, booking confirmed, and security deposit held in ledger.'
        : 'Mock payment marked as failed. You can retry checkout while your hold is active.',
    data: result,
  });
}

export async function verifyRazorpayCheckout(req, res) {
  const body = req.validatedBody || req.body;
  const result = await razorpayService.verifyRazorpayCheckout({
    actorUser: req.user,
    razorpayOrderId: body.razorpayOrderId,
    razorpayPaymentId: body.razorpayPaymentId,
    razorpaySignature: body.razorpaySignature,
  });

  let message = 'Razorpay test payment verified cleanly.';
  if (result.captured) {
    message =
      result.payment?.targetType === 'SERVICE_ORDER'
        ? 'Razorpay Test Mode payment verified and captured. Service order is now IN_PROGRESS.'
        : 'Razorpay Test Mode payment verified and captured. Booking is confirmed and security deposit held.';
  } else if (result.authorizedOnly) {
    message =
      'Payment is authorized in Razorpay Test Mode and awaiting capture. Your booking is not confirmed yet.';
  } else if (result.failed) {
    message = 'Razorpay test payment failed. Your hold remains open if unexpired so you can retry.';
  }

  return sendSuccess(res, {
    statusCode: result.authorizedOnly ? 202 : 200,
    message,
    data: result,
  });
}

export async function reconcilePaymentStatus(req, res) {
  const result = await razorpayService.reconcileAndGetPaymentStatus({
    user: req.user,
    paymentId: req.params.paymentId,
  });

  return sendSuccess(res, {
    message: 'Payment status checked cleanly.',
    data: result,
  });
}

export async function createPaymentRefund(req, res) {
  const idempotencyKey = req.get('Idempotency-Key') || req.get('x-idempotency-key') || null;
  const body = req.validatedBody || req.body;
  const result = await razorpayService.initiateRazorpayRefund({
    adminUser: req.user,
    paymentId: req.params.paymentId,
    amountPaise: body.amountPaise,
    reasonCategory: body.reasonCategory,
    reasonNote: body.reasonNote,
    idempotencyKey,
  });

  return sendSuccess(res, {
    statusCode: result.idempotent ? 200 : 201,
    message: result.idempotent
      ? 'Returned existing Razorpay Test Mode refund.'
      : 'Razorpay Test Mode refund initiated successfully.',
    data: result,
  });
}

export async function listPaymentRefunds(req, res) {
  const result = await razorpayService.listPaymentRefunds({
    user: req.user,
    paymentId: req.params.paymentId,
  });

  return sendSuccess(res, {
    message: 'Refund records fetched successfully.',
    data: result,
  });
}

export async function handleRazorpayWebhook(req, res) {
  const signature = req.get('X-Razorpay-Signature') || '';
  const eventIdHeader = req.get('x-razorpay-event-id') || '';

  const result = await razorpayService.processRazorpayWebhook({
    rawBody: req.body,
    signature,
    eventIdHeader,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: result.duplicate
      ? 'Duplicate Razorpay webhook event acknowledged.'
      : 'Razorpay webhook event processed.',
    data: result,
  });
}

export async function listMyPayments(req, res) {
  const query = listPaymentsQuerySchema.parse(req.query);
  const result = await paymentService.listMyPayments(req.user, query);
  return sendSuccess(res, {
    message: 'Payment records fetched successfully.',
    data: result.payments,
    meta: result.pagination,
  });
}

export async function getPaymentById(req, res) {
  const payment = await paymentService.getPaymentById(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Payment record fetched successfully.',
    data: { payment },
  });
}
