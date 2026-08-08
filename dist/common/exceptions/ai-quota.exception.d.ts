import { HttpException, HttpStatus } from '@nestjs/common';
export interface AiErrorDetail {
    reason: string;
    domain?: string;
    metadata?: Record<string, any>;
}
export interface AiErrorResponse {
    error: {
        code: number;
        message: string;
        status: 'RESOURCE_EXHAUSTED' | 'PERMISSION_DENIED' | 'UNAUTHENTICATED' | 'INVALID_ARGUMENT' | 'INTERNAL';
        details?: AiErrorDetail[];
    };
}
export declare class AiQuotaException extends HttpException {
    constructor(message: string, status: 'RESOURCE_EXHAUSTED' | 'PERMISSION_DENIED' | 'UNAUTHENTICATED' | 'INVALID_ARGUMENT' | 'INTERNAL', httpStatusCode: HttpStatus, details?: AiErrorDetail[]);
    static quotaExceeded(message: string, plan: string, dailyLimit: number, usedToday: number): AiQuotaException;
    static subscriptionExpired(message: string): AiQuotaException;
    static apiKeyExpired(message: string): AiQuotaException;
    static unauthenticated(message: string): AiQuotaException;
}
