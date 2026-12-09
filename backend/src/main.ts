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
  getSessionTtlSeconds();

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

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

  const uploadHeaders = (res: any, filePath: string) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!filePath.toLowerCase().endsWith('.pdf')) {
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    }
  };
  app.useStaticAssets(uploadsDir, { prefix: '/uploads/', setHeaders: uploadHeaders });
  app.useStaticAssets(uploadsDir, { prefix: '/api/uploads/', setHeaders: uploadHeaders });

  const express = require('express');

  // IPN SePay kiểu HMAC-SHA256 được ký trên đúng chuỗi byte của body, nên phải giữ lại body thô
  // trước khi JSON.parse. Chỉ giữ cho các đường dẫn /hooks để không tốn bộ nhớ ở request thường.
  const captureWebhookRawBody = (req: any, _res: any, buf: Buffer) => {
    if (buf?.length && typeof req.originalUrl === 'string' && req.originalUrl.startsWith('/hooks/')) {
      req.rawBody = buf;
    }
  };
  app.use(express.json({ limit: '15mb', verify: captureWebhookRawBody }));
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

  const config = new DocumentBuilder()
    .setTitle('Forestry Law Web App API')
    .setDescription('API documentation for Forestry Law Web Application')
    .setVersion('1.0')
    .addBearerAuth()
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
