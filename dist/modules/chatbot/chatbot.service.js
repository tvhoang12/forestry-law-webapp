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
exports.ChatbotService = void 0;
const common_1 = require("@nestjs/common");
const fs = require("fs");
const path = require("path");
const database_provider_1 = require("../../database/database.provider");
const subscription_service_1 = require("../subscription/subscription.service");
let ChatbotService = class ChatbotService {
    constructor(subscriptionService) {
        this.subscriptionService = subscriptionService;
        this.lawData = [];
        this.lawDataLoaded = false;
        this.loadLawData();
    }
    loadLawData() {
        if (this.lawDataLoaded)
            return;
        try {
            const pathsToTry = [
                path.join(__dirname, '../../luatlamnghiep/luatlamnghiep_2026.json'),
                path.join(process.cwd(), 'src/luatlamnghiep/luatlamnghiep_2026.json'),
                path.join(process.cwd(), 'dist/luatlamnghiep/luatlamnghiep_2026.json'),
            ];
            for (const p of pathsToTry) {
                if (fs.existsSync(p)) {
                    const raw = fs.readFileSync(p, 'utf-8');
                    this.lawData = JSON.parse(raw);
                    this.lawDataLoaded = true;
                    console.log(`Loaded ${this.lawData.length} law entries from ${p}`);
                    break;
                }
            }
        }
        catch (err) {
            console.error('Failed to load luatlamnghiep_2026.json:', err.message);
        }
    }
    retrieveRelevantContext(userQuestion, topK = 4) {
        if (!this.lawData || this.lawData.length === 0) {
            return '';
        }
        const keywords = userQuestion
            .toLowerCase()
            .replace(/[^\w\s\u00C0-\u024F\u1EA0-\u1EF9]/g, ' ')
            .split(/\s+/)
            .filter((k) => k.length > 1);
        if (keywords.length === 0) {
            return '';
        }
        const scoredMap = new Map();
        for (const item of this.lawData) {
            const searchTextLower = item.search_text ? item.search_text.toLowerCase() : '';
            const parentContextLower = item.parent_context ? item.parent_context.toLowerCase() : '';
            let score = 0;
            for (const kw of keywords) {
                if (searchTextLower.includes(kw))
                    score += 2;
                if (parentContextLower.includes(kw))
                    score += 1;
            }
            if (score > 0) {
                const key = item.article;
                const existing = scoredMap.get(key);
                if (!existing || existing.score < score) {
                    scoredMap.set(key, {
                        article: item.article,
                        chapter: item.chapter,
                        context: item.parent_context,
                        score,
                    });
                }
            }
        }
        const sorted = Array.from(scoredMap.values())
            .sort((a, b) => b.score - a.score)
            .slice(0, topK);
        if (sorted.length === 0) {
            const fallbackArticles = this.lawData.slice(0, 2);
            return fallbackArticles
                .map((r) => `📌 ${r.chapter} - ${r.article}:\n${r.parent_context}\n----------------------------------------\n`)
                .join('\n');
        }
        return sorted
            .map((r) => `📌 ${r.chapter} - ${r.article}:\n${r.context}\n----------------------------------------\n`)
            .join('\n');
    }
    async callGeminiApi(userQuestion, fullContext, apiKey) {
        const systemInstruction = `Bạn là Trợ lý Pháp lý chuyên nghiệp về Luật Lâm nghiệp Việt Nam.
Dưới đây là một số Điều luật được trích xuất từ cơ sở dữ liệu. Hãy đọc kỹ và tìm ra câu trả lời ĐÚNG NHẤT cho người dùng.
- Tổng hợp thông tin logic, đi thẳng vào vấn đề.
- BẮT BUỘC TRÍCH DẪN NGUỒN ở cuối câu (Ví dụ: Theo Khoản X, Điều Y...). Nếu thông tin nằm ở nhiều Điều, hãy trích dẫn đủ.
- Tuyệt đối không tự bịa thêm thông tin ngoài các Điều luật được cung cấp. Nếu trong toàn bộ các Điều luật này không có dữ liệu để trả lời, hãy nói "Dữ liệu hiện tại không đề cập đến vấn đề này".

[CÁC ĐIỀU LUẬT LIÊN QUAN]:
${fullContext}`;
        const modelsToTry = ['gemini-2.5-flash', 'gemini-1.5-flash', 'gemini-2.0-flash'];
        let lastError = '';
        for (const model of modelsToTry) {
            try {
                const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        system_instruction: {
                            parts: [{ text: systemInstruction }],
                        },
                        contents: [
                            {
                                parts: [{ text: userQuestion }],
                            },
                        ],
                        generationConfig: {
                            temperature: 0.1,
                        },
                    }),
                });
                if (!response.ok) {
                    const errData = await response.text();
                    lastError = `Model ${model} returned ${response.status}: ${errData}`;
                    console.warn(`Gemini API call failed with model ${model}:`, lastError);
                    continue;
                }
                const data = await response.json();
                const generatedText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
                if (generatedText) {
                    return generatedText;
                }
            }
            catch (err) {
                lastError = err.message;
                console.warn(`Fetch error for model ${model}:`, err.message);
            }
        }
        throw new Error(`Tất cả mô hình Gemini đều thất bại. Chi tiết: ${lastError}`);
    }
    async sendMessage(dto, authenticatedKey, webUserId) {
        const { message } = dto;
        if (!message) {
            throw new common_1.BadRequestException('Message is required');
        }
        let userId = webUserId || 1;
        if (authenticatedKey) {
            const parsedId = parseInt(authenticatedKey.developerId, 10);
            if (!isNaN(parsedId)) {
                userId = parsedId;
            }
        }
        const usageInfo = await this.subscriptionService.checkAndIncrementUsage(userId);
        const credentials = (0, database_provider_1.loadCredentials)();
        const geminiKey = credentials?.apiKeys?.gemini || database_provider_1.apiKeys.gemini;
        let reply = '';
        if (geminiKey && geminiKey !== 'mock_gemini_api_key_value_from_credential_json') {
            try {
                const fullContext = this.retrieveRelevantContext(message);
                reply = await this.callGeminiApi(message, fullContext, geminiKey);
            }
            catch (err) {
                console.error('Gemini AI Execution Error:', err.message);
                reply = `[Lỗi Lõi AI]: Không thể xử lý phản hồi từ Gemini. Chi tiết: ${err.message}`;
            }
        }
        else {
            reply =
                '[Phản hồi mặc định - Thiếu Gemini Key]: Vui lòng cấu hình google_api_key hợp lệ trong credential.json để kích hoạt lõi AI Gemini.';
        }
        return {
            response: reply,
            apiKeyUsed: !!geminiKey,
            authenticatedDeveloperId: authenticatedKey?.developerId || `user_${userId}`,
            authenticatedKeyPrefix: authenticatedKey?.keyPrefix || null,
            quota: {
                plan: usageInfo.plan,
                dailyLimit: usageInfo.dailyLimit === -1 ? 'unlimited' : usageInfo.dailyLimit,
                usedToday: usageInfo.usedToday,
                remaining: usageInfo.remaining,
            },
        };
    }
};
exports.ChatbotService = ChatbotService;
exports.ChatbotService = ChatbotService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [subscription_service_1.SubscriptionService])
], ChatbotService);
//# sourceMappingURL=chatbot.service.js.map