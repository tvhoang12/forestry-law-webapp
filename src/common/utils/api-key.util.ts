import * as crypto from 'crypto';

export const API_KEY_PREFIX = 'flapikey-';

/**
 * Validates whether an API key strictly starts with the 'flapikey-' prefix.
 */
export function isValidApiKeyFormat(key?: string): boolean {
  if (!key || typeof key !== 'string') {
    return false;
  }
  return key.startsWith(API_KEY_PREFIX) && key.length > API_KEY_PREFIX.length;
}

/**
 * Generates a secure API key with the mandatory 'flapikey-' prefix.
 * Output format: flapikey-<48 hex chars>
 */
export function generateRawApiKey(): { rawKey: string; keyPrefix: string; keyHash: string } {
  const randomBytes = crypto.randomBytes(24).toString('hex');
  const rawKey = `${API_KEY_PREFIX}${randomBytes}`;
  const keyPrefix = rawKey.substring(0, 16);
  const keyHash = hashApiKey(rawKey);

  return {
    rawKey,
    keyPrefix,
    keyHash,
  };
}

/**
 * Hashes an API key using SHA-256 for secure DB storage and comparison.
 */
export function hashApiKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex');
}

/**
 * Extracts API key from request headers:
 * 1. Authorization: Bearer flapikey-...
 * 2. X-API-Key: flapikey-...
 */
export function extractApiKeyFromHeader(headers: Record<string, string | string[] | undefined>): string | null {
  const authHeader = headers['authorization'] || headers['Authorization'];

  if (authHeader && typeof authHeader === 'string') {
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7).trim();
      if (token.startsWith(API_KEY_PREFIX)) {
        return token;
      }
    }
  }

  const customHeader =
    headers['x-api-key'] ||
    headers['X-API-Key'] ||
    headers['x-api-key'.toLowerCase()];

  if (customHeader && typeof customHeader === 'string') {
    return customHeader.trim();
  }

  return null;
}
