#!/usr/bin/env node
'use strict';
/**
 * mock-ai-service.js: giả lập dịch vụ ai-engine (FastAPI) cho backend, chỉ dùng module có sẵn của Node.
 * Không chạy mô hình AI nào: câu trả lời được dựng cố định từ câu hỏi.
 *
 * Endpoint backend gọi (xem backend/src/modules/chatbot/chatbot.service.ts):
 *   GET  /health             -> { status: 'healthy', ... }          (checkAiMicroservice, getHealth)
 *   POST /api/v1/rag/chat    -> ChatResponse của ai-engine           (callAiServiceChat)
 *   POST /api/v1/embeddings  -> vector 384 chiều tất định            (callAiServiceEmbedding)
 * Kiểm tra request giống pydantic của ai-engine (ai-engine/src/routers/api_v1.py): sai thì trả 422
 * dạng FastAPI { detail: [...] }.
 *
 * Câu trả lời của /api/v1/rag/chat:
 *   { success, answer, session_id, user_tier, context, references[], rewritten_query, model,
 *     agent_orchestrator, usage: { prompt_tokens, completion_tokens, total_tokens } }
 *   answer luôn bắt đầu bằng "[MOCK-AI]" và chứa "ma kiem tra <8 ký tự hex>" (sha256 của câu hỏi).
 *
 * Núm điều khiển theo từng câu hỏi (chèn vào nội dung message, không phân biệt hoa thường):
 *   [mock:tokens=N]     usage.total_tokens = N (ví dụ 9999999 để thử hết token)
 *   [mock:error502]     trả HTTP 502 { detail: 'LLM error: ...' }   (backend -> 502)
 *   [mock:error500]     trả HTTP 500                                (backend -> 502)
 *   [mock:error503]     trả HTTP 503 { detail: 'Retrieval error: ...' } (backend -> 502)
 *   [mock:timeout=MS]   chờ MS mili giây rồi mới trả lời (backend -> 504 nếu AI_SERVICE_TIMEOUT < MS)
 *   [mock:delay=MS]     như timeout, tên khác cho trường hợp muốn trả lời chậm nhưng vẫn kịp
 *   [mock:hangup]       đóng kết nối không trả lời (backend -> 503)
 *   [mock:empty]        answer rỗng                                  (backend -> 502)
 *   [mock:nousage]      bỏ trường usage                              (backend -> 502)
 *   [mock:nomodel]      bỏ trường model                              (backend -> 502)
 *   [mock:badjson]      trả HTTP 200 nhưng thân không phải JSON      (backend -> 502)
 *   [mock:noref]        references rỗng
 *
 * Cấu hình chung (tham số dòng lệnh hoặc biến môi trường):
 *   --port / MOCK_AI_PORT              cổng, mặc định 8011
 *   --host / MOCK_AI_HOST              địa chỉ lắng nghe, mặc định 127.0.0.1 (0.0.0.0 khi backend chạy trong Docker)
 *   MOCK_AI_TOKENS                     total_tokens mặc định mỗi câu trả lời, mặc định 120
 *   MOCK_AI_MODE                       chế độ cho mọi câu hỏi: normal | error502 | error500 | error503 | hangup |
 *                                      empty | nousage | nomodel | badjson | timeout (mặc định normal)
 *   MOCK_AI_DELAY_MS                   chờ thêm trước mỗi câu trả lời, mặc định 0
 *   MOCK_AI_TIMEOUT_DELAY_MS           thời gian chờ của chế độ timeout không kèm số, mặc định 330000
 *   MOCK_AI_HEALTH                     healthy | starting (starting trả 503 như ai-engine đang nạp mô hình)
 *   MOCK_AI_MODEL                      tên mô hình báo về, mặc định "mock/qwen-emulator"
 *
 * API điều khiển (dùng cho công cụ kiểm thử):
 *   GET    /__mock/stats        số lần gọi health/chat/embeddings
 *   GET    /__mock/requests     các request chat gần nhất (tối đa 50), cũ trước mới sau; ?limit=N
 *   DELETE /__mock/requests     xóa danh sách request đã ghi
 *   GET    /__mock/config       cấu hình hiện tại
 *   POST   /__mock/config       đổi cấu hình lúc chạy, ví dụ {"mode":"error502"} hoặc {"health":"starting"}
 *   POST   /__mock/reset        đưa cấu hình và bộ đếm về ban đầu
 */

const http = require('http');
const crypto = require('crypto');
const { URL } = require('url');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') out.help = true;
    else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) out[a.slice(2, eq)] = a.slice(eq + 1);
      else out[a.slice(2)] = argv[++i];
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log('Cách dùng: node mock-ai-service.js [--port 8011] [--host 127.0.0.1]   (xem chú thích đầu file)');
  process.exit(0);
}

function toInt(value, fallback, name, min = 0) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min) {
    console.error(`[mock-ai] ${name} không hợp lệ: ${value}`);
    process.exit(2);
  }
  return n;
}

const PORT = toInt(args.port ?? process.env.MOCK_AI_PORT, 8011, 'Cổng', 1);
const HOST = args.host || process.env.MOCK_AI_HOST || '127.0.0.1';
const MODES = ['normal', 'error502', 'error500', 'error503', 'hangup', 'empty', 'nousage', 'nomodel', 'badjson', 'timeout'];

function initialConfig() {
  return {
    mode: process.env.MOCK_AI_MODE || 'normal',
    tokens: toInt(process.env.MOCK_AI_TOKENS, 120, 'MOCK_AI_TOKENS', 1),
    delayMs: toInt(process.env.MOCK_AI_DELAY_MS, 0, 'MOCK_AI_DELAY_MS'),
    timeoutDelayMs: toInt(process.env.MOCK_AI_TIMEOUT_DELAY_MS, 330000, 'MOCK_AI_TIMEOUT_DELAY_MS'),
    health: process.env.MOCK_AI_HEALTH || 'healthy',
    model: process.env.MOCK_AI_MODEL || 'mock/qwen-emulator',
  };
}

let config = initialConfig();
if (!MODES.includes(config.mode)) {
  console.error(`[mock-ai] MOCK_AI_MODE không hợp lệ: ${config.mode} (chọn: ${MODES.join(', ')})`);
  process.exit(2);
}

function newStats() {
  return { startedAt: new Date().toISOString(), health: 0, chat: 0, embeddings: 0, rejected: 0, lastHealthAt: null, lastChatAt: null };
}
let stats = newStats();
let recent = [];
const MAX_RECENT = 50;
const INSTANCE = crypto.randomBytes(4).toString('hex');

// ------------------------------------------------------------------ tiện ích

const pyLen = (s) => [...s].length; // pydantic đếm theo code point

function sendJson(res, status, body) {
  if (res.writableEnded) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function err422(loc, type, msg, input) {
  return { type, loc: ['body', ...loc], msg, input };
}

/** Kiểm tra ChatRequest như pydantic trong ai-engine/src/routers/api_v1.py. */
function validateChatRequest(body) {
  const errors = [];
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return [err422([], 'model_attributes_type', 'Input should be a valid dictionary or object to extract fields from', body)];
  }
  const { message, session_id, user_tier, history } = body;
  if (message === undefined) errors.push(err422(['message'], 'missing', 'Field required', body));
  else if (typeof message !== 'string') errors.push(err422(['message'], 'string_type', 'Input should be a valid string', message));
  else if (pyLen(message) < 1) errors.push(err422(['message'], 'string_too_short', 'String should have at least 1 character', message));
  else if (pyLen(message) > 4000) errors.push(err422(['message'], 'string_too_long', 'String should have at most 4000 characters', message));

  if (session_id !== undefined && session_id !== null) {
    if (typeof session_id !== 'string') errors.push(err422(['session_id'], 'string_type', 'Input should be a valid string', session_id));
    else if (pyLen(session_id) < 1 || pyLen(session_id) > 128)
      errors.push(err422(['session_id'], 'string_too_long', 'String should have between 1 and 128 characters', session_id));
  }
  if (user_tier !== undefined && user_tier !== 'free' && user_tier !== 'paid') {
    errors.push(err422(['user_tier'], 'literal_error', "Input should be 'free' or 'paid'", user_tier));
  }
  if (history !== undefined && history !== null) {
    if (!Array.isArray(history)) errors.push(err422(['history'], 'list_type', 'Input should be a valid list', history));
    else {
      if (history.length > 12) errors.push(err422(['history'], 'too_long', 'List should have at most 12 items after validation', history.length));
      history.forEach((h, i) => {
        if (h === null || typeof h !== 'object') {
          errors.push(err422(['history', i], 'model_type', 'Input should be a valid dictionary', h));
          return;
        }
        if (h.role !== undefined && !['user', 'assistant', 'system'].includes(h.role))
          errors.push(err422(['history', i, 'role'], 'literal_error', "Input should be 'user', 'assistant' or 'system'", h.role));
        if (typeof h.content !== 'string') errors.push(err422(['history', i, 'content'], 'string_type', 'Input should be a valid string', h.content));
        else if (pyLen(h.content) < 1 || pyLen(h.content) > 10000)
          errors.push(err422(['history', i, 'content'], 'string_too_long', 'String should have between 1 and 10000 characters', pyLen(h.content)));
      });
    }
  }
  return errors;
}

/** Đọc các núm [mock:...] trong câu hỏi. */
function parseKnobs(message) {
  const knobs = {};
  const re = /\[mock:([a-z0-9]+)(?:=(\d+))?\]/gi;
  let m;
  while ((m = re.exec(message))) knobs[m[1].toLowerCase()] = m[2] === undefined ? true : Number(m[2]);
  return knobs;
}

function deterministicVector(text, dim = 384) {
  const out = [];
  let seed = crypto.createHash('sha256').update(text).digest();
  while (out.length < dim) {
    for (let i = 0; i + 1 < seed.length && out.length < dim; i += 2) out.push((seed.readUInt16BE(i) / 65535) * 2 - 1);
    seed = crypto.createHash('sha256').update(seed).digest();
  }
  const norm = Math.sqrt(out.reduce((s, v) => s + v * v, 0)) || 1;
  return out.map((v) => v / norm);
}

function log(...parts) {
  if (process.env.MOCK_AI_QUIET !== '1') console.log(`[mock-ai ${new Date().toISOString()}]`, ...parts);
}

// ------------------------------------------------------------------ xử lý chat

async function handleChat(req, res) {
  let raw;
  try {
    raw = await readBody(req);
  } catch {
    return sendJson(res, 413, { detail: 'Request body too large' });
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    stats.rejected++;
    return sendJson(res, 422, { detail: [err422([], 'json_invalid', 'JSON decode error', raw.slice(0, 100))] });
  }
  const errors = validateChatRequest(body);
  if (errors.length > 0) {
    stats.rejected++;
    log(`Từ chối request chat (422): ${errors.map((e) => e.loc.join('.')).join(', ')}`);
    return sendJson(res, 422, { detail: errors });
  }

  stats.chat++;
  stats.lastChatAt = new Date().toISOString();
  recent.push({ at: stats.lastChatAt, body });
  if (recent.length > MAX_RECENT) recent = recent.slice(-MAX_RECENT);

  const message = body.message;
  const knobs = parseKnobs(message);
  const mode = Object.keys(knobs).find((k) => MODES.includes(k) && k !== 'normal') || config.mode;
  const history = Array.isArray(body.history) ? body.history : [];
  const sessionId = body.session_id || 'default_session';
  const userTier = body.user_tier || 'free';
  log(`Chat #${stats.chat} session=${sessionId} tier=${userTier} history=${history.length} mode=${mode}`);

  let delay = config.delayMs;
  if (typeof knobs.delay === 'number') delay += knobs.delay;
  if (mode === 'timeout') delay += typeof knobs.timeout === 'number' ? knobs.timeout : config.timeoutDelayMs;
  if (delay > 0) {
    await sleep(delay);
    if (req.socket.destroyed) return; // backend đã bỏ request (hết thời gian chờ)
  }

  switch (mode) {
    case 'hangup':
      return req.socket.destroy();
    case 'error502':
      return sendJson(res, 502, { detail: 'LLM error: mock-ai mô phỏng máy chủ mô hình lỗi' });
    case 'error500':
      return sendJson(res, 500, { detail: 'AI engine error: mock-ai mô phỏng lỗi nội bộ' });
    case 'error503':
      return sendJson(res, 503, { detail: 'Retrieval error: mock-ai mô phỏng Milvus/Neo4j không truy vấn được' });
    case 'badjson':
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('mock-ai: day khong phai JSON');
    default:
      break;
  }

  const total = typeof knobs.tokens === 'number' && knobs.tokens > 0 ? knobs.tokens : config.tokens;
  const prompt = Math.floor((total * 2) / 3);
  const completion = total - prompt;
  const digest = crypto.createHash('sha256').update(message).digest('hex').slice(0, 8);
  const turn = Math.floor(history.length / 2) + 1;
  const shortQuestion = pyLen(message) > 200 ? `${[...message].slice(0, 200).join('')}...` : message;
  const answer =
    mode === 'empty'
      ? ''
      : `[MOCK-AI] Câu trả lời mô phỏng cho câu hỏi: "${shortQuestion}". ` +
        'Theo Điều 1 Luật Lâm nghiệp 2017 (dữ liệu giả lập, không phải tư vấn pháp lý), ' +
        `nội dung này chỉ dùng để kiểm thử. Lượt hội thoại thứ ${turn}, ma kiem tra ${digest}.`;
  const references = knobs.noref ? [] : ['Luật Lâm nghiệp 2017 - Điều 1 (mock)', 'Nghị định 156/2018/NĐ-CP - Điều 2 (mock)'];

  const response = {
    success: true,
    answer,
    session_id: sessionId,
    user_tier: userTier,
    context: 'Ngữ cảnh giả lập từ mock-ai-service.',
    references,
    rewritten_query: message,
    model: config.model,
    agent_orchestrator: 'MOCK_LANGGRAPH_EMULATOR',
    usage: { prompt_tokens: prompt, completion_tokens: completion, total_tokens: total },
  };
  if (mode === 'nousage') delete response.usage;
  if (mode === 'nomodel') delete response.model;
  return sendJson(res, 200, response);
}

async function handleEmbeddings(req, res) {
  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return sendJson(res, 422, { detail: [err422([], 'json_invalid', 'JSON decode error', null)] });
  }
  const hasText = typeof body?.text === 'string';
  const hasTexts = Array.isArray(body?.texts);
  if (hasText === hasTexts) {
    return sendJson(res, 422, { detail: [err422([], 'value_error', "Value error, Provide exactly one of 'text' or 'texts'.", body)] });
  }
  stats.embeddings++;
  if (hasText) return sendJson(res, 200, { success: true, embedding: deterministicVector(body.text), embeddings: null, dimension: 384 });
  return sendJson(res, 200, { success: true, embedding: null, embeddings: body.texts.map((t) => deterministicVector(String(t))), dimension: 384 });
}

async function handleConfig(req, res) {
  let patch;
  try {
    patch = JSON.parse((await readBody(req)) || '{}');
  } catch {
    return sendJson(res, 400, { error: 'Thân request phải là JSON.' });
  }
  const next = { ...config };
  if (patch.mode !== undefined) {
    if (!MODES.includes(patch.mode)) return sendJson(res, 400, { error: `mode phải là một trong: ${MODES.join(', ')}` });
    next.mode = patch.mode;
  }
  for (const key of ['tokens', 'delayMs', 'timeoutDelayMs']) {
    if (patch[key] !== undefined) {
      if (!Number.isInteger(patch[key]) || patch[key] < 0) return sendJson(res, 400, { error: `${key} phải là số nguyên không âm.` });
      next[key] = patch[key];
    }
  }
  if (patch.health !== undefined) {
    if (!['healthy', 'starting'].includes(patch.health)) return sendJson(res, 400, { error: 'health phải là healthy hoặc starting.' });
    next.health = patch.health;
  }
  if (patch.model !== undefined) next.model = String(patch.model);
  config = next;
  log(`Đổi cấu hình: ${JSON.stringify(config)}`);
  return sendJson(res, 200, config);
}

// ------------------------------------------------------------------ máy chủ

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, 'http://mock-ai.local');
  } catch {
    return sendJson(res, 400, { detail: 'Bad URL' });
  }
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method || 'GET';

  try {
    if (method === 'GET' && path === '/health') {
      stats.health++;
      stats.lastHealthAt = new Date().toISOString();
      const ready = config.health === 'healthy';
      const health = {
        status: ready ? 'healthy' : 'starting',
        service: 'forestry-ai-service',
        mock: true,
        mockInstance: INSTANCE,
        ready,
        dependencies: { embedding: ready, milvus: ready, neo4j: ready, llm: { provider: 'mock' } },
        model_loaded: ready,
        model_loading: false,
        collection_loaded: ready,
        model_name: 'mock-embedding',
        llm_model: config.model,
      };
      return sendJson(res, ready ? 200 : 503, health);
    }
    if (method === 'POST' && path === '/api/v1/rag/chat') return await handleChat(req, res);
    if (method === 'POST' && path === '/api/v1/embeddings') return await handleEmbeddings(req, res);

    if (path === '/__mock/stats' && method === 'GET') return sendJson(res, 200, { ...stats, mockInstance: INSTANCE });
    if (path === '/__mock/requests' && method === 'GET') {
      const limit = Number(url.searchParams.get('limit'));
      const list = Number.isInteger(limit) && limit > 0 ? recent.slice(-limit) : recent;
      return sendJson(res, 200, { count: list.length, requests: list });
    }
    if (path === '/__mock/requests' && method === 'DELETE') {
      const n = recent.length;
      recent = [];
      return sendJson(res, 200, { deleted: n });
    }
    if (path === '/__mock/config' && method === 'GET') return sendJson(res, 200, config);
    if (path === '/__mock/config' && method === 'POST') return await handleConfig(req, res);
    if (path === '/__mock/reset' && method === 'POST') {
      config = initialConfig();
      stats = newStats();
      recent = [];
      return sendJson(res, 200, { reset: true, config });
    }
    return sendJson(res, 404, { detail: 'Not Found' });
  } catch (err) {
    console.error('[mock-ai] Lỗi xử lý request:', err);
    return sendJson(res, 500, { detail: `mock-ai internal error: ${err.message}` });
  }
});

server.on('error', (err) => {
  console.error(`[mock-ai] Không mở được ${HOST}:${PORT}: ${err.message}`);
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  console.log(`[mock-ai] Giả lập ai-engine tại http://${HOST}:${PORT} (mode=${config.mode}, tokens=${config.tokens}, model=${config.model})`);
  console.log('[mock-ai] Không chạy mô hình AI nào. Đặt AI_SERVICE_URL của backend trỏ tới địa chỉ này. Ctrl+C để dừng.');
});

function shutdown() {
  server.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
