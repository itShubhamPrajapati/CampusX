import { sendSuccess } from '../../utils/ApiResponse.js';
import * as serviceService from './service.service.js';
import {
  listMyServicesQuerySchema,
  listServicesQuerySchema,
} from './service.validation.js';

export async function createService(req, res) {
  const service = await serviceService.createServiceListing(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Service draft created successfully.',
    data: { service },
  });
}

export async function listServices(req, res) {
  const query = listServicesQuerySchema.parse(req.query);
  const result = await serviceService.listMarketplaceServices(req.user, query);
  return sendSuccess(res, {
    message: 'Campus services fetched successfully.',
    data: { services: result.services },
    meta: result.pagination,
  });
}

export async function listMyServices(req, res) {
  const query = listMyServicesQuerySchema.parse(req.query);
  const result = await serviceService.listMyServices(req.user, query);
  return sendSuccess(res, {
    message: 'Your service listings fetched successfully.',
    data: { services: result.services },
    meta: result.pagination,
  });
}

export async function getService(req, res) {
  const result = await serviceService.getServiceById(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Service details fetched successfully.',
    data: result,
  });
}

export async function updateService(req, res) {
  const service = await serviceService.updateServiceListing(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    message: 'Service listing updated successfully.',
    data: { service },
  });
}

export async function uploadServiceImages(req, res) {
  const service = await serviceService.uploadServiceImages(req.user, req.params.id, req.files);
  return sendSuccess(res, {
    message: 'Service images uploaded successfully.',
    data: { service },
  });
}

export async function removeServiceImage(req, res) {
  const service = await serviceService.removeServiceImage(
    req.user,
    req.params.id,
    req.params.imageId
  );
  return sendSuccess(res, {
    message: 'Service image removed successfully.',
    data: { service },
  });
}

export async function publishService(req, res) {
  const service = await serviceService.publishServiceListing(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Service listing published and is now visible on campus!',
    data: { service },
  });
}

export async function changeServiceStatus(req, res) {
  const service = await serviceService.changeServiceStatus(
    req.user,
    req.params.id,
    req.body.status
  );
  return sendSuccess(res, {
    message: `Service status updated to ${service.status}.`,
    data: { service },
  });
}

export async function archiveService(req, res) {
  const service = await serviceService.archiveServiceListing(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Service listing archived. Historical orders remain preserved.',
    data: { service },
  });
}
