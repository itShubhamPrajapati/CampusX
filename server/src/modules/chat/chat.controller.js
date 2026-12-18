import { sendSuccess } from '../../utils/ApiResponse.js';
import * as chatService from './chat.service.js';
import {
  listConversationsQuerySchema,
  listMessagesQuerySchema,
} from './chat.validation.js';

export async function ensureConversation(req, res) {
  const result = await chatService.getOrCreateConversation({
    user: req.user,
    contextType: req.body.contextType,
    bookingId: req.body.bookingId,
    serviceOrderId: req.body.serviceOrderId,
    purchaseOrderId: req.body.purchaseOrderId,
  });
  return sendSuccess(res, {
    statusCode: result.created ? 201 : 200,
    message: 'Conversation ready.',
    data: { conversation: result.conversation },
  });
}

export async function listConversations(req, res) {
  const query = listConversationsQuerySchema.parse(req.query);
  const result = await chatService.listMyConversations(req.user, query);
  return sendSuccess(res, {
    message: 'Conversations fetched successfully.',
    data: { conversations: result.conversations },
    meta: result.pagination,
  });
}

export async function getConversation(req, res) {
  const conversation = await chatService.getConversationById(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Conversation fetched successfully.',
    data: { conversation },
  });
}

export async function listMessages(req, res) {
  const query = listMessagesQuerySchema.parse(req.query);
  const result = await chatService.listConversationMessages(req.user, req.params.id, query);
  return sendSuccess(res, {
    message: 'Messages fetched successfully.',
    data: { messages: result.messages },
    meta: result.pagination,
  });
}

export async function postMessage(req, res) {
  const body = req.validatedBody || req.body;
  const result = await chatService.sendMessage({
    user: req.user,
    conversationId: req.params.id,
    text: body.text,
    clientMessageId: body.clientMessageId || req.get('Idempotency-Key') || null,
  });
  return sendSuccess(res, {
    statusCode: result.duplicate ? 200 : 201,
    message: result.duplicate ? 'Duplicate message skipped.' : 'Message sent.',
    data: result,
  });
}

export async function markRead(req, res) {
  const result = await chatService.markConversationRead({
    user: req.user,
    conversationId: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Conversation marked as read.',
    data: result,
  });
}

export async function archiveConversation(req, res) {
  const conversation = await chatService.archiveConversation(req.user, req.params.id);
  return sendSuccess(res, {
    message: 'Conversation archived from your active inbox.',
    data: { conversation },
  });
}
