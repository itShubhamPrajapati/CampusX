import fs from 'node:fs/promises';
import path from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { College } from '../src/models/College.js';
import { Service } from '../src/models/Service.js';
import { ServiceProviderProfile } from '../src/models/ServiceProviderProfile.js';
import { User } from '../src/models/User.js';
import { UPLOADS_ROOT_DIR } from '../src/services/storage/local.provider.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let replSet;

const TINY_VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c63f80f000101010018dd8db10000000049454e44ae426082',
  'hex'
);

async function createStudent({
  fullName,
  email,
  collegeId,
  studentId,
  verificationStatus = 'VERIFIED',
}) {
  const passwordHash = await hashPassword('StrongPassword123');
  const user = await User.create({
    fullName,
    email,
    passwordHash,
    collegeId,
    studentId,
    department: 'Computer Science',
    academicYear: 'THIRD_YEAR',
    role: 'STUDENT',
    emailVerifiedAt: new Date(),
    verificationStatus,
    accountStatus: 'ACTIVE',
  });
  return { user, token: signAccessToken(user) };
}

describe('Phase 6 Service Profiles, Service Models & Marketplace Search Suite', () => {
  let collegeA;
  let collegeB;
  let providerA;
  let buyerA;
  let pendingA;
  let studentB;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
    await fs.rm(path.join(UPLOADS_ROOT_DIR, 'services'), { recursive: true, force: true });
    await fs.rm(path.join(UPLOADS_ROOT_DIR, 'portfolios'), { recursive: true, force: true });
  });

  beforeEach(async () => {
    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      ServiceProviderProfile.deleteMany({}),
      Service.deleteMany({}),
    ]);

    collegeA = await College.create({
      name: 'Alpha Campus',
      emailDomains: ['alpha.ac.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });

    collegeB = await College.create({
      name: 'Beta Campus',
      emailDomains: ['beta.edu.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });

    providerA = await createStudent({
      fullName: 'Aarav Designer',
      email: 'aarav@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-101',
    });
    buyerA = await createStudent({
      fullName: 'Riya Buyer',
      email: 'riya@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-102',
    });
    pendingA = await createStudent({
      fullName: 'Pending Student',
      email: 'pending@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-103',
      verificationStatus: 'PENDING_VERIFICATION',
    });
    studentB = await createStudent({
      fullName: 'Beta Peer',
      email: 'peer@beta.edu.in',
      collegeId: collegeB._id,
      studentId: 'BET-201',
    });
  });

  it('validates Service model constraints and enforces unique ServiceProviderProfile per student', async () => {
    const validService = await Service.create({
      providerId: providerA.user._id,
      collegeId: collegeA._id,
      title: 'Clean Seminar PPT Designing',
      slug: 'clean-seminar-ppt-designing-abc123',
      description: 'Structured PowerPoint presentation design with clean typography and charts.',
      category: 'PRESENTATION_DESIGN',
      tags: ['ppt', 'slides'],
      pricing: { fixedPricePaise: 20000 },
      deliveryDays: 2,
      revisionsAllowed: 2,
      policyAccepted: true,
    });
    expect(validService.status).toBe('DRAFT');

    await expect(
      Service.create({
        providerId: providerA.user._id,
        collegeId: collegeA._id,
        title: 'Hi',
        slug: 'bad-title',
        description: 'Structured PowerPoint presentation design with clean typography and charts.',
        category: 'PRESENTATION_DESIGN',
        pricing: { fixedPricePaise: 20000 },
        deliveryDays: 2,
        revisionsAllowed: 2,
        policyAccepted: true,
      })
    ).rejects.toThrow();

    await expect(
      Service.create({
        providerId: providerA.user._id,
        collegeId: collegeA._id,
        title: 'Valid Service Title',
        slug: 'bad-cat',
        description: 'Structured PowerPoint presentation design with clean typography and charts.',
        category: 'EXAM_CHEATING',
        pricing: { fixedPricePaise: 20000 },
        deliveryDays: 2,
        revisionsAllowed: 2,
        policyAccepted: true,
      })
    ).rejects.toThrow();

    await expect(
      Service.create({
        providerId: providerA.user._id,
        collegeId: collegeA._id,
        title: 'Valid Service Title',
        slug: 'bad-price',
        description: 'Structured PowerPoint presentation design with clean typography and charts.',
        category: 'DESIGNING',
        pricing: { fixedPricePaise: 99999999 },
        deliveryDays: 35,
        revisionsAllowed: 7,
        policyAccepted: true,
      })
    ).rejects.toThrow();

    await ServiceProviderProfile.create({
      userId: providerA.user._id,
      collegeId: collegeA._id,
      headline: 'Senior UI & Slide Designer',
      skills: ['Figma', 'PowerPoint'],
    });
    await expect(
      ServiceProviderProfile.create({
        userId: providerA.user._id,
        collegeId: collegeA._id,
        headline: 'Duplicate Profile',
      })
    ).rejects.toThrow();
  });

  it('creates/updates provider profile, manages portfolio uploads, and enforces privacy & college isolation', async () => {
    // Pending student blocked
    expect(
      (
        await request(app)
          .post('/api/v1/service-profiles')
          .set('Authorization', `Bearer ${pendingA.token}`)
          .send({ headline: 'Pending Bio Test' })
      ).status
    ).toBe(403);

    const createRes = await request(app)
      .post('/api/v1/service-profiles')
      .set('Authorization', `Bearer ${providerA.token}`)
      .send({
        headline: 'PPT Designer & React UI Developer',
        bio: 'Building clean club decks and UI wireframes.',
        skills: ['PowerPoint', 'Figma', 'Canva', 'Figma'],
        isAvailable: true,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.profile.skills).toEqual(['PowerPoint', 'Figma', 'Canva']);

    const patchRes = await request(app)
      .patch('/api/v1/service-profiles/me')
      .set('Authorization', `Bearer ${providerA.token}`)
      .send({ bio: 'Updated portfolio bio for campus peers.' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.profile.bio).toContain('Updated portfolio');

    const portRes = await request(app)
      .post('/api/v1/service-profiles/me/portfolio')
      .set('Authorization', `Bearer ${providerA.token}`)
      .field('title', 'Hackathon Pitch Deck')
      .field('description', '20-slide minimalist pitch template')
      .attach('image', TINY_VALID_PNG, { filename: 'sample.png', contentType: 'image/png' });
    expect(portRes.status).toBe(201);
    expect(portRes.body.data.profile.portfolio).toHaveLength(1);

    // Same-college student can view public profile without email/studentId
    const pubRes = await request(app)
      .get(`/api/v1/service-profiles/${providerA.user._id}`)
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.profile.provider.fullName).toBe('Aarav Designer');
    expect(pubRes.body.data.profile.provider.email).toBeUndefined();
    expect(pubRes.body.data.profile.provider.studentId).toBeUndefined();

    // Cross-college student blocked
    const crossCollegeRes = await request(app)
      .get(`/api/v1/service-profiles/${providerA.user._id}`)
      .set('Authorization', `Bearer ${studentB.token}`);
    expect(crossCollegeRes.status).toBe(403);
  });

  it('supports DRAFT creation, image gate before publish, lifecycle transitions, search, filters, sort, pagination & college isolation', async () => {
    const createRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${providerA.token}`)
      .send({
        title: 'PPT Designing for Tech Seminars',
        category: 'PRESENTATION_DESIGN',
        description: 'Complete visual redesign of up to 15 seminar slides with clean diagrams.',
        tags: ['ppt', 'slides', 'seminar'],
        pricing: { fixedPricePaise: 20000 },
        deliveryDays: 2,
        revisionsAllowed: 2,
        requirementsPrompt: 'Share your topic and raw slide bullets.',
        policyAccepted: true,
      });
    expect(createRes.status).toBe(201);
    const serviceId = createRes.body.data.service.id;
    expect(createRes.body.data.service.status).toBe('DRAFT');

    // Cannot publish without image
    const earlyPub = await request(app)
      .patch(`/api/v1/services/${serviceId}/publish`)
      .set('Authorization', `Bearer ${providerA.token}`);
    expect(earlyPub.status).toBe(400);
    expect(earlyPub.body.code).toBe('SERVICE_THUMBNAIL_REQUIRED');

    // Upload showcase image
    const imgRes = await request(app)
      .post(`/api/v1/services/${serviceId}/images`)
      .set('Authorization', `Bearer ${providerA.token}`)
      .attach('images', TINY_VALID_PNG, { filename: 'ppt-cover.png', contentType: 'image/png' });
    expect(imgRes.status).toBe(200);
    expect(imgRes.body.data.service.thumbnailUrl).toContain('/uploads/services/');

    // Another student cannot edit/publish
    expect(
      (
        await request(app)
          .patch(`/api/v1/services/${serviceId}`)
          .set('Authorization', `Bearer ${buyerA.token}`)
          .send({ title: 'Hijacked Service' })
      ).status
    ).toBe(403);

    // Publish
    const pubRes = await request(app)
      .patch(`/api/v1/services/${serviceId}/publish`)
      .set('Authorization', `Bearer ${providerA.token}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.service.status).toBe('ACTIVE');

    // Create a second active service to verify price sort & filters
    const s2 = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${providerA.token}`)
      .send({
        title: 'Resume LaTeX Formatting Service',
        category: 'RESUME_PORTFOLIO',
        description: 'Clean single-page LaTeX ATS-friendly resume styling and proofreading.',
        tags: ['resume', 'latex'],
        pricing: { fixedPricePaise: 50000 },
        deliveryDays: 1,
        revisionsAllowed: 1,
        policyAccepted: true,
      });
    await request(app)
      .post(`/api/v1/services/${s2.body.data.service.id}/images`)
      .set('Authorization', `Bearer ${providerA.token}`)
      .attach('images', TINY_VALID_PNG, { filename: 'cv.png', contentType: 'image/png' });
    await request(app)
      .patch(`/api/v1/services/${s2.body.data.service.id}/publish`)
      .set('Authorization', `Bearer ${providerA.token}`);

    // Search + category + price filter + sort
    const searchRes = await request(app)
      .get('/api/v1/services?search=PPT&category=PRESENTATION_DESIGN&minPrice=10000&maxPrice=30000')
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.services).toHaveLength(1);
    expect(searchRes.body.data.services[0].id).toBe(serviceId);

    const sortRes = await request(app)
      .get('/api/v1/services?sort=price_desc&page=1&limit=1')
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(sortRes.status).toBe(200);
    expect(sortRes.body.data.services[0].pricing.fixedPricePaise).toBe(50000);
    expect(sortRes.body.meta.totalPages).toBe(2);

    // Cross-college student sees 0 College A services and cannot fetch College A detail
    const betaList = await request(app)
      .get('/api/v1/services')
      .set('Authorization', `Bearer ${studentB.token}`);
    expect(betaList.body.data.services).toHaveLength(0);
    expect(
      (
        await request(app)
          .get(`/api/v1/services/${serviceId}`)
          .set('Authorization', `Bearer ${studentB.token}`)
      ).status
    ).toBe(403);

    // Pause -> Resume -> Archive
    const pauseRes = await request(app)
      .patch(`/api/v1/services/${serviceId}/status`)
      .set('Authorization', `Bearer ${providerA.token}`)
      .send({ status: 'PAUSED' });
    expect(pauseRes.body.data.service.status).toBe('PAUSED');

    const resumeRes = await request(app)
      .patch(`/api/v1/services/${serviceId}/status`)
      .set('Authorization', `Bearer ${providerA.token}`)
      .send({ status: 'ACTIVE' });
    expect(resumeRes.body.data.service.status).toBe('ACTIVE');

    const archRes = await request(app)
      .delete(`/api/v1/services/${serviceId}`)
      .set('Authorization', `Bearer ${providerA.token}`);
    expect(archRes.body.data.service.status).toBe('ARCHIVED');

    // Archived service cannot be edited or resumed
    expect(
      (
        await request(app)
          .patch(`/api/v1/services/${serviceId}`)
          .set('Authorization', `Bearer ${providerA.token}`)
          .send({ title: 'Edit After Archive' })
      ).status
    ).toBe(409);
    expect(
      (
        await request(app)
          .patch(`/api/v1/services/${serviceId}/status`)
          .set('Authorization', `Bearer ${providerA.token}`)
          .send({ status: 'ACTIVE' })
      ).status
    ).toBe(409);
  });
});
