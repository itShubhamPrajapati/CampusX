import { sendSuccess } from '../../utils/ApiResponse.js';
import * as availabilityService from '../bookings/availability.service.js';
import { availabilityQuerySchema } from '../bookings/booking.validation.js';
import * as rentalService from './rental.service.js';
import { listRentalsQuerySchema, myListingsQuerySchema } from './rental.validation.js';

export async function createRental(req, res) {
  const item = await rentalService.createDraftRental(req.user, req.validatedBody);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Rental draft created successfully.',
    data: { item },
  });
}

export async function listRentals(req, res) {
  const query = listRentalsQuerySchema.parse(req.query);
  const { items, meta } = await rentalService.listCollegeRentals(req.user, query);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Rental listings retrieved successfully.',
    data: { items },
    meta,
  });
}

export async function listMyRentals(req, res) {
  const query = myListingsQuerySchema.parse(req.query);
  const { items, meta } = await rentalService.listMyRentals(req.user, query);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Your rental listings retrieved successfully.',
    data: { items },
    meta,
  });
}

export async function getRental(req, res) {
  const result = await rentalService.getRentalDetails(req.user, req.validatedParams.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Rental listing details retrieved successfully.',
    data: result,
  });
}

export async function updateRental(req, res) {
  const item = await rentalService.updateRentalListing(
    req.user,
    req.validatedParams.id,
    req.validatedBody
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Rental listing updated successfully.',
    data: { item },
  });
}

export async function uploadRentalImages(req, res) {
  const item = await rentalService.addRentalImages(
    req.user,
    req.validatedParams.id,
    req.files
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Product images uploaded successfully.',
    data: { item },
  });
}

export async function removeRentalImage(req, res) {
  const result = await rentalService.deleteRentalImage(
    req.user,
    req.validatedParams.id,
    req.validatedParams.imageId
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: result.autoPaused
      ? 'Image removed. Listing was automatically paused because it has no remaining photos.'
      : 'Image removed successfully.',
    data: result,
  });
}

export async function publishRental(req, res) {
  const item = await rentalService.publishRentalListing(req.user, req.validatedParams.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Rental listing published to your college marketplace.',
    data: { item },
  });
}

export async function changeRentalStatus(req, res) {
  const item = await rentalService.updateRentalStatus(
    req.user,
    req.validatedParams.id,
    req.validatedBody.status
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: `Rental listing is now ${item.status}.`,
    data: { item },
  });
}

export async function archiveRental(req, res) {
  const item = await rentalService.archiveRentalListing(req.user, req.validatedParams.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Rental listing archived successfully.',
    data: { item },
  });
}

export async function getAvailability(req, res) {
  const query = availabilityQuerySchema.parse(req.query);
  const availability = await availabilityService.getItemAvailabilityCalendar(
    req.user,
    req.validatedParams.id,
    query
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Availability calendar retrieved',
    data: availability,
  });
}

export async function checkAvailability(req, res) {
  const result = await availabilityService.checkItemAvailability(
    req.user,
    req.validatedParams.id,
    req.validatedBody
  );

  return sendSuccess(res, {
    statusCode: 200,
    message: result.available ? 'Selected dates are available' : 'Selected dates are unavailable',
    data: result,
  });
}
