"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv = require("dotenv");
dotenv.config();
const core_1 = require("@nestjs/core");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const app_module_1 = require("./app.module");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    app.setGlobalPrefix('api', {
        exclude: ['/', 'health'],
    });
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
    }));
    const configuredOrigins = (process.env.CORS_ORIGINS || '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
    app.enableCors({
        origin: configuredOrigins.length > 0
            ? configuredOrigins
            : process.env.NODE_ENV === 'production'
                ? []
                : true,
        credentials: true,
    });
    const config = new swagger_1.DocumentBuilder()
        .setTitle('Forestry Law Web App API')
        .setDescription('API documentation for Forestry Law Web Application')
        .setVersion('1.0')
        .addBearerAuth()
        .build();
    if (process.env.NODE_ENV !== 'production' || process.env.SWAGGER_ENABLED === 'true') {
        const document = swagger_1.SwaggerModule.createDocument(app, config);
        swagger_1.SwaggerModule.setup('api-docs', app, document);
    }
    const PORT = process.env.PORT || 3000;
    await app.listen(PORT);
    console.log('\n==================================================');
    console.log(`🚀 Server is running at:      \x1b[36mhttp://localhost:${PORT}\x1b[0m`);
    console.log(`📚 Swagger API Docs URL:     \x1b[32mhttp://localhost:${PORT}/api-docs\x1b[0m`);
    console.log('==================================================\n');
}
bootstrap();
//# sourceMappingURL=main.js.map