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
exports.ApiKeyEntity = void 0;
const swagger_1 = require("@nestjs/swagger");
class ApiKeyEntity {
}
exports.ApiKeyEntity = ApiKeyEntity;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 1, description: 'Unique API key ID' }),
    __metadata("design:type", Number)
], ApiKeyEntity.prototype, "id", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'dev_user_123', description: 'Developer or Client identifier' }),
    __metadata("design:type", String)
], ApiKeyEntity.prototype, "developerId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'Mobile App Client Key', description: 'Name or label for the API key' }),
    __metadata("design:type", String)
], ApiKeyEntity.prototype, "name", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'flapikey-a1b2c3d4', description: 'Public key prefix for display' }),
    __metadata("design:type", String)
], ApiKeyEntity.prototype, "keyPrefix", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'active', enum: ['active', 'revoked', 'expired'] }),
    __metadata("design:type", String)
], ApiKeyEntity.prototype, "status", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: '2027-01-01T00:00:00.000Z', required: false, nullable: true }),
    __metadata("design:type", Date)
], ApiKeyEntity.prototype, "expiresAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: '2026-07-23T10:00:00.000Z', required: false, nullable: true }),
    __metadata("design:type", Date)
], ApiKeyEntity.prototype, "lastUsedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: '2026-07-23T09:00:00.000Z' }),
    __metadata("design:type", Date)
], ApiKeyEntity.prototype, "createdAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ example: null, required: false, nullable: true }),
    __metadata("design:type", Date)
], ApiKeyEntity.prototype, "revokedAt", void 0);
//# sourceMappingURL=api-key.entity.js.map