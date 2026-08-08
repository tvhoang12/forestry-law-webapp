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
exports.ApiKeyGuard = void 0;
const common_1 = require("@nestjs/common");
const api_key_service_1 = require("../../modules/api-key/api-key.service");
const api_key_util_1 = require("../utils/api-key.util");
let ApiKeyGuard = class ApiKeyGuard {
    constructor(apiKeyService) {
        this.apiKeyService = apiKeyService;
    }
    async canActivate(context) {
        const request = context.switchToHttp().getRequest();
        if (request.apiKey) {
            return true;
        }
        const rawKey = (0, api_key_util_1.extractApiKeyFromHeader)(request.headers);
        if (!rawKey) {
            throw new common_1.UnauthorizedException('API key is missing. Please provide a valid API key starting with "flapikey-" in Authorization (Bearer flapikey-...) or X-API-Key header.');
        }
        if (!(0, api_key_util_1.isValidApiKeyFormat)(rawKey)) {
            throw new common_1.UnauthorizedException('Invalid API key format. API key must strictly start with prefix "flapikey-".');
        }
        const validation = await this.apiKeyService.verifyApiKey(rawKey);
        if (!validation.isValid || !validation.keyRecord) {
            if (validation.statusCode === common_1.HttpStatus.FORBIDDEN) {
                throw new common_1.ForbiddenException(validation.message || 'API key is inactive or expired.');
            }
            throw new common_1.UnauthorizedException(validation.message || 'Invalid API key.');
        }
        request.apiKey = validation.keyRecord;
        return true;
    }
};
exports.ApiKeyGuard = ApiKeyGuard;
exports.ApiKeyGuard = ApiKeyGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [api_key_service_1.ApiKeyService])
], ApiKeyGuard);
//# sourceMappingURL=api-key.guard.js.map