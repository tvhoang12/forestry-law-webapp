import * as net from 'net';
import * as tls from 'tls';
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
  from: string;
}

/**
 * Đọc cấu hình SMTP. Thiếu biến nào thì báo lỗi nêu tên biến đó; không có chế độ "in ra console
 * thay cho gửi mail". SMTP_PORT mặc định 465 (SMTPS), SMTP_FROM mặc định là SMTP_USER.
 */
function readSmtpConfig(feature: string): SmtpConfig {
  const env = readRequiredEnv(['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'] as const, feature);
  const portText = process.env.SMTP_PORT?.trim() || '465';
  const port = Number(portText);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ServiceUnavailableException(`${feature} chưa được cấu hình đúng: SMTP_PORT không hợp lệ.`);
  }
  return {
    host: env.SMTP_HOST,
    port,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: process.env.SMTP_FROM?.trim() || env.SMTP_USER,
  };
}

/**
 * Địa chỉ email đi vào lệnh SMTP và header (RCPT TO, To:) nên không được chứa ký tự xuống dòng hay
 * dấu < >: các ký tự đó cho phép chèn thêm lệnh SMTP hoặc header.
 */
function assertMailAddress(address: string, label: string): void {
  if (typeof address !== 'string' || !address.trim() || /[\r\n<>]/.test(address)) {
    throw httpError(HttpStatus.BAD_REQUEST, 'MAIL_ADDRESS_INVALID', `Địa chỉ email ${label} không hợp lệ.`);
  }
}

/**
 * Gửi email qua SMTP. Mọi giá trị chèn vào mẫu HTML (tên người dùng, email, tên gói, mã đơn...) đều
 * được thoát ký tự HTML bằng escapeHtml.
 */
export class MailService {
  private static instance: MailService;

  public static getInstance(): MailService {
    if (!MailService.instance) {
      MailService.instance = new MailService();
    }
    return MailService.instance;
  }

  /**
   * Builds a professional HTML email template
   */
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
                Cổng Pháp Luật Lâm Nghiệp Việt Nam • Hỗ trợ: support@luatlamnghiep.vn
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

  /**
   * Pure Node.js SMTP sender without any external libraries
   */
  private async sendSmtp(
    host: string,
    port: number,
    user: string,
    pass: string,
    from: string,
    to: string,
    subject: string,
    html: string,
    text: string,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const isSecure = port === 465;
      let buffer = '';
      let step = 0;

      const onData = (data: Buffer, socket: net.Socket | tls.TLSSocket) => {
        buffer += data.toString();
        const lines = buffer.split('\r\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const code = parseInt(line.substring(0, 3), 10);
          if (isNaN(code) || line.charAt(3) === '-') continue; // multiline continue

          if (step === 0 && (code === 220 || code === 250)) {
            socket.write(`EHLO localhost\r\n`);
            step = 1;
          } else if (step === 1 && code === 250) {
            socket.write(`AUTH LOGIN\r\n`);
            step = 2;
          } else if (step === 2 && code === 334) {
            socket.write(`${Buffer.from(user).toString('base64')}\r\n`);
            step = 3;
          } else if (step === 3 && code === 334) {
            socket.write(`${Buffer.from(pass).toString('base64')}\r\n`);
            step = 4;
          } else if (step === 4 && (code === 235 || code === 250)) {
            socket.write(`MAIL FROM:<${from}>\r\n`);
            step = 5;
          } else if (step === 5 && code === 250) {
            socket.write(`RCPT TO:<${to}>\r\n`);
            step = 6;
          } else if (step === 6 && code === 250) {
            socket.write(`DATA\r\n`);
            step = 7;
          } else if (step === 7 && code === 354) {
            const boundary = `----Boundary_${Date.now()}`;
            const mime = [
              `From: "Cổng Pháp Luật Lâm Nghiệp" <${from}>`,
              `To: <${to}>`,
              `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`,
              `MIME-Version: 1.0`,
              `Content-Type: multipart/alternative; boundary="${boundary}"`,
              ``,
              `--${boundary}`,
              `Content-Type: text/plain; charset=UTF-8`,
              `Content-Transfer-Encoding: base64`,
              ``,
              Buffer.from(text).toString('base64'),
              ``,
              `--${boundary}`,
              `Content-Type: text/html; charset=UTF-8`,
              `Content-Transfer-Encoding: base64`,
              ``,
              Buffer.from(html).toString('base64'),
              ``,
              `--${boundary}--`,
              `.`,
              ``,
            ].join('\r\n');
            socket.write(mime);
            step = 8;
          } else if (step === 8 && code === 250) {
            socket.write(`QUIT\r\n`);
            socket.end();
            resolve();
          } else if (code >= 400) {
            socket.destroy();
            reject(new Error(`SMTP error ${code}: ${line}`));
          }
        }
      };

      try {
        if (isSecure) {
          const socket = tls.connect(port, host, { rejectUnauthorized: false }, () => {
            // connected
          });
          socket.on('data', (d) => onData(d, socket));
          socket.on('error', reject);
          socket.setTimeout(15000, () => {
            socket.destroy();
            reject(new Error('SMTP connection timed out'));
          });
        } else {
          const socket = net.connect(port, host, () => {
            // connected
          });
          socket.on('data', (d) => onData(d, socket));
          socket.on('error', reject);
          socket.setTimeout(15000, () => {
            socket.destroy();
            reject(new Error('SMTP connection timed out'));
          });
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Gửi email chứa mã xác thực. Thiếu cấu hình SMTP hoặc gửi thất bại thì ném lỗi 503 để luồng
   * gọi (đăng ký, quên mật khẩu, đổi email) báo lỗi cho người dùng. Mã xác thực không được ghi ra log.
   */
  async sendVerificationCode(options: SendMailOptions): Promise<void> {
    assertMailAddress(options.to, 'người nhận');
    const smtp = readSmtpConfig('Gửi email xác thực');
    const html = this.buildHtmlTemplate(options);
    const text = `Mã xác thực của bạn là: ${options.code} (hiệu lực 10 phút).`;
    try {
      await this.sendSmtp(smtp.host, smtp.port, smtp.user, smtp.pass, smtp.from, options.to, options.subject, html, text);
    } catch (err: any) {
      console.error(`[MailService] Gửi email xác thực (${options.type}) tới ${options.to} thất bại: ${err.message}`);
      throw new ServiceUnavailableException('Không gửi được email chứa mã xác thực. Vui lòng thử lại sau.');
    }
    console.log(`[MailService] Đã gửi email xác thực (${options.type}) tới ${options.to}.`);
  }

  /**
   * HTML template for subscription confirmation
   */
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
              <p style="margin: 0;">Nếu cần hỗ trợ kỹ thuật hoặc thông tin gói cước, vui lòng liên hệ ban biên tập qua email hỗ trợ.</p>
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

  /**
   * Gửi email xác nhận đăng ký gói cước. Thiếu cấu hình SMTP hoặc gửi thất bại thì ném lỗi; bên gọi
   * (SubscriptionService) gửi không chờ và ghi cảnh báo khi lỗi, đơn hàng vẫn giữ trạng thái đã kích hoạt.
   */
  async sendSubscriptionEmail(options: SubscriptionMailOptions): Promise<void> {
    assertMailAddress(options.to, 'người nhận');
    const smtp = readSmtpConfig('Gửi email xác nhận gói cước');
    const html = this.buildSubscriptionHtmlTemplate(options);
    const subject = `[Cổng Pháp Luật Lâm Nghiệp] Xác nhận đăng ký thành công gói cước AI ${options.planName}`;
    await this.sendSmtp(smtp.host, smtp.port, smtp.user, smtp.pass, smtp.from, options.to, subject, html, subject);
    console.log(`[MailService] Đã gửi email xác nhận gói ${options.planCode} (đơn ${options.orderCode}) tới ${options.to}.`);
  }
}
