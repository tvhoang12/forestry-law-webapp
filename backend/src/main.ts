import * as dotenv from 'dotenv';
dotenv.config();

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as path from 'path';
import * as fs from 'fs';
import { AppModule } from './app.module';
import { getSessionTtlSeconds } from './common/security/session-ttl.util';

async function bootstrap() {
  // JWT_EXPIRES_IN sai định dạng thì dừng ngay lúc khởi động thay vì lỗi ở lần đăng nhập đầu tiên.
  getSessionTtlSeconds();

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Backend đứng sau đúng một reverse proxy (nginx). req.ip lấy địa chỉ cuối trong X-Forwarded-For do
  // nginx ghi, client không tự khai IP được; bộ đếm đăng nhập sai (login-rate-limiter.ts) dùng req.ip.
  app.set('trust proxy', 1);

  const uploadsDir = path.join(process.cwd(), 'uploads');
  const newsUploadsDir = path.join(uploadsDir, 'news');
  const avatarUploadsDir = path.join(uploadsDir, 'avatars');
  if (!fs.existsSync(newsUploadsDir)) {
    fs.mkdirSync(newsUploadsDir, { recursive: true });
  }
  if (!fs.existsSync(avatarUploadsDir)) {
    fs.mkdirSync(avatarUploadsDir, { recursive: true });
  }

  // Phục vụ static files cho ảnh upload
  // Tệp do người dùng tải lên, phục vụ cùng origin: cấm trình duyệt đoán kiểu nội dung, và (trừ PDF, để
  // trình xem PDF của trình duyệt vẫn chạy) chặn mọi script nếu một tệp độc hại đã lọt vào trước đây
  // (ví dụ SVG/HTML tải lên khi chưa kiểm tra kiểu ảnh).
  const uploadHeaders = (res: any, filePath: string) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!filePath.toLowerCase().endsWith('.pdf')) {
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    }
  };
  app.useStaticAssets(uploadsDir, { prefix: '/uploads/', setHeaders: uploadHeaders });
  app.useStaticAssets(uploadsDir, { prefix: '/api/uploads/', setHeaders: uploadHeaders });

  // Giới hạn payload body parser 15MB. IPN SePay xác thực bằng header X-Secret-Key nên không cần lưu rawBody.
  const express = require('express');
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ limit: '15mb', extended: true }));

  // Set global API prefix 'api', excluding root, healthcheck and webhook endpoints
  app.setGlobalPrefix('api', {
    exclude: ['/', 'health', 'hooks/(.*)'],
  });

  // Enable global validation pipe to filter & validate inputs
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const configuredOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin:
      configuredOrigins.length > 0
        ? configuredOrigins
        : process.env.NODE_ENV === 'production'
          ? []
          : true,
    credentials: true,
  });

  // Swagger Documentation configuration
  const config = new DocumentBuilder()
    .setTitle('Forestry Law Web App API')
    .setDescription('API documentation for Forestry Law Web Application')
    .setVersion('1.0')
    .addBearerAuth()
    // Cookie phiên HttpOnly fl_jwt (đặt bởi /api/user/login, /api/auth/signin và callback OAuth).
    .addCookieAuth('fl_jwt', { type: 'apiKey' }, 'fl_jwt')
    .build();

  if (process.env.NODE_ENV !== 'production' || process.env.SWAGGER_ENABLED === 'true') {
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api-docs', app, document);
  }

  const PORT = process.env.PORT || 3000;
  await app.listen(PORT, '0.0.0.0');

  console.log('\n==================================================');
  console.log(`🚀 Server is running at:      \x1b[36mhttp://localhost:${PORT}\x1b[0m`);
  console.log(`📚 Swagger API Docs URL:     \x1b[32mhttp://localhost:${PORT}/api-docs\x1b[0m`);
  console.log('==================================================\n');
}
bootstrap();
