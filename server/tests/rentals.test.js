import fs from 'node:fs/promises';
import path from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import { College } from '../src/models/College.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { User } from '../src/models/User.js';
import { UPLOADS_ROOT_DIR } from '../src/services/storage/local.provider.js';
import { storageService } from '../src/services/storage/storage.service.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let mongoServer;

// Minimal valid magic-byte buffers for JPEG and PNG
const VALID_JPEG_BUFFER = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
  Buffer.alloc(32, 0xaa),
]);

const VALID_PNG_BUFFER = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
  Buffer.alloc(32, 0xbb),
]);

async function createStudentWithToken({
  fullName,
  email,
  collegeId,
  studentId,
  role = 'STUDENT',
  emailVerifiedAt = new Date(),
  verificationStatus = 'VERIFIED',
  accountStatus = 'ACTIVE',
}) {
  const passwordHash = await hashPassword('StrongPassword123');
  const user = await User.create({
    fullName,
    email,
    passwordHash,
    collegeId,
    studentId,
    department: 'Computer Science',
    academicYear: 'SECOND_YEAR',
    role,
    emailVerifiedAt,
    verificationStatus,
    accountStatus,
  });

  const token = signAccessToken(user);
  return { user, token };
}

function buildValidRentalPayload(overrides = {}) {
  return {
    title: 'Casio FX-991EX Scientific Calculator',
    description: 'Clean dual-power scientific calculator ideal for engineering and BSc exams.',
    category: 'ACADEMIC',
    brand: 'Casio',
    condition: 'GOOD',
    pricing: {
      perDayPaise: 5000,
      perWeekPaise: 25000,
    },
    depositPaise: 50000,
    minRentalDays: 1,
    maxRentalDays: 14,
    pickupLocation: 'Central Library Helpdesk',
    pickupInstructions: 'Available 10 AM - 4 PM on weekdays.',
    ...overrides,
  };
}

describe('Phase 3 Rental Marketplace API & Storage Suite', () => {
  let collegeA;
  let collegeB;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      RentalItem.deleteMany({}),
    ]);

    collegeA = await College.create({
      name: 'Alpha Institute of Technology',
      emailDomains: ['alpha.ac.in'],
      status: 'ACTIVE',
    });

    collegeB = await College.create({
      name: 'Beta Science College',
      emailDomains: ['beta.edu.in'],
      status: 'ACTIVE',
    });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
    await fs.rm(path.join(UPLOADS_ROOT_DIR, 'rentals'), { recursive: true, force: true });
  });

  describe('RentalItem Mongoose Model Validation', () => {
    it('accepts a valid rental item and rejects invalid title, category, price, deposit, and duration', async () => {
      const { user } = await createStudentWithToken({
        fullName: 'Model Tester',
        email: 'model@alpha.ac.in',
        collegeId: collegeA._id,
        studentId: 'ALP-001',
      });

      const valid = await RentalItem.create({
        ownerId: user._id,
        collegeId: collegeA._id,
        ...buildValidRentalPayload(),
      });
      expect(valid.status).toBe('DRAFT');
      expect(valid.pricing.perDayPaise).toBe(5000);

      await expect(
        RentalItem.create({
          ownerId: user._id,
          collegeId: collegeA._id,
          ...buildValidRentalPayload({ title: 'Abc' }),
        })
      ).rejects.toThrow();

      await expect(
        RentalItem.create({
          ownerId: user._id,
          collegeId: collegeA._id,
          ...buildValidRentalPayload({ category: 'INVALID_CATEGORY' }),
        })
      ).rejects.toThrow();

      await expect(
        RentalItem.create({
          ownerId: user._id,
          collegeId: collegeA._id,
          ...buildValidRentalPayload({ pricing: { perDayPaise: -500 } }),
        })
      ).rejects.toThrow();

      await expect(
        RentalItem.create({
          ownerId: user._id,
          collegeId: collegeA._id,
          ...buildValidRentalPayload({ depositPaise: -1 }),
        })
      ).rejects.toThrow();

      await expect(
        RentalItem.create({
          ownerId: user._id,
          collegeId: collegeA._id,
          ...buildValidRentalPayload({ minRentalDays: 10, maxRentalDays: 5 }),
        })
      ).rejects.toThrow();
    });
  });

  describe('Authorization Boundaries', () => {
    it('blocks guests, unverified-email students, pending students, and admins; allows verified students', async () => {
      const guestRes = await request(app).post('/api/v1/rentals').send(buildValidRentalPayload());
      expect(guestRes.status).toBe(401);

      const unverifiedEmail = await createStudentWithToken({
        fullName: 'Unverified Email',
        email: 'unverified@alpha.ac.in',
        collegeId: collegeA._id,
        studentId: 'ALP-002',
        emailVerifiedAt: null,
        verificationStatus: 'NOT_SUBMITTED',
      });
      const unverifiedRes = await request(app)
        .post('/api/v1/rentals')
        .set('Authorization', `Bearer ${unverifiedEmail.token}`)
        .send(buildValidRentalPayload());
      expect(unverifiedRes.status).toBe(403);
      expect(unverifiedRes.body.code).toBe('EMAIL_NOT_VERIFIED');

      const pendingStudent = await createStudentWithToken({
        fullName: 'Pending Student',
        email: 'pending@alpha.ac.in',
        collegeId: collegeA._id,
        studentId: 'ALP-003',
        verificationStatus: 'PENDING_VERIFICATION',
      });
      const pendingRes = await request(app)
        .post('/api/v1/rentals')
        .set('Authorization', `Bearer ${pendingStudent.token}`)
        .send(buildValidRentalPayload());
      expect(pendingRes.status).toBe(403);
      expect(pendingRes.body.code).toBe('STUDENT_VERIFICATION_REQUIRED');

      const adminUser = await createStudentWithToken({
        fullName: 'Admin User',
        email: 'admin@alpha.ac.in',
        collegeId: collegeA._id,
        studentId: null,
        role: 'ADMIN',
      });
      const adminRes = await request(app)
        .post('/api/v1/rentals')
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send(buildValidRentalPayload());
      expect(adminRes.status).toBe(403);
      expect(adminRes.body.code).toBe('STUDENT_ROLE_REQUIRED');

      const verifiedStudent = await createStudentWithToken({
        fullName: 'Verified Student',
        email: 'verified@alpha.ac.in',
        collegeId: collegeA._id,
        studentId: 'ALP-004',
      });
      const okRes = await request(app)
        .post('/api/v1/rentals')
        .set('Authorization', `Bearer ${verifiedStudent.token}`)
        .send(buildValidRentalPayload());
      expect(okRes.status).toBe(201);
      expect(okRes.body.data.item.status).toBe('DRAFT');
    });
  });

  describe('CRUD, Lifecycle, Ownership & Immutability', () => {
    it('supports full draft -> image upload -> publish -> pause -> resume -> archive flow and blocks non-owners', async () => {
      const owner = await createStudentWithToken({
        fullName: 'Owner Student',
        email: 'owner@alpha.ac.in',
        collegeId: collegeA._id,
        studentId: 'ALP-010',
      });

      const other = await createStudentWithToken({
        fullName: 'Other Student',
        email: 'other@alpha.ac.in',
        collegeId: collegeA._id,
        studentId: 'ALP-011',
      });

      // Server ignores client-injected ownerId, collegeId, and status
      const draftRes = await request(app)
        .post('/api/v1/rentals')
        .set('Authorization', `Bearer ${owner.token}`)
        .send(
          buildValidRentalPayload({
            ownerId: String(other.user._id),
            collegeId: String(collegeB._id),
            status: 'ACTIVE',
          })
        );
      expect(draftRes.status).toBe(201);
      const listingId = draftRes.body.data.item.id;
      expect(draftRes.body.data.item.ownerId).toBe(String(owner.user._id));
      expect(draftRes.body.data.item.collegeId).toBe(String(collegeA._id));
      expect(draftRes.body.data.item.status).toBe('DRAFT');

      // Cannot publish without at least one image
      const publishWithoutImage = await request(app)
        .patch(`/api/v1/rentals/${listingId}/publish`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(publishWithoutImage.status).toBe(400);
      expect(publishWithoutImage.body.code).toBe('IMAGES_REQUIRED_TO_PUBLISH');

      // Update own draft
      const updateRes = await request(app)
        .patch(`/api/v1/rentals/${listingId}`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Casio FX-991EX Plus Calculator' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.item.title).toBe('Casio FX-991EX Plus Calculator');

      // Non-owner cannot edit or upload images
      const nonOwnerEdit = await request(app)
        .patch(`/api/v1/rentals/${listingId}`)
        .set('Authorization', `Bearer ${other.token}`)
        .send({ title: 'Hijacked Title' });
      expect(nonOwnerEdit.status).toBe(403);
      expect(nonOwnerEdit.body.code).toBe('NOT_LISTING_OWNER');

      // Upload image to draft
      const uploadRes = await request(app)
        .post(`/api/v1/rentals/${listingId}/images`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('images', VALID_JPEG_BUFFER, { filename: 'calc.jpg', contentType: 'image/jpeg' });
      expect(uploadRes.status).toBe(200);
      expect(uploadRes.body.data.item.images).toHaveLength(1);

      // Publish valid listing
      const publishRes = await request(app)
        .patch(`/api/v1/rentals/${listingId}/publish`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(publishRes.status).toBe(200);
      expect(publishRes.body.data.item.status).toBe('ACTIVE');

      // Pause active listing
      const pauseRes = await request(app)
        .patch(`/api/v1/rentals/${listingId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'PAUSED' });
      expect(pauseRes.status).toBe(200);
      expect(pauseRes.body.data.item.status).toBe('PAUSED');

      // Resume paused listing
      const resumeRes = await request(app)
        .patch(`/api/v1/rentals/${listingId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'ACTIVE' });
      expect(resumeRes.status).toBe(200);
      expect(resumeRes.body.data.item.status).toBe('ACTIVE');

      // Archive listing (soft delete)
      const archiveRes = await request(app)
        .delete(`/api/v1/rentals/${listingId}`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(archiveRes.status).toBe(200);
      expect(archiveRes.body.data.item.status).toBe('ARCHIVED');

      // Archived listing cannot be modified or resumed
      const editArchived = await request(app)
        .patch(`/api/v1/rentals/${listingId}`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Updated After Archive' });
      expect(editArchived.status).toBe(400);
      expect(editArchived.body.code).toBe('ARCHIVED_LISTING_IMMUTABLE');

      const resumeArchived = await request(app)
        .patch(`/api/v1/rentals/${listingId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'ACTIVE' });
      expect(resumeArchived.status).toBe(400);
    });
  });

  describe('Search, Filters, Sorting, Pagination & College Isolation', () => {
    it('filters, searches, sorts, paginates, hides private fields, and enforces strict college isolation', async () => {
      const studentA1 = await createStudentWithToken({
        fullName: 'Alpha Owner',
        email: 'a1@alpha.ac.in',
        collegeId: collegeA._id,
        studentId: 'ALP-101',
      });
      const studentA2 = await createStudentWithToken({
        fullName: 'Alpha Buyer',
        email: 'a2@alpha.ac.in',
        collegeId: collegeA._id,
        studentId: 'ALP-102',
      });
      const studentB = await createStudentWithToken({
        fullName: 'Beta Owner',
        email: 'b1@beta.edu.in',
        collegeId: collegeB._id,
        studentId: 'BET-201',
      });

      const dummyImg = [
        {
          url: '/uploads/rentals/demo.jpg',
          publicId: 'rentals/demo.jpg',
          storageProvider: 'local',
          alt: 'Demo item',
        },
      ];

      await RentalItem.create([
        {
          ownerId: studentA1.user._id,
          collegeId: collegeA._id,
          ...buildValidRentalPayload({
            title: 'Canon EOS 1500D DSLR Camera',
            description: 'Ideal for college fest photography and media club shoots.',
            category: 'PHOTOGRAPHY',
            brand: 'Canon',
            condition: 'LIKE_NEW',
            pricing: { perDayPaise: 30000, perWeekPaise: 150000 },
          }),
          images: dummyImg,
          status: 'ACTIVE',
        },
        {
          ownerId: studentA1.user._id,
          collegeId: collegeA._id,
          ...buildValidRentalPayload({
            title: 'Engineering Drafter & Scale Set',
            description: 'Precision mini drafter for first year engineering drawing labs.',
            category: 'ENGINEERING',
            brand: 'Staedtler',
            condition: 'GOOD',
            pricing: { perDayPaise: 4000 },
          }),
          images: dummyImg,
          status: 'ACTIVE',
        },
        {
          ownerId: studentA1.user._id,
          collegeId: collegeA._id,
          ...buildValidRentalPayload({
            title: 'White Chemistry Lab Coat',
            description: 'Clean cotton lab coat required for chemistry practicals.',
            category: 'LABORATORY',
            brand: 'CampusGear',
            condition: 'NEW',
            pricing: { perDayPaise: 2500 },
          }),
          images: dummyImg,
          status: 'ACTIVE',
        },
        {
          ownerId: studentA1.user._id,
          collegeId: collegeA._id,
          ...buildValidRentalPayload({
            title: 'Hidden Draft Tripod',
            description: 'Draft tripod should never appear in marketplace results.',
            category: 'PHOTOGRAPHY',
            pricing: { perDayPaise: 5000 },
          }),
          images: dummyImg,
          status: 'DRAFT',
        },
      ]);

      const betaListing = await RentalItem.create({
        ownerId: studentB.user._id,
        collegeId: collegeB._id,
        ...buildValidRentalPayload({
          title: 'Beta College Arduino Kit',
          description: 'Exclusive to Beta College students only.',
          category: 'ELECTRONICS',
          pricing: { perDayPaise: 6000 },
        }),
        images: dummyImg,
        status: 'ACTIVE',
      });

      // College A student sees only College A ACTIVE items (3 items)
      const allA = await request(app)
        .get('/api/v1/rentals')
        .set('Authorization', `Bearer ${studentA2.token}`);
      expect(allA.status).toBe(200);
      expect(allA.body.data.items).toHaveLength(3);
      expect(allA.body.data.items.some((i) => i.title.includes('Beta College'))).toBe(false);
      expect(allA.body.data.items.some((i) => i.title.includes('Hidden Draft'))).toBe(false);
      // Owner email and passwordHash must never leak
      expect(allA.body.data.items[0].owner.email).toBeUndefined();
      expect(allA.body.data.items[0].owner.passwordHash).toBeUndefined();

      // Search by title
      const searchTitle = await request(app)
        .get('/api/v1/rentals?search=DSLR')
        .set('Authorization', `Bearer ${studentA2.token}`);
      expect(searchTitle.body.data.items).toHaveLength(1);

      // Search by description (with special characters safely handled)
      const searchDesc = await request(app)
        .get('/api/v1/rentals?search=practicals')
        .set('Authorization', `Bearer ${studentA2.token}`);
      expect(searchDesc.body.data.items).toHaveLength(1);
      expect(searchDesc.body.data.items[0].category).toBe('LABORATORY');

      // Filter by category, condition, and price range
      const filtered = await request(app)
        .get('/api/v1/rentals?category=ENGINEERING&condition=GOOD&minPrice=3000&maxPrice=5000')
        .set('Authorization', `Bearer ${studentA2.token}`);
      expect(filtered.body.data.items).toHaveLength(1);

      // Sort by price_asc
      const sortedAsc = await request(app)
        .get('/api/v1/rentals?sort=price_asc')
        .set('Authorization', `Bearer ${studentA2.token}`);
      const prices = sortedAsc.body.data.items.map((i) => i.pricing.perDayPaise);
      expect(prices).toEqual([2500, 4000, 30000]);

      // Pagination
      const page1 = await request(app)
        .get('/api/v1/rentals?sort=price_asc&page=1&limit=2')
        .set('Authorization', `Bearer ${studentA2.token}`);
      expect(page1.body.data.items).toHaveLength(2);
      expect(page1.body.meta).toMatchObject({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
        hasNextPage: true,
        hasPreviousPage: false,
      });

      // Empty results
      const empty = await request(app)
        .get('/api/v1/rentals?search=NonExistentEquipmentXYZ')
        .set('Authorization', `Bearer ${studentA2.token}`);
      expect(empty.status).toBe(200);
      expect(empty.body.data.items).toHaveLength(0);

      // Direct cross-college ID access rejected
      const crossCollegeDetail = await request(app)
        .get(`/api/v1/rentals/${betaListing._id}`)
        .set('Authorization', `Bearer ${studentA2.token}`);
      expect(crossCollegeDetail.status).toBe(403);
      expect(crossCollegeDetail.body.code).toBe('COLLEGE_ACCESS_DENIED');
    });
  });

  describe('Image Upload Validation, Limits, Deletion & Failure Rollback', () => {
    it('enforces image types, size limits, 5-image cap, owner-only deletion, auto-pause, and rollback', async () => {
      const owner = await createStudentWithToken({
        fullName: 'Media Owner',
        email: 'media@alpha.ac.in',
        collegeId: collegeA._id,
        studentId: 'ALP-301',
      });
      const intruder = await createStudentWithToken({
        fullName: 'Intruder',
        email: 'intruder@alpha.ac.in',
        collegeId: collegeA._id,
        studentId: 'ALP-302',
      });

      const draft = await request(app)
        .post('/api/v1/rentals')
        .set('Authorization', `Bearer ${owner.token}`)
        .send(buildValidRentalPayload());
      const listingId = draft.body.data.item.id;

      // Reject SVG upload
      const svgRes = await request(app)
        .post(`/api/v1/rentals/${listingId}/images`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('images', Buffer.from('<svg></svg>'), {
          filename: 'bad.svg',
          contentType: 'image/svg+xml',
        });
      expect(svgRes.status).toBe(400);
      expect(svgRes.body.code).toBe('INVALID_IMAGE_TYPE');

      // Reject spoofed MIME with non-image content (magic byte check)
      const spoofedRes = await request(app)
        .post(`/api/v1/rentals/${listingId}/images`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('images', Buffer.from('not really a jpeg file at all'), {
          filename: 'fake.jpg',
          contentType: 'image/jpeg',
        });
      expect(spoofedRes.status).toBe(400);
      expect(spoofedRes.body.code).toBe('INVALID_IMAGE_CONTENT');

      // Reject > 5 MB file
      const hugeBuffer = Buffer.alloc(5 * 1024 * 1024 + 100, 0xff);
      const bigRes = await request(app)
        .post(`/api/v1/rentals/${listingId}/images`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('images', hugeBuffer, { filename: 'huge.jpg', contentType: 'image/jpeg' });
      expect(bigRes.status).toBe(400);
      expect(bigRes.body.code).toBe('FILE_TOO_LARGE');

      // Rollback partial uploads if storage provider fails partway through multi-image upload
      const deleteSpy = vi.spyOn(storageService, 'deleteImage');
      const uploadSpy = vi
        .spyOn(storageService, 'uploadImage')
        .mockResolvedValueOnce({
          url: '/uploads/rentals/part1.jpg',
          publicId: 'rentals/part1.jpg',
          storageProvider: 'local',
          alt: 'part1',
        })
        .mockRejectedValueOnce(new Error('Simulated Cloudinary timeout'));

      const partialFail = await request(app)
        .post(`/api/v1/rentals/${listingId}/images`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('images', VALID_JPEG_BUFFER, { filename: 'p1.jpg', contentType: 'image/jpeg' })
        .attach('images', VALID_PNG_BUFFER, { filename: 'p2.png', contentType: 'image/png' });
      expect(partialFail.status).toBe(500);
      expect(deleteSpy).toHaveBeenCalledTimes(1);

      uploadSpy.mockRestore();
      deleteSpy.mockRestore();

      // Upload 5 valid images (4 JPEG + 1 PNG)
      const fiveRes = await request(app)
        .post(`/api/v1/rentals/${listingId}/images`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('images', VALID_JPEG_BUFFER, { filename: '1.jpg', contentType: 'image/jpeg' })
        .attach('images', VALID_JPEG_BUFFER, { filename: '2.jpg', contentType: 'image/jpeg' })
        .attach('images', VALID_JPEG_BUFFER, { filename: '3.jpg', contentType: 'image/jpeg' })
        .attach('images', VALID_JPEG_BUFFER, { filename: '4.jpg', contentType: 'image/jpeg' })
        .attach('images', VALID_PNG_BUFFER, { filename: '5.png', contentType: 'image/png' });
      expect(fiveRes.status).toBe(200);
      expect(fiveRes.body.data.item.images).toHaveLength(5);

      // 6th image rejected
      const sixthRes = await request(app)
        .post(`/api/v1/rentals/${listingId}/images`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('images', VALID_JPEG_BUFFER, { filename: '6.jpg', contentType: 'image/jpeg' });
      expect(sixthRes.status).toBe(400);
      expect(sixthRes.body.code).toBe('MAX_IMAGES_EXCEEDED');

      const firstImgId = fiveRes.body.data.item.images[0].id;

      // Non-owner cannot delete image
      const intruderDelete = await request(app)
        .delete(`/api/v1/rentals/${listingId}/images/${firstImgId}`)
        .set('Authorization', `Bearer ${intruder.token}`);
      expect(intruderDelete.status).toBe(403);

      // Publish listing, then remove all images -> listing auto-pauses when 0 images remain
      await request(app)
        .patch(`/api/v1/rentals/${listingId}/publish`)
        .set('Authorization', `Bearer ${owner.token}`);

      for (const img of fiveRes.body.data.item.images) {
        const del = await request(app)
          .delete(`/api/v1/rentals/${listingId}/images/${img.id}`)
          .set('Authorization', `Bearer ${owner.token}`);
        expect(del.status).toBe(200);
      }

      const finalListing = await RentalItem.findById(listingId);
      expect(finalListing.images).toHaveLength(0);
      expect(finalListing.status).toBe('PAUSED');
    });
  });
});
