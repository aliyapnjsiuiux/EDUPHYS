import { createHash, randomBytes } from 'node:crypto';
import { Buffer } from 'node:buffer';

export function createOpaqueToken() {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function isValidEmail(email) {
  return typeof email === 'string'
    && email.length <= 190
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isValidPassword(password) {
  return typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password, 'utf8') <= 72;
}
