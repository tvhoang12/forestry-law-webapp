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

export class GeminiException extends HttpException {
  constructor(
    message: string,
    status: 'RESOURCE_EXHAUSTED' | 'PERMISSION_DENIED' | 'UNAUTHENTICATED' | 'INVALID_ARGUMENT' | 'INTERNAL',
    httpStatusCode: HttpStatus,
    details?: GeminiErrorDetail[],
  ) {
    const errorBody: GeminiErrorResponse = {
      error: {
        code: httpStatusCode,
        message,
        status,
        details: details || [
          {
            reason: status,
            domain: 'forestry-law-ai',
          },
        ],
      },
    };
    super(errorBody, httpStatusCode);
  }

  static quotaExceeded(message: string, plan: string, dailyLimit: number, usedToday: number): GeminiException {
    return new GeminiException(
      message,
      'RESOURCE_EXHAUSTED',
      HttpStatus.TOO_MANY_REQUESTS,
      [
        {
          reason: 'RATE_LIMIT_EXCEEDED',
          domain: 'forestry-law-ai',
          metadata: {
            plan,
            dailyLimit: String(dailyLimit),
            usedToday: String(usedToday),
          },
        },
      ],
    );
  }

  static subscriptionExpired(message: string): GeminiException {
    return new GeminiException(
      message,
      'PERMISSION_DENIED',
      HttpStatus.FORBIDDEN,
      [
        {
          reason: 'SUBSCRIPTION_EXPIRED',
          domain: 'forestry-law-ai',
        },
      ],
    );
  }

  static apiKeyExpired(message: string): GeminiException {
    return new GeminiException(
      message,
      'PERMISSION_DENIED',
      HttpStatus.FORBIDDEN,
      [
        {
          reason: 'API_KEY_EXPIRED',
          domain: 'forestry-law-ai',
        },
      ],
    );
  }

  static unauthenticated(message: string): GeminiException {
    return new GeminiException(
      message,
      'UNAUTHENTICATED',
      HttpStatus.UNAUTHORIZED,
      [
        {
          reason: 'UNAUTHENTICATED',
          domain: 'forestry-law-ai',
        },
      ],
    );
  }
}
