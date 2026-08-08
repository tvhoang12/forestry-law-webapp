"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiExceptionFilter = void 0;
const common_1 = require("@nestjs/common");
const ai_quota_exception_1 = require("../exceptions/ai-quota.exception");
let AiExceptionFilter = class AiExceptionFilter {
    catch(exception, host) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse();
        const status = exception.getStatus();
        const errorResponse = exception.getResponse();
        response.status(status).json(errorResponse);
    }
};
exports.AiExceptionFilter = AiExceptionFilter;
exports.AiExceptionFilter = AiExceptionFilter = __decorate([
    (0, common_1.Catch)(ai_quota_exception_1.AiQuotaException)
], AiExceptionFilter);
//# sourceMappingURL=ai-exception.filter.js.map