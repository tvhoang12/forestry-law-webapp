import { HttpException, HttpStatus } from '@nestjs/common';
export interface GeminiErrorDetail {
    reason: string;
    domain?: string;
    metadata?: Record<string, any>;
}
export interface GeminiErrorResponse {
    error: {
        code: number;
        message: string;
        status: 'RESOURCE_EXHAUSTED' | 'PERMISSION_DENIED' | 'UNAUTHENTICATED' | 'INVALID_ARGUMENT' | 'INTERNAL';
        details?: GeminiErrorDetail[];
    };
}
export declare class GeminiException extends HttpException {
    constructor(message: string, status: 'RESOURCE_EXHAUSTED' | 'PERMISSION_DENIED' | 'UNAUTHENTICATED' | 'INVALID_ARGUMENT' | 'INTERNAL', httpStatusCode: HttpStatus, details?: GeminiErrorDetail[]);
    static quotaExceeded(message: string, plan: string, dailyLimit: number, usedToday: number): GeminiException;
    static subscriptionExpired(message: string): GeminiException;
    static apiKeyExpired(message: string): GeminiException;
    static unauthenticated(message: string): GeminiException;
}
