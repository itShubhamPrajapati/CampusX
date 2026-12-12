import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AUTH_CONFIG, assertAuthSecretsConfigured } from '../config/auth.js';
import { env } from '../config/env.js';

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, AUTH_CONFIG.bcryptRounds);
}

export async function comparePassword(plainPassword, passwordHash) {
  return bcrypt.compare(plainPassword, passwordHash);
}

export function generateNumericOtp() {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashOtp({ email, purpose, otp }) {
  assertAuthSecretsConfigured();
  const normalizedEmail = String(email).trim().toLowerCase();
  return crypto
    .createHmac('sha256', env.OTP_PEPPER)
    .update(`${purpose}:${normalizedEmail}:${otp}`)
    .digest('hex');
}

export function verifyOtpHash({ email, purpose, otp, expectedHash }) {
  const actualHash = hashOtp({ email, purpose, otp });
  const actualBuf = Buffer.from(actualHash, 'hex');
  const expectedBuf = Buffer.from(String(expectedHash), 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function generateOpaqueToken() {
  return crypto.randomBytes(48).toString('hex');
}

export function hashOpaqueToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function signAccessToken(user) {
  assertAuthSecretsConfigured();
  return jwt.sign(
    {
      sub: String(user._id || user.id),
      role: user.role,
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    {
      expiresIn: AUTH_CONFIG.accessTokenExpiresIn,
      issuer: 'campusx-api',
    }
  );
}

export function verifyAccessToken(token) {
  assertAuthSecretsConfigured();
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'campusx-api',
  });
}
