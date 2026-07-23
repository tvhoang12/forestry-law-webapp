import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsDateString } from 'class-validator';

export class CreateApiKeyDto {
  @ApiProperty({
    example: 'dev_user_123',
    description: 'Unique developer ID or client identifier associated with the API key',
  })
  @IsNotEmpty()
  @IsString()
  developerId: string;

  @ApiProperty({
    example: 'Production Chatbot Integration Key',
    description: 'Friendly name or label for identifying this API key',
  })
  @IsNotEmpty()
  @IsString()
  name: string;

  @ApiProperty({
    example: '2027-12-31T23:59:59.000Z',
    description: 'Optional expiration ISO date string',
    required: false,
  })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
