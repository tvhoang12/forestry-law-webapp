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
exports.CreateNewsDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
class CreateNewsDto {
}
exports.CreateNewsDto = CreateNewsDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        example: 'Triển khai quy định mới về quản lý và bảo vệ rừng tự nhiên theo Luật Lâm nghiệp',
        description: 'Tiêu đề bài viết tin tức',
    }),
    (0, class_validator_1.IsNotEmpty)({ message: 'Tiêu đề bài viết không được để trống' }),
    (0, class_validator_1.IsString)({ message: 'Tiêu đề bài viết phải là chuỗi ký tự' }),
    (0, class_validator_1.MaxLength)(300, { message: 'Tiêu đề bài viết tối đa 300 ký tự' }),
    __metadata("design:type", String)
], CreateNewsDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({
        example: 'Nội dung chi tiết về chính sách và quy định pháp luật lâm nghiệp...',
        description: 'Nội dung bài viết tin tức',
    }),
    (0, class_validator_1.IsNotEmpty)({ message: 'Nội dung bài viết không được để trống' }),
    (0, class_validator_1.IsString)({ message: 'Nội dung bài viết phải là chuỗi ký tự' }),
    (0, class_validator_1.MaxLength)(200000, { message: 'Nội dung bài viết tối đa 200000 ký tự' }),
    __metadata("design:type", String)
], CreateNewsDto.prototype, "content", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        example: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=80',
        description: 'Đường dẫn hình ảnh hoặc media minh họa',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'mediaUrl phải là chuỗi ký tự' }),
    (0, class_validator_1.IsUrl)({ require_protocol: true }, { message: 'mediaUrl phải là URL hợp lệ' }),
    (0, class_validator_1.MaxLength)(2048, { message: 'mediaUrl tối đa 2048 ký tự' }),
    __metadata("design:type", String)
], CreateNewsDto.prototype, "mediaUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        example: 'image',
        description: 'Loại phương tiện truyền thông (image/video)',
        default: 'image',
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)({ message: 'mediaType phải là chuỗi ký tự' }),
    (0, class_validator_1.MaxLength)(20, { message: 'mediaType tối đa 20 ký tự' }),
    __metadata("design:type", String)
], CreateNewsDto.prototype, "mediaType", void 0);
//# sourceMappingURL=create-news.dto.js.map