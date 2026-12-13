import { sendSuccess } from '../../utils/ApiResponse.js';
import * as handoverService from './handover.service.js';

export async function generatePickupToken(req, res) {
  const result = await handoverService.generatePickupToken({
    ownerUser: req.user,
    bookingId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Pickup QR handover code generated. Present this code to the renter during in-person pickup.',
    data: result,
  });
}

export async function consumePickupToken(req, res) {
  const result = await handoverService.consumePickupToken({
    renterUser: req.user,
    code: req.body.code,
    bookingId: req.body.bookingId,
  });

  return sendSuccess(res, {
    message: 'Pickup confirmed! Rental is now ACTIVE.',
    data: result,
  });
}

export async function generateReturnToken(req, res) {
  const result = await handoverService.generateReturnToken({
    renterUser: req.user,
    bookingId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Return QR handover code generated. Present this code to the owner when returning the item.',
    data: result,
  });
}

export async function consumeReturnToken(req, res) {
  const result = await handoverService.consumeReturnToken({
    ownerUser: req.user,
    code: req.body.code,
    bookingId: req.body.bookingId,
  });

  return sendSuccess(res, {
    message: 'Return confirmed! Booking is COMPLETED and the refundable deposit has been released.',
    data: result,
  });
}

export async function getHandoverStatus(req, res) {
  const result = await handoverService.getBookingHandoverStatus({
    user: req.user,
    bookingId: req.params.id,
  });

  return sendSuccess(res, {
    message: 'Handover status fetched successfully.',
    data: result,
  });
}
