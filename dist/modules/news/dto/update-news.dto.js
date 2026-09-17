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
exports.UpdateNewsDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
class UpdateNewsDto {
}
exports.UpdateNewsDto = UpdateNewsDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        example: 'Cập nhật tiêu đề bài viết',
        description: 'Tiêu đề bài viết tin tức',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'Tiêu đề phải là chuỗi ký tự' }),
    __metadata("design:type", String)
], UpdateNewsDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        example: 'Cập nhật nội dung chi tiết bài viết...',
        description: 'Nội dung bài viết tin tức',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'Nội dung phải là chuỗi ký tự' }),
    __metadata("design:type", String)
], UpdateNewsDto.prototype, "content", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        example: 'https://images.unsplash.com/photo-1542273917363-3b1817f69a2d?auto=format&fit=crop&w=1200&q=80',
        description: 'Đường dẫn hình ảnh hoặc media minh họa',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'mediaUrl phải là chuỗi ký tự' }),
    __metadata("design:type", String)
], UpdateNewsDto.prototype, "mediaUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        example: 'image',
        description: 'Loại phương tiện truyền thông (image/video)',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'mediaType phải là chuỗi ký tự' }),
    __metadata("design:type", String)
], UpdateNewsDto.prototype, "mediaType", void 0);
//# sourceMappingURL=update-news.dto.js.map