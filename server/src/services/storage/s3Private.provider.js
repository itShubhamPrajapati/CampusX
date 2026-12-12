import crypto from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env.js';

let s3ClientOverride = null;
let cachedS3Client = null;
let cachedSignature = '';

export function setS3ClientOverride(mockClient) {
  s3ClientOverride = mockClient;
}

export function clearS3ClientOverride() {
  s3ClientOverride = null;
}

function getS3Config() {
  return {
    bucket: process.env.PRIVATE_S3_BUCKET || env.PRIVATE_S3_BUCKET,
    region: process.env.PRIVATE_S3_REGION || env.PRIVATE_S3_REGION || 'auto',
    endpoint: process.env.PRIVATE_S3_ENDPOINT || env.PRIVATE_S3_ENDPOINT || '',
    accessKeyId: process.env.PRIVATE_S3_ACCESS_KEY_ID || env.PRIVATE_S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.PRIVATE_S3_SECRET_ACCESS_KEY || env.PRIVATE_S3_SECRET_ACCESS_KEY,
    forcePathStyle:
      process.env.PRIVATE_S3_FORCE_PATH_STYLE === 'true' || env.PRIVATE_S3_FORCE_PATH_STYLE,
    signedUrlTtlSeconds: Number(
      process.env.PRIVATE_SIGNED_URL_TTL_SECONDS || env.PRIVATE_SIGNED_URL_TTL_SECONDS || 120
    ),
  };
}

function assertConfiguredS3(cfg) {
  if (!cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey) {
    throw new Error('Private S3/R2 bucket and credentials are required when PRIVATE_STORAGE_PROVIDER=s3.');
  }
}

export function getPrivateS3Client() {
  if (s3ClientOverride) {
    return { client: s3ClientOverride, config: getS3Config() };
  }

  const cfg = getS3Config();
  assertConfiguredS3(cfg);

  const sig = `${cfg.region}|${cfg.endpoint}|${cfg.accessKeyId}|${cfg.forcePathStyle}`;
  if (!cachedS3Client || cachedSignature !== sig) {
    cachedS3Client = new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint || undefined,
      forcePathStyle: Boolean(cfg.forcePathStyle),
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
    cachedSignature = sig;
  }

  return { client: cachedS3Client, config: cfg };
}

async function streamToBuffer(body) {
  if (!body) return Buffer.alloc(0);
  if (Buffer.isBuffer(body)) return body;
  if (typeof body.transformToByteArray === 'function') {
    const arr = await body.transformToByteArray();
    return Buffer.from(arr);
  }
  const chunks = [];
  for await (const chunk of body) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function uploadPrivateObjectToS3(
  buffer,
  { prefix = 'disputes', extension = '.jpg', mimeType = 'application/octet-stream' } = {}
) {
  const safePrefix = prefix === 'service_orders' ? 'service_orders' : 'disputes';
  const safeExt = String(extension || '').toLowerCase().replace(/[^.a-z0-9]/g, '');
  const storageKey = `private/${safePrefix}/${crypto.randomUUID()}${safeExt}`;
  const { client, config } = getPrivateS3Client();

  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: storageKey,
      Body: buffer,
      ContentType: mimeType,
      CacheControl: 'private, no-store',
    })
  );

  return {
    storageKey,
    storageProvider: 's3',
  };
}

export async function readPrivateObjectFromS3(storageKey) {
  if (!storageKey || !String(storageKey).startsWith('private/')) {
    throw new Error('Invalid private S3 object key');
  }
  const { client, config } = getPrivateS3Client();
  const response = await client.send(
    new GetObjectCommand({
      Bucket: config.bucket,
      Key: storageKey,
    })
  );
  return streamToBuffer(response.Body);
}

export async function getSignedPrivateDownloadUrl(
  storageKey,
  { downloadFilename = null, responseContentType = null, expiresInSeconds = null } = {}
) {
  if (!storageKey || !String(storageKey).startsWith('private/')) {
    throw new Error('Invalid private S3 object key');
  }

  const { client, config } = getPrivateS3Client();
  const ttl = Math.min(300, Math.max(30, Number(expiresInSeconds || config.signedUrlTtlSeconds || 120)));

  if (typeof client.createPresignedGetUrl === 'function') {
    // Clean override hook for unit tests without real AWS network calls
    const url = await client.createPresignedGetUrl({
      bucket: config.bucket,
      key: storageKey,
      expiresIn: ttl,
      downloadFilename,
      responseContentType,
    });
    return { url, expiresInSeconds: ttl, storageProvider: 's3' };
  }

  const commandInput = {
    Bucket: config.bucket,
    Key: storageKey,
    ResponseCacheControl: 'private, no-store',
  };
  if (responseContentType) {
    commandInput.ResponseContentType = responseContentType;
  }
  if (downloadFilename) {
    const cleanName = String(downloadFilename).replace(/["\\]/g, '_');
    commandInput.ResponseContentDisposition = `attachment; filename="${cleanName}"`;
  }

  const url = await getSignedUrl(client, new GetObjectCommand(commandInput), {
    expiresIn: ttl,
  });

  return {
    url,
    expiresInSeconds: ttl,
    storageProvider: 's3',
  };
}

export async function deletePrivateObjectFromS3(storageKey) {
  if (!storageKey || !String(storageKey).startsWith('private/')) return;
  const { client, config } = getPrivateS3Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: config.bucket,
      Key: storageKey,
    })
  );
}
