import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_ROOT_DIR = path.resolve(__dirname, '../../../uploads');
const ALLOWED_LOCAL_SUBFOLDERS = new Set(['rentals', 'services', 'portfolios']);
export const PRIVATE_DISPUTES_UPLOAD_DIR = path.resolve(__dirname, '../../../private_uploads/disputes');
export const PRIVATE_SERVICE_ORDERS_UPLOAD_DIR = path.resolve(
  __dirname,
  '../../../private_uploads/service_orders'
);

export async function uploadToLocal(buffer, { extension = '.jpg', subfolder = 'rentals' } = {}) {
  const safeFolder = ALLOWED_LOCAL_SUBFOLDERS.has(subfolder) ? subfolder : 'rentals';
  const targetDir = path.join(UPLOADS_ROOT_DIR, safeFolder);
  await fs.mkdir(targetDir, { recursive: true });
  const safeExt = ['.jpg', '.png', '.webp'].includes(extension) ? extension : '.jpg';
  const fileName = `${crypto.randomUUID()}${safeExt}`;
  const fullPath = path.join(targetDir, fileName);

  await fs.writeFile(fullPath, buffer);

  return {
    url: `/uploads/${safeFolder}/${fileName}`,
    publicId: `${safeFolder}/${fileName}`,
    storageProvider: 'local',
  };
}

export async function deleteFromLocal(publicId) {
  if (!publicId) return;
  const raw = String(publicId);
  if (path.isAbsolute(raw) || raw.includes('..')) {
    throw new Error('Invalid local storage key');
  }
  const normalized = path.normalize(raw);
  const resolvedTarget = path.resolve(UPLOADS_ROOT_DIR, normalized);

  if (!resolvedTarget.startsWith(UPLOADS_ROOT_DIR + path.sep)) {
    throw new Error('Invalid local storage key');
  }

  try {
    await fs.unlink(resolvedTarget);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
}

function resolvePrivateEvidencePath(storageKey) {
  const safeName = path.basename(String(storageKey || '').trim());
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(safeName)) {
    throw new Error('Invalid private evidence key');
  }
  const resolved = path.resolve(PRIVATE_DISPUTES_UPLOAD_DIR, safeName);
  if (!resolved.startsWith(PRIVATE_DISPUTES_UPLOAD_DIR + path.sep)) {
    throw new Error('Private evidence path traversal rejected');
  }
  return { safeName, resolved };
}

export async function uploadPrivateEvidenceToLocal(buffer, { extension = '.jpg' } = {}) {
  await fs.mkdir(PRIVATE_DISPUTES_UPLOAD_DIR, { recursive: true });
  const safeExt = ['.jpg', '.png', '.webp'].includes(extension) ? extension : '.jpg';
  const fileName = `${crypto.randomUUID()}${safeExt}`;
  const fullPath = path.join(PRIVATE_DISPUTES_UPLOAD_DIR, fileName);
  await fs.writeFile(fullPath, buffer);
  return {
    storageKey: fileName,
    storageProvider: 'local',
  };
}

export async function readPrivateEvidenceFromLocal(storageKey) {
  const { resolved } = resolvePrivateEvidencePath(storageKey);
  return fs.readFile(resolved);
}

export async function deletePrivateEvidenceFromLocal(storageKey) {
  if (!storageKey) return;
  const { resolved } = resolvePrivateEvidencePath(storageKey);
  try {
    await fs.unlink(resolved);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
}

function resolvePrivateServiceOrderPath(storageKey) {
  const safeName = path.basename(String(storageKey || '').trim());
  if (!/^[a-f0-9-]+\.(jpg|png|webp|pdf|docx|pptx|xlsx)$/i.test(safeName)) {
    throw new Error('Invalid private service order file key');
  }
  const resolved = path.resolve(PRIVATE_SERVICE_ORDERS_UPLOAD_DIR, safeName);
  if (!resolved.startsWith(PRIVATE_SERVICE_ORDERS_UPLOAD_DIR + path.sep)) {
    throw new Error('Private service order file path traversal rejected');
  }
  return { safeName, resolved };
}

export async function uploadServiceOrderFileToLocal(buffer, { extension }) {
  await fs.mkdir(PRIVATE_SERVICE_ORDERS_UPLOAD_DIR, { recursive: true });
  const safeExt = ['.jpg', '.png', '.webp', '.pdf', '.docx', '.pptx', '.xlsx'].includes(
    extension?.toLowerCase()
  )
    ? extension.toLowerCase()
    : null;
  if (!safeExt) {
    throw new Error('Unsupported private service file extension');
  }
  const fileName = `${crypto.randomUUID()}${safeExt}`;
  const fullPath = path.join(PRIVATE_SERVICE_ORDERS_UPLOAD_DIR, fileName);
  await fs.writeFile(fullPath, buffer);
  return {
    storageKey: fileName,
    storageProvider: 'local',
  };
}

export async function readServiceOrderFileFromLocal(storageKey) {
  const { resolved } = resolvePrivateServiceOrderPath(storageKey);
  return fs.readFile(resolved);
}

export async function deleteServiceOrderFileFromLocal(storageKey) {
  if (!storageKey) return;
  const { resolved } = resolvePrivateServiceOrderPath(storageKey);
  try {
    await fs.unlink(resolved);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
}
