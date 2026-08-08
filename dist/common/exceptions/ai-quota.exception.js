"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiQuotaException = void 0;
const common_1 = require("@nestjs/common");
class AiQuotaException extends common_1.HttpException {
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
        return new AiQuotaException(message, 'RESOURCE_EXHAUSTED', common_1.HttpStatus.TOO_MANY_REQUESTS, [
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
        return new AiQuotaException(message, 'PERMISSION_DENIED', common_1.HttpStatus.FORBIDDEN, [
            {
                reason: 'SUBSCRIPTION_EXPIRED',
                domain: 'forestry-law-ai',
            },
        ]);
    }
    static apiKeyExpired(message) {
        return new AiQuotaException(message, 'PERMISSION_DENIED', common_1.HttpStatus.FORBIDDEN, [
            {
                reason: 'API_KEY_EXPIRED',
                domain: 'forestry-law-ai',
            },
        ]);
    }
    static unauthenticated(message) {
        return new AiQuotaException(message, 'UNAUTHENTICATED', common_1.HttpStatus.UNAUTHORIZED, [
            {
                reason: 'UNAUTHENTICATED',
                domain: 'forestry-law-ai',
            },
        ]);
    }
}
exports.AiQuotaException = AiQuotaException;
//# sourceMappingURL=ai-quota.exception.js.map