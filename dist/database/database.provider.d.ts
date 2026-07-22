import * as sql from 'mssql';
export declare const loadCredentials: () => any;
export declare const sqlConfig: sql.config;
export declare const poolPromise: Promise<sql.ConnectionPool | null>;
export declare const jwtSecret: string;
export declare const apiKeys: Record<string, any>;
export { sql };
