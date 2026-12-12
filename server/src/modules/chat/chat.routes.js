import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { rentalWriteLimiter } from '../../middleware/authRateLimiter.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as chatController from './chat.controller.js';
import {
  conversationIdParamSchema,
  ensureConversationSchema,
  sendMessageSchema,
} from './chat.validation.js';

const router = Router();

router.use(authenticate, requireVerifiedStudent);

router.post(
  '/',
  rentalWriteLimiter,
  validateBody(ensureConversationSchema),
  asyncHandler(chatController.ensureConversation)
);

router.get('/', asyncHandler(chatController.listConversations));

router.get(
  '/:id',
  validateParams(conversationIdParamSchema),
  asyncHandler(chatController.getConversation)
);

router.get(
  '/:id/messages',
  validateParams(conversationIdParamSchema),
  asyncHandler(chatController.listMessages)
);

router.post(
  '/:id/messages',
  rentalWriteLimiter,
  validateParams(conversationIdParamSchema),
  validateBody(sendMessageSchema),
  asyncHandler(chatController.postMessage)
);

router.patch(
  '/:id/read',
  validateParams(conversationIdParamSchema),
  asyncHandler(chatController.markRead)
);

router.post(
  '/:id/archive',
  validateParams(conversationIdParamSchema),
  asyncHandler(chatController.archiveConversation)
);

export default router;
