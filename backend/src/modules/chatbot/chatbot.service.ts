import {
  Injectable,
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  GatewayTimeoutException,
  HttpException,
  InternalServerErrorException,
  ServiceUnavailableException,
  NotFoundException,
  UnauthorizedException,
  OnModuleInit,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { SendMessageDto } from './dto/send-message.dto';
import { ApiKeyRecord } from '../../common/interfaces/api-key.interface';
import { SubscriptionService, TokenUsageCharge } from '../subscription/subscription.service';
import { codedHttpError } from '../subscription/coded-http-error';
import { RedisService } from '../../core/redis/redis.service';
import { AiQuotaException } from '../../common/exceptions/ai-quota.exception';
import { isAdminUser, resolveUserTier } from '../../common/utils/admin.util';
import { readRequiredEnv } from '../../common/utils/env.util';
import { createSseParser } from '../../common/utils/sse.util';
import { MilvusClient } from '@zilliz/milvus2-sdk-node';
import * as neo4j from 'neo4j-driver';

import { sql, poolPromise, IDbPool, IDbTransaction } from '../../core/database/database.provider';

/** Một lượt hội thoại gửi kèm cho dịch vụ AI làm ngữ cảnh */
interface AiChatResult {
  answer: string;
  context: string;
  references: string[];
  rewrittenQuery?: string;
  model: string;
  agentOrchestrator: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export type ChatStreamEvent = { event: 'status' | 'token' | 'replace'; data: any };

export interface PreparedTurn {
  message: string;
  userId: number;
  isAdmin: boolean;
  allowance: any;
  sessionId: string;
  userTier: 'free' | 'paid';
  conversationHistory: ChatTurn[];
}

interface ChatTurn {
  role: string;
  content: string;
}

/** Chatbot pháp luật lâm nghiệp */
@Injectable()
export class ChatbotService implements OnModuleInit, OnModuleDestroy {
  private milvusClient: MilvusClient | null = null;
  private neo4jDriver: neo4j.Driver | null = null;
  private hasInitializedConnections = false;
  private chatTablesReady = false;

  constructor(
    private readonly subscriptionService: SubscriptionService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  onModuleInit() {
    this.checkAiMicroservice().then((isAvailable) => {
      if (isAvailable) {
        console.log(`[ChatbotService] Dedicated Python AI Microservice is ONLINE at ${this.getAiServiceUrl()}`);
      } else {
        console.warn(
          `[ChatbotService] AI Microservice at ${this.getAiServiceUrl()} is not ready yet; chat requests fail until it is.`,
        );
      }
    });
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

  /** Pings the dedicated Python FastAPI AI Microservice healthcheck */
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

  /** Calls the Python AI Microservice for one conversational Multi-Agent LangGraph RAG turn */
  private async callAiServiceChat(
    message: string,
    sessionId = 'default_session',
    userTier: 'free' | 'paid' = 'free',
    history: ChatTurn[] = [],
  ): Promise<AiChatResult> {
    const url = `${this.getAiServiceUrl()}/api/v1/rag/chat`;
    const aiTimeout = parseInt(process.env.AI_SERVICE_TIMEOUT || '300000', 10);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          session_id: sessionId,
          user_tier: userTier,
          history,
        }),
        signal: AbortSignal.timeout(aiTimeout),
      });
    } catch (err: any) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new GatewayTimeoutException(
          `Dịch vụ AI không phản hồi trong ${Math.round(aiTimeout / 1000)} giây. Vui lòng thử lại.`,
        );
      }
      console.error(`[ChatbotService] Cannot reach AI Microservice at ${url}: ${err?.message}`);
      throw new ServiceUnavailableException('Không kết nối được dịch vụ AI. Vui lòng thử lại sau.');
    }

    const data: any = await response.json().catch(() => null);
    return this.parseAiChatResponse(response, data, message);
  }

  private async callAiServiceChatStream(
    turn: PreparedTurn,
    onEvent: (evt: ChatStreamEvent) => void,
    signal?: AbortSignal,
  ): Promise<AiChatResult> {
    const url = `${this.getAiServiceUrl()}/api/v1/rag/chat/stream`;
    const aiTimeout = parseInt(process.env.AI_SERVICE_TIMEOUT || '300000', 10);
    const timeoutSignal = AbortSignal.timeout(aiTimeout);
    const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({
          message: turn.message,
          session_id: turn.sessionId,
          user_tier: turn.userTier,
          history: turn.conversationHistory,
        }),
        signal: combined,
      });
    } catch (err: any) {
      throw this.aiFetchError(err, url, aiTimeout, timeoutSignal);
    }

    if (!response.ok || !response.body) {
      const data: any = await response.json().catch(() => null);
      return this.parseAiChatResponse({ ok: false, status: response.status }, data, turn.message);
    }

    let done: any = null;
    let failure: any = null;
    const parser = createSseParser(({ event, data }) => {
      if (event === 'done') done = data;
      else if (event === 'error') failure = data;
      else if (event === 'status' || event === 'token' || event === 'replace') onEvent({ event, data });
    });
    const decoder = new TextDecoder();
    try {
      for await (const chunk of response.body as any) {
        parser.feed(decoder.decode(chunk, { stream: true }));
        if (done || failure) break;
      }
      parser.end();
    } catch (err: any) {
      throw this.aiFetchError(err, url, aiTimeout, timeoutSignal);
    }

    if (failure) {
      return this.parseAiChatResponse(
        { ok: false, status: Number(failure.status) || 502 },
        { detail: failure.detail },
        turn.message,
      );
    }
    if (!done) throw new BadGatewayException('Dịch vụ AI ngắt luồng trả lời giữa chừng.');
    return this.parseAiChatResponse({ ok: true, status: 200 }, done, turn.message);
  }

  private aiFetchError(err: any, url: string, aiTimeout: number, timeoutSignal: AbortSignal) {
    if (timeoutSignal.aborted) {
      return new GatewayTimeoutException(
        `Dịch vụ AI không phản hồi trong ${Math.round(aiTimeout / 1000)} giây. Vui lòng thử lại.`,
      );
    }
    if (err?.name === 'AbortError') return err;
    console.error(`[ChatbotService] Cannot reach AI Microservice at ${url}: ${err?.message}`);
    return new ServiceUnavailableException('Không kết nối được dịch vụ AI. Vui lòng thử lại sau.');
  }

  private parseAiChatResponse(response: { ok: boolean; status: number }, data: any, message: string): AiChatResult {
    if (!response.ok) {
      const detail = typeof data?.detail === 'string' ? data.detail : `HTTP ${response.status}`;
      console.error(`[ChatbotService] AI Microservice error ${response.status}: ${detail}`);
      throw new BadGatewayException(`Dịch vụ AI gặp lỗi: ${detail}`);
    }

    if (!data?.success || typeof data.answer !== 'string' || !data.answer.trim()) {
      throw new BadGatewayException('Dịch vụ AI trả về câu trả lời rỗng.');
    }

    const usage = data.usage || {};
    const totalTokens = Number(usage.total_tokens);
    const answeredWithoutModel = totalTokens === 0 && Number(usage.llm_calls) === 0;
    if (!Number.isInteger(totalTokens) || totalTokens < 0 || (totalTokens === 0 && !answeredWithoutModel)) {
      console.error('[ChatbotService] AI Microservice response has no usage.total_tokens; cannot bill the answer.');
      throw new BadGatewayException('Dịch vụ AI không báo số token đã dùng nên không thể ghi nhận câu trả lời.');
    }
    if (typeof data.model !== 'string' || !data.model.trim()) {
      throw new BadGatewayException('Dịch vụ AI không báo tên mô hình đã dùng.');
    }
    return {
      answer: data.answer,
      context: data.context || '',
      references: Array.isArray(data.references) ? data.references : [],
      rewrittenQuery: data.rewritten_query || message,
      model: data.model,
      agentOrchestrator: data.agent_orchestrator || 'LANGGRAPH_MULTI_AGENT',
      promptTokens: Number(usage.prompt_tokens || 0),
      completionTokens: Number(usage.completion_tokens || 0),
      totalTokens,
    };
  }

  /** Kết nối Milvus và Neo4j cho GET /chatbot/health */
  private initConnections() {
    if (this.hasInitializedConnections) return;
    const env = readRequiredEnv(
      ['MILVUS_URL', 'NEO4J_URI', 'NEO4J_USER', 'NEO4J_PASSWORD'] as const,
      'Kiểm tra Milvus/Neo4j',
    );
    const address = env.MILVUS_URL.replace('http://', '').replace('https://', '');
    this.milvusClient = new MilvusClient({ address });
    // SDK kết nối ngay trong constructor; Milvus không truy cập được thì promise này bị từ chối mà
    // không ai chờ, làm sập cả tiến trình. Lỗi vẫn được báo qua hasCollection ở checkHealth.
    this.milvusClient.connectPromise.catch(() => undefined);
    this.neo4jDriver = neo4j.driver(env.NEO4J_URI, neo4j.auth.basic(env.NEO4J_USER, env.NEO4J_PASSWORD));

    this.hasInitializedConnections = true;
    console.log('Successfully initialized connections to Milvus and Neo4j');
  }

  /** Pool MySQL dùng để lưu trò chuyện */
  private async getChatPool(): Promise<IDbPool> {
    const pool = await poolPromise;
    if (!pool) {
      throw codedHttpError(
        ServiceUnavailableException,
        'CHAT_STORAGE_UNAVAILABLE',
        'Không kết nối được cơ sở dữ liệu MySQL để lưu lịch sử trò chuyện. Vui lòng thử lại sau.',
      );
    }
    return pool;
  }

  /** Lỗi khi đọc/ghi phiên trò chuyện */
  private chatStorageError(message: string, err: any): HttpException {
    if (err instanceof HttpException) return err;
    console.error(`[ChatbotService] ${message} ${err?.message ?? err}`);
    return codedHttpError(ServiceUnavailableException, 'CHAT_STORAGE_UNAVAILABLE', `${message} Vui lòng thử lại sau.`);
  }

  /** Ensures ChatSessions and ChatMessages tables exist in MySQL */
  private async ensureChatTablesInMySQL() {
    if (this.chatTablesReady) return;
    const pool = await this.getChatPool();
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
    this.chatTablesReady = true;
  }

  /** Retrieves all chat sessions for a specific authenticated user */
  async getUserSessions(userId: number) {
    try {
      await this.ensureChatTablesInMySQL();
      const pool = await this.getChatPool();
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
      throw this.chatStorageError('Không đọc được danh sách phiên trò chuyện.', err);
    }
  }

  /** Creates a new chat session for a user */
  async createSession(userId: number, title = 'Cuộc trò chuyện mới') {
    const sessionId = crypto.randomUUID();
    try {
      await this.ensureChatTablesInMySQL();
      const pool = await this.getChatPool();
      await pool
        .request()
        .input('id', sql.VarChar, sessionId)
        .input('userId', sql.Int, userId)
        .input('title', sql.NVarChar, title)
        .query(`
          INSERT INTO \`ChatSessions\` (\`id\`, \`userId\`, \`title\`, \`createdAt\`, \`updatedAt\`)
          VALUES (@id, @userId, @title, NOW(), NOW())
        `);
    } catch (err: any) {
      throw this.chatStorageError('Không tạo được phiên trò chuyện mới.', err);
    }

    return { id: sessionId, userId, title, createdAt: new Date(), updatedAt: new Date(), messageCount: 0 };
  }

  /** Gets details and full message history of a specific session (Anti-IDOR protected) */
  async getSessionDetails(userId: number, sessionId: string, isAdmin = false) {
    try {
      await this.ensureChatTablesInMySQL();
      const pool = await this.getChatPool();
      const sessionRes = await pool
        .request()
        .input('id', sql.VarChar, sessionId)
        .query('SELECT * FROM `ChatSessions` WHERE id = @id LIMIT 1');

      if (!sessionRes.recordset || sessionRes.recordset.length === 0) {
        throw new NotFoundException('Không tìm thấy phiên trò chuyện.');
      }

      const session = sessionRes.recordset[0];
      if (Number(session.userId) !== Number(userId) && !isAdmin) {
        throw new ForbiddenException('Bạn không có quyền truy cập phiên trò chuyện của người dùng khác.');
      }

      const messagesRes = await pool
        .request()
        .input('sessionId', sql.VarChar, sessionId)
        .query('SELECT * FROM `ChatMessages` WHERE sessionId = @sessionId ORDER BY createdAt ASC, id ASC');

      const messages = (messagesRes.recordset || []).map((m: any) => {
        let refs: any[] = [];
        if (m.contextReferences) {
          try {
            refs = JSON.parse(m.contextReferences);
          } catch {
            throw codedHttpError(
              InternalServerErrorException,
              'CHAT_DATA_INVALID',
              `Trích dẫn đã lưu của tin nhắn ${m.id} không phải JSON hợp lệ.`,
            );
          }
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
      throw this.chatStorageError('Không đọc được phiên trò chuyện.', err);
    }
  }

  /** Deletes a chat session and its cascade messages (Anti-IDOR protected) */
  async deleteSession(userId: number, sessionId: string, isAdmin = false) {
    try {
      await this.ensureChatTablesInMySQL();
      const pool = await this.getChatPool();

      const sessionRes = await pool
        .request()
        .input('id', sql.VarChar, sessionId)
        .query('SELECT id, userId FROM `ChatSessions` WHERE id = @id LIMIT 1');

      if (!sessionRes.recordset || sessionRes.recordset.length === 0) {
        throw new NotFoundException('Không tìm thấy phiên hội thoại.');
      }

      const session = sessionRes.recordset[0];
      if (Number(session.userId) !== Number(userId) && !isAdmin) {
        throw new ForbiddenException('Bạn không có quyền xóa phiên hội thoại của người dùng khác.');
      }

      await pool.transaction(async (tx) => {
        await tx
          .request()
          .input('sessionId', sql.VarChar, sessionId)
          .query('DELETE FROM `ChatMessages` WHERE sessionId = @sessionId');
        await tx
          .request()
          .input('id', sql.VarChar, sessionId)
          .input('userId', sql.Int, session.userId)
          .query('DELETE FROM `ChatSessions` WHERE id = @id AND userId = @userId');
      });

      return true;
    } catch (err: any) {
      throw this.chatStorageError('Không xóa được phiên hội thoại.', err);
    }
  }

  /** Updates session title (Anti-IDOR protected) */
  async updateSessionTitle(userId: number, sessionId: string, title: string, isAdmin = false) {
    try {
      await this.ensureChatTablesInMySQL();
      const pool = await this.getChatPool();

      const sessionRes = await pool
        .request()
        .input('id', sql.VarChar, sessionId)
        .query('SELECT id, userId FROM `ChatSessions` WHERE id = @id LIMIT 1');

      if (!sessionRes.recordset || sessionRes.recordset.length === 0) {
        throw new NotFoundException('Không tìm thấy phiên hội thoại.');
      }

      const session = sessionRes.recordset[0];
      if (Number(session.userId) !== Number(userId) && !isAdmin) {
        throw new ForbiddenException('Bạn không có quyền đổi tên phiên hội thoại của người dùng khác.');
      }

      await pool
        .request()
        .input('id', sql.VarChar, sessionId)
        .input('title', sql.NVarChar, title)
        .query('UPDATE `ChatSessions` SET title = @title, updatedAt = NOW() WHERE id = @id');

      return true;
    } catch (err: any) {
      throw this.chatStorageError('Không đổi được tên phiên hội thoại.', err);
    }
  }

  /** Trạng thái dịch vụ AI (đường trả lời duy nhất của chatbot), Milvus, Neo4j và Redis */
  async getHealth() {
    let aiServiceOk = false;
    let milvusOk = false;
    let neo4jOk = false;
    let aiServiceError: string | null = null;
    let milvusError: string | null = null;
    let neo4jError: string | null = null;
    const errorText = (err: unknown) => {
      const response = (err as { getResponse?: () => unknown })?.getResponse?.() as { message?: unknown } | undefined;
      return String(response?.message ?? (err as Error)?.message ?? err);
    };

    try {
      const resp = await fetch(`${this.getAiServiceUrl()}/health`, { signal: AbortSignal.timeout(1500) });
      if (resp.ok) {
        const data: any = await resp.json();
        aiServiceOk = data.status === 'healthy';
        if (!aiServiceOk) aiServiceError = `ai-service báo trạng thái "${data.status}".`;
      } else {
        aiServiceError = `ai-service trả HTTP ${resp.status}.`;
      }
    } catch (err) {
      aiServiceOk = false;
      aiServiceError = errorText(err);
    }

    try {
      this.initConnections();
      const { MILVUS_COLLECTION } = readRequiredEnv(['MILVUS_COLLECTION'] as const, 'Kiểm tra Milvus');
      if (this.milvusClient) {
        const collCheck = await Promise.race([
          this.milvusClient.hasCollection({ collection_name: MILVUS_COLLECTION }),
          new Promise<any>((_, reject) => setTimeout(() => reject(new Error('Milvus ping timeout')), 1000)),
        ]);
        milvusOk = collCheck?.value === true;
        if (!milvusOk) milvusError = `Milvus chưa có collection "${MILVUS_COLLECTION}".`;
      }
    } catch (err) {
      milvusOk = false;
      milvusError = errorText(err);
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
      } else {
        neo4jError = 'Chưa khởi tạo được kết nối Neo4j.';
      }
    } catch (err) {
      neo4jOk = false;
      neo4jError = errorText(err);
    }

    return {
      ok: aiServiceOk,
      aiServiceConnected: aiServiceOk,
      aiServiceUrl: this.getAiServiceUrl(),
      milvusConnected: milvusOk,
      neo4jConnected: neo4jOk,
      aiServiceError,
      milvusError,
      neo4jError,
      redisConnected: this.redisService?.isAvailable() ?? false,
      mode: aiServiceOk ? 'LANGGRAPH_MULTI_AGENT' : 'UNAVAILABLE',
    };
  }

  /** Bước trước khi gọi AI, trong một giao dịch: kiểm tra quyền với phiên (tạo phiên nếu chưa có), đọc 10 tin nhắn gần nhất làm lịch sử và lưu câu hỏi */
  private async saveUserTurn(userId: number, sessionId: string, message: string, isAdmin: boolean): Promise<ChatTurn[]> {
    try {
      await this.ensureChatTablesInMySQL();
      const pool = await this.getChatPool();
      return await pool.transaction(async (tx) => {
        const checkSession = await tx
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
          await tx
            .request()
            .input('id', sql.VarChar, sessionId)
            .input('userId', sql.Int, userId)
            .input('title', sql.NVarChar, autoTitle)
            .query('INSERT INTO `ChatSessions` (id, userId, title, createdAt, updatedAt) VALUES (@id, @userId, @title, NOW(), NOW())');
        }

        const historyRes = await tx
          .request()
          .input('sessionId', sql.VarChar, sessionId)
          .query('SELECT role, content FROM `ChatMessages` WHERE sessionId = @sessionId ORDER BY createdAt DESC, id DESC LIMIT 10');
        const history: ChatTurn[] = (historyRes.recordset || [])
          .map((r: any) => ({ role: r.role, content: r.content }))
          .reverse();

        await tx
          .request()
          .input('sessionId', sql.VarChar, sessionId)
          .input('role', sql.VarChar, 'user')
          .input('content', sql.NVarChar, message)
          .query('INSERT INTO `ChatMessages` (sessionId, role, content, createdAt) VALUES (@sessionId, @role, @content, NOW())');

        return history;
      });
    } catch (err: any) {
      if (err instanceof ForbiddenException) throw err;
      console.error(`[ChatbotService] Cannot store the user message (session ${sessionId}): ${err?.message}`);
      throw codedHttpError(
        ServiceUnavailableException,
        'CHAT_PERSIST_FAILED',
        'Không lưu được câu hỏi vào lịch sử trò chuyện nên chưa gửi tới trợ lý AI và chưa trừ token. Vui lòng thử lại sau.',
      );
    }
  }

  /** Lưu câu trả lời của trợ lý trong giao dịch trừ token (xem sendMessage, bước 4) */
  private async saveAssistantTurn(
    tx: IDbTransaction,
    sessionId: string,
    reply: string,
    references: string[],
    retrievalMethod: string,
    rewrittenQuery: string,
  ): Promise<void> {
    await tx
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

    await tx
      .request()
      .input('id', sql.VarChar, sessionId)
      .query('UPDATE `ChatSessions` SET updatedAt = NOW() WHERE id = @id');
  }

  /** Một lượt hỏi đáp: 1 */
  async sendMessage(dto: SendMessageDto, authenticatedKey?: ApiKeyRecord, webUserId?: number, userRole?: string) {
    const turn = await this.prepareTurn(dto, authenticatedKey, webUserId, userRole);
    const aiResult = await this.callAiServiceChat(turn.message, turn.sessionId, turn.userTier, turn.conversationHistory);
    return this.finishTurn(turn, aiResult);
  }

  async streamTurn(turn: PreparedTurn, onEvent: (evt: ChatStreamEvent) => void, signal?: AbortSignal) {
    const aiResult = await this.callAiServiceChatStream(turn, onEvent, signal);
    if (signal?.aborted) throw new Error('Client disconnected');
    return this.finishTurn(turn, aiResult);
  }

  async prepareTurn(
    dto: SendMessageDto,
    authenticatedKey?: ApiKeyRecord,
    webUserId?: number,
    userRole?: string,
  ): Promise<PreparedTurn> {
    const { message } = dto;

    if (!message) {
      throw new BadRequestException('Message is required');
    }

    if (!webUserId) {
      throw new UnauthorizedException('Yêu cầu đăng nhập.');
    }
    const userId = webUserId;
    const isAdmin = !authenticatedKey && isAdminUser({ id: userId, role: userRole });

    const allowance = await this.subscriptionService.checkTokenAllowance(userId, isAdmin);
    if (!allowance.allowed) {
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

    const sessionId = dto.sessionId || crypto.randomUUID();
    const userTier = resolveUserTier(allowance.plan, userRole, isAdmin);

    const conversationHistory = await this.saveUserTurn(userId, sessionId, message, isAdmin);
    return { message, userId, isAdmin, allowance, sessionId, userTier, conversationHistory };
  }

  private async finishTurn(turn: PreparedTurn, aiResult: AiChatResult) {
    const { message, userId, isAdmin, allowance, sessionId, userTier } = turn;
    const references = aiResult.references;
    const rewrittenQuery = aiResult.rewrittenQuery || message;
    const retrievalMethod = aiResult.agentOrchestrator;
    console.log(
      `[ChatbotService] Answered via Multi-Agent AI Microservice (Tier: ${userTier}, References: ${references.length}, Tokens: ${aiResult.totalTokens}).`,
    );

    let reply = aiResult.answer;
    let tokenRecord: TokenUsageCharge;
    try {
      tokenRecord = await this.subscriptionService.recordTokenUsage(
        userId,
        {
          promptTokens: aiResult.promptTokens,
          completionTokens: aiResult.completionTokens,
          totalTokens: aiResult.totalTokens,
          sessionId,
          model: aiResult.model,
          userQuestion: message,
          isAdmin,
        },
        async (tx, charge) => {
          reply =
            !isAdmin && charge.isOutOfTokens
              ? aiResult.answer +
                this.subscriptionService.buildAppendedOutOfTokensNotice(
                  allowance.plan,
                  charge.tokensUsed,
                  charge.tokensAfter,
                  allowance.minTokenAsk,
                )
              : aiResult.answer;
          await this.saveAssistantTurn(tx, sessionId, reply, references, retrievalMethod, rewrittenQuery);
        },
      );
    } catch (err: any) {
      console.error(
        `[ChatbotService] Cannot store the answer and charge tokens (session ${sessionId}); transaction rolled back: ${err?.message}`,
      );
      throw codedHttpError(
        InternalServerErrorException,
        'CHAT_PERSIST_FAILED',
        'Không lưu được câu trả lời và ghi nhận token cho lượt hỏi này nên câu trả lời bị hủy và chưa trừ token. Vui lòng gửi lại câu hỏi.',
      );
    }
    const outOfTokens = !isAdmin && tokenRecord.isOutOfTokens;

    return {
      response: reply,
      sessionId,
      userTier,
      references,
      rewrittenQuery: rewrittenQuery !== message ? rewrittenQuery : undefined,
      retrievalMethod,
      outOfTokens,
      tokenUsage: {
        promptTokens: aiResult.promptTokens,
        completionTokens: aiResult.completionTokens,
        totalTokens: aiResult.totalTokens,
        tokensCharged: tokenRecord.tokensCharged,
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

