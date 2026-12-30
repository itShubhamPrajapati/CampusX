import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { Booking } from '../src/models/Booking.js';
import { College } from '../src/models/College.js';
import { DataPrincipalRequest } from '../src/models/DataPrincipalRequest.js';
import { DepositHold } from '../src/models/DepositHold.js';
import { HandoverToken } from '../src/models/HandoverToken.js';
import { Payment } from '../src/models/Payment.js';
import { PurchaseOrder } from '../src/models/PurchaseOrder.js';
import { Refund } from '../src/models/Refund.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { SavedItem } from '../src/models/SavedItem.js';
import { Service } from '../src/models/Service.js';
import { ServiceOrder } from '../src/models/ServiceOrder.js';
import { User } from '../src/models/User.js';
import { ADMIN_REPORT_TYPES } from '../src/modules/documents/document.service.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let replSet;

function binaryParser(res, callback) {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

async function makeUser({ fullName, email, collegeId = null, role = 'STUDENT' }) {
  const passwordHash = await hashPassword('StrongPassword123!');
  const user = await User.create({
    fullName,
    email,
    passwordHash,
    collegeId,
    department: 'Computer Science',
    academicYear: 'THIRD_YEAR',
    role,
    emailVerifiedAt: new Date(),
    verificationStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
  });
  return { user, token: signAccessToken(user) };
}

describe('Documents PDF/CSV Download Center, Saved Items & Image Reorder', () => {
  let collegeA;
  let collegeB;
  let sellerA;
  let buyerA;
  let outsiderA;
  let studentB;
  let adminA;
  let superAdmin;
  let itemA;
  let itemB;
  let purchaseOrder;
  let booking;
  let serviceOrder;
  let privacyReq;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      RentalItem.deleteMany({}),
      PurchaseOrder.deleteMany({}),
      Booking.deleteMany({}),
      HandoverToken.deleteMany({}),
      DepositHold.deleteMany({}),
      Payment.deleteMany({}),
      Refund.deleteMany({}),
      Service.deleteMany({}),
      ServiceOrder.deleteMany({}),
      DataPrincipalRequest.deleteMany({}),
      SavedItem.deleteMany({}),
    ]);

    collegeA = await College.create({
      name: 'CampusX Alpha',
      storeName: 'Alpha Official Store',
      emailDomains: ['alpha.ac.in'],
      status: 'ACTIVE',
    });
    collegeB = await College.create({
      name: 'CampusX Beta',
      storeName: 'Beta Official Store',
      emailDomains: ['beta.ac.in'],
      status: 'ACTIVE',
    });

    sellerA = await makeUser({ fullName: 'Aarav Seller', email: 'seller@alpha.ac.in', collegeId: collegeA._id });
    buyerA = await makeUser({ fullName: 'Diya Buyer', email: 'buyer@alpha.ac.in', collegeId: collegeA._id });
    outsiderA = await makeUser({ fullName: 'Kabir Outsider', email: 'outsider@alpha.ac.in', collegeId: collegeA._id });
    studentB = await makeUser({ fullName: 'Meera Beta', email: 'meera@beta.ac.in', collegeId: collegeB._id });
    adminA = await makeUser({ fullName: 'Alpha Admin', email: 'admin@alpha.ac.in', collegeId: collegeA._id, role: 'ADMIN' });
    superAdmin = await makeUser({ fullName: 'Super Admin', email: 'super@campusx.org', role: 'SUPER_ADMIN' });

    itemA = await RentalItem.create({
      ownerId: sellerA.user._id,
      collegeId: collegeA._id,
      sellerType: 'STUDENT',
      listingType: 'SALE_AND_RENT',
      title: 'Casio Scientific Calculator',
      description: 'Clean calculator tested across all exam modes with protective cover included.',
      category: 'CALCULATORS',
      condition: 'LIKE_NEW',
      salePricePaise: 75000,
      pricing: { perDayPaise: 5000, perWeekPaise: 25000 },
      depositPaise: 50000,
      stockQuantity: 2,
      availableQuantity: 2,
      pickupLocation: 'Central Library Gate',
      status: 'ACTIVE',
      moderationStatus: 'APPROVED',
      images: [
        { url: 'https://example.com/1.png', publicId: 'p1', storageProvider: 'cloudinary', alt: 'Front' },
        { url: 'https://example.com/2.png', publicId: 'p2', storageProvider: 'cloudinary', alt: 'Back' },
      ],
    });

    itemB = await RentalItem.create({
      ownerId: studentB.user._id,
      collegeId: collegeB._id,
      sellerType: 'STUDENT',
      listingType: 'SALE',
      title: 'Beta Exclusive Textbook',
      description: 'Discrete mathematics textbook exclusively listed on Campus Beta.',
      category: 'BOOKS',
      condition: 'GOOD',
      salePricePaise: 40000,
      depositPaise: 0,
      stockQuantity: 1,
      availableQuantity: 1,
      pickupLocation: 'Beta Auditorium',
      status: 'ACTIVE',
      moderationStatus: 'APPROVED',
    });

    purchaseOrder = await PurchaseOrder.create({
      orderNumber: 'CX-PO-1001',
      requestFingerprint: 'fp-1001',
      buyerId: buyerA.user._id,
      sellerId: sellerA.user._id,
      sellerType: 'STUDENT',
      collegeId: collegeA._id,
      items: [
        {
          listingId: itemA._id,
          title: '=SUM(1,2) Casio Snapshot',
          category: 'CALCULATORS',
          productCondition: 'LIKE_NEW',
          sellerType: 'STUDENT',
          quantity: 1,
          unitPricePaise: 75000,
          lineTotalPaise: 75000,
        },
      ],
      subtotalPaise: 75000,
      totalPaise: 75000,
      paymentStatus: 'PAID',
      orderStatus: 'COMPLETED',
      fulfillmentMethod: 'CAMPUS_PICKUP',
      pickupDetails: {
        location: 'Central Library Gate',
        instructions: 'Bring student ID card',
        note: 'Evening pickup around 4 PM',
      },
    });

    booking = await Booking.create({
      bookingNumber: 'CX-BK-2001',
      requestFingerprint: 'fp-2001',
      itemId: itemA._id,
      ownerId: sellerA.user._id,
      sellerType: 'STUDENT',
      renterId: buyerA.user._id,
      collegeId: collegeA._id,
      startAt: new Date('2026-05-10T00:00:00+05:30'),
      endAt: new Date('2026-05-12T00:00:00+05:30'),
      startDate: '2026-05-10',
      endDate: '2026-05-12',
      rentalDays: 2,
      priceSnapshot: {
        currency: 'INR',
        perDayPaise: 5000,
        perWeekPaise: 25000,
        rentalTotalPaise: 10000,
        depositPaise: 50000,
        estimatedTotalPaise: 60000,
        pricingMethod: 'DAILY',
      },
      status: 'CONFIRMED',
    });

    await HandoverToken.create({
      bookingId: booking._id,
      collegeId: collegeA._id,
      type: 'PICKUP',
      tokenHash: 'hash-super-secret-qr-token-value',
      manualCodeHash: 'hash-manual-99887',
      issuedById: sellerA.user._id,
      expectedConsumerId: buyerA.user._id,
      expiresAt: new Date(Date.now() + 3600_000),
    });

    const service = await Service.create({
      providerId: sellerA.user._id,
      collegeId: collegeA._id,
      title: 'Python Debugging Session',
      slug: 'python-debugging-session',
      description: 'Detailed one-on-one debugging assistance for Python coursework and lab scripts.',
      category: 'WEB_DEVELOPMENT',
      pricing: { fixedPricePaise: 50000 },
      deliveryDays: 2,
      revisionsAllowed: 2,
      policyAccepted: true,
      status: 'ACTIVE',
    });

    serviceOrder = await ServiceOrder.create({
      orderNumber: 'CX-SO-3001',
      requestFingerprint: 'fp-3001',
      serviceId: service._id,
      buyerId: buyerA.user._id,
      providerId: sellerA.user._id,
      collegeId: collegeA._id,
      serviceTitleSnapshot: 'Python Debugging Session',
      serviceCategorySnapshot: 'WEB_DEVELOPMENT',
      deliveryDaysSnapshot: 2,
      revisionsAllowedSnapshot: 2,
      requirements: {
        description: 'Fix Flask routing bug and add unit test assertions.',
        referenceFiles: [],
      },
      priceSnapshot: {
        currency: 'INR',
        servicePricePaise: 50000,
        additionalFeesPaise: 0,
        totalPaise: 50000,
      },
      status: 'SUBMITTED',
      revisionCount: 1,
      expectedDeliveryAt: new Date('2026-05-15T18:00:00+05:30'),
      deliveryHistory: [
        {
          submissionNumber: 1,
          message: 'Completed debugging and attached private archive.',
          files: [
            {
              fileId: 'priv-file-999',
              storageProvider: 's3',
              storageKey: 'secret-bucket/deliverables/private-zip-key-XYZ.zip',
              originalName: 'fixed-app.zip',
              mimeType: 'application/zip',
              sizeBytes: 2048,
              uploadedById: sellerA.user._id,
            },
          ],
        },
      ],
    });

    const payment = await Payment.create({
      targetType: 'PURCHASE',
      purchaseOrderId: purchaseOrder._id,
      buyerId: buyerA.user._id,
      ownerId: sellerA.user._id,
      collegeId: collegeA._id,
      requestFingerprint: 'fp-pay-1001',
      provider: 'RAZORPAY',
      providerEnvironment: 'TEST',
      rentalAmountPaise: 0,
      serviceAmountPaise: 0,
      purchaseAmountPaise: 75000,
      depositAmountPaise: 0,
      totalPayablePaise: 75000,
      status: 'SUCCEEDED',
      currency: 'INR',
    });

    await DepositHold.create({
      bookingId: booking._id,
      paymentId: payment._id,
      renterId: buyerA.user._id,
      ownerId: sellerA.user._id,
      collegeId: collegeA._id,
      heldAmountPaise: 50000,
      refundedAmountPaise: 0,
      forfeitedAmountPaise: 0,
      status: 'HELD',
    });

    await Refund.create({
      paymentId: payment._id,
      targetType: 'PURCHASE',
      purchaseOrderId: purchaseOrder._id,
      collegeId: collegeA._id,
      provider: 'RAZORPAY',
      providerEnvironment: 'TEST',
      providerPaymentId: 'pay_test_123',
      providerRefundId: 'rfnd_test_123',
      amountPaise: 25000,
      status: 'PROCESSED',
      reasonCategory: 'PURCHASE_CANCELLATION',
      reasonNote: 'Partial academic demo refund',
      initiatedBy: adminA.user._id,
      processedAt: new Date(),
    });

    privacyReq = await DataPrincipalRequest.create({
      requestNumber: 'CX-DPDP-4001',
      userId: buyerA.user._id,
      collegeId: collegeA._id,
      requestType: 'ACCESS',
      status: 'SUBMITTED',
      dueAt: new Date(Date.now() + 7 * 86400_000),
      responseSummary: 'Acknowledged by campus privacy officer.',
    });

    // College B purchase order for isolation checks
    await PurchaseOrder.create({
      orderNumber: 'CX-PO-BETA-999',
      requestFingerprint: 'fp-beta-999',
      buyerId: studentB.user._id,
      sellerId: studentB.user._id,
      sellerType: 'STUDENT',
      collegeId: collegeB._id,
      items: [
        {
          listingId: itemB._id,
          title: 'Secret Beta Order Item',
          category: 'BOOKS',
          productCondition: 'GOOD',
          sellerType: 'STUDENT',
          quantity: 1,
          unitPricePaise: 40000,
          lineTotalPaise: 40000,
        },
      ],
      subtotalPaise: 40000,
      totalPaise: 40000,
      paymentStatus: 'PAID',
      orderStatus: 'COMPLETED',
    });
  });

  it('generates Purchase Order PDF from immutable snapshots with security headers and watermark', async () => {
    // Mutate live listing price AFTER purchase order creation
    await RentalItem.updateOne({ _id: itemA._id }, { $set: { salePricePaise: 999900 } });

    const res = await request(app)
      .get(`/api/v1/documents/purchase-orders/${purchaseOrder._id}/pdf`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .buffer(true)
      .parse(binaryParser);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/pdf/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="campusx-order-CX-PO-1001\.pdf"/);
    expect(res.headers['cache-control']).toMatch(/private, no-store/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');

    const text = res.body.toString('latin1');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('ACADEMIC DEMONSTRATION - NOT A TAX INVOICE - NO REAL PAYMENT');
    expect(text).toContain('Rs. 750');
    expect(text).not.toContain('9,999');
    expect(text).toContain('Central Library Gate');
    expect(text).toContain('Evening pickup around 4 PM');
  });

  it('enforces authorization and validation on Purchase Order PDF downloads', async () => {
    const guest = await request(app).get(`/api/v1/documents/purchase-orders/${purchaseOrder._id}/pdf`);
    expect(guest.status).toBe(401);

    const outsider = await request(app)
      .get(`/api/v1/documents/purchase-orders/${purchaseOrder._id}/pdf`)
      .set('Authorization', `Bearer ${outsiderA.token}`);
    expect(outsider.status).toBe(403);

    const invalid = await request(app)
      .get('/api/v1/documents/purchase-orders/not-an-object-id/pdf')
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(invalid.status).toBe(400);

    const missing = await request(app)
      .get(`/api/v1/documents/purchase-orders/${new mongoose.Types.ObjectId()}/pdf`)
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(missing.status).toBe(404);
  });

  it('generates Rental Booking PDF without leaking QR tokens or handover secrets', async () => {
    const res = await request(app)
      .get(`/api/v1/documents/bookings/${booking._id}/pdf`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .buffer(true)
      .parse(binaryParser);

    expect(res.status).toBe(200);
    const text = res.body.toString('latin1');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('CX-BK-2001');
    expect(text).toContain('HELD');
    expect(text).not.toContain('hash-super-secret-qr-token-value');
    expect(text).not.toContain('hash-manual-99887');
  });

  it('generates Service Order PDF with real fields and omits private deliverable storage keys', async () => {
    const res = await request(app)
      .get(`/api/v1/documents/service-orders/${serviceOrder._id}/pdf`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .buffer(true)
      .parse(binaryParser);

    expect(res.status).toBe(200);
    const text = res.body.toString('latin1');
    expect(text).toContain('Fix Flask routing bug');
    expect(text).toContain('1 used / 2 allowed');
    expect(text).toContain('1 deliverable submission');
    expect(text).not.toContain('private-zip-key-XYZ');
    expect(text).not.toContain('secret-bucket');
  });

  it('keeps Privacy Request Confirmation PDF strictly owner-only (denies admins and peers)', async () => {
    const ownerRes = await request(app)
      .get(`/api/v1/documents/privacy-requests/${privacyReq._id}/pdf`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .buffer(true)
      .parse(binaryParser);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.toString('latin1')).toContain('does NOT replace the complete structured JSON');

    const adminRes = await request(app)
      .get(`/api/v1/documents/privacy-requests/${privacyReq._id}/pdf`)
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(adminRes.status).toBe(403);
  });

  it('exports seller sales PDF/CSV distinguishing gross vs refunds and neutralizing CSV formulas', async () => {
    const pdfRes = await request(app)
      .get('/api/v1/documents/seller/sales-summary/pdf')
      .set('Authorization', `Bearer ${sellerA.token}`)
      .buffer(true)
      .parse(binaryParser);
    expect(pdfRes.status).toBe(200);
    const pdfText = pdfRes.body.toString('latin1');
    expect(pdfText).toContain('Rs. 750');
    expect(pdfText).toContain('Rs. 250');
    expect(pdfText).toContain('Rs. 500');

    const csvRes = await request(app)
      .get('/api/v1/documents/seller/sales/csv')
      .set('Authorization', `Bearer ${sellerA.token}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toMatch(/text\/csv/);
    expect(csvRes.text).toContain('"\'=SUM(1,2) Casio Snapshot"');

    const listingsRes = await request(app)
      .get('/api/v1/documents/seller/my-listings/pdf')
      .set('Authorization', `Bearer ${sellerA.token}`)
      .buffer(true)
      .parse(binaryParser);
    expect(listingsRes.status).toBe(200);
    expect(listingsRes.body.toString('latin1')).toContain('Casio Scientific Calculator');
  });

  it('supports all 6 Admin report types with strict college-scope isolation and RBAC', async () => {
    const studentDenied = await request(app)
      .get('/api/v1/documents/admin/reports/marketplace-summary/pdf')
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(studentDenied.status).toBe(403);

    const invalidType = await request(app)
      .get('/api/v1/documents/admin/reports/unknown-report/pdf')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(invalidType.status).toBe(400);

    for (const reportType of ADMIN_REPORT_TYPES) {
      const pdfRes = await request(app)
        .get(`/api/v1/documents/admin/reports/${reportType}/pdf`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .buffer(true)
        .parse(binaryParser);
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.body.toString('latin1').startsWith('%PDF-1.4')).toBe(true);
    }

    // Financial summary must accurately sum totalPayablePaise vs refunds
    const finCsv = await request(app)
      .get('/api/v1/documents/admin/reports/financial-summary/csv')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(finCsv.status).toBe(200);
    expect(finCsv.text).toContain('750.00');

    // College A admin CSV must NOT contain College B purchase order
    const scopedCsv = await request(app)
      .get('/api/v1/documents/admin/reports/purchase-orders/csv')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(scopedCsv.status).toBe(200);
    expect(scopedCsv.text).toContain('CX-PO-1001');
    expect(scopedCsv.text).not.toContain('CX-PO-BETA-999');

    // SUPER_ADMIN explicitly filtering College B sees Beta order and NOT Alpha order
    const superBetaCsv = await request(app)
      .get(`/api/v1/documents/admin/reports/purchase-orders/csv?collegeId=${collegeB._id}`)
      .set('Authorization', `Bearer ${superAdmin.token}`);
    expect(superBetaCsv.status).toBe(200);
    expect(superBetaCsv.text).toContain('CX-PO-BETA-999');
    expect(superBetaCsv.text).not.toContain('CX-PO-1001');
  });

  it('handles Saved Items CRUD, idempotency, college isolation, and hard-deleted listings', async () => {
    const guest = await request(app).get('/api/v1/saved-items');
    expect(guest.status).toBe(401);

    const crossCollege = await request(app)
      .post('/api/v1/saved-items')
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ itemId: String(itemB._id) });
    expect(crossCollege.status).toBe(403);

    const save1 = await request(app)
      .post('/api/v1/saved-items')
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ itemId: String(itemA._id) });
    expect(save1.status).toBe(201);

    // Duplicate save is idempotent
    const save2 = await request(app)
      .post('/api/v1/saved-items')
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ itemId: String(itemA._id) });
    expect(save2.status).toBe(201);

    const idsRes = await request(app)
      .get('/api/v1/saved-items/ids')
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(idsRes.status).toBe(200);
    expect(idsRes.body.data.itemIds).toEqual([String(itemA._id)]);

    // Hard-delete referenced item and verify saved list preserves raw itemId string with REMOVED status
    await RentalItem.deleteOne({ _id: itemA._id });
    const listRes = await request(app)
      .get('/api/v1/saved-items')
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);
    expect(listRes.body.data.items[0].itemId).toBe(String(itemA._id));
    expect(listRes.body.data.items[0].availabilityStatus).toBe('REMOVED');

    const delRes = await request(app)
      .delete(`/api/v1/saved-items/${itemA._id}`)
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(delRes.status).toBe(200);

    const afterDel = await request(app)
      .get('/api/v1/saved-items/ids')
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(afterDel.body.data.itemIds).toEqual([]);
  });

  it('reorders owned listing images securely and rejects tampered ID lists', async () => {
    const [img1, img2] = itemA.images;

    const denied = await request(app)
      .patch(`/api/v1/marketplace/listings/${itemA._id}/images/reorder`)
      .set('Authorization', `Bearer ${outsiderA.token}`)
      .send({ imageIds: [String(img2._id), String(img1._id)] });
    expect(denied.status).toBe(403);

    const invalid = await request(app)
      .patch(`/api/v1/marketplace/listings/${itemA._id}/images/reorder`)
      .set('Authorization', `Bearer ${sellerA.token}`)
      .send({ imageIds: [String(img1._id), String(img1._id)] });
    expect(invalid.status).toBe(400);

    const ok = await request(app)
      .patch(`/api/v1/marketplace/listings/${itemA._id}/images/reorder`)
      .set('Authorization', `Bearer ${sellerA.token}`)
      .send({ imageIds: [String(img2._id), String(img1._id)] });
    expect(ok.status).toBe(200);
    expect(ok.body.data.item.images[0].id).toBe(String(img2._id));
    expect(ok.body.data.item.images[1].id).toBe(String(img1._id));
  });
});
