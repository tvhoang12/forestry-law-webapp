import { ApiProperty } from '@nestjs/swagger';

export class ApiKeyEntity {
  @ApiProperty({ example: 1, description: 'Unique API key ID' })
  id: number;

  @ApiProperty({ example: 'dev_user_123', description: 'Developer or Client identifier' })
  developerId: string;

  @ApiProperty({ example: 'Mobile App Client Key', description: 'Name or label for the API key' })
  name: string;

  @ApiProperty({ example: 'flapikey-a1b2c3d4', description: 'Public key prefix for display' })
  keyPrefix: string;

  @ApiProperty({ example: 'active', enum: ['active', 'revoked', 'expired'] })
  status: 'active' | 'revoked' | 'expired';

  @ApiProperty({ example: '2027-01-01T00:00:00.000Z', required: false, nullable: true })
  expiresAt?: Date | null;

  @ApiProperty({ example: '2026-07-23T10:00:00.000Z', required: false, nullable: true })
  lastUsedAt?: Date | null;

  @ApiProperty({ example: '2026-07-23T09:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: null, required: false, nullable: true })
  revokedAt?: Date | null;
}
