import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { User, sanitizeUser } from '../models/User.js';
import * as chatService from '../modules/chat/chat.service.js';
import { verifyAccessToken } from '../utils/crypto.js';
import { setIO } from './socketEmitter.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

// In-memory sliding-window message rate tracker per userId
const messageRateWindow = new Map();

function isSocketMessageRateLimited(userId) {
  if (env.NODE_ENV === 'test') return false;
  const now = Date.now();
  const cutoff = now - 60_000;
  const maxPerMin = env.SOCKET_MESSAGE_RATE_LIMIT_PER_MIN || 30;
  const timestamps = (messageRateWindow.get(userId) || []).filter((ts) => ts > cutoff);
  if (timestamps.length >= maxPerMin) {
    messageRateWindow.set(userId, timestamps);
    return true;
  }
  timestamps.push(now);
  messageRateWindow.set(userId, timestamps);
  return false;
}

function extractSocketToken(socket) {
  const authToken = socket.handshake?.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.replace(/^Bearer\s+/i, '').trim();
  }
  const header = socket.handshake?.headers?.authorization || '';
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

function replyAck(ack, payload) {
  if (typeof ack === 'function') {
    ack(payload);
  }
}

export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || env.ALLOWED_ORIGINS.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed'), false);
      },
      credentials: true,
    },
  });

  // Authenticate every socket connection via verified JWT access token
  io.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      if (!token) {
        return next(new Error('AUTHENTICATION_REQUIRED'));
      }

      let payload;
      try {
        payload = verifyAccessToken(token);
      } catch {
        return next(new Error('INVALID_OR_EXPIRED_TOKEN'));
      }

      if (payload?.type !== 'access' || !payload?.sub) {
        return next(new Error('INVALID_OR_EXPIRED_TOKEN'));
      }

      const user = await User.findById(payload.sub).populate('collegeId', 'name status');
      if (!user || user.accountStatus !== 'ACTIVE') {
        return next(new Error('ACCOUNT_NOT_ACTIVE'));
      }

      socket.data.user = sanitizeUser(user);
      return next();
    } catch {
      return next(new Error('SOCKET_AUTH_FAILED'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user.id}`);

    socket.on('conversation:join', async (payload, ack) => {
      try {
        const conversationId = typeof payload === 'string' ? payload : payload?.conversationId;
        if (!OBJECT_ID_REGEX.test(String(conversationId || ''))) {
          return replyAck(ack, { ok: false, code: 'INVALID_CONVERSATION_ID' });
        }
        if (user.role !== 'STUDENT' || !user.isEmailVerified || user.verificationStatus !== 'VERIFIED') {
          return replyAck(ack, { ok: false, code: 'STUDENT_VERIFICATION_REQUIRED' });
        }

        await chatService.assertConversationAccess(user, conversationId);
        socket.join(`conversation:${conversationId}`);
        return replyAck(ack, { ok: true, conversationId });
      } catch (error) {
        return replyAck(ack, {
          ok: false,
          code: error?.code || 'CONVERSATION_ACCESS_DENIED',
          message: error?.message || 'Access denied.',
        });
      }
    });

    socket.on('conversation:leave', (payload, ack) => {
      const conversationId = typeof payload === 'string' ? payload : payload?.conversationId;
      if (OBJECT_ID_REGEX.test(String(conversationId || ''))) {
        socket.leave(`conversation:${conversationId}`);
      }
      return replyAck(ack, { ok: true });
    });

    socket.on('message:send', async (payload, ack) => {
      try {
        if (user.role !== 'STUDENT' || !user.isEmailVerified || user.verificationStatus !== 'VERIFIED') {
          return replyAck(ack, { ok: false, code: 'STUDENT_VERIFICATION_REQUIRED' });
        }
        if (isSocketMessageRateLimited(user.id)) {
          return replyAck(ack, {
            ok: false,
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'You are sending messages too quickly. Please wait a moment.',
          });
        }

        const conversationId = payload?.conversationId;
        if (!OBJECT_ID_REGEX.test(String(conversationId || ''))) {
          return replyAck(ack, { ok: false, code: 'INVALID_CONVERSATION_ID' });
        }

        const result = await chatService.sendMessage({
          user,
          conversationId,
          text: payload?.text,
          clientMessageId: payload?.clientMessageId || null,
        });

        return replyAck(ack, { ok: true, message: result.message, duplicate: result.duplicate });
      } catch (error) {
        return replyAck(ack, {
          ok: false,
          code: error?.code || 'MESSAGE_SEND_FAILED',
          message: error?.message || 'Unable to send message.',
        });
      }
    });

    socket.on('message:read', async (payload, ack) => {
      try {
        const conversationId = payload?.conversationId;
        if (!OBJECT_ID_REGEX.test(String(conversationId || ''))) {
          return replyAck(ack, { ok: false, code: 'INVALID_CONVERSATION_ID' });
        }
        const res = await chatService.markConversationRead({ user, conversationId });
        return replyAck(ack, { ok: true, ...res });
      } catch (error) {
        return replyAck(ack, {
          ok: false,
          code: error?.code || 'READ_FAILED',
          message: error?.message || 'Unable to mark conversation read.',
        });
      }
    });

    socket.on('typing:start', (payload) => {
      const conversationId = payload?.conversationId;
      if (
        OBJECT_ID_REGEX.test(String(conversationId || '')) &&
        socket.rooms.has(`conversation:${conversationId}`)
      ) {
        socket.to(`conversation:${conversationId}`).emit('typing:start', {
          conversationId,
          userId: user.id,
          fullName: user.fullName,
        });
      }
    });

    socket.on('typing:stop', (payload) => {
      const conversationId = payload?.conversationId;
      if (
        OBJECT_ID_REGEX.test(String(conversationId || '')) &&
        socket.rooms.has(`conversation:${conversationId}`)
      ) {
        socket.to(`conversation:${conversationId}`).emit('typing:stop', {
          conversationId,
          userId: user.id,
        });
      }
    });

    socket.on('disconnect', () => {
      const timestamps = messageRateWindow.get(user.id);
      if (timestamps) {
        const cutoff = Date.now() - 60_000;
        const active = timestamps.filter((ts) => ts > cutoff);
        if (active.length === 0) {
          messageRateWindow.delete(user.id);
        } else {
          messageRateWindow.set(user.id, active);
        }
      }
    });
  });

  setIO(io);
  return io;
}
