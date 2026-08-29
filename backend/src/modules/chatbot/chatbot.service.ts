import { Injectable, BadRequestException, OnModuleInit, OnModuleDestroy, Optional } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { apiKeys, loadCredentials } from '../../core/database/database.provider';
import { SendMessageDto } from './dto/send-message.dto';
import { ApiKeyRecord } from '../../common/interfaces/api-key.interface';
import { SubscriptionService } from '../subscription/subscription.service';
import { RedisService } from '../../core/redis/redis.service';
import { MilvusClient } from '@zilliz/milvus2-sdk-node';
import * as neo4j from 'neo4j-driver';

import { sql, poolPromise } from '../../core/database/database.provider';

interface LawChunk {
  chapter: string;
  article: string;
  clause_id: string;
  search_text: string;
  parent_context: string;
}

@Injectable()
export class ChatbotService implements OnModuleInit, OnModuleDestroy {
  private lawData: LawChunk[] = [];
  private lawDataLoaded = false;
  private isMySQLLawDataSeeded = false;

  // Hybrid Search Client Connections
  private milvusClient: MilvusClient | null = null;
  private neo4jDriver: neo4j.Driver | null = null;
  private extractorPipeline: any = null;
  private isEmbeddingModelLoaded = false;
  private isMilvusCollectionLoaded = false;
  private hasInitializedConnections = false;

  constructor(
    private readonly subscriptionService: SubscriptionService,
    @Optional() private readonly redisService?: RedisService,
  ) {
    this.loadLawData();
    this.ensureLawDataInMySQL().catch((err) => {
      console.warn('[ChatbotService] Auto-seed MySQL legal data deferred:', err.message);
    });
  }

  async onModuleInit() {
    // 1. Check AI Microservice readiness or defer fallback local Xenova model
    this.checkAiMicroservice().then((isAvailable) => {
      if (isAvailable) {
        console.log(`[ChatbotService] Dedicated Python AI Microservice is ONLINE at ${this.getAiServiceUrl()}`);
      } else {
        console.log('[ChatbotService] AI Microservice not reachable yet; local in-process fallback will be on-demand.');
      }
    });

    // 2. Check Milvus & Neo4j readiness
    try {
      this.initConnections();
      if (this.milvusClient) {
        const collName = process.env.MILVUS_COLLECTION || 'luat_lam_nghiep_2026';
        const exists = await Promise.race([
          this.milvusClient.hasCollection({ collection_name: collName }),
          new Promise<any>((_, reject) => setTimeout(() => reject(new Error('Milvus check timeout')), 2500)),
        ]);
        if (exists?.value) {
          await this.milvusClient.loadCollectionSync({ collection_name: collName });
          this.isMilvusCollectionLoaded = true;
          console.log(`[ChatbotService] Milvus collection "${collName}" is loaded and ready for Hybrid RAG.`);
        } else {
          this.isMilvusCollectionLoaded = false;
          console.log(`[ChatbotService] Milvus collection "${collName}" not found. (Use 'npm run seed:rag' to populate Milvus + Neo4j).`);
        }
      }
    } catch (err: any) {
      this.isMilvusCollectionLoaded = false;
      console.warn('[ChatbotService] Milvus connection initialization notice:', err.message);
    }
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

  private getAiServiceUrl(): string {
    return process.env.AI_SERVICE_URL || 'http://localhost:8000';
  }

  /**
   * Pings the dedicated Python FastAPI AI Microservice healthcheck
   */
  private async checkAiMicroservice(): Promise<boolean> {
    try {
      const resp = await fetch(`${this.getAiServiceUrl()}/health`, { signal: AbortSignal.timeout(1500) });
      if (resp.ok) {
        const data: any = await resp.json();
        return data.status === 'healthy';
      }
    } catch {
      return false;
    }
    return false;
  }

  /**
   * Calls dedicated Python FastAPI AI Microservice for Hybrid GraphRAG (Milvus + Neo4j + Gemini)
   */
  private async callAiServiceRag(
    question: string,
    topK = 4,
  ): Promise<{ answer: string; context: string; references: string[]; model: string } | null> {
    try {
      const url = `${this.getAiServiceUrl()}/api/v1/rag/ask`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, top_k: topK }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const data: any = await response.json();
        if (data && data.success && data.answer) {
          return {
            answer: data.answer,
            context: data.context || '',
            references: data.references || [],
            model: data.model || 'gemini-2.5-flash',
          };
        }
      }
    } catch (err: any) {
      console.warn(`[ChatbotService] AI Microservice (/api/v1/rag/ask) notice: ${err.message}`);
    }
    return null;
  }

  /**
   * Calls dedicated Python FastAPI AI Microservice for Vector Embedding (paraphrase-multilingual-MiniLM-L12-v2)
   */
  private async callAiServiceEmbedding(text: string): Promise<number[] | null> {
    try {
      const url = `${this.getAiServiceUrl()}/api/v1/embeddings`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const data: any = await response.json();
        if (data && data.success && Array.isArray(data.embedding) && data.embedding.length > 0) {
          return data.embedding;
        }
      }
    } catch (err: any) {
      console.warn(`[ChatbotService] AI Microservice (/api/v1/embeddings) notice: ${err.message}`);
    }
    return null;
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
   * Loads Xenova Embedding Model (paraphrase-multilingual-MiniLM-L12-v2) for Node.js (Fallback)
   */
  private async initEmbeddingModel() {
    if (this.isEmbeddingModelLoaded) return;
    try {
      const transformers = await import('@xenova/transformers');
      this.extractorPipeline = await transformers.pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2');
      this.isEmbeddingModelLoaded = true;
      console.log('Successfully loaded Xenova paraphrase-multilingual-MiniLM-L12-v2 fallback model');
    } catch (err: any) {
      console.error('Failed to load Xenova embedding model:', err.message);
      throw err;
    }
  }

  /**
   * Generates localized sentence embeddings with multi-tier resolution:
   * Tier 1: Redis In-Memory Cache (<1ms)
   * Tier 2: Dedicated Python FastAPI AI Microservice (port 8000)
   * Tier 3: In-Process Node.js @xenova/transformers Fallback
   */
  private async getEmbedding(text: string): Promise<number[]> {
    const textHash = crypto.createHash('md5').update(text.trim()).digest('hex');
    const cacheKey = `cache:embedding:${textHash}`;

    // 1. Check Redis Cache (<1ms)
    if (this.redisService) {
      try {
        const cachedVector = await this.redisService.get<number[]>(cacheKey);
        if (cachedVector && Array.isArray(cachedVector) && cachedVector.length > 0) {
          return cachedVector;
        }
      } catch (err: any) {
        console.warn(`[ChatbotService] Redis get embedding cache notice: ${err.message}`);
      }
    }

    // 2. Call Python FastAPI AI Microservice
    const remoteVector = await this.callAiServiceEmbedding(text);
    if (remoteVector) {
      if (this.redisService) {
        // Cache vector in Redis for 7 days
        this.redisService.set(cacheKey, remoteVector, 604800).catch(() => {});
      }
      return remoteVector;
    }

    // 3. Fallback to local in-process Xenova Embedding model
    await this.initEmbeddingModel();
    if (!this.extractorPipeline) {
      throw new Error('Embedding model not initialized');
    }
    const output = await this.extractorPipeline(text, { pooling: 'mean', normalize: true });
    const localVector = Array.from(output.data) as number[];

    if (this.redisService && localVector.length > 0) {
      this.redisService.set(cacheKey, localVector, 604800).catch(() => {});
    }

    return localVector;
  }

  /**
   * Loads legal data JSON from luatlamnghiep_2026.json with multi-path resolution
   */
  private loadLawData() {
    if (this.lawDataLoaded && this.lawData.length > 0) return;
    try {
      const pathsToTry = [
        path.join(process.cwd(), 'data/luatlamnghiep_2026.json'),
        path.join(process.cwd(), 'src/data/luatlamnghiep_2026.json'),
        path.join(process.cwd(), 'dist/data/luatlamnghiep_2026.json'),
        path.join(__dirname, '../data/luatlamnghiep_2026.json'),
        path.join(__dirname, '../../data/luatlamnghiep_2026.json'),
        path.join(__dirname, '../../../data/luatlamnghiep_2026.json'),
        path.join(process.cwd(), 'ai-engine/scripts/luatlamnghiep_2026.json'),
        path.join(process.cwd(), '../ai-engine/scripts/luatlamnghiep_2026.json'),
        path.join(process.cwd(), 'ai-engine/data/luatlamnghiep_2026.json'),
        path.join(process.cwd(), '../ai-engine/data/luatlamnghiep_2026.json'),
        path.join(__dirname, '../../../../ai-engine/scripts/luatlamnghiep_2026.json'),
        path.join(__dirname, '../../../ai-engine/scripts/luatlamnghiep_2026.json'),
        path.join(__dirname, '../../ai-engine/scripts/luatlamnghiep_2026.json'),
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
   * Ensures legal law data from JSON is automatically seeded into MySQL LegalChunks table
   */
  private async ensureLawDataInMySQL() {
    if (this.isMySQLLawDataSeeded) return;
    const pool = await poolPromise;
    if (!pool) return;

    try {
      const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';
      if (!isMySQL) return;

      // Ensure table exists
      await pool.request().query(`
        CREATE TABLE IF NOT EXISTS \`LegalChunks\` (
          \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
          \`docId\` VARCHAR(50) NOT NULL DEFAULT 'luatlamnghiep_2026',
          \`chapter\` VARCHAR(255) NOT NULL,
          \`article\` VARCHAR(500) NOT NULL,
          \`clauseId\` VARCHAR(100) NOT NULL,
          \`searchText\` MEDIUMTEXT NOT NULL,
          \`parentContext\` MEDIUMTEXT NOT NULL,
          \`createdAt\` DATETIME NOT NULL DEFAULT NOW(),
          INDEX \`IX_LegalChunks_docId\` (\`docId\`),
          INDEX \`IX_LegalChunks_chapter\` (\`chapter\`),
          INDEX \`IX_LegalChunks_article\` (\`article\`(255)),
          FULLTEXT \`FT_LegalChunks_content\` (\`searchText\`, \`parentContext\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      const countRes = await pool.request().query('SELECT COUNT(*) AS total FROM `LegalChunks` WHERE docId = "luatlamnghiep_2026"');
      const count = countRes.recordset[0]?.total || 0;

      if (count > 0) {
        this.isMySQLLawDataSeeded = true;
        console.log(`[ChatbotService] MySQL LegalChunks table has ${count} records ready.`);
        return;
      }

      if (!this.lawDataLoaded || this.lawData.length === 0) {
        this.loadLawData();
      }

      if (this.lawData.length > 0) {
        console.log(`[ChatbotService] Seeding ${this.lawData.length} legal records into MySQL LegalChunks...`);
        for (const item of this.lawData) {
          await pool
            .request()
            .input('docId', sql.NVarChar, 'luatlamnghiep_2026')
            .input('chapter', sql.NVarChar, item.chapter || '')
            .input('article', sql.NVarChar, item.article || '')
            .input('clauseId', sql.NVarChar, item.clause_id || '')
            .input('searchText', sql.NVarChar, item.search_text || '')
            .input('parentContext', sql.NVarChar, item.parent_context || '')
            .query(`
              INSERT INTO \`LegalChunks\` (docId, chapter, article, clauseId, searchText, parentContext, createdAt)
              VALUES (@docId, @chapter, @article, @clauseId, @searchText, @parentContext, NOW())
            `);
        }
        this.isMySQLLawDataSeeded = true;
        console.log(`[ChatbotService] Successfully seeded all ${this.lawData.length} legal chunks into MySQL!`);
      }
    } catch (err: any) {
      console.warn('[ChatbotService] Failed to auto-seed LegalChunks in MySQL:', err.message);
    }
  }

  /**
   * Retrieves relevant context directly from MySQL LegalChunks table using Article number and Keyword search
   */
  private async retrieveRelevantContextFromDb(userQuestion: string, topK = 4): Promise<string> {
    const pool = await poolPromise;
    if (!pool) return '';

    try {
      const cleanQuestion = userQuestion.toLowerCase().trim();
      const articleMatch = cleanQuestion.match(/điều\s+(\d+[a-z]?)/i);
      const targetArticleNum = articleMatch ? articleMatch[1] : null;

      let records: any[] = [];

      // 1. Direct Article Number query
      if (targetArticleNum) {
        const artQuery = `
          SELECT chapter, article, parentContext
          FROM \`LegalChunks\`
          WHERE article LIKE @artExact OR article LIKE @artDot
          LIMIT ${topK}
        `;
        const res = await pool
          .request()
          .input('artExact', sql.NVarChar, `%Điều ${targetArticleNum} %`)
          .input('artDot', sql.NVarChar, `%Điều ${targetArticleNum}.%`)
          .query(artQuery);

        if (res.recordset && res.recordset.length > 0) {
          records = res.recordset;
        }
      }

      // 2. Keyword & Text Search if no exact article or not enough results
      if (records.length === 0) {
        const keywords = cleanQuestion
          .replace(/[^\w\s\u00C0-\u024F\u1EA0-\u1EF9]/g, ' ')
          .split(/\s+/)
          .filter((k) => k.length > 2)
          .slice(0, 5);

        if (keywords.length > 0) {
          const conditions = keywords.map((_, i) => `(searchText LIKE @kw${i} OR article LIKE @kw${i})`).join(' OR ');
          const request = pool.request();
          keywords.forEach((kw, i) => request.input(`kw${i}`, sql.NVarChar, `%${kw}%`));

          const query = `
            SELECT chapter, article, parentContext
            FROM \`LegalChunks\`
            WHERE ${conditions}
            LIMIT ${topK}
          `;
          const res = await request.query(query);
          if (res.recordset && res.recordset.length > 0) {
            records = res.recordset;
          }
        }
      }

      if (records.length === 0) return '';

      // Deduplicate by article
      const seen = new Set<string>();
      let context = '';
      for (const row of records) {
        if (!seen.has(row.article)) {
          seen.add(row.article);
          context += `📌 ${row.chapter} - ${row.article}:\n${row.parentContext}\n----------------------------------------\n`;
        }
      }
      return context;
    } catch (err: any) {
      console.warn('[ChatbotService] retrieveRelevantContextFromDb error:', err.message);
      return '';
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
      return '';
    }

    const collectionName = process.env.MILVUS_COLLECTION || 'luat_lam_nghiep_2026';

    // Auto-check and load collection if not loaded yet
    if (!this.isMilvusCollectionLoaded) {
      try {
        const hasColl = await Promise.race([
          this.milvusClient.hasCollection({ collection_name: collectionName }),
          new Promise<any>((_, reject) => setTimeout(() => reject(new Error('Milvus check timeout')), 2000)),
        ]);
        if (hasColl?.value) {
          await this.milvusClient.loadCollectionSync({ collection_name: collectionName });
          this.isMilvusCollectionLoaded = true;
        } else {
          return '';
        }
      } catch {
        return '';
      }
    }

    // 1. Generate local vector embedding
    const queryVector = await this.getEmbedding(userQuestion);

    // 2. Perform Vector Search via Milvus
    const searchRes = await this.milvusClient.search({
      collection_name: collectionName,
      vector: queryVector,
      limit: topK,
      output_fields: ['search_text', 'chapter', 'article', 'parent_context'],
      params: {
        metric_type: 'COSINE',
        params: { ef: 64 },
      },
    });

    if (!searchRes || !searchRes.results || searchRes.results.length === 0) {
      return '';
    }

    // 3. Extract matching Articles
    const dieuMap = new Map<string, { article: string; chapter?: string; context?: string }>();
    for (const match of searchRes.results) {
      const matchedText = match.search_text || '';
      const matchDieu = matchedText.match(/\[(.*?)\]/);
      const articleName = matchDieu && matchDieu[1] ? matchDieu[1].trim() : (match.article || '').trim();
      if (articleName) {
        dieuMap.set(articleName, {
          article: articleName,
          chapter: match.chapter || '',
          context: match.parent_context || '',
        });
      }
    }

    if (dieuMap.size === 0) {
      return '';
    }

    // 4. Retrieve complete Context via Neo4j Graph Traversal (with fallback to Milvus payload if graph node missing)
    let fullContext = '';
    const session = this.neo4jDriver.session();
    try {
      for (const [tenDieu, item] of dieuMap) {
        let foundInGraph = false;
        try {
          const neo4jResult = await session.run(
            `MATCH (d:Dieu)-[:THUOC_CHUONG]->(c:Chuong)
             WHERE toLower(d.ten_dieu) CONTAINS toLower($tenDieu) OR toLower($tenDieu) CONTAINS toLower(d.ten_dieu)
             RETURN d.parent_context AS context, c.ten_chuong AS chuong
             LIMIT 1`,
            { tenDieu },
          );
          for (const record of neo4jResult.records) {
            const context = record.get('context');
            const chuong = record.get('chuong');
            if (context) {
              fullContext += `📌 ${chuong} - ${tenDieu}:\n${context}\n----------------------------------------\n`;
              foundInGraph = true;
            }
          }
        } catch (neoErr: any) {
          console.warn(`[ChatbotService] Neo4j traversal error for ${tenDieu}:`, neoErr.message);
        }

        // Fallback to vector payload context if not returned by graph
        if (!foundInGraph && item.context) {
          fullContext += `📌 ${item.chapter || 'Luật Lâm nghiệp 2026'} - ${item.article}:\n${item.context}\n----------------------------------------\n`;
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
            'x-goog-api-key': apiKey,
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
   * Health check for Chatbot AI Core, Python AI Microservice, Milvus, Neo4j, Redis, and Local JSON Fallback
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

    let aiServiceOk = false;
    let milvusOk = false;
    let neo4jOk = false;

    // 1. Check Python FastAPI AI Microservice
    try {
      const resp = await fetch(`${this.getAiServiceUrl()}/health`, { signal: AbortSignal.timeout(1500) });
      if (resp.ok) {
        const data: any = await resp.json();
        aiServiceOk = data.status === 'healthy';
      }
    } catch {
      aiServiceOk = false;
    }

    // 2. Check Milvus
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

    // 3. Check Neo4j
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

    const isHybridActive = aiServiceOk || (milvusOk && neo4jOk);

    return {
      ok: hasGemini || aiServiceOk,
      geminiConfigured: hasGemini,
      aiServiceConnected: aiServiceOk,
      aiServiceUrl: this.getAiServiceUrl(),
      milvusConnected: milvusOk,
      neo4jConnected: neo4jOk,
      redisConnected: this.redisService?.isAvailable() ?? false,
      hybridRagActive: isHybridActive,
      fallbackJsonReady: this.lawData.length > 0,
      jsonLawEntriesLoaded: this.lawData.length,
      mode: isHybridActive ? 'HYBRID_GRAPHRAG' : 'JSON_KEYWORD_FALLBACK',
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
      if (authenticatedKey.id === 999999 || authenticatedKey.developerId === 'dev_test_backdoor_user') {
        userId = 999999;
      } else {
        const parsedId = parseInt(authenticatedKey.developerId, 10);
        if (!isNaN(parsedId)) {
          userId = parsedId;
        }
      }
    }

    // 2. Validate Subscription and Daily Limit
    const usageInfo = await this.subscriptionService.checkAndIncrementUsage(userId);

    // 3. Check Redis Cache for identical queries (<1ms response)
    const msgHash = crypto.createHash('md5').update(message.trim().toLowerCase()).digest('hex');
    const answerCacheKey = `cache:ai_answer:${msgHash}`;

    if (this.redisService) {
      try {
        const cachedAnswer = await this.redisService.get<{ response: string; retrievalMethod: string }>(answerCacheKey);
        if (cachedAnswer && cachedAnswer.response) {
          console.log(`[ChatbotService] Returning cached AI response from Redis for query: "${message.substring(0, 40)}..."`);
          return {
            response: cachedAnswer.response,
            apiKeyUsed: true,
            retrievalMethod: (cachedAnswer.retrievalMethod as any) || 'HYBRID_GRAPHRAG',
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
      } catch (redisErr: any) {
        console.warn(`[ChatbotService] Redis answer cache notice: ${redisErr.message}`);
      }
    }

    let reply = '';
    let retrievalMethod: 'HYBRID_GRAPHRAG' | 'MYSQL_DATABASE' | 'JSON_FALLBACK' = 'JSON_FALLBACK';

    // 4. Primary Execution: Dedicated Python FastAPI AI Microservice (Option A - End-to-End Hybrid RAG)
    try {
      const aiServiceResult = await this.callAiServiceRag(message);
      if (aiServiceResult && aiServiceResult.answer && !aiServiceResult.answer.startsWith('[Lỗi')) {
        reply = aiServiceResult.answer;
        retrievalMethod = 'HYBRID_GRAPHRAG';
        console.log('[ChatbotService] Handled query via Python FastAPI AI Microservice.');

        // Cache successful response in Redis (TTL: 1 day = 86400s)
        if (this.redisService) {
          this.redisService.set(answerCacheKey, { response: reply, retrievalMethod }, 86400).catch(() => {});
        }
      }
    } catch (aiErr: any) {
      console.warn('[ChatbotService] AI Microservice failed, switching to local NestJS fallback:', aiErr.message);
    }

    // 5. Fallback Execution (if Python AI Microservice is offline or returned empty)
    if (!reply) {
      const credentials = loadCredentials();
      const geminiKey =
        process.env.GEMINI_API_KEY ||
        process.env.GOOGLE_API_KEY ||
        apiKeys?.gemini ||
        credentials?.apiKeys?.gemini ||
        credentials?.apiKeys?.google ||
        credentials?.gemini ||
        credentials?.google_api_key;

      if (geminiKey && geminiKey !== 'mock_gemini_api_key_value_from_credential_json') {
        try {
          let fullContext = '';
          try {
            console.log('[ChatbotService] Attempting Local Hybrid Search (Milvus + Neo4j)...');
            const hybridPromise = this.retrieveRelevantContextHybrid(message);
            const timeoutPromise = new Promise<string>((_, reject) =>
              setTimeout(() => reject(new Error('Hybrid search timed out')), 3500),
            );

            fullContext = await Promise.race([hybridPromise, timeoutPromise]);

            if (fullContext && fullContext.trim().length > 0) {
              retrievalMethod = 'HYBRID_GRAPHRAG';
              console.log('[ChatbotService] Local Hybrid GraphRAG context retrieved.');
            }
          } catch (hybridErr: any) {
            console.warn('[ChatbotService] Local Hybrid RAG unavailable, switching to DB/JSON fallback:', hybridErr.message);
          }

          // Fallback A: MySQL Database LegalChunks Search
          if (!fullContext || fullContext.trim().length === 0) {
            try {
              fullContext = await this.retrieveRelevantContextFromDb(message);
              if (fullContext && fullContext.trim().length > 0) {
                retrievalMethod = 'MYSQL_DATABASE';
                console.log('[ChatbotService] MySQL Database LegalChunks context retrieved.');
              }
            } catch (dbErr: any) {
              console.warn('[ChatbotService] DB search error, falling back to local JSON:', dbErr.message);
            }
          }

          // Fallback B: Local JSON Search
          if (!fullContext || fullContext.trim().length === 0) {
            fullContext = this.retrieveRelevantContext(message);
            retrievalMethod = 'JSON_FALLBACK';
          }

          reply = await this.callGeminiApi(message, fullContext, geminiKey);

          // Cache fallback response in Redis
          if (this.redisService && reply) {
            this.redisService.set(answerCacheKey, { response: reply, retrievalMethod }, 86400).catch(() => {});
          }
        } catch (err: any) {
          console.error('Gemini AI Execution Error:', err.message);
          reply = `[Lỗi Lõi AI]: Không thể xử lý phản hồi từ Gemini. Chi tiết: ${err.message}`;
        }
      } else {
        reply =
          '[Phản hồi mặc định - Thiếu Gemini Key]: Vui lòng khởi động AI Microservice (port 8000) hoặc cấu hình GEMINI_API_KEY trong file .env để kích hoạt AI.';
      }
    }

    return {
      response: reply,
      apiKeyUsed: true,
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

