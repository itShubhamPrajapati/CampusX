import crypto from 'node:crypto';
import path from 'node:path';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { deleteFromCloudinary, uploadToCloudinary } from './cloudinary.provider.js';
import {
  deletePrivateObjectFromS3,
  getSignedPrivateDownloadUrl,
  readPrivateObjectFromS3,
  uploadPrivateObjectToS3,
} from './s3Private.provider.js';
import {
  deleteFromLocal,
  deletePrivateEvidenceFromLocal,
  deleteServiceOrderFileFromLocal,
  readPrivateEvidenceFromLocal,
  readServiceOrderFileFromLocal,
  uploadPrivateEvidenceToLocal,
  uploadServiceOrderFileToLocal,
  uploadToLocal,
} from './local.provider.js';

const OFFICE_MIME_MAP = {
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export function detectServiceOrderFileFormat(buffer, originalName = '', mimeType = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return null;
  }

  const ext = path.extname(String(originalName || '')).toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    const detectedImg = detectImageFormat(buffer);
    if (!detectedImg) return null;
    if (ext === '.png' && detectedImg.extension !== '.png') return null;
    if (ext === '.webp' && detectedImg.extension !== '.webp') return null;
    if ((ext === '.jpg' || ext === '.jpeg') && detectedImg.extension !== '.jpg') return null;
    return detectedImg;
  }

  if (ext === '.pdf') {
    if (
      buffer.length >= 5 &&
      buffer.subarray(0, 5).toString('ascii') === '%PDF-' &&
      (!mimeType || mimeType === 'application/pdf')
    ) {
      return { mime: 'application/pdf', extension: '.pdf' };
    }
    return null;
  }

  if (OFFICE_MIME_MAP[ext]) {
    // OpenXML files are PKZIP containers (50 4B 03 04 or empty archive 50 4B 05 06)
    const isZipHeader =
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      ((buffer[2] === 0x03 && buffer[3] === 0x04) || (buffer[2] === 0x05 && buffer[3] === 0x06));
    if (!isZipHeader) return null;
    return {
      mime: OFFICE_MIME_MAP[ext],
      extension: ext,
    };
  }

  return null;
}

export function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', extension: '.jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', extension: '.png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', extension: '.webp' };
  }

  return null;
}

export function getActiveStorageProvider() {
  return process.env.IMAGE_STORAGE_PROVIDER || env.IMAGE_STORAGE_PROVIDER || 'local';
}

export function getActivePrivateStorageProvider() {
  return process.env.PRIVATE_STORAGE_PROVIDER || env.PRIVATE_STORAGE_PROVIDER || 'local';
}

function getEffectiveAppEnv() {
  return process.env.APP_ENV || env.APP_ENV || 'development';
}

export const storageService = {
  async uploadImage(file, { alt = '', folder = 'rentals' } = {}) {
    const detected = detectImageFormat(file?.buffer);
    if (!detected) {
      throw new ApiError(
        400,
        'Invalid image file content. Only JPEG, PNG, and WebP images are permitted.',
        'INVALID_IMAGE_CONTENT'
      );
    }

    const provider = getActiveStorageProvider();
    const uploaded =
      provider === 'cloudinary'
        ? await uploadToCloudinary(file.buffer, { folder: `campusx/${folder}` })
        : await uploadToLocal(file.buffer, { extension: detected.extension, subfolder: folder });

    return {
      ...uploaded,
      alt: String(alt || '').trim().slice(0, 150),
    };
  },

  async uploadMultipleImages(files = [], { altPrefix = '', folder = 'rentals' } = {}) {
    const uploaded = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const result = await this.uploadImage(files[i], {
          alt: altPrefix ? `${altPrefix} (${i + 1})` : '',
          folder,
        });
        uploaded.push(result);
      }
      return uploaded;
    } catch (error) {
      // Roll back any already-uploaded images if a multi-file upload fails partway through.
      await Promise.allSettled(uploaded.map((img) => this.deleteImage(img)));
      throw error;
    }
  },

  async deleteImage(image) {
    if (!image?.publicId) return;
    const provider = image.storageProvider || getActiveStorageProvider();

    if (provider === 'cloudinary') {
      await deleteFromCloudinary(image.publicId);
    } else {
      await deleteFromLocal(image.publicId);
    }
  },

  async uploadPrivateEvidence(file, { uploadedById } = {}) {
    const detected = detectImageFormat(file?.buffer);
    if (!detected) {
      throw new ApiError(
        400,
        'Invalid evidence file content. Only JPEG, PNG, and WebP images are permitted.',
        'INVALID_IMAGE_CONTENT'
      );
    }

    const privateProvider = getActivePrivateStorageProvider();
    const evidenceId = crypto.randomUUID();
    const uploadedAt = new Date();

    if (privateProvider === 's3') {
      const s3Saved = await uploadPrivateObjectToS3(file.buffer, {
        prefix: 'disputes',
        extension: detected.extension,
        mimeType: detected.mime,
      });
      return {
        evidenceId,
        storageProvider: 's3',
        storageKey: s3Saved.storageKey,
        mimeType: detected.mime,
        sizeBytes: file.buffer.length,
        uploadedById,
        uploadedAt,
      };
    }

    if (getEffectiveAppEnv() === 'production') {
      throw new ApiError(
        501,
        'Private dispute evidence storage requires PRIVATE_STORAGE_PROVIDER=s3 in production.',
        'PRIVATE_FILE_STORE_REQUIRED'
      );
    }

    const localSaved = await uploadPrivateEvidenceToLocal(file.buffer, {
      extension: detected.extension,
    });
    return {
      evidenceId,
      storageProvider: 'local',
      storageKey: localSaved.storageKey,
      mimeType: detected.mime,
      sizeBytes: file.buffer.length,
      uploadedById,
      uploadedAt,
    };
  },

  async uploadMultiplePrivateEvidence(files = [], { uploadedById } = {}) {
    if (!Array.isArray(files) || files.length === 0) {
      return [];
    }

    const uploaded = [];
    try {
      for (const file of files) {
        const saved = await this.uploadPrivateEvidence(file, { uploadedById });
        uploaded.push(saved);
      }
      return uploaded;
    } catch (error) {
      await Promise.allSettled(uploaded.map((ev) => this.deletePrivateEvidence(ev)));
      throw error;
    }
  },

  async readPrivateEvidenceBuffer(evidence) {
    if (!evidence?.storageKey) {
      throw new ApiError(404, 'Evidence file not found.', 'EVIDENCE_NOT_FOUND');
    }

    if (evidence.storageProvider === 'local') {
      return readPrivateEvidenceFromLocal(evidence.storageKey);
    }

    if (evidence.storageProvider === 's3') {
      return readPrivateObjectFromS3(evidence.storageKey);
    }

    throw new ApiError(
      501,
      'Remote evidence streaming requires PRIVATE_STORAGE_PROVIDER=s3.',
      'REMOTE_EVIDENCE_NOT_CONFIGURED'
    );
  },

  async getSignedPrivateEvidenceDownload(evidence) {
    if (!evidence?.storageKey) {
      throw new ApiError(404, 'Evidence file not found.', 'EVIDENCE_NOT_FOUND');
    }
    if (evidence.storageProvider !== 's3') {
      throw new ApiError(
        400,
        'Signed download URLs are only issued for private S3/R2 object storage.',
        'SIGNED_URL_UNSUPPORTED_PROVIDER'
      );
    }
    return getSignedPrivateDownloadUrl(evidence.storageKey, {
      responseContentType: evidence.mimeType,
    });
  },

  async deletePrivateEvidence(evidence) {
    if (!evidence?.storageKey) return;
    if (evidence.storageProvider === 's3') {
      await deletePrivateObjectFromS3(evidence.storageKey);
    } else if (evidence.storageProvider === 'cloudinary') {
      await deleteFromCloudinary(evidence.storageKey);
    } else {
      await deletePrivateEvidenceFromLocal(evidence.storageKey);
    }
  },

  async uploadPrivateServiceFile(file, { uploadedById } = {}) {
    const detected = detectServiceOrderFileFormat(
      file?.buffer,
      file?.originalname,
      file?.mimetype
    );
    if (!detected) {
      throw new ApiError(
        400,
        'Unsupported or invalid file content. Allowed formats: PDF, DOCX, PPTX, XLSX, PNG, JPG, JPEG, WebP.',
        'INVALID_SERVICE_FILE_CONTENT'
      );
    }

    const privateProvider = getActivePrivateStorageProvider();
    const cleanOriginalName = path
      .basename(String(file.originalname || `deliverable${detected.extension}`))
      .replace(/[^\w.\- ()]/g, '_')
      .slice(0, 180);

    if (privateProvider === 's3') {
      const s3Saved = await uploadPrivateObjectToS3(file.buffer, {
        prefix: 'service_orders',
        extension: detected.extension,
        mimeType: detected.mime,
      });
      return {
        fileId: crypto.randomUUID(),
        storageProvider: 's3',
        storageKey: s3Saved.storageKey,
        originalName: cleanOriginalName,
        mimeType: detected.mime,
        sizeBytes: file.buffer.length,
        uploadedById,
        uploadedAt: new Date(),
      };
    }

    if (getEffectiveAppEnv() === 'production') {
      throw new ApiError(
        501,
        'Private service deliverable storage requires PRIVATE_STORAGE_PROVIDER=s3 in production.',
        'PRIVATE_FILE_STORE_REQUIRED'
      );
    }

    const localSaved = await uploadServiceOrderFileToLocal(file.buffer, {
      extension: detected.extension,
    });

    return {
      fileId: crypto.randomUUID(),
      storageProvider: 'local',
      storageKey: localSaved.storageKey,
      originalName: cleanOriginalName,
      mimeType: detected.mime,
      sizeBytes: file.buffer.length,
      uploadedById,
      uploadedAt: new Date(),
    };
  },

  async uploadMultiplePrivateServiceFiles(files = [], { uploadedById } = {}) {
    if (!Array.isArray(files) || files.length === 0) {
      return [];
    }

    const uploaded = [];
    try {
      for (const file of files) {
        const saved = await this.uploadPrivateServiceFile(file, { uploadedById });
        uploaded.push(saved);
      }
      return uploaded;
    } catch (error) {
      await Promise.allSettled(uploaded.map((item) => this.deletePrivateServiceFile(item)));
      throw error;
    }
  },

  async readPrivateServiceFileBuffer(fileMeta) {
    if (!fileMeta?.storageKey) {
      throw new ApiError(404, 'Service order file not found.', 'FILE_NOT_FOUND');
    }
    if (fileMeta.storageProvider === 'local') {
      return readServiceOrderFileFromLocal(fileMeta.storageKey);
    }
    if (fileMeta.storageProvider === 's3') {
      return readPrivateObjectFromS3(fileMeta.storageKey);
    }
    throw new ApiError(
      501,
      'Remote private service file streaming requires PRIVATE_STORAGE_PROVIDER=s3.',
      'REMOTE_FILE_NOT_CONFIGURED'
    );
  },

  async getSignedPrivateServiceFileDownload(fileMeta) {
    if (!fileMeta?.storageKey) {
      throw new ApiError(404, 'Service order file not found.', 'FILE_NOT_FOUND');
    }
    if (fileMeta.storageProvider !== 's3') {
      throw new ApiError(
        400,
        'Signed download URLs are only issued for private S3/R2 object storage.',
        'SIGNED_URL_UNSUPPORTED_PROVIDER'
      );
    }
    return getSignedPrivateDownloadUrl(fileMeta.storageKey, {
      downloadFilename: fileMeta.originalName || 'deliverable',
      responseContentType: fileMeta.mimeType,
    });
  },

  async deletePrivateServiceFile(fileMeta) {
    if (!fileMeta?.storageKey) return;
    if (fileMeta.storageProvider === 's3') {
      await deletePrivateObjectFromS3(fileMeta.storageKey);
    } else if (fileMeta.storageProvider === 'local') {
      await deleteServiceOrderFileFromLocal(fileMeta.storageKey);
    }
  },
};
