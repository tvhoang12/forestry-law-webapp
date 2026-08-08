import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader, ApiQuery } from '@nestjs/swagger';
import { ApiKeyService } from './api-key.service';
import { CreateApiKeyDto } from './dto/create-api-key.dto';
import { ApiKeyEntity } from './entities/api-key.entity';

@ApiTags('API Key Management')
@Controller('api-keys')
export class ApiKeyController {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  @Post('generate')
  @ApiOperation({
    summary: 'Generate a new API Key for developer',
    description:
      'Creates a secure API Key with prefix "flapikey-". Returns the raw API key ONCE. Save it securely.',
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
          expiresAt: null,
          lastUsedAt: null,
          createdAt: '2026-07-23T10:00:00.000Z',
          revokedAt: null,
        },
      },
    },
  })
  async generateApiKey(@Body() dto: CreateApiKeyDto) {
    return this.apiKeyService.generateApiKey(dto);
  }

  @Get('developer/:developerId')
  @ApiOperation({ summary: 'List all API keys for a developer ID' })
  @ApiResponse({ status: 200, type: [ApiKeyEntity] })
  async listDeveloperApiKeys(@Param('developerId') developerId: string) {
    return this.apiKeyService.listDeveloperApiKeys(developerId);
  }

  @Post(':id/revoke')
  @ApiOperation({ summary: 'Revoke an existing API Key' })
  @ApiResponse({ status: 200, type: ApiKeyEntity, description: 'API Key revoked successfully.' })
  async revokeApiKey(@Param('id', ParseIntPipe) id: number) {
    return this.apiKeyService.revokeApiKey(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an API Key permanently' })
  @ApiResponse({ status: 200, description: 'API key deleted successfully.' })
  async deleteApiKey(@Param('id', ParseIntPipe) id: number) {
    return this.apiKeyService.deleteApiKey(id);
  }

  @Get('logs')
  @ApiOperation({ summary: 'Retrieve API Key usage logs' })
  @ApiQuery({ name: 'keyId', required: false, type: Number })
  async getUsageLogs(@Query('keyId') keyId?: number) {
    const numericKeyId = keyId ? Number(keyId) : undefined;
    return this.apiKeyService.getUsageLogs(numericKeyId);
  }
}
