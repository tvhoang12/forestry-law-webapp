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
exports.ChatbotController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const chatbot_service_1 = require("./chatbot.service");
const send_message_dto_1 = require("./dto/send-message.dto");
let ChatbotController = class ChatbotController {
    constructor(chatbotService) {
        this.chatbotService = chatbotService;
    }
    sendMessage(dto, req) {
        const webUserId = (req.headers['x-user-id'] ? parseInt(req.headers['x-user-id'], 10) : undefined) || req.user?.id;
        return this.chatbotService.sendMessage(dto, req.apiKey, webUserId);
    }
};
exports.ChatbotController = ChatbotController;
__decorate([
    (0, common_1.Post)('message'),
    (0, swagger_1.ApiOperation)({
        summary: 'Send message to Forestry Law Chatbot AI (Supports Website User & API Key)',
        description: 'Protected endpoint. Validates user daily query quota based on plan (Free: 10, Pro: 100, Premium: 1000, Business: Unlimited). Exceeding quota returns HTTP 429 RESOURCE_EXHAUSTED in Gemini API error format.',
    }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Chatbot AI response with usage quota info' }),
    (0, swagger_1.ApiResponse)({ status: 400, description: 'Invalid payload input' }),
    (0, swagger_1.ApiResponse)({ status: 401, description: 'Unauthorized - Missing or invalid authentication' }),
    (0, swagger_1.ApiResponse)({ status: 403, description: 'Forbidden - Subscription or API key expired (SUBSCRIPTION_EXPIRED / API_KEY_EXPIRED)' }),
    (0, swagger_1.ApiResponse)({ status: 429, description: 'Too Many Requests - Daily query quota exceeded (RESOURCE_EXHAUSTED)' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [send_message_dto_1.SendMessageDto, Object]),
    __metadata("design:returntype", void 0)
], ChatbotController.prototype, "sendMessage", null);
exports.ChatbotController = ChatbotController = __decorate([
    (0, swagger_1.ApiTags)('Chatbot'),
    (0, swagger_1.ApiHeader)({
        name: 'X-API-Key',
        description: 'Developer Chatbot API Key starting with prefix "flapikey-" (Use backdoor test key for testing)',
        required: false,
        example: 'flapikey-test-backdoor-dev-key-1234567890',
    }),
    (0, swagger_1.ApiHeader)({
        name: 'Authorization',
        description: 'Bearer authentication with prefix "Bearer flapikey-" or JWT token',
        required: false,
        example: 'Bearer flapikey-test-backdoor-dev-key-1234567890',
    }),
    (0, swagger_1.ApiHeader)({
        name: 'x-user-id',
        description: 'Website User ID for web testing',
        required: false,
        example: '1',
    }),
    (0, common_1.Controller)('chatbot'),
    __metadata("design:paramtypes", [chatbot_service_1.ChatbotService])
], ChatbotController);
//# sourceMappingURL=chatbot.controller.js.map