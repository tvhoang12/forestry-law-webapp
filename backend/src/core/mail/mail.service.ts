import * as net from 'net';
import * as tls from 'tls';
import * as crypto from 'crypto';
import { HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { readRequiredEnv } from '../../common/utils/env.util';
import { escapeHtml } from '../../common/utils/html.util';
import { httpError } from '../../common/utils/http-error.util';

export interface SendMailOptions {
  to: string;
  subject: string;
  code: string;
  type: 'register' | 'forgot' | 'change-email';
  userName?: string;
  newEmail?: string;
}

export interface SubscriptionMailOptions {
  to: string;
  userName?: string;
  planName: string;
  planCode: string;
  price: number;
  tokensGranted: number;
  minTokenAsk: number;
  canProposeContent: boolean;
  orderCode: string;
}

interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  /** Hộp thư gửi: vào cả envelope MAIL FROM và header From. Titan (và Gmail) chỉ nhận địa chỉ thuộc tài khoản đã đăng nhập. */
  from: string;
  /** Tên hiển thị trước địa chỉ gửi */
  fromName: string;
  /** Địa chỉ nhận thư trả lời */
  replyTo: string;
  /** Tên máy trong lệnh EHLO; Postfix của Titan thích tên miền thật hơn "localhost" */
  ehloName: string;
  /** false thì bỏ kiểm tra chứng thư TLS, chỉ dành cho máy chủ mail nội bộ dùng chứng thư tự ký */
  rejectUnauthorized: boolean;
  /** Cho phép đăng nhập khi máy chủ không có STARTTLS (mock-smtp.js lúc kiểm thử) */
  allowPlaintext: boolean;
  /** Thời gian chờ tối đa cho một bước đối thoại SMTP */
  timeoutMs: number;
}

interface SmtpReply {
  code: number;
  lines: string[];
}

const RFC5322_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const RFC5322_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Địa chỉ email hỗ trợ in ở chân thư; mặc định lấy theo hộp thư gửi */
export function supportEmail(): string {
  const configured = process.env.SUPPORT_EMAIL?.trim() || process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim();
  return configured && !/[\r\n<>]/.test(configured) ? configured : 'support@forestrylaw.app';
}

/** Phần tên miền của một địa chỉ email */
function mailDomain(address: string): string {
  const at = address.lastIndexOf('@');
  return at > 0 ? address.slice(at + 1) : '';
}

/** Đọc một biến môi trường dạng số nguyên dương, cho phép bỏ trống để dùng giá trị mặc định */
function readPositiveInt(name: string, fallback: number, max: number, feature: string): number {
  const text = process.env[name]?.trim();
  if (!text) return fallback;
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new ServiceUnavailableException(`${feature} chưa được cấu hình đúng: ${name} không hợp lệ.`);
  }
  return value;
}

/** Đọc cấu hình SMTP */
function readSmtpConfig(feature: string): SmtpConfig {
  const env = readRequiredEnv(['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'] as const, feature);
  const port = readPositiveInt('SMTP_PORT', 465, 65535, feature);
  const from = process.env.SMTP_FROM?.trim() || env.SMTP_USER;
  const replyTo = process.env.SMTP_REPLY_TO?.trim() || from;
  assertMailAddress(from, 'người gửi (SMTP_FROM)');
  assertMailAddress(replyTo, 'nhận thư trả lời (SMTP_REPLY_TO)');
  return {
    host: env.SMTP_HOST,
    port,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from,
    fromName: process.env.SMTP_FROM_NAME?.trim() || 'Cổng Pháp Luật Lâm Nghiệp',
    replyTo,
    ehloName: process.env.SMTP_EHLO_NAME?.trim() || mailDomain(from) || 'localhost',
    rejectUnauthorized: process.env.SMTP_TLS_INSECURE?.trim() !== '1',
    allowPlaintext: process.env.SMTP_ALLOW_PLAINTEXT?.trim() === '1',
    timeoutMs: readPositiveInt('SMTP_TIMEOUT_MS', 20000, 120000, feature),
  };
}

/** Địa chỉ email đi vào lệnh SMTP và header (RCPT TO, To:) nên không được chứa ký tự xuống dòng hay dấu < >: các ký tự đó cho phép chèn thêm lệnh SMTP hoặc header */
function assertMailAddress(address: string, label: string): void {
  if (typeof address !== 'string' || !address.trim() || /[\r\n<>]/.test(address)) {
    throw httpError(HttpStatus.BAD_REQUEST, 'MAIL_ADDRESS_INVALID', `Địa chỉ email ${label} không hợp lệ.`);
  }
}

/** Tên dùng cho SNI khi bắt tay TLS; RFC 6066 không cho đặt địa chỉ IP nên với IP thì bỏ trống */
function tlsServerName(host: string): string | undefined {
  return net.isIP(host) === 0 ? host : undefined;
}

/** Rút gọn trả lời của máy chủ vào một dòng để ghi log hoặc ném lỗi */
function describeReply(reply: SmtpReply): string {
  return reply.lines.join(' ').replace(/\s+/g, ' ').slice(0, 300);
}

/** Dòng thân thư bắt đầu bằng "." phải nhân đôi dấu chấm, nếu không máy chủ hiểu là hết thư (RFC 5321 §4.5.2) */
function dotStuff(message: string): string {
  return message
    .split('\r\n')
    .map((line) => (line.startsWith('.') ? `.${line}` : line))
    .join('\r\n');
}

/** Mã hóa chuỗi có dấu vào header theo RFC 2047: chia thành nhiều encoded-word dưới 75 ký tự, không cắt giữa một ký tự UTF-8 */
function encodeHeaderText(value: string): string {
  const text = String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim();
  if (!text) return '';
  if (!/[^\x20-\x7E]/.test(text)) return text;
  const chunks: string[] = [];
  let chunk = '';
  for (const ch of text) {
    if (chunk && Buffer.byteLength(chunk + ch, 'utf8') > 42) {
      chunks.push(chunk);
      chunk = ch;
    } else {
      chunk += ch;
    }
  }
  if (chunk) chunks.push(chunk);
  return chunks.map((part) => `=?UTF-8?B?${Buffer.from(part, 'utf8').toString('base64')}?=`).join('\r\n ');
}

/** Ghép header địa chỉ: tên hiển thị có dấu thì mã hóa RFC 2047, tên thuần ASCII thì đặt trong dấu nháy kép */
function formatAddressHeader(name: string, address: string): string {
  const clean = String(name ?? '').replace(/["\\\r\n]/g, ' ').trim();
  if (!clean) return `<${address}>`;
  const encoded = encodeHeaderText(clean);
  return encoded === clean ? `"${clean}" <${address}>` : `${encoded} <${address}>`;
}

/** Header Date theo RFC 5322 (giờ UTC); thiếu header này nhiều bộ lọc thư rác trừ điểm */
function formatMailDate(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())}`;
  return `${RFC5322_DAYS[now.getUTCDay()]}, ${now.getUTCDate()} ${RFC5322_MONTHS[now.getUTCMonth()]} ${now.getUTCFullYear()} ${stamp} +0000`;
}

/** Message-ID duy nhất cho mỗi thư; thư không có header này dễ bị xem là thư rác */
function buildMessageId(domain: string): string {
  return `<${Date.now().toString(36)}.${crypto.randomBytes(12).toString('hex')}@${domain || 'localhost'}>`;
}

/** base64 trong thân thư phải gập dòng dưới 76 ký tự (RFC 2045); một dòng dài quá 1000 octet còn bị RFC 5321 cấm */
function wrapBase64(value: string): string[] {
  const encoded = Buffer.from(String(value ?? ''), 'utf8').toString('base64');
  const out: string[] = [];
  for (let i = 0; i < encoded.length; i += 76) out.push(encoded.slice(i, i + 76));
  return out.length > 0 ? out : [''];
}

/** Dựng thư MIME multipart/alternative gồm bản chữ thuần và bản HTML */
function buildMimeMessage(smtp: SmtpConfig, to: string, subject: string, html: string, text: string): string {
  const boundary = `_fl_${crypto.randomBytes(12).toString('hex')}`;
  return [
    `From: ${formatAddressHeader(smtp.fromName, smtp.from)}`,
    `To: <${to}>`,
    `Reply-To: <${smtp.replyTo}>`,
    `Subject: ${encodeHeaderText(subject)}`,
    `Date: ${formatMailDate(new Date())}`,
    `Message-ID: ${buildMessageId(mailDomain(smtp.from))}`,
    'Auto-Submitted: auto-generated',
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    ...wrapBase64(text),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    ...wrapBase64(html),
    '',
    `--${boundary}--`,
  ].join('\r\n');
}

/**
 * Một phiên SMTP chỉ dựng trên net/tls có sẵn của Node: đọc trả lời theo từng lệnh,
 * hỗ trợ TLS ngầm (cổng 465) và nâng cấp STARTTLS (cổng 587).
 */
class SmtpSession {
  private socket: net.Socket | tls.TLSSocket | null = null;
  private buffer = '';
  private partial: string[] = [];
  private queue: SmtpReply[] = [];
  private waiter: { resolve: (reply: SmtpReply) => void; reject: (err: Error) => void } | null = null;
  private failure: Error | null = null;
  private finished = false;
  private deadline: NodeJS.Timeout | null = null;

  constructor(private readonly timeoutMs: number) {}

  /** Mở kết nối rồi đọc lời chào 220. Titan từ chối client gửi lệnh trước lời chào nên luôn phải đọc trước. */
  async connect(host: string, port: number, rejectUnauthorized: boolean): Promise<void> {
    const implicitTls = port === 465;
    this.deadline = setTimeout(() => this.fail(new Error('Phiên SMTP vượt thời gian cho phép.')), this.timeoutMs * 4);
    this.deadline.unref?.();
    const socket: net.Socket | tls.TLSSocket = implicitTls
      ? tls.connect({ host, port, servername: tlsServerName(host), rejectUnauthorized })
      : net.connect({ host, port });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new Error(`Không kết nối được ${host}:${port}: hết thời gian chờ.`));
      }, this.timeoutMs);
      const settle = (err?: Error) => {
        clearTimeout(timer);
        socket.removeListener('error', onError);
        socket.removeListener(implicitTls ? 'secureConnect' : 'connect', onReady);
        if (err) reject(err);
        else resolve();
      };
      const onReady = () => settle();
      const onError = (err: Error) => settle(err);
      socket.once(implicitTls ? 'secureConnect' : 'connect', onReady);
      socket.once('error', onError);
    });
    this.attach(socket);
    const greeting = await this.read();
    if (greeting.code !== 220) {
      throw new Error(`Máy chủ SMTP không chào đúng — ${describeReply(greeting)}`);
    }
  }

  /** Gửi EHLO và trả về tập năng lực máy chủ công bố (STARTTLS, AUTH=PLAIN, AUTH=LOGIN, ...) */
  async ehlo(name: string): Promise<Set<string>> {
    const reply = await this.command(`EHLO ${name}`, 'Lệnh EHLO', [250]);
    const caps = new Set<string>();
    for (const line of reply.lines.slice(1)) {
      const text = line.slice(4).trim().toUpperCase();
      if (!text) continue;
      caps.add(text.split(/\s+/)[0]);
      if (text.startsWith('AUTH ')) {
        for (const method of text.slice(5).split(/\s+/)) if (method) caps.add(`AUTH=${method}`);
      }
    }
    return caps;
  }

  /** Nâng kết nối thường lên TLS bằng STARTTLS (cổng 587) */
  async startTls(host: string, rejectUnauthorized: boolean): Promise<void> {
    await this.command('STARTTLS', 'Lệnh STARTTLS', [220]);
    const plain = this.detach();
    const secure = tls.connect({ socket: plain, servername: tlsServerName(host), rejectUnauthorized });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        secure.destroy();
        reject(new Error('Bắt tay TLS (STARTTLS) hết thời gian chờ.'));
      }, this.timeoutMs);
      const settle = (err?: Error) => {
        clearTimeout(timer);
        secure.removeListener('error', onError);
        secure.removeListener('secureConnect', onReady);
        if (err) reject(err);
        else resolve();
      };
      const onReady = () => settle();
      const onError = (err: Error) => settle(err);
      secure.once('secureConnect', onReady);
      secure.once('error', onError);
    });
    this.attach(secure);
  }

  /** Đăng nhập, ưu tiên AUTH PLAIN (một lượt) rồi lùi về AUTH LOGIN */
  async authenticate(user: string, pass: string, caps: Set<string>): Promise<void> {
    const hasPlain = caps.has('AUTH=PLAIN');
    const hasLogin = caps.has('AUTH=LOGIN');
    if (!hasPlain && !hasLogin) {
      throw new Error('Máy chủ SMTP không công bố AUTH PLAIN hay AUTH LOGIN nên không đăng nhập được.');
    }
    if (hasPlain) {
      const token = Buffer.from(`\0${user}\0${pass}`, 'utf8').toString('base64');
      const reply = await this.send(`AUTH PLAIN ${token}`);
      if (reply.code === 235 || reply.code === 250) return;
      if (!hasLogin) throw new Error(`Đăng nhập SMTP thất bại — ${describeReply(reply)}`);
    }
    await this.command('AUTH LOGIN', 'Lệnh AUTH LOGIN', [334]);
    const afterUser = await this.send(Buffer.from(user, 'utf8').toString('base64'));
    if (afterUser.code !== 334) {
      throw new Error(`Đăng nhập SMTP thất bại ở bước tên đăng nhập — ${describeReply(afterUser)}`);
    }
    const afterPass = await this.send(Buffer.from(pass, 'utf8').toString('base64'));
    if (afterPass.code !== 235 && afterPass.code !== 250) {
      throw new Error(`Đăng nhập SMTP thất bại: máy chủ không nhận tên đăng nhập hoặc mật khẩu — ${describeReply(afterPass)}`);
    }
  }

  /** Gửi envelope và thân thư */
  async deliver(from: string, to: string, message: string): Promise<void> {
    await this.command(`MAIL FROM:<${from}>`, 'Lệnh MAIL FROM', [250]);
    await this.command(`RCPT TO:<${to}>`, 'Lệnh RCPT TO', [250, 251]);
    await this.command('DATA', 'Lệnh DATA', [354]);
    this.write(`${dotStuff(message)}\r\n.\r\n`);
    const reply = await this.read();
    if (reply.code !== 250) {
      throw new Error(`Máy chủ SMTP không nhận thư — ${describeReply(reply)}`);
    }
  }

  /** Kết thúc phiên lịch sự bằng QUIT */
  async quit(): Promise<void> {
    this.finished = true;
    if (this.deadline) clearTimeout(this.deadline);
    const socket = this.socket;
    this.socket = null;
    if (!socket || socket.destroyed) return;
    try {
      socket.end('QUIT\r\n');
    } catch {
      socket.destroy();
    }
  }

  /** Đóng kết nối ngay khi có lỗi */
  destroy(): void {
    this.finished = true;
    if (this.deadline) clearTimeout(this.deadline);
    this.socket?.destroy();
    this.socket = null;
  }

  private attach(socket: net.Socket | tls.TLSSocket): void {
    this.socket = socket;
    socket.setTimeout(this.timeoutMs);
    socket.on('data', (chunk: Buffer) => this.onData(chunk));
    socket.on('timeout', () => this.fail(new Error('Máy chủ SMTP không trả lời: hết thời gian chờ.')));
    socket.on('error', (err: Error) => this.fail(err));
    socket.on('close', () => this.fail(new Error('Máy chủ SMTP đóng kết nối giữa phiên.')));
  }

  /** Tách socket khỏi phiên để bọc TLS; dữ liệu còn trong bộ đệm bị bỏ vì sau STARTTLS phiên bắt đầu lại */
  private detach(): net.Socket {
    const socket = this.socket as net.Socket;
    socket.removeAllListeners('data');
    socket.removeAllListeners('timeout');
    socket.removeAllListeners('error');
    socket.removeAllListeners('close');
    socket.setTimeout(0);
    this.buffer = '';
    this.partial = [];
    this.queue = [];
    return socket;
  }

  private onData(chunk: Buffer): void {
    this.buffer += chunk.toString('utf8');
    let index = this.buffer.indexOf('\r\n');
    while (index >= 0) {
      const line = this.buffer.slice(0, index);
      this.buffer = this.buffer.slice(index + 2);
      if (/^\d{3}/.test(line)) {
        this.partial.push(line);
        // Dòng cuối của một trả lời nhiều dòng có khoảng trắng (hoặc hết chuỗi) ở vị trí thứ 4, dòng giữa có dấu "-"
        if (line.charAt(3) !== '-') {
          const reply: SmtpReply = { code: Number(line.slice(0, 3)), lines: this.partial };
          this.partial = [];
          if (this.waiter) {
            const waiter = this.waiter;
            this.waiter = null;
            waiter.resolve(reply);
          } else {
            this.queue.push(reply);
          }
        }
      }
      index = this.buffer.indexOf('\r\n');
    }
  }

  private fail(err: Error): void {
    if (this.finished) return;
    if (!this.failure) this.failure = err;
    const waiter = this.waiter;
    this.waiter = null;
    waiter?.reject(err);
  }

  private read(): Promise<SmtpReply> {
    const queued = this.queue.shift();
    if (queued) return Promise.resolve(queued);
    if (this.failure) return Promise.reject(this.failure);
    return new Promise<SmtpReply>((resolve, reject) => {
      this.waiter = { resolve, reject };
    });
  }

  private write(data: string): void {
    if (this.failure) throw this.failure;
    const socket = this.socket;
    if (!socket || socket.destroyed) throw new Error('Kết nối SMTP đã đóng.');
    socket.write(data);
  }

  /** Gửi một dòng rồi đọc trả lời, không kiểm tra mã trả về */
  private async send(line: string): Promise<SmtpReply> {
    this.write(`${line}\r\n`);
    return this.read();
  }

  /** Gửi một lệnh và buộc mã trả về nằm trong `accept`. `label` thay cho nội dung lệnh trong thông báo lỗi để không in mật khẩu ra log. */
  private async command(line: string, label: string, accept: number[]): Promise<SmtpReply> {
    const reply = await this.send(line);
    if (!accept.includes(reply.code)) {
      throw new Error(`${label} bị từ chối — ${describeReply(reply)}`);
    }
    return reply;
  }
}

/** Gửi email qua SMTP */
export class MailService {
  private static instance: MailService;

  public static getInstance(): MailService {
    if (!MailService.instance) {
      MailService.instance = new MailService();
    }
    return MailService.instance;
  }

  /** Builds a professional HTML email template */
  private buildHtmlTemplate(options: SendMailOptions): string {
    const isRegister = options.type === 'register';
    const isChangeEmail = options.type === 'change-email';
    const title = isRegister
      ? 'Xác thực đăng ký tài khoản Cổng Pháp Luật Lâm Nghiệp'
      : isChangeEmail
      ? 'Xác nhận thay đổi địa chỉ email - Cổng Pháp Luật Lâm Nghiệp'
      : 'Khôi phục mật khẩu tài khoản Cổng Pháp Luật Lâm Nghiệp';
    const subtitle = isRegister
      ? 'Cảm ơn bạn đã đăng ký tài khoản tại Cổng Pháp Luật Lâm Nghiệp. Vui lòng sử dụng mã xác thực dưới đây để hoàn tất kích hoạt tài khoản của bạn:'
      : isChangeEmail
      ? `Chúng tôi nhận được yêu cầu thay đổi địa chỉ email tài khoản của bạn sang địa chỉ mới (<strong>${escapeHtml(options.newEmail || 'Email mới')}</strong>). Để bảo mật, mã xác thực đã được gửi về email hiện tại này. Vui lòng nhập mã để hoàn tất:`
      : 'Chúng tôi nhận được yêu cầu khôi phục mật khẩu cho tài khoản của bạn. Vui lòng sử dụng mã xác thực dưới đây để tiến hành đặt lại mật khẩu mới:';

    return `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f4f6f8; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.06); border: 1px solid #e5e7eb;">
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #245c43 0%, #1b4733 100%); padding: 32px 36px; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 700; letter-spacing: 1.5px;">CỔNG PHÁP LUẬT LÂM NGHIỆP</h1>
              <p style="margin: 6px 0 0 0; color: #d1fae5; font-size: 13px; letter-spacing: 1px;">FORESTRY LAW PORTAL VIETNAM</p>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 36px 36px 24px 36px;">
              <h2 style="margin: 0 0 16px 0; color: #111827; font-size: 20px; font-weight: 600;">
                ${isRegister ? 'Chào mừng bạn!' : isChangeEmail ? 'Xác thực thay đổi Email' : 'Yêu cầu khôi phục mật khẩu'}
              </h2>
              <p style="margin: 0 0 24px 0; color: #4b5563; font-size: 14.5px; line-height: 1.6;">
                ${subtitle}
              </p>

              <!-- OTP Code Display Card -->
              <div style="background-color: #f0fdf4; border: 2px dashed #86efac; border-radius: 12px; padding: 24px; text-align: center; margin: 28px 0;">
                <span style="display: block; font-size: 12px; font-weight: 600; color: #166534; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px;">Mã xác thực của bạn (OTP)</span>
                <span style="display: inline-block; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #15803d; font-family: monospace; background: #ffffff; padding: 8px 24px; border-radius: 8px; border: 1px solid #bbf7d0;">
                  ${escapeHtml(options.code)}
                </span>
                <p style="margin: 12px 0 0 0; font-size: 12.5px; color: #166534;">
                  Mã này có hiệu lực trong vòng <strong>10 phút</strong>.
                </p>
              </div>

              <div style="background: #fffbeb; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 4px; margin-bottom: 24px;">
                <p style="margin: 0; color: #92400e; font-size: 13px; line-height: 1.5;">
                  ⚠️ <strong>Bảo mật tài khoản:</strong> Tuyệt đối không chia sẻ mã này cho bất kỳ ai, kể cả nhân viên hỗ trợ của Cổng Pháp Luật Lâm Nghiệp.
                </p>
              </div>

              <p style="margin: 0; color: #6b7280; font-size: 13px; line-height: 1.5;">
                Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email hoặc thông báo ngay cho quản trị viên hệ thống để bảo vệ tài khoản.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f9fafb; padding: 20px 36px; border-top: 1px solid #e5e7eb; text-align: center;">
              <p style="margin: 0; color: #9ca3af; font-size: 12px;">
                Cổng Pháp Luật Lâm Nghiệp Việt Nam • Hỗ trợ: ${escapeHtml(supportEmail())}
              </p>
              <p style="margin: 4px 0 0 0; color: #9ca3af; font-size: 11px;">
                Email này được gửi tự động, vui lòng không phản hồi trực tiếp vào địa chỉ này.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;
  }

  /** Gửi một thư qua SMTP; TLS ngầm ở cổng 465, STARTTLS ở các cổng khác nếu máy chủ hỗ trợ */
  private async sendSmtp(smtp: SmtpConfig, to: string, subject: string, html: string, text: string): Promise<void> {
    const session = new SmtpSession(smtp.timeoutMs);
    try {
      await session.connect(smtp.host, smtp.port, smtp.rejectUnauthorized);
      let caps = await session.ehlo(smtp.ehloName);
      let encrypted = smtp.port === 465;
      if (!encrypted && caps.has('STARTTLS')) {
        await session.startTls(smtp.host, smtp.rejectUnauthorized);
        encrypted = true;
        // Sau STARTTLS phải EHLO lại: danh sách năng lực (nhất là AUTH) chỉ tin được khi đã mã hóa
        caps = await session.ehlo(smtp.ehloName);
      }
      if (!encrypted && !smtp.allowPlaintext) {
        throw new Error(
          `${smtp.host}:${smtp.port} không hỗ trợ STARTTLS nên mật khẩu SMTP sẽ đi không mã hóa. Hãy dùng cổng 465, hoặc đặt SMTP_ALLOW_PLAINTEXT=1 nếu đây là máy chủ mail nội bộ khi thử nghiệm.`,
        );
      }
      await session.authenticate(smtp.user, smtp.pass, caps);
      await session.deliver(smtp.from, to, buildMimeMessage(smtp, to, subject, html, text));
      await session.quit();
    } catch (err) {
      session.destroy();
      throw err;
    }
  }

  /** Gửi email chứa mã xác thực */
  async sendVerificationCode(options: SendMailOptions): Promise<void> {
    assertMailAddress(options.to, 'người nhận');
    const smtp = readSmtpConfig('Gửi email xác thực');
    const html = this.buildHtmlTemplate(options);
    const text = `Mã xác thực của bạn là: ${options.code} (hiệu lực 10 phút).`;
    try {
      await this.sendSmtp(smtp, options.to, options.subject, html, text);
    } catch (err: any) {
      console.error(`[MailService] Gửi email xác thực (${options.type}) tới ${options.to} thất bại: ${err.message}`);
      throw new ServiceUnavailableException('Không gửi được email chứa mã xác thực. Vui lòng thử lại sau.');
    }
    console.log(`[MailService] Đã gửi email xác thực (${options.type}) tới ${options.to}.`);
  }

  /** HTML template for subscription confirmation */
  private buildSubscriptionHtmlTemplate(options: SubscriptionMailOptions): string {
    const formattedPrice = options.price === 0 ? 'Miễn phí' : `${Number(options.price).toLocaleString('vi-VN')} đ/tháng`;
    const formattedTokens = Number(options.tokensGranted).toLocaleString('vi-VN');
    const proposePerk = options.canProposeContent
      ? '<span style="color: #15803d; font-weight: 600;">✅ Có (Được đề xuất tin tức & tài liệu cho Admin xét duyệt)</span>'
      : '<span style="color: #6b7280;">Không áp dụng (Nâng cấp Pro/Max để mở khóa)</span>';

    return `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <title>Xác nhận kích hoạt gói cước AI</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f4f6f8; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.06); border: 1px solid #e5e7eb;">
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #245c43 0%, #1b4733 100%); padding: 32px 36px; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 700; letter-spacing: 1.5px;">CỔNG PHÁP LUẬT LÂM NGHIỆP</h1>
              <p style="margin: 6px 0 0 0; color: #d1fae5; font-size: 13px; letter-spacing: 1px;">XÁC NHẬN ĐĂNG KÝ GÓI CƯỚC AI THÀNH CÔNG</p>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 36px 36px 24px 36px;">
              <h2 style="margin: 0 0 16px 0; color: #111827; font-size: 20px; font-weight: 600;">
                Xin chào ${escapeHtml(options.userName || 'Quý khách')}!
              </h2>
              <p style="margin: 0 0 20px 0; color: #4b5563; font-size: 14.5px; line-height: 1.6;">
                Cảm ơn bạn đã lựa chọn gói dịch vụ trợ lý trí tuệ nhân tạo (AI) tại <strong>Cổng Pháp Luật Lâm Nghiệp</strong>. Yêu cầu đăng ký gói cước của bạn đã được hệ thống kích hoạt thành công.
              </p>

              <!-- Order Summary Card -->
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 24px 0;">
                <h3 style="margin: 0 0 14px 0; color: #1e293b; font-size: 16px; border-bottom: 1px solid #cbd5e1; padding-bottom: 8px;">
                  📋 Thông tin gói cước chi tiết
                </h3>
                <table width="100%" cellpadding="6" cellspacing="0" style="font-size: 14px;">
                  <tr>
                    <td style="color: #64748b; width: 42%;">Mã giao dịch / Đơn hàng:</td>
                    <td style="color: #0f172a; font-weight: 600; font-family: monospace;">${escapeHtml(options.orderCode)}</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b;">Gói cước đã chọn:</td>
                    <td style="color: #15803d; font-weight: 700; font-size: 15px;">${escapeHtml(options.planName)} (${escapeHtml(String(options.planCode).toUpperCase())})</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b;">Giá cước:</td>
                    <td style="color: #0f172a; font-weight: 600;">${escapeHtml(formattedPrice)}</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b;">Số lượng Token cấp:</td>
                    <td style="color: #0284c7; font-weight: 700;">+${escapeHtml(formattedTokens)} Tokens</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b;">Chặn dưới tối thiểu (minTokenAsk):</td>
                    <td style="color: #0f172a; font-weight: 600;">${escapeHtml(options.minTokenAsk)} tokens/lượt hỏi</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b;">Đặc quyền đề xuất bài viết & tài liệu:</td>
                    <td>${proposePerk}</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b;">Thời hạn sử dụng:</td>
                    <td style="color: #0f172a;">30 ngày (Gia hạn tự động hoặc khi đăng ký thêm)</td>
                  </tr>
                </table>
              </div>

              <div style="background-color: #f0fdf4; border-left: 4px solid #16a34a; padding: 12px 16px; margin: 20px 0; border-radius: 4px;">
                <p style="margin: 0; color: #166534; font-size: 13.5px; line-height: 1.5;">
                  💡 <strong>Gợi ý:</strong> Bạn có thể bắt đầu sử dụng trợ lý pháp lý AI Qwen 3.5-4B ngay bây giờ để tra cứu quy định luật, phân tích vụ việc hoặc giải thích điều khoản pháp lý phức tạp.
                </p>
              </div>

              <!-- CTA Button -->
              <div style="text-align: center; margin: 30px 0 10px 0;">
                <a href="https://forestrylaw.app/chatbot" style="background-color: #245c43; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 15px; padding: 12px 28px; border-radius: 8px; display: inline-block;">
                  🚀 Bắt đầu tra cứu cùng Trợ lý AI
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f9fafb; padding: 24px 36px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 12px; color: #6b7280; line-height: 1.5;">
              <p style="margin: 0 0 4px 0;">© 2026 Cổng Pháp Luật Lâm Nghiệp Việt Nam. All rights reserved.</p>
              <p style="margin: 0;">Nếu cần hỗ trợ kỹ thuật hoặc thông tin gói cước, vui lòng liên hệ ban biên tập qua ${escapeHtml(supportEmail())}.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;
  }

  /** Gửi email xác nhận đăng ký gói cước */
  async sendSubscriptionEmail(options: SubscriptionMailOptions): Promise<void> {
    assertMailAddress(options.to, 'người nhận');
    const smtp = readSmtpConfig('Gửi email xác nhận gói cước');
    const html = this.buildSubscriptionHtmlTemplate(options);
    const subject = `[Cổng Pháp Luật Lâm Nghiệp] Xác nhận đăng ký thành công gói cước AI ${options.planName}`;
    const text = [
      `Xin chào ${options.userName || 'Quý khách'},`,
      '',
      `Gói cước AI ${options.planName} (${String(options.planCode).toUpperCase()}) của bạn đã được kích hoạt.`,
      `Mã đơn hàng: ${options.orderCode}`,
      `Số token được cấp: ${Number(options.tokensGranted).toLocaleString('vi-VN')}`,
      `Thời hạn: 30 ngày.`,
      '',
      `Bắt đầu tra cứu: ${process.env.FRONTEND_URL?.trim() || 'https://forestrylaw.app'}/chatbot`,
    ].join('\n');
    await this.sendSmtp(smtp, options.to, subject, html, text);
    console.log(`[MailService] Đã gửi email xác nhận gói ${options.planCode} (đơn ${options.orderCode}) tới ${options.to}.`);
  }
}
