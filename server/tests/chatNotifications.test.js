import http from 'node:http';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as createSocketClient } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { Booking } from '../src/models/Booking.js';
import { College } from '../src/models/College.js';
import { Conversation } from '../src/models/Conversation.js';
import { Message } from '../src/models/Message.js';
import { Notification } from '../src/models/Notification.js';
import { Payment } from '../src/models/Payment.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { Service } from '../src/models/Service.js';
import { ServiceOrder } from '../src/models/ServiceOrder.js';
import { User } from '../src/models/User.js';
import { initSocketServer } from '../src/realtime/socket.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let replSet;
let httpServer;
let ioServer;
let baseUrl;

function futureDateStr(daysOffset = 2) {
  const d = new Date(Date.now() + daysOffset * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

async function createVerifiedUser({ fullName, email, collegeId, studentId, role = 'STUDENT' }) {
  const passwordHash = await hashPassword('StrongPassword123');
  const user = await User.create({
    fullName,
    email,
    passwordHash,
    collegeId,
    studentId,
    department: 'Computer Science',
    academicYear: 'THIRD_YEAR',
    role,
    emailVerifiedAt: new Date(),
    verificationStatus: role === 'STUDENT' ? 'VERIFIED' : 'NOT_SUBMITTED',
    accountStatus: 'ACTIVE',
  });
  return { user, token: signAccessToken(user) };
}

function connectSocket(token) {
  return createSocketClient(baseUrl, {
    auth: token ? { token } : {},
    transports: ['websocket'],
    reconnection: false,
  });
}

function waitForEvent(socket, eventName, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event "${eventName}"`));
    }, timeoutMs);
    function handler(payload) {
      clearTimeout(timer);
      resolve(payload);
    }
    socket.once(eventName, handler);
  });
}

describe('Phase 7 Real-Time Chat, Socket.io & In-App Notifications Suite', () => {
  let collegeA;
  let collegeB;
  let ownerA;
  let renterA;
  let outsiderA;
  let studentB;
  let itemA;
  let serviceA;
  let bookingA;
  let orderA;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());

    httpServer = http.createServer(app);
    ioServer = initSocketServer(httpServer);
    await new Promise((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const address = httpServer.address();
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (ioServer) ioServer.close();
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      RentalItem.deleteMany({}),
      Booking.deleteMany({}),
      Payment.deleteMany({}),
      Service.deleteMany({}),
      ServiceOrder.deleteMany({}),
      Conversation.deleteMany({}),
      Message.deleteMany({}),
      Notification.deleteMany({}),
    ]);

    collegeA = await College.create({
      name: 'CampusX Chat University',
      code: 'CXCHAT',
      emailDomains: ['chat.ac.in'],
      timeZone: 'Asia/Kolkata',
      status: 'ACTIVE',
    });

    collegeB = await College.create({
      name: 'Other Campus College',
      code: 'OTHERCHAT',
      emailDomains: ['otherchat.ac.in'],
      timeZone: 'Asia/Kolkata',
      status: 'ACTIVE',
    });

    ownerA = await createVerifiedUser({
      fullName: 'Aarav Owner',
      email: 'owner@chat.ac.in',
      collegeId: collegeA._id,
      studentId: 'CHT-01',
    });

    renterA = await createVerifiedUser({
      fullName: 'Riya Renter',
      email: 'renter@chat.ac.in',
      collegeId: collegeA._id,
      studentId: 'CHT-02',
    });

    outsiderA = await createVerifiedUser({
      fullName: 'Karan Outsider',
      email: 'outsider@chat.ac.in',
      collegeId: collegeA._id,
      studentId: 'CHT-03',
    });

    studentB = await createVerifiedUser({
      fullName: 'Dev Other',
      email: 'dev@otherchat.ac.in',
      collegeId: collegeB._id,
      studentId: 'OTH-01',
    });

    itemA = await RentalItem.create({
      ownerId: ownerA.user._id,
      collegeId: collegeA._id,
      title: 'Sony Alpha Lens 50mm',
      description: 'Crisp prime lens for student photography projects.',
      category: 'PHOTOGRAPHY',
      condition: 'LIKE_NEW',
      images: [
        {
          url: '/uploads/rentals/lens.jpg',
          publicId: 'rentals/lens.jpg',
          storageProvider: 'local',
          alt: 'Lens',
        },
      ],
      pricing: { perDayPaise: 12000, perWeekPaise: 60000 },
      depositPaise: 30000,
      minRentalDays: 1,
      maxRentalDays: 7,
      pickupLocation: 'Main Library Atrium',
      status: 'ACTIVE',
    });

    serviceA = await Service.create({
      providerId: ownerA.user._id,
      collegeId: collegeA._id,
      title: 'UI Prototype Review & Figma Cleanup',
      slug: 'ui-prototype-review-figma-cleanup',
      description: 'Detailed responsive layout critique and component polish for project demos.',
      category: 'UI_UX_DESIGN',
      pricing: { fixedPricePaise: 25000 },
      deliveryDays: 2,
      revisionsIncluded: 1,
      policyAccepted: true,
      thumbnail: {
        url: '/uploads/services/ui.jpg',
        publicId: 'services/ui.jpg',
        storageProvider: 'local',
      },
      galleryImages: [
        {
          url: '/uploads/services/ui.jpg',
          publicId: 'services/ui.jpg',
          storageProvider: 'local',
          alt: 'UI',
        },
      ],
      status: 'ACTIVE',
    });

    const bRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA.token}`)
      .set('Idempotency-Key', 'chat-test-bk-1')
      .send({
        itemId: itemA._id.toString(),
        startDate: futureDateStr(2),
        endDate: futureDateStr(4),
      });
    bookingA = bRes.body.data.booking;

    const oRes = await request(app)
      .post('/api/v1/service-orders')
      .set('Authorization', `Bearer ${renterA.token}`)
      .set('Idempotency-Key', 'chat-test-so-1')
      .send({
        serviceId: serviceA._id.toString(),
        requirements: { description: 'Review our final capstone Figma dashboard screens cleanly.' },
      });
    orderA = oRes.body.data.order;
  });

  it('creates idempotent rental & service conversations, blocks unauthorized users, and deduplicates retries', async () => {
    // Outsider cannot start conversation for someone else's booking
    const outsiderRes = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${outsiderA.token}`)
      .send({ contextType: 'BOOKING', bookingId: bookingA.id });
    expect(outsiderRes.status).toBe(403);

    // Cross-college student cannot access booking conversation
    const crossRes = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${studentB.token}`)
      .send({ contextType: 'BOOKING', bookingId: bookingA.id });
    expect(crossRes.status).toBe(403);

    // Renter starts rental conversation
    const conv1 = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ contextType: 'BOOKING', bookingId: bookingA.id });
    expect(conv1.status).toBe(201);
    const convId = conv1.body.data.conversation.id;

    // Owner opening same booking reuses the exact same conversation (200)
    const conv2 = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ contextType: 'BOOKING', bookingId: bookingA.id });
    expect(conv2.status).toBe(200);
    expect(conv2.body.data.conversation.id).toBe(convId);

    // Service order conversation
    const srvConv = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ contextType: 'SERVICE_ORDER', serviceOrderId: orderA.id });
    expect(srvConv.status).toBe(201);
    expect(srvConv.body.data.conversation.contextType).toBe('SERVICE_ORDER');

    // Text message validation & clientMessageId deduplication over REST
    const emptyMsg = await request(app)
      .post(`/api/v1/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ text: '   ' });
    expect(emptyMsg.status).toBe(422);

    const tooLong = await request(app)
      .post(`/api/v1/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ text: 'a'.repeat(2005) });
    expect(tooLong.status).toBe(422);

    const send1 = await request(app)
      .post(`/api/v1/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ text: 'Hi, can we meet at 4 PM near Library?', clientMessageId: 'dedup-rest-1' });
    expect(send1.status).toBe(201);

    const sendDup = await request(app)
      .post(`/api/v1/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ text: 'Hi, can we meet at 4 PM near Library?', clientMessageId: 'dedup-rest-1' });
    expect(sendDup.status).toBe(200);
    expect(sendDup.body.data.message.id).toBe(send1.body.data.message.id);

    const totalMsgs = await Message.countDocuments({ conversationId: convId });
    expect(totalMsgs).toBe(1);

    // Pagination + POST /archive check
    await request(app)
      .post(`/api/v1/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ text: 'Yes, 4 PM near Library works!' });
    await request(app)
      .post(`/api/v1/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ text: 'Great, bringing student ID too.' });

    const page1 = await request(app)
      .get(`/api/v1/conversations/${convId}/messages?page=1&limit=2`)
      .set('Authorization', `Bearer ${renterA.token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.data.messages).toHaveLength(2);
    expect(page1.body.meta.total).toBe(3);
    expect(page1.body.meta.totalPages).toBe(2);

    const archiveRes = await request(app)
      .post(`/api/v1/conversations/${convId}/archive`)
      .set('Authorization', `Bearer ${renterA.token}`);
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.conversation.archivedForMe).toBe(true);
  });

  it('enforces Socket.io JWT auth, room authorization, real-time message delivery, read receipts & notification bell updates', async () => {
    // 1. Unauthenticated / invalid token socket must fail
    const badSocket = connectSocket('invalid.jwt.token');
    const connectErr = await waitForEvent(badSocket, 'connect_error');
    expect(connectErr.message).toMatch(/INVALID_OR_EXPIRED_TOKEN|Authentication/i);
    badSocket.disconnect();

    // 2. Ensure conversation exists
    const convRes = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ contextType: 'BOOKING', bookingId: bookingA.id });
    const convId = convRes.body.data.conversation.id;

    // 3. Connect verified renter, owner, and outsider sockets
    const renterSock = connectSocket(renterA.token);
    const ownerSock = connectSocket(ownerA.token);
    const outsiderSock = connectSocket(outsiderA.token);

    await Promise.all([
      waitForEvent(renterSock, 'connect'),
      waitForEvent(ownerSock, 'connect'),
      waitForEvent(outsiderSock, 'connect'),
    ]);

    try {
      // Outsider cannot join booking conversation room
      const outsiderJoinAck = await new Promise((resolve) => {
        outsiderSock.emit('conversation:join', { conversationId: convId }, resolve);
      });
      expect(outsiderJoinAck.ok).toBe(false);

      // Renter & Owner join conversation room
      const [renterJoinAck, ownerJoinAck] = await Promise.all([
        new Promise((resolve) => renterSock.emit('conversation:join', { conversationId: convId }, resolve)),
        new Promise((resolve) => ownerSock.emit('conversation:join', { conversationId: convId }, resolve)),
      ]);
      expect(renterJoinAck.ok).toBe(true);
      expect(ownerJoinAck.ok).toBe(true);

      // Clear prior notifications from beforeEach booking creation
      await Notification.deleteMany({});

      // Renter sends message over Socket.io; Owner receives message:new + notification:new
      const ownerMsgPromise = waitForEvent(ownerSock, 'message:new');
      const ownerNotifPromise = waitForEvent(ownerSock, 'notification:new');

      const sendAck = await new Promise((resolve) => {
        renterSock.emit(
          'message:send',
          {
            conversationId: convId,
            text: 'See you at the CS reception!',
            clientMessageId: 'sock-msg-01',
          },
          resolve
        );
      });

      expect(sendAck.ok).toBe(true);
      expect(sendAck.message.text).toBe('See you at the CS reception!');

      const [receivedMsg, receivedNotif] = await Promise.all([ownerMsgPromise, ownerNotifPromise]);
      expect(receivedMsg.conversationId).toBe(convId);
      expect(receivedMsg.message.text).toBe('See you at the CS reception!');
      expect(receivedNotif.notification.type).toBe('NEW_MESSAGE');
      expect(receivedNotif.notification.recipientId).toBe(ownerA.user._id.toString());

      // Sender must NOT receive a notification for their own message
      const senderNotifs = await Notification.countDocuments({ recipientId: renterA.user._id });
      expect(senderNotifs).toBe(0);

      // Owner unread count is 1; mark read via socket and verify read receipt + zero unread
      const renterReadReceiptPromise = waitForEvent(renterSock, 'message:read');
      const readAck = await new Promise((resolve) => {
        ownerSock.emit('message:read', { conversationId: convId }, resolve);
      });
      expect(readAck.ok).toBe(true);

      const receiptPayload = await renterReadReceiptPromise;
      expect(receiptPayload.conversationId).toBe(convId);
      expect(receiptPayload.readerId).toBe(ownerA.user._id.toString());

      const listRes = await request(app)
        .get('/api/v1/conversations')
        .set('Authorization', `Bearer ${ownerA.token}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.conversations[0].unreadCount).toBe(0);
    } finally {
      renterSock.disconnect();
      ownerSock.disconnect();
      outsiderSock.disconnect();
    }
  });

  it('triggers lifecycle notifications accurately and enforces notification ownership isolation', async () => {
    // beforeEach created 1 booking + 1 service order, both targeting ownerA -> 2 unread notifications
    const unreadRes = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(unreadRes.status).toBe(200);
    expect(unreadRes.body.data.unreadCount).toBe(2);

    // Owner accepts booking -> triggers RENTAL_BOOKING_ACCEPTED for renterA
    const acceptRes = await request(app)
      .patch(`/api/v1/bookings/${bookingA.id}/accept`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(acceptRes.status).toBe(200);

    const renterNotifsRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${renterA.token}`);
    expect(renterNotifsRes.status).toBe(200);
    expect(renterNotifsRes.body.data.notifications.some((n) => n.type === 'RENTAL_BOOKING_ACCEPTED')).toBe(
      true
    );

    const firstNotifId = renterNotifsRes.body.data.notifications[0].id;

    // Outsider cannot read-mark or delete renterA's notification
    const hijackRead = await request(app)
      .patch(`/api/v1/notifications/${firstNotifId}/read`)
      .set('Authorization', `Bearer ${outsiderA.token}`);
    expect(hijackRead.status).toBe(403);

    // Mark single read & read-all
    const readOne = await request(app)
      .patch(`/api/v1/notifications/${firstNotifId}/read`)
      .set('Authorization', `Bearer ${renterA.token}`);
    expect(readOne.status).toBe(200);
    expect(readOne.body.data.notification.isRead).toBe(true);

    const readAllOwner = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(readAllOwner.status).toBe(200);

    const zeroUnread = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(zeroUnread.body.data.unreadCount).toBe(0);
  });
});
