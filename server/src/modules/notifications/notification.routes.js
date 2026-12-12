import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as notificationController from './notification.controller.js';
import { notificationIdParamSchema } from './notification.validation.js';

const router = Router();

router.use(authenticate);

router.get('/', asyncHandler(notificationController.listMyNotifications));

router.get('/unread-count', asyncHandler(notificationController.getUnreadCount));

router.patch('/read-all', asyncHandler(notificationController.markAllRead));

router.patch(
  '/:id/read',
  validateParams(notificationIdParamSchema),
  asyncHandler(notificationController.markRead)
);

router.delete(
  '/:id',
  validateParams(notificationIdParamSchema),
  asyncHandler(notificationController.deleteNotification)
);

export default router;
