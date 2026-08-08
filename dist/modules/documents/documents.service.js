"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DocumentsService = void 0;
const common_1 = require("@nestjs/common");
let DocumentsService = class DocumentsService {
    async findAll() {
        return { message: 'Get all documents (mock)', data: [] };
    }
    async findOne(id) {
        return { message: `Get document ${id} (mock)`, data: {} };
    }
    async download(id) {
        return { message: `Download document ${id} logic goes here (mock)` };
    }
    async create(dto) {
        return { message: 'Document created (mock)', data: dto };
    }
    async update(id, dto) {
        return { message: `Document ${id} updated (mock)`, data: dto };
    }
    async remove(id) {
        return { message: `Document ${id} deleted (mock)` };
    }
};
exports.DocumentsService = DocumentsService;
exports.DocumentsService = DocumentsService = __decorate([
    (0, common_1.Injectable)()
], DocumentsService);
//# sourceMappingURL=documents.service.js.map