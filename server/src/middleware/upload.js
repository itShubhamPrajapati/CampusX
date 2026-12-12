import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE_BYTES = env.MAX_IMAGE_SIZE_MB * 1024 * 1024;

export const rentalImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      return cb(
        new ApiError(
          400,
          'Unsupported image format. Please upload JPEG, PNG, or WebP images only.',
          'INVALID_IMAGE_TYPE'
        )
      );
    }
    return cb(null, true);
  },
});

const MAX_EVIDENCE_BYTES = env.MAX_DISPUTE_EVIDENCE_IMAGE_SIZE_MB * 1024 * 1024;

export const disputeEvidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_EVIDENCE_BYTES,
    files: env.MAX_DISPUTE_EVIDENCE_IMAGES,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      return cb(
        new ApiError(
          400,
          'Unsupported evidence image format. Only JPEG, PNG, and WebP images are permitted.',
          'INVALID_IMAGE_TYPE'
        )
      );
    }
    return cb(null, true);
  },
});

const ALLOWED_SERVICE_FILE_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.pptx',
  '.xlsx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

const ALLOWED_SERVICE_FILE_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const serviceOrderFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_SERVICE_ORDER_FILE_SIZE_MB * 1024 * 1024,
    files: env.MAX_SERVICE_ORDER_FILES,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    if (!ALLOWED_SERVICE_FILE_EXTENSIONS.has(ext) || !ALLOWED_SERVICE_FILE_MIMES.has(file.mimetype)) {
      return cb(
        new ApiError(
          400,
          'Unsupported file format. Only PDF, DOCX, PPTX, XLSX, PNG, JPG, JPEG, and WebP files are allowed.',
          'INVALID_SERVICE_FILE_TYPE'
        )
      );
    }
    return cb(null, true);
  },
});
