import { Injectable, BadRequestException, OnModuleDestroy } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { apiKeys, loadCredentials } from '../../core/database/database.provider';
import { SendMessageDto } from './dto/send-message.dto';
import { ApiKeyRecord } from '../../common/interfaces/api-key.interface';
import { SubscriptionService } from '../subscription/subscription.service';
import { MilvusClient } from '@zilliz/milvus2-sdk-node';
import * as neo4j from 'neo4j-driver';

interface LawChunk {
  chapter: string;
  article: string;
  clause_id: string;
  search_text: string;
  parent_context: string;
}

@Injectable()
export class ChatbotService implements OnModuleDestroy {
  private lawData: LawChunk[] = [];
  private lawDataLoaded = false;

  // Hybrid Search Client Connections
  private milvusClient: MilvusClient | null = null;
  private neo4jDriver: neo4j.Driver | null = null;
  private extractorPipeline: any = null;
  private isEmbeddingModelLoaded = false;
  private hasInitializedConnections = false;

  constructor(private readonly subscriptionService: SubscriptionService) {
    this.loadLawData();
  }

  async onModuleDestroy() {
    if (this.neo4jDriver) {
      try {
        await this.neo4jDriver.close();
        console.log('Closed Neo4j driver connection.');
      } catch (err: any) {
        console.error('Failed to close Neo4j driver connection:', err.message);
      }
    }
  }

  /**
   * Initializes connections to Milvus and Neo4j
   */
  private initConnections() {
    if (this.hasInitializedConnections) return;
    try {
      const milvusUrl = process.env.MILVUS_URL || 'http://localhost:19530';
      const address = milvusUrl.replace('http://', '').replace('https://', '');
      this.milvusClient = new MilvusClient({ address });

      const neo4jUri = process.env.NEO4J_URI || 'bolt://localhost:7687';
      const neo4jUser = process.env.NEO4J_USER || 'neo4j';
      const neo4jPassword = process.env.NEO4J_PASSWORD || 'password123';
      this.neo4jDriver = neo4j.driver(neo4jUri, neo4j.auth.basic(neo4jUser, neo4jPassword));

      this.hasInitializedConnections = true;
      console.log('Successfully initialized connections to Milvus and Neo4j');
    } catch (err: any) {
      console.warn('Failed to initialize Milvus/Neo4j connections:', err.message);
      throw err;
    }
  }

  /**
   * Loads Xenova Embedding Model (paraphrase-multilingual-MiniLM-L12-v2) for Node.js
   */
  private async initEmbeddingModel() {
    if (this.isEmbeddingModelLoaded) return;
    try {
      const transformers = await import('@xenova/transformers');
      this.extractorPipeline = await transformers.pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2');
      this.isEmbeddingModelLoaded = true;
      console.log('Successfully loaded Xenova paraphrase-multilingual-MiniLM-L12-v2 model');
    } catch (err: any) {
      console.error('Failed to load Xenova embedding model:', err.message);
      throw err;
    }
  }

  /**
   * Generates localized sentence embeddings from input text
   */
  private async getEmbedding(text: string): Promise<number[]> {
    await this.initEmbeddingModel();
    if (!this.extractorPipeline) {
      throw new Error('Embedding model not initialized');
    }
    const output = await this.extractorPipeline(text, { pooling: 'mean', normalize: true });
    return Array.from(output.data);
  }

  /**
   * Loads legal data JSON from luatlamnghiep_2026.json with multi-path resolution
   */
  private loadLawData() {
    if (this.lawDataLoaded && this.lawData.length > 0) return;
    try {
      const pathsToTry = [
        path.join(process.cwd(), 'ai-engine/data/luatlamnghiep_2026.json'),
        path.join(process.cwd(), '../ai-engine/data/luatlamnghiep_2026.json'),
        path.join(process.cwd(), 'ai-engine/scripts/luatlamnghiep_2026.json'),
        path.join(process.cwd(), '../ai-engine/scripts/luatlamnghiep_2026.json'),
        path.join(__dirname, '../../../../ai-engine/data/luatlamnghiep_2026.json'),
        path.join(__dirname, '../../../ai-engine/data/luatlamnghiep_2026.json'),
        path.join(__dirname, '../../ai-engine/data/luatlamnghiep_2026.json'),
        path.join(process.cwd(), 'src/luatlamnghiep/luatlamnghiep_2026.json'),
        path.join(process.cwd(), 'dist/luatlamnghiep/luatlamnghiep_2026.json'),
      ];

      for (const p of pathsToTry) {
        if (fs.existsSync(p)) {
          const raw = fs.readFileSync(p, 'utf-8');
          this.lawData = JSON.parse(raw);
          this.lawDataLoaded = true;
          console.log(`[ChatbotService] Successfully loaded ${this.lawData.length} law entries from ${p}`);
          break;
        }
      }

      if (!this.lawDataLoaded || this.lawData.length === 0) {
        console.warn('[ChatbotService] Warning: luatlamnghiep_2026.json could not be loaded from configured paths.');
      }
    } catch (err: any) {
      console.error('Failed to load luatlamnghiep_2026.json:', err.message);
    }
  }

  /**
   * High-accuracy keyword & semantic phrase matching to retrieve relevant law articles from JSON (Fallback)
   */
  private retrieveRelevantContext(userQuestion: string, topK = 4): string {
    if (!this.lawDataLoaded || this.lawData.length === 0) {
      this.loadLawData();
      if (!this.lawData || this.lawData.length === 0) {
        return '';
      }
    }

    const cleanQuestion = userQuestion.toLowerCase().trim();
    
    // Check if user specifically queries an Article number (e.g., "Điều 2", "Điều 15", "Điều 102")
    const articleMatch = cleanQuestion.match(/điều\s+(\d+[a-z]?)/i);
    const targetArticleNum = articleMatch ? articleMatch[1] : null;

    const keywords = cleanQuestion
      .replace(/[^\w\s\u00C0-\u024F\u1EA0-\u1EF9]/g, ' ')
      .split(/\s+/)
      .filter((k) => k.length > 1);

    if (keywords.length === 0 && !targetArticleNum) {
      return '';
    }

    const scoredMap = new Map<string, { article: string; chapter: string; context: string; score: number }>();

    for (const item of this.lawData) {
      const searchTextLower = (item.search_text || '').toLowerCase();
      const parentContextLower = (item.parent_context || '').toLowerCase();
      const articleLower = (item.article || '').toLowerCase();
      const chapterLower = (item.chapter || '').toLowerCase();

      let score = 0;

      // 1. Direct Article Number match bonus (+25 points)
      if (targetArticleNum) {
        const itemArtMatch = articleLower.match(/điều\s+(\d+[a-z]?)/i);
        if (itemArtMatch && itemArtMatch[1] === targetArticleNum) {
          score += 25;
        }
      }

      // 2. Exact multi-word phrase matching (+10 points)
      if (cleanQuestion.length > 5 && (searchTextLower.includes(cleanQuestion) || parentContextLower.includes(cleanQuestion))) {
        score += 10;
      }

      // 3. Keyword matching across components
      for (const kw of keywords) {
        if (articleLower.includes(kw)) score += 5;
        if (searchTextLower.includes(kw)) score += 3;
        if (parentContextLower.includes(kw)) score += 1;
        if (chapterLower.includes(kw)) score += 1;
      }

      if (score > 0) {
        const key = item.article || `Article_${Math.random()}`;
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
      // Safe fallback: Return foundational introductory articles (e.g. Điều 1 & 2)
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
   * Retrieves relevant context using Hybrid GraphRAG (Milvus Vector Search + Neo4j Graph Traversal)
   */
  private async retrieveRelevantContextHybrid(userQuestion: string, topK = 4): Promise<string> {
    this.initConnections();
    if (!this.milvusClient || !this.neo4jDriver) {
      throw new Error('Connections to Milvus/Neo4j are not initialized');
    }

    // 1. Generate local vector embedding
    const queryVector = await this.getEmbedding(userQuestion);
    const collectionName = process.env.MILVUS_COLLECTION || 'luat_lam_nghiep_2026';

    // 2. Perform Vector Search via Milvus
    const searchRes = await this.milvusClient.search({
      collection_name: collectionName,
      vector: queryVector,
      limit: topK,
      output_fields: ['search_text'],
      params: {
        metric_type: 'COSINE',
        params: { ef: 64 },
      },
    });

    if (!searchRes || !searchRes.results || searchRes.results.length === 0) {
      return '';
    }

    // 3. Extract matching Articles
    const dieuSet = new Set<string>();
    for (const match of searchRes.results) {
      const matchedText = match.search_text || '';
      const matchDieu = matchedText.match(/\[(.*?)\]/);
      if (matchDieu && matchDieu[1]) {
        dieuSet.add(matchDieu[1].trim());
      }
    }

    if (dieuSet.size === 0) {
      return '';
    }

    // 4. Retrieve complete Context via Neo4j
    let fullContext = '';
    const session = this.neo4jDriver.session();
    try {
      for (const tenDieu of dieuSet) {
        const neo4jResult = await session.run(
          `MATCH (d:Dieu)-[:THUOC_CHUONG]->(c:Chuong)
           WHERE d.ten_dieu CONTAINS $tenDieu
           RETURN d.parent_context AS context, c.ten_chuong AS chuong`,
          { tenDieu },
        );
        for (const record of neo4jResult.records) {
          const context = record.get('context');
          const chuong = record.get('chuong');
          fullContext += `📌 ${chuong} - ${tenDieu}:\n${context}\n----------------------------------------\n`;
        }
      }
    } finally {
      await session.close();
    }

    return fullContext;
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

  /**
   * Health check for Chatbot AI Core, Milvus, Neo4j, and Local JSON Fallback
   */
  async getHealth() {
    const credentials = loadCredentials();
    const geminiKey =
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      apiKeys?.gemini ||
      credentials?.apiKeys?.gemini ||
      credentials?.apiKeys?.google ||
      credentials?.gemini ||
      credentials?.google_api_key;

    const hasGemini = !!(geminiKey && geminiKey !== 'mock_gemini_api_key_value_from_credential_json');

    if (!this.lawDataLoaded || this.lawData.length === 0) {
      this.loadLawData();
    }

    let milvusOk = false;
    let neo4jOk = false;

    try {
      this.initConnections();
      if (this.milvusClient) {
        const collCheck = await Promise.race([
          this.milvusClient.hasCollection({ collection_name: process.env.MILVUS_COLLECTION || 'luat_lam_nghiep_2026' }),
          new Promise<any>((_, reject) => setTimeout(() => reject(new Error('Milvus ping timeout')), 1000)),
        ]);
        milvusOk = collCheck?.value === true;
      }
    } catch {
      milvusOk = false;
    }

    try {
      if (this.neo4jDriver) {
        const session = this.neo4jDriver.session();
        try {
          await Promise.race([
            session.run('RETURN 1 AS ping'),
            new Promise<any>((_, reject) => setTimeout(() => reject(new Error('Neo4j ping timeout')), 1000)),
          ]);
          neo4jOk = true;
        } finally {
          await session.close();
        }
      }
    } catch {
      neo4jOk = false;
    }

    return {
      ok: hasGemini,
      geminiConfigured: hasGemini,
      milvusConnected: milvusOk,
      neo4jConnected: neo4jOk,
      hybridRagActive: milvusOk && neo4jOk,
      fallbackJsonReady: this.lawData.length > 0,
      jsonLawEntriesLoaded: this.lawData.length,
      mode: milvusOk && neo4jOk ? 'HYBRID_GRAPHRAG' : 'JSON_KEYWORD_FALLBACK',
    };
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

    // 2. Validate Subscription and Daily Limit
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
    let retrievalMethod: 'HYBRID_GRAPHRAG' | 'JSON_FALLBACK' = 'JSON_FALLBACK';

    if (geminiKey && geminiKey !== 'mock_gemini_api_key_value_from_credential_json') {
      try {
        let fullContext = '';
        try {
          console.log('[ChatbotService] Attempting Hybrid Search (Milvus Vector + Neo4j Graph)...');
          // Bound hybrid search with a 3.5s timeout to prevent hanging on network/server failure
          const hybridPromise = this.retrieveRelevantContextHybrid(message);
          const timeoutPromise = new Promise<string>((_, reject) =>
            setTimeout(() => reject(new Error('Hybrid search timed out (Milvus/Neo4j unreachable or slow)')), 3500),
          );

          fullContext = await Promise.race([hybridPromise, timeoutPromise]);

          if (fullContext && fullContext.trim().length > 0) {
            retrievalMethod = 'HYBRID_GRAPHRAG';
            console.log('[ChatbotService] Hybrid GraphRAG context successfully retrieved.');
          } else {
            console.log('[ChatbotService] Hybrid Search returned empty context. Falling back to JSON search.');
            fullContext = this.retrieveRelevantContext(message);
            retrievalMethod = 'JSON_FALLBACK';
          }
        } catch (hybridErr: any) {
          console.warn(
            '[ChatbotService] [LỖI/KHÔNG KẾT NỐI ĐƯỢC HYBRID RAG - TỰ ĐỘNG FALLBACK VỀ TÌM KIẾM DỰA TRÊN JSON]:',
            hybridErr.message,
          );
          fullContext = this.retrieveRelevantContext(message);
          retrievalMethod = 'JSON_FALLBACK';
        }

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
      retrievalMethod,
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

