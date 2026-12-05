#!/usr/bin/env node
'use strict';
/**
 * mock-smtp.js: máy chủ SMTP giả lập (hộp thư hứng thư) cho kiểm thử, chỉ dùng module có sẵn của Node.
 *
 * Nói chuyện SMTP giống cách backend/src/core/mail/mail.service.ts gửi thư:
 *   - socket TCP thường (mail.service chỉ bật TLS khi SMTP_PORT=465, không dùng STARTTLS),
 *     nên mock từ chối chạy trên cổng 465;
 *   - chuỗi lệnh EHLO -> AUTH LOGIN (tên đăng nhập, mật khẩu base64) -> MAIL FROM -> RCPT TO -> DATA -> QUIT;
 *   - thư MIME multipart/alternative, phần text/plain và text/html mã hóa base64, Subject dạng =?UTF-8?B?...?=.
 * Thư nhận được chỉ nằm trong bộ nhớ, không chuyển tiếp đi đâu. Mã OTP 6 chữ số được tách sẵn.
 *
 * API HTTP (mặc định http://127.0.0.1:8025):
 *   GET    /health                          trạng thái mock
 *   GET    /messages?to=&subject=&limit=    danh sách thư (tóm tắt, cũ trước mới sau)
 *   GET    /messages/latest?to=             thư mới nhất (đầy đủ), 404 nếu không có
 *   GET    /messages/:id                    một thư (đầy đủ, kèm html)
 *   GET    /messages/:id/raw                nội dung gốc của thư (text/plain)
 *   DELETE /messages?to=                    xóa thư (tất cả, hoặc theo người nhận)
 *   DELETE /messages/:id                    xóa một thư
 *   GET    /otp?to=                         mã OTP trong thư mới nhất có mã của người nhận, 404 nếu chưa có
 *
 * Cấu hình (tham số dòng lệnh hoặc biến môi trường):
 *   --smtp-port  / MOCK_SMTP_PORT       cổng SMTP, mặc định 2525 (không được là 465)
 *   --http-port  / MOCK_SMTP_HTTP_PORT  cổng API HTTP, mặc định 8025
 *   --host       / MOCK_SMTP_BIND       địa chỉ lắng nghe, mặc định 127.0.0.1
 *                                       (dùng 0.0.0.0 khi backend chạy trong Docker; khi đó ai trong mạng
 *                                       cũng đọc được thư qua API, chỉ dùng trên máy thử nghiệm)
 *   --user / MOCK_SMTP_USER, --pass / MOCK_SMTP_PASS
 *                                       nếu đặt thì AUTH phải khớp (sai trả 535); bỏ trống thì nhận mọi giá trị
 *   MOCK_SMTP_REQUIRE_AUTH=0            cho phép MAIL FROM khi chưa AUTH (mặc định bắt buộc AUTH như máy chủ thật)
 *   MOCK_SMTP_MAX_MESSAGES              số thư giữ tối đa, mặc định 500 (thư cũ nhất bị bỏ)
 *   MOCK_SMTP_QUIET=1                   không ghi log từng thư
 */

const net = require('net');
const http = require('http');
const { URL } = require('url');
const { StringDecoder } = require('string_decoder');

// ------------------------------------------------------------------ cấu hình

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
  console.log('Cách dùng: node mock-smtp.js [--smtp-port 2525] [--http-port 8025] [--host 127.0.0.1] [--user u --pass p]');
  process.exit(0);
}

function toPort(value, fallback, name) {
  const text = value === undefined || value === '' ? String(fallback) : String(value);
  const n = Number(text);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    console.error(`[mock-smtp] ${name} không hợp lệ: ${text}`);
    process.exit(2);
  }
  return n;
}

const SMTP_PORT = toPort(args['smtp-port'] ?? process.env.MOCK_SMTP_PORT, 2525, 'Cổng SMTP');
const HTTP_PORT = toPort(args['http-port'] ?? process.env.MOCK_SMTP_HTTP_PORT, 8025, 'Cổng HTTP');
const HOST = args.host || process.env.MOCK_SMTP_BIND || '127.0.0.1';
const EXPECT_USER = args.user ?? process.env.MOCK_SMTP_USER ?? '';
const EXPECT_PASS = args.pass ?? process.env.MOCK_SMTP_PASS ?? '';
const REQUIRE_AUTH = (process.env.MOCK_SMTP_REQUIRE_AUTH ?? '1') !== '0';
const MAX_MESSAGES = toPort(process.env.MOCK_SMTP_MAX_MESSAGES, 500, 'MOCK_SMTP_MAX_MESSAGES');
const MAX_MESSAGE_BYTES = 10 * 1024 * 1024;
const QUIET = process.env.MOCK_SMTP_QUIET === '1';

if (SMTP_PORT === 465) {
  // mail.service.ts dùng TLS trực tiếp khi SMTP_PORT=465; mock chỉ nói SMTP thường.
  console.error('[mock-smtp] Không chạy trên cổng 465: backend sẽ mở TLS ở cổng này. Hãy chọn cổng khác, ví dụ 2525.');
  process.exit(2);
}
if (SMTP_PORT === HTTP_PORT) {
  console.error('[mock-smtp] Cổng SMTP và cổng HTTP phải khác nhau.');
  process.exit(2);
}

function log(...parts) {
  if (!QUIET) console.log(`[mock-smtp ${new Date().toISOString()}]`, ...parts);
}

// ------------------------------------------------------------------ kho thư

const messages = [];
let nextId = 1;

function storeMessage(msg) {
  messages.push(msg);
  while (messages.length > MAX_MESSAGES) messages.shift();
}

// ------------------------------------------------------------------ phân tích MIME

function decodeWords(value) {
  // RFC 2047: =?charset?B?...?= hoặc =?charset?Q?...?=
  return String(value || '').replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (_m, charset, enc, text) => {
    const cs = /utf-?8/i.test(charset) ? 'utf8' : 'latin1';
    if (enc.toUpperCase() === 'B') return Buffer.from(text, 'base64').toString(cs);
    const bytes = text
      .replace(/_/g, ' ')
      .replace(/=([0-9A-Fa-f]{2})/g, (_x, hex) => String.fromCharCode(parseInt(hex, 16)));
    return Buffer.from(bytes, 'latin1').toString(cs);
  });
}

function splitHeadBody(raw) {
  const idx = raw.indexOf('\r\n\r\n');
  if (idx >= 0) return { head: raw.slice(0, idx), body: raw.slice(idx + 4) };
  const idx2 = raw.indexOf('\n\n');
  if (idx2 >= 0) return { head: raw.slice(0, idx2), body: raw.slice(idx2 + 2) };
  return { head: raw, body: '' };
}

function parseHeaders(head) {
  const headers = {};
  const unfolded = head.replace(/\r?\n[ \t]+/g, ' ');
  for (const line of unfolded.split(/\r?\n/)) {
    const c = line.indexOf(':');
    if (c <= 0) continue;
    const name = line.slice(0, c).trim().toLowerCase();
    const value = line.slice(c + 1).trim();
    if (headers[name] === undefined) headers[name] = value;
  }
  return headers;
}

function headerParam(value, param) {
  const re = new RegExp(`${param}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'i');
  const m = re.exec(value || '');
  return m ? m[1] ?? m[2] : '';
}

function decodeBody(body, headers) {
  const cte = (headers['content-transfer-encoding'] || '').toLowerCase();
  const charset = headerParam(headers['content-type'], 'charset');
  const cs = !charset || /utf-?8/i.test(charset) ? 'utf8' : 'latin1';
  if (cte === 'base64') return Buffer.from(body.replace(/\s+/g, ''), 'base64').toString(cs);
  if (cte === 'quoted-printable') {
    const bytes = body
      .replace(/=\r?\n/g, '')
      .replace(/=([0-9A-Fa-f]{2})/g, (_x, hex) => String.fromCharCode(parseInt(hex, 16)));
    return Buffer.from(bytes, 'latin1').toString(cs);
  }
  return body;
}

function collectParts(raw, out) {
  const { head, body } = splitHeadBody(raw);
  const headers = parseHeaders(head);
  const ctype = (headers['content-type'] || 'text/plain').toLowerCase();
  if (ctype.startsWith('multipart/')) {
    const boundary = headerParam(headers['content-type'], 'boundary');
    if (!boundary) return headers;
    const chunks = body.split(`--${boundary}`);
    for (const chunk of chunks.slice(1)) {
      if (chunk.startsWith('--')) break; // phần kết thúc
      collectParts(chunk.replace(/^\r?\n/, ''), out);
    }
  } else if (ctype.startsWith('text/html')) {
    if (out.html === null) out.html = decodeBody(body, headers);
  } else if (ctype.startsWith('text/')) {
    if (out.text === null) out.text = decodeBody(body, headers);
  }
  return headers;
}

function extractOtp(text, html) {
  const re = /(?<![\d#])(\d{6})(?!\d)/;
  if (text) {
    const m = re.exec(text);
    if (m) return m[1];
  }
  if (html) {
    const plain = html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ');
    const m = re.exec(plain);
    if (m) return m[1];
  }
  return null;
}

function parseMessage(raw) {
  const out = { text: null, html: null };
  const headers = collectParts(raw, out);
  return {
    headers: {
      from: decodeWords(headers.from || ''),
      to: decodeWords(headers.to || ''),
      subject: decodeWords(headers.subject || ''),
      contentType: headers['content-type'] || '',
    },
    subject: decodeWords(headers.subject || ''),
    text: out.text,
    html: out.html,
    otp: extractOtp(out.text, out.html),
  };
}

// ------------------------------------------------------------------ máy chủ SMTP

function extractAddress(arg) {
  const m = /<([^>]*)>/.exec(arg);
  return (m ? m[1] : arg.replace(/^[^:]*:/, '')).trim();
}

const smtpServer = net.createServer((socket) => {
  const peer = `${socket.remoteAddress}:${socket.remotePort}`;
  const decoder = new StringDecoder('utf8');
  let buffer = '';
  let mode = 'command'; // command | data | auth-login-user | auth-login-pass | auth-plain
  let authUser = null;
  let pendingUser = '';
  let envelope = { from: null, to: [] };
  let dataLines = [];
  let dataBytes = 0;
  let tooBig = false;

  socket.setTimeout(60000, () => {
    write('421 4.4.2 mock-smtp timeout');
    socket.end();
  });
  socket.on('error', () => {
    // Backend gọi socket.end() ngay sau QUIT; lỗi EPIPE/ECONNRESET lúc đó là bình thường.
  });

  function write(line) {
    if (!socket.destroyed && socket.writable) socket.write(`${line}\r\n`);
  }

  function resetTransaction() {
    envelope = { from: null, to: [] };
    dataLines = [];
    dataBytes = 0;
    tooBig = false;
  }

  function checkCredentials(user, pass) {
    if (!EXPECT_USER && !EXPECT_PASS) return true;
    return user === EXPECT_USER && pass === EXPECT_PASS;
  }

  function finishAuth(user, pass) {
    mode = 'command';
    if (checkCredentials(user, pass)) {
      authUser = user;
      write('235 2.7.0 Authentication successful');
    } else {
      write('535 5.7.8 Authentication credentials invalid');
    }
  }

  function finishData() {
    mode = 'command';
    if (tooBig) {
      write('552 5.3.4 Message too big');
      resetTransaction();
      return;
    }
    const raw = dataLines.join('\r\n');
    const parsed = parseMessage(raw);
    const msg = {
      id: String(nextId++),
      receivedAt: new Date().toISOString(),
      envelopeFrom: envelope.from,
      envelopeTo: envelope.to.slice(),
      authUser,
      from: parsed.headers.from,
      to: parsed.headers.to,
      subject: parsed.subject,
      text: parsed.text,
      html: parsed.html,
      otp: parsed.otp,
      size: Buffer.byteLength(raw),
      raw,
    };
    storeMessage(msg);
    log(`Nhận thư #${msg.id} tới ${msg.envelopeTo.join(', ')} | ${msg.subject}${msg.otp ? ' | có mã OTP' : ''}`);
    write(`250 2.0.0 OK: queued as ${msg.id}`);
    resetTransaction();
  }

  function handleLine(line) {
    if (mode === 'data') {
      if (line === '.') return finishData();
      const content = line.startsWith('..') ? line.slice(1) : line; // bỏ dot-stuffing
      dataBytes += Buffer.byteLength(content) + 2;
      if (dataBytes > MAX_MESSAGE_BYTES) tooBig = true;
      else dataLines.push(content);
      return;
    }
    if (mode === 'auth-login-user') {
      if (line === '*') return ((mode = 'command'), write('501 5.0.0 AUTH aborted'));
      pendingUser = Buffer.from(line.trim(), 'base64').toString('utf8');
      mode = 'auth-login-pass';
      return write('334 UGFzc3dvcmQ6');
    }
    if (mode === 'auth-login-pass') {
      if (line === '*') return ((mode = 'command'), write('501 5.0.0 AUTH aborted'));
      return finishAuth(pendingUser, Buffer.from(line.trim(), 'base64').toString('utf8'));
    }
    if (mode === 'auth-plain') {
      if (line === '*') return ((mode = 'command'), write('501 5.0.0 AUTH aborted'));
      const parts = Buffer.from(line.trim(), 'base64').toString('utf8').split('\u0000');
      return finishAuth(parts[1] || '', parts[2] || '');
    }

    const space = line.indexOf(' ');
    const verb = (space < 0 ? line : line.slice(0, space)).toUpperCase();
    const arg = space < 0 ? '' : line.slice(space + 1).trim();

    switch (verb) {
      case 'EHLO':
        resetTransaction();
        write(`250-mock-smtp xin chao ${arg || 'client'}`);
        write('250-AUTH LOGIN PLAIN');
        write('250-8BITMIME');
        write(`250-SIZE ${MAX_MESSAGE_BYTES}`);
        return write('250 SMTPUTF8');
      case 'HELO':
        resetTransaction();
        return write('250 mock-smtp');
      case 'AUTH': {
        const [method, initial] = arg.split(/\s+/);
        const m = (method || '').toUpperCase();
        if (m === 'LOGIN') {
          if (initial) {
            pendingUser = Buffer.from(initial, 'base64').toString('utf8');
            mode = 'auth-login-pass';
            return write('334 UGFzc3dvcmQ6');
          }
          mode = 'auth-login-user';
          return write('334 VXNlcm5hbWU6');
        }
        if (m === 'PLAIN') {
          if (initial) {
            const parts = Buffer.from(initial, 'base64').toString('utf8').split('\u0000');
            return finishAuth(parts[1] || '', parts[2] || '');
          }
          mode = 'auth-plain';
          return write('334 ');
        }
        return write('504 5.5.4 Unrecognized authentication type');
      }
      case 'MAIL':
        if (REQUIRE_AUTH && authUser === null) return write('530 5.7.0 Authentication required');
        if (!/^FROM:/i.test(arg)) return write('501 5.5.4 Syntax: MAIL FROM:<address>');
        resetTransaction();
        envelope.from = extractAddress(arg);
        return write('250 2.1.0 Ok');
      case 'RCPT':
        if (envelope.from === null) return write('503 5.5.1 Need MAIL command');
        if (!/^TO:/i.test(arg)) return write('501 5.5.4 Syntax: RCPT TO:<address>');
        envelope.to.push(extractAddress(arg));
        return write('250 2.1.5 Ok');
      case 'DATA':
        if (envelope.to.length === 0) return write('503 5.5.1 Need RCPT command');
        mode = 'data';
        dataLines = [];
        dataBytes = 0;
        return write('354 End data with <CR><LF>.<CR><LF>');
      case 'RSET':
        resetTransaction();
        return write('250 2.0.0 Ok');
      case 'NOOP':
        return write('250 2.0.0 Ok');
      case 'STARTTLS':
        return write('502 5.5.1 STARTTLS not supported by mock-smtp');
      case 'QUIT':
        write('221 2.0.0 Bye');
        return socket.end();
      default:
        return write('500 5.5.2 Command not recognized');
    }
  }

  socket.on('data', (chunk) => {
    buffer += decoder.write(chunk); // giữ nguyên ký tự UTF-8 bị cắt giữa hai gói TCP
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      let line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 1);
      if (line.endsWith('\r')) line = line.slice(0, -1);
      handleLine(line);
    }
  });

  log(`Kết nối SMTP từ ${peer}`);
  write('220 mock-smtp ESMTP (gia lap, khong gui thu that)');
});

// ------------------------------------------------------------------ API HTTP

function summary(msg) {
  return {
    id: msg.id,
    receivedAt: msg.receivedAt,
    envelopeFrom: msg.envelopeFrom,
    envelopeTo: msg.envelopeTo,
    from: msg.from,
    to: msg.to,
    subject: msg.subject,
    text: msg.text,
    otp: msg.otp,
    size: msg.size,
    authUser: msg.authUser,
  };
}

function full(msg) {
  const { raw: _raw, ...rest } = msg;
  return rest;
}

function matchesRecipient(msg, to) {
  if (!to) return true;
  const needle = to.trim().toLowerCase();
  if (msg.envelopeTo.some((addr) => addr.toLowerCase() === needle)) return true;
  return String(msg.to || '').toLowerCase().includes(`<${needle}>`);
}

function filterMessages(query) {
  const to = query.get('to');
  const subject = query.get('subject');
  return messages.filter(
    (m) => matchesRecipient(m, to) && (!subject || String(m.subject).toLowerCase().includes(subject.toLowerCase())),
  );
}

function sendJson(res, status, body) {
  const text = JSON.stringify(body, null, 2);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(text);
}

const httpServer = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, 'http://mock-smtp.local');
  } catch {
    return sendJson(res, 400, { error: 'URL không hợp lệ' });
  }
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const q = url.searchParams;
  const method = req.method || 'GET';

  if (method === 'GET' && (path === '/health' || path === '/')) {
    return sendJson(res, 200, {
      status: 'ok',
      service: 'mock-smtp',
      smtpPort: SMTP_PORT,
      httpPort: HTTP_PORT,
      messages: messages.length,
      requireAuth: REQUIRE_AUTH,
      checksCredentials: Boolean(EXPECT_USER || EXPECT_PASS),
    });
  }

  if (path === '/messages') {
    if (method === 'GET') {
      const list = filterMessages(q);
      const limit = Number(q.get('limit'));
      const sliced = Number.isInteger(limit) && limit > 0 ? list.slice(-limit) : list;
      return sendJson(res, 200, { count: sliced.length, messages: sliced.map(summary) });
    }
    if (method === 'DELETE') {
      const victims = new Set(filterMessages(q).map((m) => m.id));
      let deleted = 0;
      for (let i = messages.length - 1; i >= 0; i--) {
        if (victims.has(messages[i].id)) {
          messages.splice(i, 1);
          deleted++;
        }
      }
      return sendJson(res, 200, { deleted });
    }
  }

  if (method === 'GET' && path === '/messages/latest') {
    const list = filterMessages(q);
    if (list.length === 0) return sendJson(res, 404, { error: 'Chưa có thư nào phù hợp.' });
    return sendJson(res, 200, full(list[list.length - 1]));
  }

  if (method === 'GET' && path === '/otp') {
    const list = filterMessages(q).filter((m) => m.otp);
    if (list.length === 0) return sendJson(res, 404, { error: 'Chưa có thư chứa mã OTP cho người nhận này.' });
    const m = list[list.length - 1];
    return sendJson(res, 200, { to: q.get('to') || null, otp: m.otp, messageId: m.id, subject: m.subject, receivedAt: m.receivedAt });
  }

  const one = /^\/messages\/([^/]+)(\/raw)?$/.exec(path);
  if (one) {
    const idx = messages.findIndex((m) => m.id === one[1]);
    if (idx < 0) return sendJson(res, 404, { error: 'Không có thư này.' });
    if (method === 'GET' && one[2]) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(messages[idx].raw);
    }
    if (method === 'GET') return sendJson(res, 200, full(messages[idx]));
    if (method === 'DELETE' && !one[2]) {
      messages.splice(idx, 1);
      return sendJson(res, 200, { deleted: 1 });
    }
  }

  return sendJson(res, 404, { error: `Không có route ${method} ${path}` });
});

// ------------------------------------------------------------------ khởi động / dừng

function onListenError(what, port) {
  return (err) => {
    console.error(`[mock-smtp] Không mở được ${what} ${HOST}:${port}: ${err.message}`);
    process.exit(1);
  };
}

smtpServer.on('error', onListenError('cổng SMTP', SMTP_PORT));
httpServer.on('error', onListenError('cổng HTTP', HTTP_PORT));

smtpServer.listen(SMTP_PORT, HOST, () => {
  httpServer.listen(HTTP_PORT, HOST, () => {
    console.log(`[mock-smtp] SMTP  : ${HOST}:${SMTP_PORT} (SMTP thường, không TLS; AUTH ${REQUIRE_AUTH ? 'bắt buộc' : 'không bắt buộc'})`);
    console.log(`[mock-smtp] API   : http://${HOST}:${HTTP_PORT}  (GET /messages, GET /otp?to=..., DELETE /messages)`);
    console.log('[mock-smtp] Thư chỉ lưu trong bộ nhớ, không gửi đi đâu. Ctrl+C để dừng.');
  });
});

function shutdown() {
  smtpServer.close();
  httpServer.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
