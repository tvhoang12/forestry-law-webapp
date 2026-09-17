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
const session_dto_1 = require("./dto/session.dto");
const user_auth_guard_1 = require("../../common/guards/user-auth.guard");
let ChatbotController = class ChatbotController {
    constructor(chatbotService) {
        this.chatbotService = chatbotService;
    }
    getHealth() {
        return this.chatbotService.getHealth();
    }
    getUserSessions(req) {
        const userId = req.user?.id || 1;
        return this.chatbotService.getUserSessions(userId);
    }
    createSession(dto, req) {
        const userId = req.user?.id || 1;
        return this.chatbotService.createSession(userId, dto.title || 'Cuộc trò chuyện mới');
    }
    getSessionDetails(sessionId, req) {
        const userId = req.user?.id || 1;
        return this.chatbotService.getSessionDetails(userId, sessionId);
    }
    deleteSession(sessionId, req) {
        const userId = req.user?.id || 1;
        return this.chatbotService.deleteSession(userId, sessionId);
    }
    updateSessionTitle(sessionId, dto, req) {
        const userId = req.user?.id || 1;
        return this.chatbotService.updateSessionTitle(userId, sessionId, dto.title || 'Cuộc trò chuyện mới');
    }
    sendMessage(dto, req) {
        const headerUserId = req.headers['x-user-id'];
        const parsedUserId = typeof headerUserId === 'string' ? Number(headerUserId) : undefined;
        const webUserId = parsedUserId !== undefined && Number.isInteger(parsedUserId)
            ? parsedUserId
            : req.user?.id;
        return this.chatbotService.sendMessage(dto, req.apiKey, webUserId);
    }
};
exports.ChatbotController = ChatbotController;
__decorate([
    (0, common_1.Get)('health'),
    (0, swagger_1.ApiOperation)({
        summary: 'Check Chatbot AI health and status (Gemini, Milvus, Neo4j, Local JSON Fallback)',
        description: 'Returns availability status for Gemini API Key, Milvus connection, Neo4j connection, and local JSON law entries.',
    }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'AI Health and connection readiness status' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ChatbotController.prototype, "getHealth", null);
__decorate([
    (0, common_1.Get)('sessions'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, swagger_1.ApiOperation)({ summary: 'Get all chat sessions for the logged-in user' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'List of chat sessions' }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ChatbotController.prototype, "getUserSessions", null);
__decorate([
    (0, common_1.Post)('sessions'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, swagger_1.ApiOperation)({ summary: 'Create a new chat session' }),
    (0, swagger_1.ApiResponse)({ status: 201, description: 'Created chat session' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [session_dto_1.CreateSessionDto, Object]),
    __metadata("design:returntype", void 0)
], ChatbotController.prototype, "createSession", null);
__decorate([
    (0, common_1.Get)('sessions/:id'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, swagger_1.ApiOperation)({ summary: 'Get details and full message history of a chat session' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Chat session details and messages' }),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ChatbotController.prototype, "getSessionDetails", null);
__decorate([
    (0, common_1.Delete)('sessions/:id'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, swagger_1.ApiOperation)({ summary: 'Delete a chat session' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Chat session deleted successfully' }),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ChatbotController.prototype, "deleteSession", null);
__decorate([
    (0, common_1.Patch)('sessions/:id'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, swagger_1.ApiOperation)({ summary: 'Update title of a chat session' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Chat session title updated' }),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, session_dto_1.UpdateSessionDto, Object]),
    __metadata("design:returntype", void 0)
], ChatbotController.prototype, "updateSessionTitle", null);
__decorate([
    (0, common_1.Post)('message'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    (0, swagger_1.ApiOperation)({
        summary: 'Send message to Forestry Law Chatbot AI (Multi-Agent & Tiered Memory)',
        description: 'Protected endpoint supporting website users and the backdoor developer API key for testing.',
    }),
    (0, swagger_1.ApiBody)({
        type: send_message_dto_1.SendMessageDto,
        examples: {
            standalone: {
                summary: '1. Câu hỏi độc lập',
                value: {
                    message: 'Trong trường hợp nào người dân được khai thác rừng lâm nghiệp?',
                },
            },
            followUpWithHistory: {
                summary: '2. Câu hỏi nối tiếp để kiểm tra ngữ cảnh',
                description: 'Gửi request này sau câu hỏi về trường hợp người dân được khai thác rừng.',
                value: {
                    message: 'Làm sao để được Nhà nước giao rừng hoặc cho thuê rừng?',
                    sessionId: '14ed9f59-a6f3-4f6f-9868-c4cda649b456',
                    history: [
                        {
                            role: 'user',
                            content: 'Trong trường hợp nào người dân được khai thác rừng lâm nghiệp?',
                        },
                        {
                            role: 'assistant',
                            content: 'Người dân có thể khai thác rừng theo điều kiện và hình thức được pháp luật lâm nghiệp quy định.',
                        },
                    ],
                },
            },
            followUpWithoutAssistantTurn: {
                summary: '3. Câu hỏi nối tiếp chỉ có lượt user trước đó',
                description: 'Dùng để so sánh với trường hợp history chỉ chứa câu hỏi trước.',
                value: {
                    message: 'Vậy thủ tục hoặc điều kiện cụ thể là gì?',
                    sessionId: '14ed9f59-a6f3-4f6f-9868-c4cda649b456',
                    history: [
                        {
                            role: 'user',
                            content: 'Trong trường hợp nào người dân được khai thác rừng lâm nghiệp?',
                        },
                    ],
                },
            },
        },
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