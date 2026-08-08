"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiKeyAuthMiddleware = void 0;
const common_1 = require("@nestjs/common");
const api_key_service_1 = require("../../modules/api-key/api-key.service");
const api_key_util_1 = require("../utils/api-key.util");
let ApiKeyAuthMiddleware = class ApiKeyAuthMiddleware {
    constructor(apiKeyService) {
        this.apiKeyService = apiKeyService;
    }
    async use(req, res, next) {
        const rawKey = (0, api_key_util_1.extractApiKeyFromHeader)(req.headers);
        if (!rawKey) {
            return res.status(common_1.HttpStatus.UNAUTHORIZED).json({
                error: {
                    code: common_1.HttpStatus.UNAUTHORIZED,
                    message: 'API key is missing. Please provide a valid API key starting with "flapikey-" in Authorization (Bearer flapikey-...) or X-API-Key header.',
                    status: 'UNAUTHENTICATED',
                    details: [{ reason: 'MISSING_API_KEY', domain: 'forestry-law-ai' }],
                },
            });
        }
        if (!(0, api_key_util_1.isValidApiKeyFormat)(rawKey)) {
            return res.status(common_1.HttpStatus.UNAUTHORIZED).json({
                error: {
                    code: common_1.HttpStatus.UNAUTHORIZED,
                    message: 'Invalid API key format. API key must strictly start with prefix "flapikey-".',
                    status: 'UNAUTHENTICATED',
                    details: [{ reason: 'INVALID_API_KEY_FORMAT', domain: 'forestry-law-ai' }],
                },
            });
        }
        const validation = await this.apiKeyService.verifyApiKey(rawKey);
        if (!validation.isValid || !validation.keyRecord) {
            const statusCode = validation.statusCode || common_1.HttpStatus.UNAUTHORIZED;
            const isExpired = validation.message?.toLowerCase().includes('expired');
            return res.status(statusCode).json({
                error: {
                    code: statusCode,
                    message: validation.message || 'Authentication failed.',
                    status: statusCode === common_1.HttpStatus.FORBIDDEN ? 'PERMISSION_DENIED' : 'UNAUTHENTICATED',
                    details: [{ reason: isExpired ? 'API_KEY_EXPIRED' : 'INVALID_API_KEY', domain: 'forestry-law-ai' }],
                },
            });
        }
        req.apiKey = validation.keyRecord;
        const endpoint = req.originalUrl || req.url;
        const ipAddress = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '';
        const userAgent = req.headers['user-agent'] || '';
        this.apiKeyService.logApiKeyUsage(validation.keyRecord.id, endpoint, ipAddress, userAgent, 200).catch(() => { });
        next();
    }
};
exports.ApiKeyAuthMiddleware = ApiKeyAuthMiddleware;
exports.ApiKeyAuthMiddleware = ApiKeyAuthMiddleware = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [api_key_service_1.ApiKeyService])
], ApiKeyAuthMiddleware);
//# sourceMappingURL=api-key-auth.middleware.js.map