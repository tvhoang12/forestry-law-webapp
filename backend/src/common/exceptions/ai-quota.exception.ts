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

/**
 * Standardized AI Service Exception structure (following Google AI API error conventions)
 */
export class AiQuotaException extends HttpException {
  constructor(
    message: string,
    status: 'RESOURCE_EXHAUSTED' | 'PERMISSION_DENIED' | 'UNAUTHENTICATED' | 'INVALID_ARGUMENT' | 'INTERNAL',
    httpStatusCode: HttpStatus,
    details?: AiErrorDetail[],
  ) {
    const errorBody: AiErrorResponse = {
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

  static quotaExceeded(message: string, plan: string, dailyLimit: number, usedToday: number): AiQuotaException {
    return new AiQuotaException(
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

  static subscriptionExpired(message: string): AiQuotaException {
    return new AiQuotaException(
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

  static apiKeyExpired(message: string): AiQuotaException {
    return new AiQuotaException(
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

  /** Khóa API gửi tới endpoint ngoài chatbot: khóa API chỉ dùng cho chatbot. */
  static apiKeyNotAllowed(message: string): AiQuotaException {
    return new AiQuotaException(
      message,
      'PERMISSION_DENIED',
      HttpStatus.FORBIDDEN,
      [
        {
          reason: 'API_KEY_NOT_ALLOWED',
          domain: 'forestry-law-ai',
        },
      ],
    );
  }

  static unauthenticated(message: string): AiQuotaException {
    return new AiQuotaException(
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
