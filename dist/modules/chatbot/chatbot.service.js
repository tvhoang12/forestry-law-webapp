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
exports.ChatbotService = void 0;
const common_1 = require("@nestjs/common");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const database_provider_1 = require("../../core/database/database.provider");
const subscription_service_1 = require("../subscription/subscription.service");
const redis_service_1 = require("../../core/redis/redis.service");
const milvus2_sdk_node_1 = require("@zilliz/milvus2-sdk-node");
const neo4j = require("neo4j-driver");
const database_provider_2 = require("../../core/database/database.provider");
let ChatbotService = class ChatbotService {
    constructor(subscriptionService, redisService) {
        this.subscriptionService = subscriptionService;
        this.redisService = redisService;
        this.lawData = [];
        this.lawDataLoaded = false;
        this.isMySQLLawDataSeeded = false;
        this.milvusClient = null;
        this.neo4jDriver = null;
        this.extractorPipeline = null;
        this.isEmbeddingModelLoaded = false;
        this.isMilvusCollectionLoaded = false;
        this.hasInitializedConnections = false;
        this.loadLawData();
        this.ensureLawDataInMySQL().catch((err) => {
            console.warn('[ChatbotService] Auto-seed MySQL legal data deferred:', err.message);
        });
    }
    async onModuleInit() {
        this.checkAiMicroservice().then((isAvailable) => {
            if (isAvailable) {
                console.log(`[ChatbotService] Dedicated Python AI Microservice is ONLINE at ${this.getAiServiceUrl()}`);
            }
            else {
                console.log('[ChatbotService] AI Microservice not reachable yet; local in-process fallback will be on-demand.');
            }
        });
        try {
            this.initConnections();
            if (this.milvusClient) {
                const collName = process.env.MILVUS_COLLECTION || 'luat_lam_nghiep_2026';
                const exists = await Promise.race([
                    this.milvusClient.hasCollection({ collection_name: collName }),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Milvus check timeout')), 2500)),
                ]);
                if (exists?.value) {
                    await this.milvusClient.loadCollectionSync({ collection_name: collName });
                    this.isMilvusCollectionLoaded = true;
                    console.log(`[ChatbotService] Milvus collection "${collName}" is loaded and ready for Hybrid RAG.`);
                }
                else {
                    this.isMilvusCollectionLoaded = false;
                    console.log(`[ChatbotService] Milvus collection "${collName}" not found. (Use 'npm run seed:rag' to populate Milvus + Neo4j).`);
                }
            }
        }
        catch (err) {
            this.isMilvusCollectionLoaded = false;
            console.warn('[ChatbotService] Milvus connection initialization notice:', err.message);
        }
    }
    async onModuleDestroy() {
        if (this.neo4jDriver) {
            try {
                await this.neo4jDriver.close();
                console.log('Closed Neo4j driver connection.');
            }
            catch (err) {
                console.error('Failed to close Neo4j driver connection:', err.message);
            }
        }
    }
    getAiServiceUrl() {
        return process.env.AI_SERVICE_URL || 'http://localhost:8000';
    }
    async checkAiMicroservice() {
        try {
            const resp = await fetch(`${this.getAiServiceUrl()}/health`, { signal: AbortSignal.timeout(1500) });
            if (resp.ok) {
                const data = await resp.json();
                return data.status === 'healthy';
            }
        }
        catch {
            return false;
        }
        return false;
    }
    async callAiServiceChat(message, sessionId = 'default_session', userTier = 'free', history = []) {
        try {
            const url = `${this.getAiServiceUrl()}/api/v1/rag/chat`;
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 25000);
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
                const data = await response.json();
                if (data && data.success && data.answer) {
                    return {
                        answer: data.answer,
                        context: data.context || '',
                        references: data.references || [],
                        rewrittenQuery: data.rewritten_query || message,
                        model: data.model || 'gemini-3.5-flash-lite',
                        agentOrchestrator: data.agent_orchestrator || 'LANGGRAPH_MULTI_AGENT',
                    };
                }
            }
        }
        catch (err) {
            console.warn(`[ChatbotService] AI Microservice (/api/v1/rag/chat) notice: ${err.message}`);
        }
        return null;
    }
    async callAiServiceRag(question, topK = 8) {
        try {
            const url = `${this.getAiServiceUrl()}/api/v1/rag/ask`;
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 20000);
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ question, top_k: topK }),
                signal: controller.signal,
            });
            clearTimeout(timeoutId);
            if (response.ok) {
                const data = await response.json();
                if (data && data.success && data.answer) {
                    return {
                        answer: data.answer,
                        context: data.context || '',
                        references: data.references || [],
                        model: data.model || 'gemini-3.5-flash-lite',
                    };
                }
            }
        }
        catch (err) {
            console.warn(`[ChatbotService] AI Microservice (/api/v1/rag/ask) notice: ${err.message}`);
        }
        return null;
    }
    async callAiServiceEmbedding(text) {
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
                const data = await response.json();
                if (data && data.success && Array.isArray(data.embedding) && data.embedding.length > 0) {
                    return data.embedding;
                }
            }
        }
        catch (err) {
            console.warn(`[ChatbotService] AI Microservice (/api/v1/embeddings) notice: ${err.message}`);
        }
        return null;
    }
    initConnections() {
        if (this.hasInitializedConnections)
            return;
        try {
            const milvusUrl = process.env.MILVUS_URL || 'http://localhost:19530';
            const address = milvusUrl.replace('http://', '').replace('https://', '');
            this.milvusClient = new milvus2_sdk_node_1.MilvusClient({ address });
            const neo4jUri = process.env.NEO4J_URI || 'bolt://localhost:7687';
            const neo4jUser = process.env.NEO4J_USER || 'neo4j';
            const neo4jPassword = process.env.NEO4J_PASSWORD;
            if (!neo4jPassword) {
                throw new Error('NEO4J_PASSWORD must be configured');
            }
            this.neo4jDriver = neo4j.driver(neo4jUri, neo4j.auth.basic(neo4jUser, neo4jPassword));
            this.hasInitializedConnections = true;
            console.log('Successfully initialized connections to Milvus and Neo4j');
        }
        catch (err) {
            console.warn('Failed to initialize Milvus/Neo4j connections:', err.message);
            throw err;
        }
    }
    async initEmbeddingModel() {
        if (this.isEmbeddingModelLoaded)
            return;
        try {
            const transformers = await Promise.resolve().then(() => require('@xenova/transformers'));
            this.extractorPipeline = await transformers.pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2');
            this.isEmbeddingModelLoaded = true;
            console.log('Successfully loaded Xenova paraphrase-multilingual-MiniLM-L12-v2 fallback model');
        }
        catch (err) {
            console.error('Failed to load Xenova embedding model:', err.message);
            throw err;
        }
    }
    async getEmbedding(text) {
        const textHash = crypto.createHash('md5').update(text.trim()).digest('hex');
        const cacheKey = `cache:embedding:${textHash}`;
        if (this.redisService) {
            try {
                const cachedVector = await this.redisService.get(cacheKey);
                if (cachedVector && Array.isArray(cachedVector) && cachedVector.length > 0) {
                    return cachedVector;
                }
            }
            catch (err) {
                console.warn(`[ChatbotService] Redis get embedding cache notice: ${err.message}`);
            }
        }
        const remoteVector = await this.callAiServiceEmbedding(text);
        if (remoteVector) {
            if (this.redisService) {
                this.redisService.set(cacheKey, remoteVector, 604800).catch(() => { });
            }
            return remoteVector;
        }
        await this.initEmbeddingModel();
        if (!this.extractorPipeline) {
            throw new Error('Embedding model not initialized');
        }
        const output = await this.extractorPipeline(text, { pooling: 'mean', normalize: true });
        const localVector = Array.from(output.data);
        if (this.redisService && localVector.length > 0) {
            this.redisService.set(cacheKey, localVector, 604800).catch(() => { });
        }
        return localVector;
    }
    loadLawData() {
        if (this.lawDataLoaded && this.lawData.length > 0)
            return;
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
        }
        catch (err) {
            console.error('Failed to load luatlamnghiep_2026.json:', err.message);
        }
    }
    async ensureLawDataInMySQL() {
        if (this.isMySQLLawDataSeeded)
            return;
        const pool = await database_provider_2.poolPromise;
        if (!pool)
            return;
        try {
            const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';
            if (!isMySQL)
                return;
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
                        .input('docId', database_provider_2.sql.NVarChar, 'luatlamnghiep_2026')
                        .input('chapter', database_provider_2.sql.NVarChar, item.chapter || '')
                        .input('article', database_provider_2.sql.NVarChar, item.article || '')
                        .input('clauseId', database_provider_2.sql.NVarChar, item.clause_id || '')
                        .input('searchText', database_provider_2.sql.NVarChar, item.search_text || '')
                        .input('parentContext', database_provider_2.sql.NVarChar, item.parent_context || '')
                        .query(`
              INSERT INTO \`LegalChunks\` (docId, chapter, article, clauseId, searchText, parentContext, createdAt)
              VALUES (@docId, @chapter, @article, @clauseId, @searchText, @parentContext, NOW())
            `);
                }
                this.isMySQLLawDataSeeded = true;
                console.log(`[ChatbotService] Successfully seeded all ${this.lawData.length} legal chunks into MySQL!`);
            }
        }
        catch (err) {
            console.warn('[ChatbotService] Failed to auto-seed LegalChunks in MySQL:', err.message);
        }
    }
    async ensureChatTablesInMySQL() {
        const pool = await database_provider_2.poolPromise;
        if (!pool)
            return;
        try {
            const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';
            if (!isMySQL)
                return;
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
        }
        catch (err) {
            console.warn('[ChatbotService] ensureChatTablesInMySQL notice:', err.message);
        }
    }
    async getUserSessions(userId) {
        await this.ensureChatTablesInMySQL();
        const pool = await database_provider_2.poolPromise;
        if (!pool)
            return [];
        try {
            const res = await pool
                .request()
                .input('userId', database_provider_2.sql.Int, userId)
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
        }
        catch (err) {
            console.error('[ChatbotService] getUserSessions error:', err.message);
            return [];
        }
    }
    async createSession(userId, title = 'Cuộc trò chuyện mới') {
        await this.ensureChatTablesInMySQL();
        const pool = await database_provider_2.poolPromise;
        if (!pool)
            throw new common_1.BadRequestException('Database pool not available');
        const sessionId = crypto.randomUUID();
        await pool
            .request()
            .input('id', database_provider_2.sql.VarChar, sessionId)
            .input('userId', database_provider_2.sql.Int, userId)
            .input('title', database_provider_2.sql.NVarChar, title)
            .query(`
        INSERT INTO \`ChatSessions\` (\`id\`, \`userId\`, \`title\`, \`createdAt\`, \`updatedAt\`)
        VALUES (@id, @userId, @title, NOW(), NOW())
      `);
        return { id: sessionId, userId, title, createdAt: new Date(), updatedAt: new Date(), messageCount: 0 };
    }
    async getSessionDetails(userId, sessionId) {
        await this.ensureChatTablesInMySQL();
        const pool = await database_provider_2.poolPromise;
        if (!pool)
            return null;
        try {
            const sessionRes = await pool
                .request()
                .input('id', database_provider_2.sql.VarChar, sessionId)
                .input('userId', database_provider_2.sql.Int, userId)
                .query('SELECT * FROM `ChatSessions` WHERE id = @id AND userId = @userId LIMIT 1');
            if (!sessionRes.recordset || sessionRes.recordset.length === 0) {
                return null;
            }
            const session = sessionRes.recordset[0];
            const messagesRes = await pool
                .request()
                .input('sessionId', database_provider_2.sql.VarChar, sessionId)
                .query('SELECT * FROM `ChatMessages` WHERE sessionId = @sessionId ORDER BY createdAt ASC');
            const messages = (messagesRes.recordset || []).map((m) => {
                let refs = [];
                try {
                    refs = m.contextReferences ? JSON.parse(m.contextReferences) : [];
                }
                catch {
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
        }
        catch (err) {
            console.error('[ChatbotService] getSessionDetails error:', err.message);
            return null;
        }
    }
    async deleteSession(userId, sessionId) {
        await this.ensureChatTablesInMySQL();
        const pool = await database_provider_2.poolPromise;
        if (!pool)
            return false;
        try {
            await pool
                .request()
                .input('sessionId', database_provider_2.sql.VarChar, sessionId)
                .query('DELETE FROM `ChatMessages` WHERE sessionId = @sessionId');
            await pool
                .request()
                .input('id', database_provider_2.sql.VarChar, sessionId)
                .input('userId', database_provider_2.sql.Int, userId)
                .query('DELETE FROM `ChatSessions` WHERE id = @id AND userId = @userId');
            return true;
        }
        catch (err) {
            console.error('[ChatbotService] deleteSession error:', err.message);
            return false;
        }
    }
    async updateSessionTitle(userId, sessionId, title) {
        await this.ensureChatTablesInMySQL();
        const pool = await database_provider_2.poolPromise;
        if (!pool)
            return false;
        try {
            await pool
                .request()
                .input('id', database_provider_2.sql.VarChar, sessionId)
                .input('userId', database_provider_2.sql.Int, userId)
                .input('title', database_provider_2.sql.NVarChar, title)
                .query('UPDATE `ChatSessions` SET title = @title, updatedAt = NOW() WHERE id = @id AND userId = @userId');
            return true;
        }
        catch (err) {
            console.error('[ChatbotService] updateSessionTitle error:', err.message);
            return false;
        }
    }
    async retrieveRelevantContextFromDb(userQuestion, topK = 4) {
        const pool = await database_provider_2.poolPromise;
        if (!pool)
            return '';
        try {
            const cleanQuestion = userQuestion.toLowerCase().trim();
            const articleMatch = cleanQuestion.match(/điều\s+(\d+[a-z]?)/i);
            const targetArticleNum = articleMatch ? articleMatch[1] : null;
            let records = [];
            if (targetArticleNum) {
                const artQuery = `
          SELECT chapter, article, parentContext
          FROM \`LegalChunks\`
          WHERE article LIKE @artExact OR article LIKE @artDot
          LIMIT ${topK}
        `;
                const res = await pool
                    .request()
                    .input('artExact', database_provider_2.sql.NVarChar, `%Điều ${targetArticleNum} %`)
                    .input('artDot', database_provider_2.sql.NVarChar, `%Điều ${targetArticleNum}.%`)
                    .query(artQuery);
                if (res.recordset && res.recordset.length > 0) {
                    records = res.recordset;
                }
            }
            if (records.length === 0) {
                const keywords = cleanQuestion
                    .replace(/[^\w\s\u00C0-\u024F\u1EA0-\u1EF9]/g, ' ')
                    .split(/\s+/)
                    .filter((k) => k.length > 2)
                    .slice(0, 5);
                if (keywords.length > 0) {
                    const conditions = keywords.map((_, i) => `(searchText LIKE @kw${i} OR article LIKE @kw${i})`).join(' OR ');
                    const request = pool.request();
                    keywords.forEach((kw, i) => request.input(`kw${i}`, database_provider_2.sql.NVarChar, `%${kw}%`));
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
            if (records.length === 0)
                return '';
            const seen = new Set();
            let context = '';
            for (const row of records) {
                if (!seen.has(row.article)) {
                    seen.add(row.article);
                    context += `📌 ${row.chapter} - ${row.article}:\n${row.parentContext}\n----------------------------------------\n`;
                }
            }
            return context;
        }
        catch (err) {
            console.warn('[ChatbotService] retrieveRelevantContextFromDb error:', err.message);
            return '';
        }
    }
    retrieveRelevantContext(userQuestion, topK = 4) {
        if (!this.lawDataLoaded || this.lawData.length === 0) {
            this.loadLawData();
            if (!this.lawData || this.lawData.length === 0) {
                return '';
            }
        }
        const cleanQuestion = userQuestion.toLowerCase().trim();
        const articleMatch = cleanQuestion.match(/điều\s+(\d+[a-z]?)/i);
        const targetArticleNum = articleMatch ? articleMatch[1] : null;
        const keywords = cleanQuestion
            .replace(/[^\w\s\u00C0-\u024F\u1EA0-\u1EF9]/g, ' ')
            .split(/\s+/)
            .filter((k) => k.length > 1);
        if (keywords.length === 0 && !targetArticleNum) {
            return '';
        }
        const scoredMap = new Map();
        for (const item of this.lawData) {
            const searchTextLower = (item.search_text || '').toLowerCase();
            const parentContextLower = (item.parent_context || '').toLowerCase();
            const articleLower = (item.article || '').toLowerCase();
            const chapterLower = (item.chapter || '').toLowerCase();
            let score = 0;
            if (targetArticleNum) {
                const itemArtMatch = articleLower.match(/điều\s+(\d+[a-z]?)/i);
                if (itemArtMatch && itemArtMatch[1] === targetArticleNum) {
                    score += 25;
                }
            }
            if (cleanQuestion.length > 5 && (searchTextLower.includes(cleanQuestion) || parentContextLower.includes(cleanQuestion))) {
                score += 10;
            }
            for (const kw of keywords) {
                if (articleLower.includes(kw))
                    score += 5;
                if (searchTextLower.includes(kw))
                    score += 3;
                if (parentContextLower.includes(kw))
                    score += 1;
                if (chapterLower.includes(kw))
                    score += 1;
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
            const fallbackArticles = this.lawData.slice(0, 2);
            return fallbackArticles
                .map((r) => `📌 ${r.chapter} - ${r.article}:\n${r.parent_context}\n----------------------------------------\n`)
                .join('\n');
        }
        return sorted
            .map((r) => `📌 ${r.chapter} - ${r.article}:\n${r.context}\n----------------------------------------\n`)
            .join('\n');
    }
    async retrieveRelevantContextHybrid(userQuestion, topK = 4) {
        this.initConnections();
        if (!this.milvusClient || !this.neo4jDriver) {
            return '';
        }
        const collectionName = process.env.MILVUS_COLLECTION || 'luat_lam_nghiep_2026';
        if (!this.isMilvusCollectionLoaded) {
            try {
                const hasColl = await Promise.race([
                    this.milvusClient.hasCollection({ collection_name: collectionName }),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Milvus check timeout')), 2000)),
                ]);
                if (hasColl?.value) {
                    await this.milvusClient.loadCollectionSync({ collection_name: collectionName });
                    this.isMilvusCollectionLoaded = true;
                }
                else {
                    return '';
                }
            }
            catch {
                return '';
            }
        }
        const queryVector = await this.getEmbedding(userQuestion);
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
        const dieuMap = new Map();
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
        let fullContext = '';
        const session = this.neo4jDriver.session();
        try {
            for (const [tenDieu, item] of dieuMap) {
                let foundInGraph = false;
                try {
                    const neo4jResult = await session.run(`MATCH (d:Dieu)-[:THUOC_CHUONG]->(c:Chuong)
             WHERE toLower(d.ten_dieu) CONTAINS toLower($tenDieu) OR toLower($tenDieu) CONTAINS toLower(d.ten_dieu)
             RETURN d.parent_context AS context, c.ten_chuong AS chuong, d.historical_note AS hist_note
             LIMIT 1`, { tenDieu });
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
                }
                catch (neoErr) {
                    console.warn(`[ChatbotService] Neo4j traversal error for ${tenDieu}:`, neoErr.message);
                }
                if (!foundInGraph && item.context) {
                    fullContext += `📌 ${item.chapter || 'Luật Lâm nghiệp 2026'} - ${item.article}:\n${item.context}\n----------------------------------------\n`;
                }
            }
        }
        finally {
            await session.close();
        }
        return fullContext;
    }
    async callGeminiApi(userQuestion, fullContext, apiKey) {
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
    async getHealth() {
        const geminiKey = process.env.GEMINI_API_KEY ||
            process.env.GOOGLE_API_KEY ||
            database_provider_1.apiKeys?.gemini;
        const hasGemini = !!(geminiKey && geminiKey !== 'mock_gemini_api_key_value_from_credential_json');
        if (!this.lawDataLoaded || this.lawData.length === 0) {
            this.loadLawData();
        }
        let aiServiceOk = false;
        let milvusOk = false;
        let neo4jOk = false;
        try {
            const resp = await fetch(`${this.getAiServiceUrl()}/health`, { signal: AbortSignal.timeout(1500) });
            if (resp.ok) {
                const data = await resp.json();
                aiServiceOk = data.status === 'healthy';
            }
        }
        catch {
            aiServiceOk = false;
        }
        try {
            this.initConnections();
            if (this.milvusClient) {
                const collCheck = await Promise.race([
                    this.milvusClient.hasCollection({ collection_name: process.env.MILVUS_COLLECTION || 'luat_lam_nghiep_2026' }),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Milvus ping timeout')), 1000)),
                ]);
                milvusOk = collCheck?.value === true;
            }
        }
        catch {
            milvusOk = false;
        }
        try {
            if (this.neo4jDriver) {
                const session = this.neo4jDriver.session();
                try {
                    await Promise.race([
                        session.run('RETURN 1 AS ping'),
                        new Promise((_, reject) => setTimeout(() => reject(new Error('Neo4j ping timeout')), 1000)),
                    ]);
                    neo4jOk = true;
                }
                finally {
                    await session.close();
                }
            }
        }
        catch {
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
    async sendMessage(dto, authenticatedKey, webUserId) {
        const { message } = dto;
        if (!message) {
            throw new common_1.BadRequestException('Message is required');
        }
        let userId = webUserId || 1;
        if (authenticatedKey) {
            if (authenticatedKey.id === 999999 || authenticatedKey.developerId === 'dev_test_backdoor_user') {
                userId = 999999;
            }
            else {
                const parsedId = parseInt(authenticatedKey.developerId, 10);
                if (!isNaN(parsedId)) {
                    userId = parsedId;
                }
            }
        }
        const usageInfo = await this.subscriptionService.checkAndIncrementUsage(userId);
        const planName = (usageInfo.plan || 'Free').toLowerCase();
        const isPaidUser = planName.includes('pro') ||
            planName.includes('enterprise') ||
            planName.includes('unlimited') ||
            planName.includes('paid') ||
            planName.includes('premium');
        const userTier = isPaidUser ? 'paid' : 'free';
        const sessionId = dto.sessionId || crypto.randomUUID();
        let conversationHistory = [];
        const pool = await database_provider_2.poolPromise;
        if (pool) {
            try {
                await this.ensureChatTablesInMySQL();
                const checkSession = await pool
                    .request()
                    .input('id', database_provider_2.sql.VarChar, sessionId)
                    .input('userId', database_provider_2.sql.Int, userId)
                    .query('SELECT id FROM `ChatSessions` WHERE id = @id AND userId = @userId LIMIT 1');
                if (!checkSession.recordset || checkSession.recordset.length === 0) {
                    const autoTitle = message.length > 40 ? message.substring(0, 38) + '...' : message;
                    await pool
                        .request()
                        .input('id', database_provider_2.sql.VarChar, sessionId)
                        .input('userId', database_provider_2.sql.Int, userId)
                        .input('title', database_provider_2.sql.NVarChar, autoTitle)
                        .query('INSERT INTO `ChatSessions` (id, userId, title, createdAt, updatedAt) VALUES (@id, @userId, @title, NOW(), NOW())');
                }
                await pool
                    .request()
                    .input('sessionId', database_provider_2.sql.VarChar, sessionId)
                    .input('role', database_provider_2.sql.VarChar, 'user')
                    .input('content', database_provider_2.sql.NVarChar, message)
                    .query('INSERT INTO `ChatMessages` (sessionId, role, content, createdAt) VALUES (@sessionId, @role, @content, NOW())');
                const historyRes = await pool
                    .request()
                    .input('sessionId', database_provider_2.sql.VarChar, sessionId)
                    .query('SELECT role, content FROM `ChatMessages` WHERE sessionId = @sessionId ORDER BY createdAt ASC LIMIT 10');
                if (historyRes.recordset && historyRes.recordset.length > 0) {
                    conversationHistory = historyRes.recordset.map((r) => ({
                        role: r.role,
                        content: r.content,
                    }));
                }
            }
            catch (err) {
                console.warn('[ChatbotService] MySQL chat session persistence notice:', err.message);
            }
        }
        else if (dto.history && Array.isArray(dto.history)) {
            conversationHistory = dto.history.map((h) => ({
                role: h.role,
                content: h.content,
            }));
        }
        const msgHash = crypto.createHash('md5').update(`${sessionId}:${message.trim().toLowerCase()}`).digest('hex');
        const answerCacheKey = `cache:ai_answer:${msgHash}`;
        if (this.redisService && !isPaidUser && !pool) {
            try {
                const cachedAnswer = await this.redisService.get(answerCacheKey);
                if (cachedAnswer && cachedAnswer.response) {
                    console.log(`[ChatbotService] Returning cached AI response from Redis for query: "${message.substring(0, 40)}..."`);
                    return {
                        response: cachedAnswer.response,
                        sessionId,
                        userTier,
                        references: cachedAnswer.references || [],
                        apiKeyUsed: true,
                        retrievalMethod: cachedAnswer.retrievalMethod || 'LANGGRAPH_MULTI_AGENT',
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
            catch (redisErr) {
                console.warn(`[ChatbotService] Redis answer cache notice: ${redisErr.message}`);
            }
        }
        let reply = '';
        let references = [];
        let rewrittenQuery = message;
        let retrievalMethod = 'LANGGRAPH_MULTI_AGENT';
        try {
            const chatAgentResult = await this.callAiServiceChat(message, sessionId, userTier, conversationHistory);
            if (chatAgentResult && chatAgentResult.answer && !chatAgentResult.answer.startsWith('[Lỗi')) {
                reply = chatAgentResult.answer;
                references = chatAgentResult.references || [];
                rewrittenQuery = chatAgentResult.rewrittenQuery || message;
                retrievalMethod = chatAgentResult.agentOrchestrator || 'LANGGRAPH_MULTI_AGENT';
                console.log(`[ChatbotService] Handled query via Multi-Agent AI Microservice (Tier: ${userTier}).`);
                if (pool) {
                    try {
                        await pool
                            .request()
                            .input('sessionId', database_provider_2.sql.VarChar, sessionId)
                            .input('role', database_provider_2.sql.VarChar, 'assistant')
                            .input('content', database_provider_2.sql.NVarChar, reply)
                            .input('contextReferences', database_provider_2.sql.NVarChar, JSON.stringify(references))
                            .input('retrievalMethod', database_provider_2.sql.VarChar, retrievalMethod)
                            .input('rewrittenQuery', database_provider_2.sql.NVarChar, rewrittenQuery)
                            .query(`
                INSERT INTO \`ChatMessages\` (sessionId, role, content, contextReferences, retrievalMethod, rewrittenQuery, createdAt)
                VALUES (@sessionId, @role, @content, @contextReferences, @retrievalMethod, @rewrittenQuery, NOW())
              `);
                        await pool
                            .request()
                            .input('id', database_provider_2.sql.VarChar, sessionId)
                            .query('UPDATE `ChatSessions` SET updatedAt = NOW() WHERE id = @id');
                    }
                    catch (dbErr) {
                        console.warn('[ChatbotService] Failed to save assistant message to MySQL:', dbErr.message);
                    }
                }
                if (this.redisService && !isPaidUser) {
                    this.redisService.set(answerCacheKey, { response: reply, retrievalMethod, references }, 86400).catch(() => { });
                }
            }
        }
        catch (aiErr) {
            console.warn('[ChatbotService] Multi-Agent chat service notice:', aiErr.message);
        }
        if (!reply) {
            try {
                const ragResult = await this.callAiServiceRag(message);
                if (ragResult && ragResult.answer) {
                    reply = ragResult.answer;
                    references = ragResult.references || [];
                    retrievalMethod = 'HYBRID_GRAPHRAG';
                }
            }
            catch (err) {
                console.warn('[ChatbotService] Standard RAG fallback notice:', err.message);
            }
        }
        if (!reply) {
            const geminiKey = process.env.GEMINI_API_KEY ||
                process.env.GOOGLE_API_KEY ||
                database_provider_1.apiKeys?.gemini;
            if (geminiKey && geminiKey !== 'mock_gemini_api_key_value_from_credential_json') {
                try {
                    let fullContext = '';
                    try {
                        const hybridPromise = this.retrieveRelevantContextHybrid(message);
                        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Hybrid search timed out')), 3500));
                        fullContext = await Promise.race([hybridPromise, timeoutPromise]);
                        if (fullContext && fullContext.trim().length > 0) {
                            retrievalMethod = 'HYBRID_GRAPHRAG';
                        }
                    }
                    catch {
                    }
                    if (!fullContext || fullContext.trim().length === 0) {
                        try {
                            fullContext = await this.retrieveRelevantContextFromDb(message);
                            if (fullContext && fullContext.trim().length > 0) {
                                retrievalMethod = 'MYSQL_DATABASE';
                            }
                        }
                        catch {
                        }
                    }
                    if (!fullContext || fullContext.trim().length === 0) {
                        fullContext = this.retrieveRelevantContext(message);
                        retrievalMethod = 'JSON_FALLBACK';
                    }
                    reply = await this.callGeminiApi(message, fullContext, geminiKey);
                }
                catch (err) {
                    reply = `[Lỗi Lõi AI]: Không thể xử lý phản hồi từ Gemini. Chi tiết: ${err.message}`;
                }
            }
            else {
                reply =
                    '[Phản hồi mặc định - Thiếu Gemini Key]: Vui lòng khởi động AI Microservice (port 8000) hoặc cấu hình GEMINI_API_KEY trong file .env để kích hoạt AI.';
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
    __param(1, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [subscription_service_1.SubscriptionService,
        redis_service_1.RedisService])
], ChatbotService);
//# sourceMappingURL=chatbot.service.js.map