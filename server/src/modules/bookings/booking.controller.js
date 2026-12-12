import { sendSuccess } from '../../utils/ApiResponse.js';
import * as bookingService from './booking.service.js';
import { listBookingsQuerySchema } from './booking.validation.js';

export async function createBooking(req, res) {
  const idempotencyKey = req.get('Idempotency-Key') || req.get('idempotency-key') || '';
  const { booking, idempotentReplay } = await bookingService.createBooking(req.user, {
    ...req.validatedBody,
    idempotencyKey,
  });

  return sendSuccess(res, {
    statusCode: idempotentReplay ? 200 : 201,
    message: idempotentReplay
      ? 'Existing booking returned for idempotent request.'
      : 'Booking request created successfully.',
    data: { booking, idempotentReplay },
  });
}

export async function listMyBookings(req, res) {
  const query = listBookingsQuerySchema.parse(req.query);
  const { bookings, meta } = await bookingService.listMyBookings(req.user, query);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Your rental bookings retrieved successfully.',
    data: { bookings },
    meta,
  });
}

export async function listReceivedBookings(req, res) {
  const query = listBookingsQuerySchema.parse(req.query);
  const { bookings, meta } = await bookingService.listReceivedBookings(req.user, query);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Incoming booking requests retrieved successfully.',
    data: { bookings },
    meta,
  });
}

export async function getBooking(req, res) {
  const booking = await bookingService.getBookingDetails(req.user, req.validatedParams.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Booking details retrieved successfully.',
    data: { booking },
  });
}

export async function acceptBooking(req, res) {
  const booking = await bookingService.acceptBooking(req.user, req.validatedParams.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Booking request accepted.',
    data: { booking },
  });
}

export async function rejectBooking(req, res) {
  const booking = await bookingService.rejectBooking(
    req.user,
    req.validatedParams.id,
    req.validatedBody
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Booking request rejected and dates released.',
    data: { booking },
  });
}

export async function cancelBooking(req, res) {
  const booking = await bookingService.cancelBooking(
    req.user,
    req.validatedParams.id,
    req.validatedBody
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Booking cancelled and dates released.',
    data: { booking },
  });
}
