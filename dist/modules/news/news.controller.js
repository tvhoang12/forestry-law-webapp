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
exports.NewsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const news_service_1 = require("./news.service");
const create_news_dto_1 = require("./dto/create-news.dto");
const update_news_dto_1 = require("./dto/update-news.dto");
const bulk_create_news_dto_1 = require("./dto/bulk-create-news.dto");
let NewsController = class NewsController {
    constructor(newsService) {
        this.newsService = newsService;
    }
    findAll(search, limit, page) {
        return this.newsService.findAll(search, limit, page);
    }
    findOne(id) {
        return this.newsService.findOne(id);
    }
    create(dto) {
        return this.newsService.create(dto);
    }
    bulkCreate(bulkDto) {
        return this.newsService.bulkCreate(bulkDto.items);
    }
    update(id, dto) {
        return this.newsService.update(id, dto);
    }
    remove(id) {
        return this.newsService.remove(id);
    }
};
exports.NewsController = NewsController;
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({ summary: 'Lấy danh sách tin tức (hỗ trợ tìm kiếm, phân trang)' }),
    (0, swagger_1.ApiQuery)({ name: 'search', required: false, description: 'Từ khóa tìm kiếm tiêu đề hoặc nội dung' }),
    (0, swagger_1.ApiQuery)({ name: 'limit', required: false, description: 'Số lượng bản ghi trên một trang (mặc định 50)' }),
    (0, swagger_1.ApiQuery)({ name: 'page', required: false, description: 'Số thứ tự trang (bắt đầu từ 1)' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Danh sách tin tức' }),
    __param(0, (0, common_1.Query)('search')),
    __param(1, (0, common_1.Query)('limit')),
    __param(2, (0, common_1.Query)('page')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number, Number]),
    __metadata("design:returntype", void 0)
], NewsController.prototype, "findAll", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, swagger_1.ApiOperation)({ summary: 'Lấy thông tin chi tiết một bài viết tin tức theo ID' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Chi tiết bài viết' }),
    (0, swagger_1.ApiResponse)({ status: 404, description: 'Không tìm thấy bài viết' }),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], NewsController.prototype, "findOne", null);
__decorate([
    (0, common_1.Post)(),
    (0, swagger_1.ApiOperation)({ summary: 'Tạo mới một bài viết tin tức' }),
    (0, swagger_1.ApiResponse)({ status: 201, description: 'Bài viết được tạo thành công' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_news_dto_1.CreateNewsDto]),
    __metadata("design:returntype", void 0)
], NewsController.prototype, "create", null);
__decorate([
    (0, common_1.Post)('bulk'),
    (0, swagger_1.ApiOperation)({ summary: 'Import hàng loạt bài viết tin tức vào database (Bulk Import)' }),
    (0, swagger_1.ApiBody)({ type: bulk_create_news_dto_1.BulkCreateNewsDto }),
    (0, swagger_1.ApiResponse)({ status: 201, description: 'Import hàng loạt thành công' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [bulk_create_news_dto_1.BulkCreateNewsDto]),
    __metadata("design:returntype", void 0)
], NewsController.prototype, "bulkCreate", null);
__decorate([
    (0, common_1.Put)(':id'),
    (0, swagger_1.ApiOperation)({ summary: 'Cập nhật bài viết tin tức theo ID' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Bài viết đã được cập nhật' }),
    (0, swagger_1.ApiResponse)({ status: 404, description: 'Không tìm thấy bài viết cần sửa' }),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_news_dto_1.UpdateNewsDto]),
    __metadata("design:returntype", void 0)
], NewsController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, swagger_1.ApiOperation)({ summary: 'Xóa bài viết tin tức theo ID' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Bài viết đã được xóa' }),
    (0, swagger_1.ApiResponse)({ status: 404, description: 'Không tìm thấy bài viết cần xóa' }),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], NewsController.prototype, "remove", null);
exports.NewsController = NewsController = __decorate([
    (0, swagger_1.ApiTags)('News'),
    (0, common_1.Controller)('news'),
    __metadata("design:paramtypes", [news_service_1.NewsService])
], NewsController);
//# sourceMappingURL=news.controller.js.map