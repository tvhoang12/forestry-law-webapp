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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiKeyController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const api_key_service_1 = require("./api-key.service");
const create_api_key_dto_1 = require("./dto/create-api-key.dto");
const api_key_entity_1 = require("./entities/api-key.entity");
let ApiKeyController = class ApiKeyController {
    constructor(apiKeyService) {
        this.apiKeyService = apiKeyService;
    }
    async generateApiKey(dto) {
        return this.apiKeyService.generateApiKey(dto);
    }
    async listDeveloperApiKeys(developerId) {
        return this.apiKeyService.listDeveloperApiKeys(developerId);
    }
    async revokeApiKey(id) {
        return this.apiKeyService.revokeApiKey(id);
    }
    async deleteApiKey(id) {
        return this.apiKeyService.deleteApiKey(id);
    }
    async getUsageLogs(keyId) {
        const numericKeyId = keyId ? Number(keyId) : undefined;
        return this.apiKeyService.getUsageLogs(numericKeyId);
    }
};
exports.ApiKeyController = ApiKeyController;
__decorate([
    (0, common_1.Post)('generate'),
    (0, swagger_1.ApiOperation)({
        summary: 'Generate a new API Key for developer',
        description: 'Creates a secure API Key with prefix "flapikey-". Returns the raw API key ONCE. Save it securely.',
    }),
    (0, swagger_1.ApiResponse)({
        status: 201,
        description: 'API key generated successfully.',
        schema: {
            example: {
                apiKey: 'flapikey-9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a',
                record: {
                    id: 1,
                    developerId: 'dev_user_123',
                    name: 'Production Chatbot Key',
                    keyPrefix: 'flapikey-9f8e7d6c',
                    status: 'active',
                    expiresAt: null,
                    lastUsedAt: null,
                    createdAt: '2026-07-23T10:00:00.000Z',
                    revokedAt: null,
                },
            },
        },
    }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_api_key_dto_1.CreateApiKeyDto]),
    __metadata("design:returntype", Promise)
], ApiKeyController.prototype, "generateApiKey", null);
__decorate([
    (0, common_1.Get)('developer/:developerId'),
    (0, swagger_1.ApiOperation)({ summary: 'List all API keys for a developer ID' }),
    (0, swagger_1.ApiResponse)({ status: 200, type: [api_key_entity_1.ApiKeyEntity] }),
    __param(0, (0, common_1.Param)('developerId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ApiKeyController.prototype, "listDeveloperApiKeys", null);
__decorate([
    (0, common_1.Post)(':id/revoke'),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke an existing API Key' }),
    (0, swagger_1.ApiResponse)({ status: 200, type: api_key_entity_1.ApiKeyEntity, description: 'API Key revoked successfully.' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", Promise)
], ApiKeyController.prototype, "revokeApiKey", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, swagger_1.ApiOperation)({ summary: 'Delete an API Key permanently' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'API key deleted successfully.' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", Promise)
], ApiKeyController.prototype, "deleteApiKey", null);
__decorate([
    (0, common_1.Get)('logs'),
    (0, swagger_1.ApiOperation)({ summary: 'Retrieve API Key usage logs' }),
    (0, swagger_1.ApiQuery)({ name: 'keyId', required: false, type: Number }),
    __param(0, (0, common_1.Query)('keyId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", Promise)
], ApiKeyController.prototype, "getUsageLogs", null);
exports.ApiKeyController = ApiKeyController = __decorate([
    (0, swagger_1.ApiTags)('API Key Management'),
    (0, common_1.Controller)('api-keys'),
    __metadata("design:paramtypes", [api_key_service_1.ApiKeyService])
], ApiKeyController);
//# sourceMappingURL=api-key.controller.js.map