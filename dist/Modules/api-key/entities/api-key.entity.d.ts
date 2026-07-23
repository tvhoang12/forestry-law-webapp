export declare class ApiKeyEntity {
    id: number;
    developerId: string;
    name: string;
    keyPrefix: string;
    status: 'active' | 'revoked' | 'expired';
    expiresAt?: Date | null;
    lastUsedAt?: Date | null;
    createdAt: Date;
    revokedAt?: Date | null;
}
