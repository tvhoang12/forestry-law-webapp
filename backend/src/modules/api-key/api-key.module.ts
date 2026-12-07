import { Module } from '@nestjs/common';
import { ApiKeyService } from './api-key.service';
// [v1.1] Khóa API chưa phát hành: tắt các endpoint /api/api-keys. Bật lại: bỏ comment hai dòng ApiKeyController.
// import { ApiKeyController } from './api-key.controller';

@Module({
  // controllers: [ApiKeyController],
  providers: [ApiKeyService],
  exports: [ApiKeyService],
})
export class ApiKeyModule {}
