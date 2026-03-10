// ============================================
// AutoGuard AI - Encryption Module
// ============================================

import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;
const SALT_LENGTH = 32;

// In production, keys should be stored in a secure key management service (KMS)
// This is a simplified implementation for demonstration
let masterKey: Buffer | null = null;

/**
 * Initialize encryption with a master key
 * In production, this should load from environment or KMS
 */
export function initEncryption(key?: string): void {
  if (key) {
    masterKey = Buffer.from(key, 'hex');
  } else if (process.env.ENCRYPTION_KEY) {
    masterKey = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
  } else {
    // Generate a new key for development (NOT for production!)
    if (process.env.NODE_ENV === 'production') {
      throw new Error('ENCRY_KEY must be set in production');
    }
    masterKey = crypto.randomBytes(32);
    console.warn('WARNING: Using generated encryption key. Set ENCRYPTION_KEY for persistence.');
  }
}

/**
 * Derive a key from the master key with a salt
 */
function deriveKey(salt: Buffer): Buffer {
  if (!masterKey) {
    throw new Error('Encryption not initialized');
  }
  return crypto.pbkdf2Sync(masterKey, salt, 100000, 32, 'sha256');
}

/**
 * Encrypt a string value
 * Returns a base64 encoded string containing salt + iv + authTag + ciphertext
 */
export function encrypt(plaintext: string): string {
  if (!masterKey) {
    initEncryption();
  }

  const salt = crypto.randomBytes(SALT_LENGTH);
  const key = deriveKey(salt);
  const iv = crypto.randomBytes(IV_LENGTH);
  
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final()
  ]);
  
  const authTag = cipher.getAuthTag();
  
  // Format: salt (32) + iv (16) + authTag (16) + encrypted
  const result = Buffer.concat([salt, iv, authTag, encrypted]);
  
  return result.toString('base64');
}

/**
 * Decrypt an encrypted string
 * Expects a base64 encoded string from the encrypt function
 */
export function decrypt(encryptedData: string): string {
  if (!masterKey) {
    initEncryption();
  }

  const data = Buffer.from(encryptedData, 'base64');
  
  const salt = data.subarray(0, SALT_LENGTH);
  const iv = data.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
  const authTag = data.subarray(
    SALT_LENGTH + IV_LENGTH,
    SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH
  );
  const encrypted = data.subarray(SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH);
  
  const key = deriveKey(salt);
  
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  
  try {
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final()
    ]);
    
    return decrypted.toString('utf8');
  } catch (error) {
    throw new Error('Decryption failed: data may be corrupted or tampered');
  }
}

/**
 * Hash a value using SHA-256
 */
export function hash(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/**
 * Hash a password with salt using bcrypt-like approach
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha256').toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verify a password against a stored hash
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hash] = storedHash.split(':');
  if (!salt || !hash) return false;
  
  const verifyHash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha256').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(verifyHash));
}

/**
 * Generate a secure random token
 */
export function generateToken(length: number = 32): string {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Generate a secure API key
 */
export function generateSecureApiKey(): string {
  const prefix = 'ag-live-';
  const key = crypto.randomBytes(24).toString('base64url');
  return `${prefix}${key}`;
}

/**
 * Generate key prefix for identification (first 12 chars)
 */
export function getKeyPrefix(apiKey: string): string {
  return apiKey.substring(0, 12);
}

/**
 * Hash an API key for storage
 */
export function hashApiKey(apiKey: string): string {
  return hash(apiKey);
}

/**
 * Constant-time comparison for API keys
 */
export function compareApiKey(providedKey: string, storedHash: string): boolean {
  const providedHash = hash(providedKey);
  return crypto.timingSafeEqual(
    Buffer.from(providedHash),
    Buffer.from(storedHash)
  );
}

// Initialize on module load
initEncryption();

export default {
  initEncryption,
  encrypt,
  decrypt,
  hash,
  hashPassword,
  verifyPassword,
  generateToken,
  generateSecureApiKey,
  getKeyPrefix,
  hashApiKey,
  compareApiKey
};