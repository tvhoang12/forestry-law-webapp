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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const app_service_1 = require("./app.service");
const redis_service_1 = require("./core/redis/redis.service");
const database_provider_1 = require("./core/database/database.provider");
let AppController = class AppController {
    constructor(appService, redisService) {
        this.appService = appService;
        this.redisService = redisService;
    }
    getHello() {
        return this.appService.getHello();
    }
    async getHealth() {
        const dbPool = await database_provider_1.poolPromise;
        const dbConnected = !!dbPool;
        const redisAvailable = this.redisService.isAvailable();
        let redisWriteReadTest = false;
        let redisPingRes = 'failed';
        if (redisAvailable) {
            try {
                const testKey = 'healthcheck:test_key';
                const testVal = 'ok_' + Date.now();
                await this.redisService.set(testKey, testVal, 10);
                const retrieved = await this.redisService.get(testKey);
                await this.redisService.del(testKey);
                if (retrieved === testVal) {
                    redisWriteReadTest = true;
                    redisPingRes = 'pong';
                }
            }
            catch (err) {
                console.warn('[HealthCheck] Redis self-test error:', err.message);
            }
        }
        const allOk = dbConnected && redisWriteReadTest;
        return {
            status: allOk ? 'healthy' : 'degraded',
            timestamp: new Date().toISOString(),
            services: {
                database: {
                    status: dbConnected ? 'connected' : 'disconnected',
                    type: process.env.DB_TYPE || 'mysql',
                },
                redis: {
                    status: redisAvailable ? 'connected' : 'disconnected',
                    ping: redisPingRes,
                    writeReadTest: redisWriteReadTest ? 'passed' : 'failed',
                },
            },
        };
    }
};
exports.AppController = AppController;
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({ summary: 'Base route health check' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", String)
], AppController.prototype, "getHello", null);
__decorate([
    (0, common_1.Get)('health'),
    (0, swagger_1.ApiOperation)({ summary: 'Detailed system services health check (Database & Redis)' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AppController.prototype, "getHealth", null);
exports.AppController = AppController = __decorate([
    (0, swagger_1.ApiTags)('App'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [app_service_1.AppService,
        redis_service_1.RedisService])
], AppController);
//# sourceMappingURL=app.controller.js.map