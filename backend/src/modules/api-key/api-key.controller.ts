import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { ApiKeyService } from './api-key.service';
import { CreateApiKeyDto } from './dto/create-api-key.dto';
import { ApiKeyEntity } from './entities/api-key.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AdminAuthGuard } from '../../common/guards/admin-auth.guard';

/**
 * Quản lý khóa API. Mọi endpoint cần đăng nhập bằng JWT (khóa API không quản lý được khóa API).
 * - Tạo khóa: chỉ quản trị viên, và developerId phải có sẵn trong bảng Developers
 *   (developerId chỉ được tạo trực tiếp trong database).
 * - Xem, thu hồi, xóa, xem nhật ký: quản trị viên với mọi khóa; người dùng chỉ với
 *   khóa của developer thuộc chính tài khoản mình.
 */
@ApiTags('API Key Management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api-keys')
export class ApiKeyController {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  @Post('generate')
  @UseGuards(AdminAuthGuard)
  @ApiOperation({
    summary: 'Generate a new API Key for an existing developer (Admin only)',
    description:
      'Creates a secure API Key with prefix "flapikey-" for a developerId that already exists in the Developers table. Returns the raw API key ONCE. Save it securely.',
  })
  @ApiResponse({
    status: 201,
    description: 'API key generated successfully.',
    schema: {
      example: {
        apiKey: 'flapikey-9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a',
        record: {
          id: 1,
          developerId: 'dev_user_123',
          name: 'Production Chatbot Key',
          keyPrefix: 'flapikey-9f8e7d6c',
          status: 'active',
          expiresAt: '2026-10-21T10:00:00.000Z',
          lastUsedAt: null,
          createdAt: '2026-07-23T10:00:00.000Z',
          revokedAt: null,
        },
      },
    },
  })
  @ApiResponse({ status: 404, description: 'developerId không có trong bảng Developers.' })
  async generateApiKey(@Body() dto: CreateApiKeyDto) {
    return this.apiKeyService.generateApiKey(dto);
  }

  @Get('developer/:developerId')
  @ApiOperation({ summary: 'List API keys of a developer ID (admin: any developer; user: only their own)' })
  @ApiResponse({ status: 200, type: [ApiKeyEntity] })
  async listDeveloperApiKeys(@Param('developerId') developerId: string, @Req() req: any) {
    return this.apiKeyService.listDeveloperApiKeys(developerId, req.user);
  }

  @Post(':id/revoke')
  @ApiOperation({ summary: 'Revoke an API Key (admin: any key; user: only their own)' })
  @ApiResponse({ status: 200, type: ApiKeyEntity, description: 'API Key revoked successfully.' })
  @ApiResponse({ status: 403, description: 'Khóa không thuộc tài khoản của bạn.' })
  async revokeApiKey(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.apiKeyService.revokeApiKey(id, req.user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an API Key permanently (admin: any key; user: only their own)' })
  @ApiResponse({ status: 200, description: 'API key deleted successfully.' })
  @ApiResponse({ status: 403, description: 'Khóa không thuộc tài khoản của bạn.' })
  async deleteApiKey(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.apiKeyService.deleteApiKey(id, req.user);
  }

  @Get('logs')
  @ApiOperation({ summary: 'Retrieve API Key usage logs (admin: all keys; user: only their own keys)' })
  @ApiQuery({ name: 'keyId', required: false, type: Number })
  async getUsageLogs(@Req() req: any, @Query('keyId') keyId?: string) {
    const numericKeyId = keyId ? Number(keyId) : undefined;
    return this.apiKeyService.getUsageLogs(req.user, Number.isInteger(numericKeyId) ? numericKeyId : undefined);
  }
}
