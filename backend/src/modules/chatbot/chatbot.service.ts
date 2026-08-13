import { Injectable, BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { apiKeys, loadCredentials } from '../../core/database/database.provider';
import { SendMessageDto } from './dto/send-message.dto';
import { ApiKeyRecord } from '../../common/interfaces/api-key.interface';
import { SubscriptionService } from '../subscription/subscription.service';

interface LawChunk {
  chapter: string;
  article: string;
  clause_id: string;
  search_text: string;
  parent_context: string;
}

@Injectable()
export class ChatbotService {
  private lawData: LawChunk[] = [];
  private lawDataLoaded = false;

  constructor(private readonly subscriptionService: SubscriptionService) {
    this.loadLawData();
  }

  /**
   * Loads legal data JSON from src/luatlamnghiep/luatlamnghiep_2026.json
   */
  private loadLawData() {
    if (this.lawDataLoaded) return;
    try {
      const pathsToTry = [
        path.join(__dirname, '../../../../ai-engine/data/luatlamnghiep_2026.json'),
        path.join(process.cwd(), '../ai-engine/data/luatlamnghiep_2026.json'),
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
    } catch (err: any) {
      console.error('Failed to load luatlamnghiep_2026.json:', err.message);
    }
  }

  /**
   * Simple keyword/score matching to retrieve top relevant law articles for prompt context
   */
  private retrieveRelevantContext(userQuestion: string, topK = 4): string {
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

    const scoredMap = new Map<string, { article: string; chapter: string; context: string; score: number }>();

    for (const item of this.lawData) {
      const searchTextLower = item.search_text ? item.search_text.toLowerCase() : '';
      const parentContextLower = item.parent_context ? item.parent_context.toLowerCase() : '';

      let score = 0;
      for (const kw of keywords) {
        if (searchTextLower.includes(kw)) score += 2;
        if (parentContextLower.includes(kw)) score += 1;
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
      // Fallback: Return first 2 articles if no keyword match
      const fallbackArticles = this.lawData.slice(0, 2);
      return fallbackArticles
        .map((r) => `📌 ${r.chapter} - ${r.article}:\n${r.parent_context}\n----------------------------------------\n`)
        .join('\n');
    }

    return sorted
      .map((r) => `📌 ${r.chapter} - ${r.article}:\n${r.context}\n----------------------------------------\n`)
      .join('\n');
  }

  /**
   * Calls Google Gemini API directly using REST endpoint
   */
  private async callGeminiApi(userQuestion: string, fullContext: string, apiKey: string): Promise<string> {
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

        const data: any = await response.json();
        const generatedText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (generatedText) {
          return generatedText;
        }
      } catch (err: any) {
        lastError = err.message;
        console.warn(`Fetch error for model ${model}:`, err.message);
      }
    }

    throw new Error(`Tất cả mô hình Gemini đều thất bại. Chi tiết: ${lastError}`);
  }

  async sendMessage(dto: SendMessageDto, authenticatedKey?: ApiKeyRecord, webUserId?: number) {
    const { message } = dto;

    if (!message) {
      throw new BadRequestException('Message is required');
    }

    // 1. Determine User ID (either from Website JWT session or API Key)
    let userId = webUserId || 1;
    if (authenticatedKey) {
      const parsedId = parseInt(authenticatedKey.developerId, 10);
      if (!isNaN(parsedId)) {
        userId = parsedId;
      }
    }

    // 2. Validate Subscription and Daily Limit (throws AiQuotaException if quota exceeded or subscription expired)
    const usageInfo = await this.subscriptionService.checkAndIncrementUsage(userId);

    // 3. Obtain Gemini API Key from .env or credential.json
    const credentials = loadCredentials();
    const geminiKey =
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      apiKeys?.gemini ||
      credentials?.apiKeys?.gemini ||
      credentials?.apiKeys?.google ||
      credentials?.gemini ||
      credentials?.google_api_key;

    let reply = '';

    if (geminiKey && geminiKey !== 'mock_gemini_api_key_value_from_credential_json') {
      try {
        const fullContext = this.retrieveRelevantContext(message);
        reply = await this.callGeminiApi(message, fullContext, geminiKey);
      } catch (err: any) {
        console.error('Gemini AI Execution Error:', err.message);
        reply = `[Lỗi Lõi AI]: Không thể xử lý phản hồi từ Gemini. Chi tiết: ${err.message}`;
      }
    } else {
      reply =
        '[Phản hồi mặc định - Thiếu Gemini Key]: Vui lòng cấu hình GEMINI_API_KEY trong file .env hoặc apiKeys.gemini trong credential.json để kích hoạt lõi AI Gemini.';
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
}
