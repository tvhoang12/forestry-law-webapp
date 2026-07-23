import { Request } from 'express';
export interface ApiKeyRecord {
    id: number;
    developerId: string;
    name: string;
    keyPrefix: string;
    keyHash: string;
    status: 'active' | 'revoked' | 'expired';
    expiresAt?: Date | null;
    lastUsedAt?: Date | null;
    createdAt: Date;
    revokedAt?: Date | null;
}
export interface ApiKeyLogRecord {
    id: number;
    keyId: number;
    endpoint: string;
    ipAddress?: string;
    userAgent?: string;
    statusCode: number;
    timestamp: Date;
}
export interface ApiKeyValidationResult {
    isValid: boolean;
    statusCode?: number;
    error?: string;
    message?: string;
    keyRecord?: ApiKeyRecord;
}
export interface RequestWithApiKey extends Request {
    apiKey?: ApiKeyRecord;
}
