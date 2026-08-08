export declare const API_KEY_PREFIX = "flapikey-";
export declare function isValidApiKeyFormat(key?: string): boolean;
export declare function generateRawApiKey(): {
    rawKey: string;
    keyPrefix: string;
    keyHash: string;
};
export declare function hashApiKey(key: string): string;
export declare function extractApiKeyFromHeader(headers: Record<string, string | string[] | undefined>): string | null;
