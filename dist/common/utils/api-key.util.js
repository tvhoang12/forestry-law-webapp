"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.API_KEY_PREFIX = void 0;
exports.isValidApiKeyFormat = isValidApiKeyFormat;
exports.generateRawApiKey = generateRawApiKey;
exports.hashApiKey = hashApiKey;
exports.extractApiKeyFromHeader = extractApiKeyFromHeader;
const crypto = require("crypto");
exports.API_KEY_PREFIX = 'flapikey-';
function isValidApiKeyFormat(key) {
    if (!key || typeof key !== 'string') {
        return false;
    }
    return key.startsWith(exports.API_KEY_PREFIX) && key.length > exports.API_KEY_PREFIX.length;
}
function generateRawApiKey() {
    const randomBytes = crypto.randomBytes(24).toString('hex');
    const rawKey = `${exports.API_KEY_PREFIX}${randomBytes}`;
    const keyPrefix = rawKey.substring(0, 16);
    const keyHash = hashApiKey(rawKey);
    return {
        rawKey,
        keyPrefix,
        keyHash,
    };
}
function hashApiKey(key) {
    return crypto.createHash('sha256').update(key).digest('hex');
}
function extractApiKeyFromHeader(headers) {
    const authHeader = headers['authorization'] || headers['Authorization'];
    if (authHeader && typeof authHeader === 'string') {
        if (authHeader.startsWith('Bearer ')) {
            const token = authHeader.substring(7).trim();
            if (token.startsWith(exports.API_KEY_PREFIX)) {
                return token;
            }
        }
    }
    const customHeader = headers['x-api-key'] ||
        headers['X-API-Key'] ||
        headers['x-api-key'.toLowerCase()];
    if (customHeader && typeof customHeader === 'string') {
        return customHeader.trim();
    }
    return null;
}
//# sourceMappingURL=api-key.util.js.map