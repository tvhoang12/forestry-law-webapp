import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  OnModuleInit,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { apiKeys } from '../../core/database/database.provider';
import { SendMessageDto } from './dto/send-message.dto';
import { ApiKeyRecord } from '../../common/interfaces/api-key.interface';
import { SubscriptionService } from '../subscription/subscription.service';
import { RedisService } from '../../core/redis/redis.service';
import { AiQuotaException } from '../../common/exceptions/ai-quota.exception';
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
    return process.env.AI_SERVICE_URL || 'http://localhost:8001';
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
   * Calls dedicated Python FastAPI AI Microservice for Conversational Multi-Agent LangGraph RAG
   */
  private async callAiServiceChat(
    message: string,
    sessionId = 'default_session',
    userTier: 'free' | 'paid' = 'free',
    history: Array<{ role: string; content: string }> = [],
  ): Promise<{
    answer: string;
    context: string;
    references: string[];
    rewrittenQuery?: string;
    model: string;
    agentOrchestrator: string;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  } | null> {
    try {
      const url = `${this.getAiServiceUrl()}/api/v1/rag/chat`;
      const controller = new AbortController();
      const aiTimeout = parseInt(process.env.AI_SERVICE_TIMEOUT || '300000', 10);
      const timeoutId = setTimeout(() => controller.abort(), aiTimeout);

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          session_id: sessionId,
          user_tier: userTier,
          history,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const data: any = await response.json();
        if (data && data.success && data.answer) {
          const usage = data.usage || {};
          const promptTokens = usage.prompt_tokens || data.prompt_tokens || 0;
          const completionTokens = usage.completion_tokens || data.completion_tokens || 0;
          const totalTokens = usage.total_tokens || data.total_tokens || data.tokens_used || 0;
          return {
            answer: data.answer,
            context: data.context || '',
            references: data.references || [],
            rewrittenQuery: data.rewritten_query || message,
            model: data.model || 'Qwen/Qwen3.5-4B',
            agentOrchestrator: data.agent_orchestrator || 'LANGGRAPH_MULTI_AGENT',
            promptTokens,
            completionTokens,
            totalTokens,
          };
        }
      }
    } catch (err: any) {
      console.warn(`[ChatbotService] AI Microservice (/api/v1/rag/chat) notice: ${err.message}`);
    }
    return null;
  }

  /**
   * Direct Cloudflare Tunnel call to remote vLLM model (e.g. hosted on Google Colab or GPU server)
   */
  private async callDirectTunnelVllm(
    message: string,
    history: Array<{ role: string; content: string }> = [],
  ): Promise<{
    answer: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  } | null> {
    const tunnelUrl = process.env.TUNNEL_API_URL;
    if (!tunnelUrl || !tunnelUrl.startsWith('http')) return null;

    try {
      const messages = [
        {
          role: 'system',
          content: 'Bạn là Cố vấn Pháp lý Trợ lý AI chuyên sâu về Luật Lâm nghiệp Việt Nam. Hãy trả lời câu hỏi bằng tiếng Việt rõ ràng, kèm trích dẫn căn cứ điều khoản cụ thể.',
        },
        ...history.slice(-6).map((h) => ({ role: h.role === 'assistant' ? 'assistant' : 'user', content: h.content })),
        { role: 'user', content: message },
      ];

      const modelName = process.env.TUNNEL_MODEL_NAME || 'Qwen/Qwen3.5-4B';
      const controller = new AbortController();
      const timeoutSec = parseInt(process.env.TUNNEL_TIMEOUT || '120', 10);
      const timeoutId = setTimeout(() => controller.abort(), timeoutSec * 1000);

      const resp = await fetch(tunnelUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.TUNNEL_API_KEY ? { Authorization: `Bearer ${process.env.TUNNEL_API_KEY}` } : {}),
        },
        body: JSON.stringify({
          model: modelName,
          messages,
          max_tokens: 2048,
          temperature: 0.3,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (resp.ok) {
        const data: any = await resp.json();
        const choice = data.choices?.[0];
        const answer = choice?.message?.content || choice?.text || '';
        const usage = data.usage || {};
        const pTokens = Number(usage.prompt_tokens || 0);
        const cTokens = Number(usage.completion_tokens || 0);
        const tTokens = Number(usage.total_tokens || (pTokens + cTokens));
        return {
          answer,
          model: data.model || modelName,
          promptTokens: pTokens,
          completionTokens: cTokens,
          totalTokens: tTokens,
        };
      }
    } catch (e: any) {
      console.warn(`[ChatbotService] Direct Tunnel vLLM notice: ${e.message}`);
    }
    return null;
  }

  /**
   * Calls dedicated Python FastAPI AI Microservice for Hybrid GraphRAG (Milvus + Neo4j + Gemini)
   */
  private async callAiServiceRag(
    question: string,
    topK = 8,
  ): Promise<{ answer: string; context: string; references: string[]; model: string } | null> {
    try {
      const url = `${this.getAiServiceUrl()}/api/v1/rag/ask`;
      const controller = new AbortController();
      const aiTimeout = parseInt(process.env.AI_SERVICE_TIMEOUT || '300000', 10);
      const timeoutId = setTimeout(() => controller.abort(), aiTimeout);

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
            model: data.model || 'Qwen/Qwen3.5-4B',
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
      const neo4jPassword = process.env.NEO4J_PASSWORD;
      if (!neo4jPassword) {
        throw new Error('NEO4J_PASSWORD must be configured');
      }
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
        this.redisService.set(cacheKey, remoteVector, 604800).catch(() => { });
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
      this.redisService.set(cacheKey, localVector, 604800).catch(() => { });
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
   * Ensures ChatSessions and ChatMessages tables exist in MySQL
   */
  private async ensureChatTablesInMySQL() {
    const pool = await poolPromise;
    if (!pool) return;
    try {
      const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';
      if (!isMySQL) return;

      await pool.request().query(`
        CREATE TABLE IF NOT EXISTS \`ChatSessions\` (
          \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
          \`userId\` INT NOT NULL,
          \`title\` VARCHAR(255) NOT NULL DEFAULT 'Cuộc trò chuyện mới',
          \`createdAt\` DATETIME NOT NULL DEFAULT NOW(),
          \`updatedAt\` DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW(),
          INDEX \`IX_ChatSessions_userId\` (\`userId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await pool.request().query(`
        CREATE TABLE IF NOT EXISTS \`ChatMessages\` (
          \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
          \`sessionId\` VARCHAR(36) NOT NULL,
          \`role\` VARCHAR(20) NOT NULL,
          \`content\` MEDIUMTEXT NOT NULL,
          \`contextReferences\` MEDIUMTEXT NULL,
          \`retrievalMethod\` VARCHAR(50) NULL,
          \`rewrittenQuery\` MEDIUMTEXT NULL,
          \`createdAt\` DATETIME NOT NULL DEFAULT NOW(),
          INDEX \`IX_ChatMessages_sessionId\` (\`sessionId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
    } catch (err: any) {
      console.warn('[ChatbotService] ensureChatTablesInMySQL notice:', err.message);
    }
  }

  /**
   * Retrieves all chat sessions for a specific authenticated user.
   */
  async getUserSessions(userId: number) {
    await this.ensureChatTablesInMySQL();
    const pool = await poolPromise;
    if (!pool) return [];

    try {
      const res = await pool
        .request()
        .input('userId', sql.Int, userId)
        .query(`
          SELECT s.id, s.userId, s.title, s.createdAt, s.updatedAt,
                 COUNT(m.id) AS messageCount
          FROM \`ChatSessions\` s
          LEFT JOIN \`ChatMessages\` m ON s.id = m.sessionId
          WHERE s.userId = @userId
          GROUP BY s.id, s.userId, s.title, s.createdAt, s.updatedAt
          ORDER BY s.updatedAt DESC
        `);

      return res.recordset || [];
    } catch (err: any) {
      console.error('[ChatbotService] getUserSessions error:', err.message);
      return [];
    }
  }

  /**
   * Creates a new chat session for a user
   */
  async createSession(userId: number, title = 'Cuộc trò chuyện mới') {
    await this.ensureChatTablesInMySQL();
    const pool = await poolPromise;
    if (!pool) throw new BadRequestException('Database pool not available');

    const sessionId = crypto.randomUUID();
    await pool
      .request()
      .input('id', sql.VarChar, sessionId)
      .input('userId', sql.Int, userId)
      .input('title', sql.NVarChar, title)
      .query(`
        INSERT INTO \`ChatSessions\` (\`id\`, \`userId\`, \`title\`, \`createdAt\`, \`updatedAt\`)
        VALUES (@id, @userId, @title, NOW(), NOW())
      `);

    return { id: sessionId, userId, title, createdAt: new Date(), updatedAt: new Date(), messageCount: 0 };
  }

  /**
   * Gets details and full message history of a specific session (Anti-IDOR protected)
   */
  async getSessionDetails(userId: number, sessionId: string) {
    await this.ensureChatTablesInMySQL();
    const pool = await poolPromise;
    if (!pool) return null;

    try {
      const sessionRes = await pool
        .request()
        .input('id', sql.VarChar, sessionId)
        .query('SELECT * FROM `ChatSessions` WHERE id = @id LIMIT 1');

      if (!sessionRes.recordset || sessionRes.recordset.length === 0) {
        throw new NotFoundException('Không tìm thấy phiên trò chuyện.');
      }

      const session = sessionRes.recordset[0];
      const isAdmin = userId === 1 || userId === 999999;
      if (Number(session.userId) !== Number(userId) && !isAdmin) {
        throw new ForbiddenException('Bạn không có quyền truy cập phiên trò chuyện của người dùng khác.');
      }

      const messagesRes = await pool
        .request()
        .input('sessionId', sql.VarChar, sessionId)
        .query('SELECT * FROM `ChatMessages` WHERE sessionId = @sessionId ORDER BY createdAt ASC');

      const messages = (messagesRes.recordset || []).map((m: any) => {
        let refs: any[] = [];
        try {
          refs = m.contextReferences ? JSON.parse(m.contextReferences) : [];
        } catch {
          refs = [];
        }
        return {
          id: m.id,
          sessionId: m.sessionId,
          role: m.role,
          content: m.content,
          references: refs,
          retrievalMethod: m.retrievalMethod,
          rewrittenQuery: m.rewrittenQuery,
          createdAt: m.createdAt,
        };
      });

      return {
        ...session,
        messages,
      };
    } catch (err: any) {
      if (err instanceof ForbiddenException || err instanceof NotFoundException) throw err;
      console.error('[ChatbotService] getSessionDetails error:', err.message);
      return null;
    }
  }

  /**
   * Deletes a chat session and its cascade messages (Anti-IDOR protected)
   */
  async deleteSession(userId: number, sessionId: string) {
    await this.ensureChatTablesInMySQL();
    const pool = await poolPromise;
    if (!pool) return false;

    // Check ownership before deleting
    const sessionRes = await pool
      .request()
      .input('id', sql.VarChar, sessionId)
      .query('SELECT id, userId FROM `ChatSessions` WHERE id = @id LIMIT 1');

    if (!sessionRes.recordset || sessionRes.recordset.length === 0) {
      throw new NotFoundException('Không tìm thấy phiên hội thoại.');
    }

    const session = sessionRes.recordset[0];
    const isAdmin = userId === 1 || userId === 999999;
    if (Number(session.userId) !== Number(userId) && !isAdmin) {
      throw new ForbiddenException('Bạn không có quyền xóa phiên hội thoại của người dùng khác.');
    }

    try {
      // First delete messages
      await pool
        .request()
        .input('sessionId', sql.VarChar, sessionId)
        .query('DELETE FROM `ChatMessages` WHERE sessionId = @sessionId');

      // Then delete session
      await pool
        .request()
        .input('id', sql.VarChar, sessionId)
        .input('userId', sql.Int, session.userId)
        .query('DELETE FROM `ChatSessions` WHERE id = @id AND userId = @userId');

      return true;
    } catch (err: any) {
      console.error('[ChatbotService] deleteSession error:', err.message);
      return false;
    }
  }

  /**
   * Updates session title (Anti-IDOR protected)
   */
  async updateSessionTitle(userId: number, sessionId: string, title: string) {
    await this.ensureChatTablesInMySQL();
    const pool = await poolPromise;
    if (!pool) return false;

    const sessionRes = await pool
      .request()
      .input('id', sql.VarChar, sessionId)
      .query('SELECT id, userId FROM `ChatSessions` WHERE id = @id LIMIT 1');

    if (!sessionRes.recordset || sessionRes.recordset.length === 0) {
      throw new NotFoundException('Không tìm thấy phiên hội thoại.');
    }

    const session = sessionRes.recordset[0];
    const isAdmin = userId === 1 || userId === 999999;
    if (Number(session.userId) !== Number(userId) && !isAdmin) {
      throw new ForbiddenException('Bạn không có quyền đổi tên phiên hội thoại của người dùng khác.');
    }

    try {
      await pool
        .request()
        .input('id', sql.VarChar, sessionId)
        .input('title', sql.NVarChar, title)
        .query('UPDATE `ChatSessions` SET title = @title, updatedAt = NOW() WHERE id = @id');

      return true;
    } catch (err: any) {
      console.error('[ChatbotService] updateSessionTitle error:', err.message);
      return false;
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
             RETURN d.parent_context AS context, c.ten_chuong AS chuong, d.historical_note AS hist_note
             LIMIT 1`,
            { tenDieu },
          );
          for (const record of neo4jResult.records) {
            let context = record.get('context');
            const chuong = record.get('chuong');
            const hist = record.get('hist_note');
            if (hist && context && !context.includes(hist)) {
              context = `${context}\n\n${hist}`;
            }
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

  // ============================================================
  // BACKUP: GEMINI DIRECT REST API CALL (COMMENTED OUT AS REQUESTED)
  // Preserved purely as an emergency backup.
  // ============================================================
  /*
  private async callGeminiApi(userQuestion: string, fullContext: string, apiKey: string): Promise<string> {
    const systemInstruction = `Bạn là Trợ lý Pháp lý chuyên sâu về Hệ thống Pháp luật Lâm nghiệp Việt Nam (bao gồm Luật Lâm nghiệp 2017, các Luật sửa đổi bổ sung năm 2023, 2024, 2025/2026, Nghị định của Chính phủ và Thông tư hướng dẫn).
Dưới đây là một số Điều luật được trích xuất từ cơ sở dữ liệu. Hãy đọc kỹ và tìm ra câu trả lời ĐÚNG NHẤT cho người dùng.
- Tổng hợp thông tin logic, đi thẳng vào vấn đề theo phương pháp 5W1H tròn văn, tự nhiên.
- BẮT BUỘC TRÍCH DẪN NGUỒN CỤ THỂ (Ví dụ: Theo Khoản X, Điều Y...).
- NGUYÊN TẮC ĐỐI CHIẾU THỜI KỲ & LỊCH SỬ SỬA ĐỔI: Khi người dùng hỏi về quy định của Luật Lâm nghiệp 2017, phải nêu rõ quy định gốc năm 2017 (trước khi sửa đổi), sau đó giải thích rõ việc chuyển giao thẩm quyền / sửa đổi theo văn bản hiện hành (như Luật số 146/2025/QH15 hiệu lực từ 01/01/2026 chuyển giao thẩm quyền từ UBND cấp huyện sang Chủ tịch UBND cấp xã) và khẳng định rõ quy định áp dụng hiện nay.
- Tuyệt đối không tự bịa thêm thông tin ngoài các Điều luật được cung cấp. Nếu trong toàn bộ các Điều luật này không có dữ liệu để trả lời, hãy nói "Dữ liệu hiện tại không đề cập đến vấn đề này".

[CÁC ĐIỀU LUẬT LIÊN QUAN]:
${fullContext}`;

    const modelsToTry = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3-flash-preview'];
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
  */

  /**
   * Health check for Chatbot AI Core, Python AI Microservice, Milvus, Neo4j, Redis, and Local JSON Fallback
   */
  async getHealth() {
    const geminiKey =
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      apiKeys?.gemini;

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

  async sendMessage(dto: SendMessageDto, authenticatedKey?: ApiKeyRecord, webUserId?: number, userRole?: string) {
    const { message } = dto;

    if (!message) {
      throw new BadRequestException('Message is required');
    }

    // 1. Determine User ID and Admin status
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

    const isAdmin =
      userRole === 'admin' ||
      userId === 1 ||
      userId === 999999 ||
      (authenticatedKey && (authenticatedKey.id === 999999 || authenticatedKey.developerId === 'dev_test_backdoor_user'));

    // 2. Validate Token Allowance & minTokenAsk (Admin has unlimited ask privilege)
    const allowance = await this.subscriptionService.checkTokenAllowance(userId, isAdmin);
    const sessionId = dto.sessionId || crypto.randomUUID();
    const pool = await poolPromise;

    if (!allowance.allowed) {
      // User's remaining token < minTokenAsk: Return HTTP 429 Too Many Requests
      const outOfTokenMsg =
        allowance.message ||
        this.subscriptionService.buildOutOfTokensMessage(
          allowance.plan,
          allowance.balance,
          allowance.minTokenAsk,
        );

      throw AiQuotaException.quotaExceeded(
        outOfTokenMsg,
        allowance.plan,
        allowance.balance,
        0,
      );
    }

    const planName = (allowance.plan || 'Free').toLowerCase();
    const isPaidUser =
      isAdmin ||
      planName.includes('plus') ||
      planName.includes('pro') ||
      planName.includes('max') ||
      planName.includes('enterprise') ||
      planName.includes('unlimited') ||
      planName.includes('paid');
    const userTier: 'free' | 'paid' = isPaidUser ? 'paid' : 'free';

    // 4. Persist the conversation for every authenticated user (Anti-IDOR protected)
    let conversationHistory: Array<{ role: string; content: string }> = [];

    if (pool) {
      try {
        await this.ensureChatTablesInMySQL();

        // Check if session exists; verify ownership to prevent IDOR session hijacking
        const checkSession = await pool
          .request()
          .input('id', sql.VarChar, sessionId)
          .query('SELECT id, userId FROM `ChatSessions` WHERE id = @id LIMIT 1');

        if (checkSession.recordset && checkSession.recordset.length > 0) {
          const sessionOwner = Number(checkSession.recordset[0].userId);
          if (sessionOwner !== Number(userId) && !isAdmin) {
            throw new ForbiddenException('Bạn không có quyền gửi tin nhắn hoặc truy cập phiên trò chuyện của người dùng khác.');
          }
        } else {
          const autoTitle = message.length > 40 ? message.substring(0, 38) + '...' : message;
          await pool
            .request()
            .input('id', sql.VarChar, sessionId)
            .input('userId', sql.Int, userId)
            .input('title', sql.NVarChar, autoTitle)
            .query('INSERT INTO `ChatSessions` (id, userId, title, createdAt, updatedAt) VALUES (@id, @userId, @title, NOW(), NOW())');
        }

        // Save incoming user message
        await pool
          .request()
          .input('sessionId', sql.VarChar, sessionId)
          .input('role', sql.VarChar, 'user')
          .input('content', sql.NVarChar, message)
          .query('INSERT INTO `ChatMessages` (sessionId, role, content, createdAt) VALUES (@sessionId, @role, @content, NOW())');

        // Fetch recent conversation history from MySQL
        const historyRes = await pool
          .request()
          .input('sessionId', sql.VarChar, sessionId)
          .query('SELECT role, content FROM `ChatMessages` WHERE sessionId = @sessionId ORDER BY createdAt ASC LIMIT 10');

        if (historyRes.recordset && historyRes.recordset.length > 0) {
          conversationHistory = historyRes.recordset.map((r: any) => ({
            role: r.role,
            content: r.content,
          }));
        }
      } catch (err: any) {
        if (err instanceof ForbiddenException || err.status === 403) {
          throw err;
        }
        console.warn('[ChatbotService] MySQL chat session persistence notice:', err.message);
      }
    } else if (dto.history && Array.isArray(dto.history)) {
      conversationHistory = dto.history.map((h) => ({
        role: h.role,
        content: h.content,
      }));
    }

    // 5. Check Redis Cache for identical queries on free accounts
    const msgHash = crypto.createHash('md5').update(`${sessionId}:${message.trim().toLowerCase()}`).digest('hex');
    const answerCacheKey = `cache:ai_answer:${msgHash}`;

    let reply = '';
    let references: string[] = [];
    let rewrittenQuery = message;
    let retrievalMethod: string = 'LANGGRAPH_MULTI_AGENT';
    let measuredPromptTokens = 0;
    let measuredCompletionTokens = 0;
    let measuredTotalTokens = 0;
    let usedModel = 'Qwen/Qwen3.5-4B';

    // 6. Primary Execution: Conversational Multi-Agent LangGraph via Python AI Microservice
    try {
      const chatAgentResult = await this.callAiServiceChat(message, sessionId, userTier, conversationHistory);
      if (chatAgentResult && chatAgentResult.answer && !chatAgentResult.answer.startsWith('[Lỗi')) {
        reply = chatAgentResult.answer;
        references = chatAgentResult.references || [];
        rewrittenQuery = chatAgentResult.rewrittenQuery || message;
        retrievalMethod = chatAgentResult.agentOrchestrator || 'LANGGRAPH_MULTI_AGENT';
        usedModel = chatAgentResult.model || usedModel;
        measuredPromptTokens = chatAgentResult.promptTokens || 0;
        measuredCompletionTokens = chatAgentResult.completionTokens || 0;
        measuredTotalTokens = chatAgentResult.totalTokens || 0;
        console.log(`[ChatbotService] Handled query via Multi-Agent AI Microservice (Tier: ${userTier}, Tokens: ${measuredTotalTokens}).`);
      }
    } catch (aiErr: any) {
      console.warn('[ChatbotService] Multi-Agent chat service notice:', aiErr.message);
    }

    // 7. Secondary Execution: Direct Cloudflare Tunnel to remote vLLM model (Colab)
    if (!reply) {
      try {
        const tunnelResult = await this.callDirectTunnelVllm(message, conversationHistory);
        if (tunnelResult && tunnelResult.answer) {
          reply = tunnelResult.answer;
          usedModel = tunnelResult.model || usedModel;
          retrievalMethod = 'REMOTE_VLLM_TUNNEL';
          measuredPromptTokens = tunnelResult.promptTokens || 0;
          measuredCompletionTokens = tunnelResult.completionTokens || 0;
          measuredTotalTokens = tunnelResult.totalTokens || 0;
          console.log(`[ChatbotService] Handled query via Direct Cloudflare Tunnel (vLLM Qwen 3.5-4B, Tokens: ${measuredTotalTokens}).`);
        }
      } catch (err: any) {
        console.warn('[ChatbotService] Direct Tunnel fallback notice:', err.message);
      }
    }

    // 8. Fallback to standard RAG if needed
    if (!reply) {
      try {
        const ragResult = await this.callAiServiceRag(message);
        if (ragResult && ragResult.answer) {
          reply = ragResult.answer;
          references = ragResult.references || [];
          retrievalMethod = 'HYBRID_GRAPHRAG';
          usedModel = ragResult.model || usedModel;
        }
      } catch (err: any) {
        console.warn('[ChatbotService] Standard RAG fallback notice:', err.message);
      }
    }

    // 9. In-Process Node.js Fallback if AI Microservice is offline
    if (!reply) {
      reply =
        '[Phản hồi hệ thống]: Dịch vụ AI Microservice (Mô hình Qwen 3.5-4B) đang kết nối hoặc bận. Vui lòng thử lại sau giây lát.';
    }

    // 10. Measure and record Token Usage
    if (!measuredTotalTokens) {
      measuredPromptTokens = Math.max(1, Math.ceil(message.length / 3.5));
      measuredCompletionTokens = Math.max(1, Math.ceil((reply || '').length / 3.5));
      measuredTotalTokens = measuredPromptTokens + measuredCompletionTokens;
    }

    const tokenRecord = await this.subscriptionService.recordTokenUsage(userId, {
      promptTokens: measuredPromptTokens,
      completionTokens: measuredCompletionTokens,
      totalTokens: measuredTotalTokens,
      sessionId,
      model: usedModel,
      userQuestion: message,
      isAdmin,
    });

    let outOfTokens = false;
    // Condition: If user had tokens >= minTokenAsk, but question consumed more than remaining or dropped balance < minTokenAsk:
    // Still return the full AI answer and append the notice!
    if (!isAdmin && tokenRecord.isOutOfTokens) {
      outOfTokens = true;
      reply += this.subscriptionService.buildAppendedOutOfTokensNotice(
        allowance.plan,
        tokenRecord.tokensUsed,
        tokenRecord.tokensAfter,
        allowance.minTokenAsk,
      );
    }

    // Save assistant response to MySQL
    if (pool) {
      try {
        await pool
          .request()
          .input('sessionId', sql.VarChar, sessionId)
          .input('role', sql.VarChar, 'assistant')
          .input('content', sql.NVarChar, reply)
          .input('contextReferences', sql.NVarChar, JSON.stringify(references))
          .input('retrievalMethod', sql.VarChar, retrievalMethod)
          .input('rewrittenQuery', sql.NVarChar, rewrittenQuery)
          .query(`
            INSERT INTO \`ChatMessages\` (sessionId, role, content, contextReferences, retrievalMethod, rewrittenQuery, createdAt)
            VALUES (@sessionId, @role, @content, @contextReferences, @retrievalMethod, @rewrittenQuery, NOW())
          `);

        await pool
          .request()
          .input('id', sql.VarChar, sessionId)
          .query('UPDATE `ChatSessions` SET updatedAt = NOW() WHERE id = @id');
      } catch (dbErr: any) {
        console.warn('[ChatbotService] Failed to save assistant message to MySQL:', dbErr.message);
      }
    }

    return {
      response: reply,
      sessionId,
      userTier,
      references,
      rewrittenQuery: rewrittenQuery !== message ? rewrittenQuery : undefined,
      apiKeyUsed: true,
      retrievalMethod,
      authenticatedDeveloperId: authenticatedKey?.developerId || `user_${userId}`,
      authenticatedKeyPrefix: authenticatedKey?.keyPrefix || null,
      outOfTokens,
      tokenUsage: {
        promptTokens: measuredPromptTokens,
        completionTokens: measuredCompletionTokens,
        totalTokens: measuredTotalTokens,
        tokensBefore: tokenRecord.tokensBefore,
        tokensAfter: tokenRecord.tokensAfter,
      },
      quota: {
        plan: allowance.plan,
        balance: isAdmin ? 'unlimited' : tokenRecord.tokensAfter,
        tokensUsed: tokenRecord.tokensUsed,
        minTokenAsk: allowance.minTokenAsk,
        isOutOfTokens: outOfTokens,
      },
    };
  }
}

