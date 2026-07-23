"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatbotService = void 0;
const common_1 = require("@nestjs/common");
const database_provider_1 = require("../../database/database.provider");
let ChatbotService = class ChatbotService {
    async sendMessage(dto, authenticatedKey) {
        const { message } = dto;
        if (!message) {
            throw new common_1.BadRequestException('Message is required');
        }
        const geminiKey = database_provider_1.apiKeys.gemini;
        if (geminiKey) {
            console.log('Gemini API key loaded successfully.');
        }
        else {
            console.warn('Warning: Gemini API key is missing in credential.json');
        }
        let reply = '';
        const cleanMessage = message.toLowerCase();
        if (cleanMessage.includes('bảo vệ rừng') || cleanMessage.includes('bao ve rung')) {
            reply =
                '[Phản hồi từ Chatbot Lâm Nghiệp]: Theo Luật Lâm nghiệp Việt Nam, việc bảo vệ rừng đặc dụng được ưu tiên hàng đầu. Nghiêm cấm mọi hành vi chặt phá, khai thác lâm sản trái phép, lấn chiếm đất rừng đặc dụng.';
        }
        else if (cleanMessage.includes('khai thác') || cleanMessage.includes('khai thac')) {
            reply =
                '[Phản hồi từ Chatbot Lâm Nghiệp]: Quy trình khai thác lâm sản phải tuân thủ nghiêm ngặt phương án quản lý rừng bền vững và được cơ quan kiểm lâm có thẩm quyền cấp phép.';
        }
        else if (cleanMessage.includes('xử phạt') ||
            cleanMessage.includes('xu phat') ||
            cleanMessage.includes('vi phạm') ||
            cleanMessage.includes('vi pham')) {
            reply =
                '[Phản hồi từ Chatbot Lâm Nghiệp]: Các hành vi vi phạm pháp luật lâm nghiệp (phá rừng, khai thác rừng, vận chuyển gỗ trái phép...) có thể bị xử phạt vi phạm hành chính lên tới vài trăm triệu đồng hoặc truy cứu trách nhiệm hình sự.';
        }
        else {
            reply = `[Phản hồi từ Chatbot Lâm Nghiệp]: Cám ơn câu hỏi của bạn về: "${message}". Tôi là trợ lý AI chuyên về Luật Lâm nghiệp Việt Nam. Tôi luôn sẵn sàng tư vấn các vấn đề pháp lý về lâm nghiệp, bảo vệ và phát triển rừng.`;
        }
        return {
            response: reply,
            apiKeyUsed: !!geminiKey,
            authenticatedDeveloperId: authenticatedKey?.developerId || 'unknown',
            authenticatedKeyPrefix: authenticatedKey?.keyPrefix || null,
        };
    }
};
exports.ChatbotService = ChatbotService;
exports.ChatbotService = ChatbotService = __decorate([
    (0, common_1.Injectable)()
], ChatbotService);
//# sourceMappingURL=chatbot.service.js.map