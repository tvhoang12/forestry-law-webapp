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
import { isAdminUser } from '../../common/utils/admin.util';
import { readRequiredEnv } from '../../common/utils/env.util';
import { MilvusClient } from '@zilliz/milvus2-sdk-node';
import * as neo4j from 'neo4j-driver';

import { sql, poolPromise, IDbPool, IDbTransaction } from '../../core/database/database.provider';

/** Một lượt hội thoại gửi kèm cho dịch vụ AI làm ngữ cảnh. */
interface ChatTurn {
  role: string;
  content: string;
}

/**
 * Chatbot pháp luật lâm nghiệp. Câu trả lời chỉ đến từ bước tổng hợp có căn cứ (grounded synthesis)
 * của dịch vụ AI (POST {AI_SERVICE_URL}/api/v1/rag/chat); backend không tự truy xuất điều luật và
 * không có đường trả lời thay thế. Dịch vụ AI lỗi thì request lỗi, không trừ token.
 */
@Injectable()
export class ChatbotService implements OnModuleInit, OnModuleDestroy {
  // Kết nối Milvus/Neo4j chỉ dùng để báo trạng thái ở GET /chatbot/health; truy xuất do dịch vụ AI làm.
  private milvusClient: MilvusClient | null = null;
  private neo4jDriver: neo4j.Driver | null = null;
  private hasInitializedConnections = false;
  private chatTablesReady = false;

  constructor(
    private readonly subscriptionService: SubscriptionService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  onModuleInit() {
    // Chỉ ghi log trạng thái dịch vụ AI lúc khởi động.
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
   * Calls the Python AI Microservice for one conversational Multi-Agent LangGraph RAG turn.
   * Throws when the service fails; the caller does not try any other answer path.
   */
  private async callAiServiceChat(
    message: string,
    sessionId = 'default_session',
    userTier: 'free' | 'paid' = 'free',
    history: ChatTurn[] = [],
  ): Promise<{
    answer: string;
    context: string;
    references: string[];
    rewrittenQuery?: string;
    model: string;
    agentOrchestrator: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  }> {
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

    if (!response.ok) {
      const detail = typeof data?.detail === 'string' ? data.detail : `HTTP ${response.status}`;
      console.error(`[ChatbotService] AI Microservice error ${response.status}: ${detail}`);
      throw new BadGatewayException(`Dịch vụ AI gặp lỗi: ${detail}`);
    }

    if (!data?.success || typeof data.answer !== 'string' || !data.answer.trim()) {
      throw new BadGatewayException('Dịch vụ AI trả về câu trả lời rỗng.');
    }

    // Token được tính theo số máy chủ mô hình báo; không ước lượng thay khi thiếu.
    const usage = data.usage || {};
    const totalTokens = Number(usage.total_tokens);
    if (!Number.isInteger(totalTokens) || totalTokens <= 0) {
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

  /**
   * Kết nối Milvus và Neo4j cho GET /chatbot/health. Thiếu biến môi trường nào thì báo lỗi nêu tên biến
   * trước khi tạo kết nối nào (không dùng địa chỉ mặc định viết cứng).
   */
  private initConnections() {
    if (this.hasInitializedConnections) return;
    const env = readRequiredEnv(
      ['MILVUS_URL', 'NEO4J_URI', 'NEO4J_USER', 'NEO4J_PASSWORD'] as const,
      'Kiểm tra Milvus/Neo4j',
    );
    const address = env.MILVUS_URL.replace('http://', '').replace('https://', '');
    this.milvusClient = new MilvusClient({ address });
    this.neo4jDriver = neo4j.driver(env.NEO4J_URI, neo4j.auth.basic(env.NEO4J_USER, env.NEO4J_PASSWORD));

    this.hasInitializedConnections = true;
    console.log('Successfully initialized connections to Milvus and Neo4j');
  }

  /** Pool MySQL dùng để lưu trò chuyện. Không kết nối được thì 503 CHAT_STORAGE_UNAVAILABLE. */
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

  /**
   * Lỗi khi đọc/ghi phiên trò chuyện. Lỗi HTTP đã có (403, 404, 503...) giữ nguyên; lỗi cơ sở dữ
   * liệu được ghi log và trả 503 CHAT_STORAGE_UNAVAILABLE với thông báo cho trước.
   */
  private chatStorageError(message: string, err: any): HttpException {
    if (err instanceof HttpException) return err;
    console.error(`[ChatbotService] ${message} ${err?.message ?? err}`);
    return codedHttpError(ServiceUnavailableException, 'CHAT_STORAGE_UNAVAILABLE', `${message} Vui lòng thử lại sau.`);
  }

  /**
   * Ensures ChatSessions and ChatMessages tables exist in MySQL. Lỗi thì ném ra cho bên gọi.
   */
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

  /**
   * Retrieves all chat sessions for a specific authenticated user.
   */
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

  /**
   * Creates a new chat session for a user
   */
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

  /**
   * Gets details and full message history of a specific session (Anti-IDOR protected)
   */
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

  /**
   * Deletes a chat session and its cascade messages (Anti-IDOR protected)
   */
  async deleteSession(userId: number, sessionId: string, isAdmin = false) {
    try {
      await this.ensureChatTablesInMySQL();
      const pool = await this.getChatPool();

      // Check ownership before deleting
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

      // Xóa tin nhắn và phiên trong một giao dịch: không để lại phiên mất một nửa tin nhắn.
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

  /**
   * Updates session title (Anti-IDOR protected)
   */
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

  /**
   * Trạng thái dịch vụ AI (đường trả lời duy nhất của chatbot), Milvus, Neo4j và Redis.
   */
  async getHealth() {
    let aiServiceOk = false;
    let milvusOk = false;
    let neo4jOk = false;
    // Lý do một thành phần không sẵn sàng (lỗi cấu hình, hết thời gian, collection chưa nạp...).
    let aiServiceError: string | null = null;
    let milvusError: string | null = null;
    let neo4jError: string | null = null;
    const errorText = (err: unknown) => {
      const response = (err as { getResponse?: () => unknown })?.getResponse?.() as { message?: unknown } | undefined;
      return String(response?.message ?? (err as Error)?.message ?? err);
    };

    // 1. Check Python FastAPI AI Microservice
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

    // 2. Check Milvus: collection phải trùng collection của ai-service (MILVUS_COLLECTION, bắt buộc).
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

  /**
   * Bước trước khi gọi AI, trong một giao dịch: kiểm tra quyền với phiên (tạo phiên nếu chưa có), đọc
   * 10 tin nhắn gần nhất làm lịch sử và lưu câu hỏi. Phiên của người khác: 403. Lỗi cơ sở dữ liệu:
   * 503 CHAT_PERSIST_FAILED; khi đó AI chưa được gọi và chưa trừ token.
   */
  private async saveUserTurn(userId: number, sessionId: string, message: string, isAdmin: boolean): Promise<ChatTurn[]> {
    try {
      await this.ensureChatTablesInMySQL();
      const pool = await this.getChatPool();
      return await pool.transaction(async (tx) => {
        // Check if session exists; verify ownership to prevent IDOR session hijacking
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

        // Fetch the 10 most recent messages (before this one) as conversation history, oldest first
        const historyRes = await tx
          .request()
          .input('sessionId', sql.VarChar, sessionId)
          .query('SELECT role, content FROM `ChatMessages` WHERE sessionId = @sessionId ORDER BY createdAt DESC, id DESC LIMIT 10');
        const history: ChatTurn[] = (historyRes.recordset || [])
          .map((r: any) => ({ role: r.role, content: r.content }))
          .reverse();

        // Save incoming user message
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

  /** Lưu câu trả lời của trợ lý trong giao dịch trừ token (xem sendMessage, bước 4). */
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

  /**
   * Một lượt hỏi đáp:
   * 1. Kiểm tra số dư token (thiếu thì 429, chưa làm gì khác).
   * 2. Lưu câu hỏi (lỗi: 503 CHAT_PERSIST_FAILED, không gọi AI, không trừ token).
   * 3. Gọi dịch vụ AI (504 hết thời gian, 503 không kết nối được, 502 dịch vụ AI lỗi; không trừ token).
   * 4. Lưu câu trả lời và trừ token trong cùng một giao dịch: lưu lỗi hoặc trừ lỗi thì cả hai cùng
   *    rollback, trả 500 CHAT_PERSIST_FAILED; không trừ token cho câu trả lời chưa được lưu.
   */
  async sendMessage(dto: SendMessageDto, authenticatedKey?: ApiKeyRecord, webUserId?: number, userRole?: string) {
    const { message } = dto;

    if (!message) {
      throw new BadRequestException('Message is required');
    }

    // Guard đã xác định người dùng (JWT, hoặc chủ developerId của khóa API); không có thì từ chối.
    if (!webUserId) {
      throw new UnauthorizedException('Yêu cầu đăng nhập.');
    }
    const userId = webUserId;
    // Request bằng khóa API không bao giờ mang quyền quản trị (xem admin.util.ts).
    const isAdmin = !authenticatedKey && isAdminUser({ id: userId, role: userRole });

    // 1. Validate Token Allowance & minTokenAsk (Admin has unlimited ask privilege)
    const allowance = await this.subscriptionService.checkTokenAllowance(userId, isAdmin);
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

    const sessionId = dto.sessionId || crypto.randomUUID();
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

    // 2. Lưu câu hỏi trước khi gọi AI; lịch sử hội thoại đọc từ phiên đã lưu (Anti-IDOR protected).
    const conversationHistory = await this.saveUserTurn(userId, sessionId, message, isAdmin);

    // 3. Answer through the Multi-Agent LangGraph RAG of the Python AI Microservice.
    //    There is no other answer path: if it fails, the request fails and no tokens are charged.
    const aiResult = await this.callAiServiceChat(message, sessionId, userTier, conversationHistory);
    const references = aiResult.references;
    const rewrittenQuery = aiResult.rewrittenQuery || message;
    const retrievalMethod = aiResult.agentOrchestrator;
    console.log(
      `[ChatbotService] Answered via Multi-Agent AI Microservice (Tier: ${userTier}, References: ${references.length}, Tokens: ${aiResult.totalTokens}).`,
    );

    // 4. Trừ token theo số máy chủ mô hình báo và lưu câu trả lời trong cùng một giao dịch. Số dư
    //    không đủ thì trừ về 0, không ném lỗi: câu trả lời vẫn được lưu và trả, kèm thông báo hết token.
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
          // Số dư sau khi trừ thấp hơn minTokenAsk (kể cả khi đã về 0): nối thông báo hết token;
          // câu hỏi kế tiếp bị checkTokenAllowance chặn.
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
      // [v1.1] Khóa API chưa phát hành: bỏ apiKeyUsed, authenticatedDeveloperId, authenticatedKeyPrefix khỏi phản hồi.
      // apiKeyUsed: true,
      retrievalMethod,
      // authenticatedDeveloperId: authenticatedKey?.developerId || `user_${userId}`,
      // authenticatedKeyPrefix: authenticatedKey?.keyPrefix || null,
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

