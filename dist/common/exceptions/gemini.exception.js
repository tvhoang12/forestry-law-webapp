"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GeminiException = void 0;
const common_1 = require("@nestjs/common");
class GeminiException extends common_1.HttpException {
    constructor(message, status, httpStatusCode, details) {
        const errorBody = {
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
    static quotaExceeded(message, plan, dailyLimit, usedToday) {
        return new GeminiException(message, 'RESOURCE_EXHAUSTED', common_1.HttpStatus.TOO_MANY_REQUESTS, [
            {
                reason: 'RATE_LIMIT_EXCEEDED',
                domain: 'forestry-law-ai',
                metadata: {
                    plan,
                    dailyLimit: String(dailyLimit),
                    usedToday: String(usedToday),
                },
            },
        ]);
    }
    static subscriptionExpired(message) {
        return new GeminiException(message, 'PERMISSION_DENIED', common_1.HttpStatus.FORBIDDEN, [
            {
                reason: 'SUBSCRIPTION_EXPIRED',
                domain: 'forestry-law-ai',
            },
        ]);
    }
    static apiKeyExpired(message) {
        return new GeminiException(message, 'PERMISSION_DENIED', common_1.HttpStatus.FORBIDDEN, [
            {
                reason: 'API_KEY_EXPIRED',
                domain: 'forestry-law-ai',
            },
        ]);
    }
    static unauthenticated(message) {
        return new GeminiException(message, 'UNAUTHENTICATED', common_1.HttpStatus.UNAUTHORIZED, [
            {
                reason: 'UNAUTHENTICATED',
                domain: 'forestry-law-ai',
            },
        ]);
    }
}
exports.GeminiException = GeminiException;
//# sourceMappingURL=gemini.exception.js.map