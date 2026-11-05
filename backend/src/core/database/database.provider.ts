import * as sql from 'mssql';
import * as mysql from 'mysql2/promise';
import * as path from 'path';
import * as dotenv from 'dotenv';

// Load environment variables from .env
dotenv.config({ path: path.join(process.cwd(), '.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });
dotenv.config({ path: path.join(process.cwd(), '../.env') });

const requiredEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be configured in the environment`);
  }
  return value;
};

const dbDriver = requiredEnv('DB_TYPE').toLowerCase();
const dbHost = requiredEnv('DB_HOST');
const dbPort = parseInt(requiredEnv('DB_PORT'), 10);
const dbUser = requiredEnv('DB_USER');
const dbPassword = requiredEnv('DB_PASSWORD');
const dbName = requiredEnv('DB_NAME');

export interface IDbRequest {
  input(name: string, typeOrValue: any, value?: any): IDbRequest;
  query(sqlStr: string): Promise<{ recordset: any[]; rowsAffected: number[] }>;
}

export interface IDbPool {
  request(): IDbRequest;
  query?(sqlStr: string): Promise<any>;
}

class MySQLRequest implements IDbRequest {
  private params: Map<string, any> = new Map();

  constructor(private pool: mysql.Pool) {}

  input(name: string, typeOrValue: any, value?: any): IDbRequest {
    const val = value !== undefined ? value : typeOrValue;
    this.params.set(name, val);
    return this;
  }

  async query(sqlStr: string): Promise<{ recordset: any[]; rowsAffected: number[] }> {
    let convertedSql = sqlStr;
    const values: any[] = [];

    // Convert MSSQL GETDATE() to MySQL NOW()
    convertedSql = convertedSql.replace(/GETDATE\(\)/gi, 'NOW()');

    // Convert [column_name] or [table_name] to `column_name` / `table_name`
    convertedSql = convertedSql.replace(/\[([a-zA-Z0-9_]+)\]/g, '`$1`');

    // Handle SELECT TOP (\d+) -> convert to LIMIT at the end if not already having LIMIT
    const topMatch = convertedSql.match(/^(\s*SELECT\s+)TOP\s+(\d+)\s+(.+)$/is);
    if (topMatch && !/LIMIT\s+\d+/i.test(convertedSql)) {
      convertedSql = `${topMatch[1]}${topMatch[3]} LIMIT ${topMatch[2]}`;
    }

    // Handle OUTPUT INSERTED syntax if present:
    // e.g. OUTPUT INSERTED.id, INSERTED.username ...
    let outputFields: string[] = [];
    const outputMatch = convertedSql.match(/OUTPUT\s+([^\n\r]+?)(?=\s+VALUES|\s+SELECT|\s*$)/i);
    if (outputMatch) {
      outputFields = outputMatch[1]
        .split(',')
        .map((f) => f.trim().replace(/^INSERTED\./i, '').replace(/[`\[\]]/g, ''));
      convertedSql = convertedSql.replace(/OUTPUT\s+[^\n\r]+?(?=\s+VALUES|\s+SELECT|\s*$)/i, '');
    }

    // Convert @paramName to ? and bind in order (safely avoiding @ inside single-quoted string literals)
    const parts = convertedSql.split(/('(?:[^'\\]|\\.)*')/g);
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 0) {
        // Even indices are SQL code outside of string literals
        parts[i] = parts[i].replace(/@([a-zA-Z0-9_]+)/g, (match, paramName) => {
          if (this.params.has(paramName)) {
            values.push(this.params.get(paramName));
            return '?';
          }
          return match;
        });
      }
    }
    convertedSql = parts.join('');

    const [results]: [any, any] = await this.pool.query(convertedSql, values);

    if (Array.isArray(results)) {
      return {
        recordset: results,
        rowsAffected: [results.length],
      };
    } else if (results && typeof results === 'object') {
      const insertId = results.insertId;
      const affectedRows = results.affectedRows || 0;

      let recordset: any[] = [];
      if (insertId && outputFields.length > 0) {
        try {
          const tableNameMatch = sqlStr.match(/INSERT\s+INTO\s+([^\s\()]+)/i);
          if (tableNameMatch) {
            const tableName = tableNameMatch[1].replace(/[\[\]]/g, '');
            const [fetched]: [any, any] = await this.pool.query(
              `SELECT * FROM ${tableName} WHERE id = ?`,
              [insertId],
            );
            if (Array.isArray(fetched) && fetched.length > 0) {
              recordset = fetched;
            } else {
              recordset = [{ id: insertId, ...Object.fromEntries(this.params) }];
            }
          }
        } catch {
          recordset = [{ id: insertId, ...Object.fromEntries(this.params) }];
        }
      } else if (insertId) {
        recordset = [{ id: insertId, ...Object.fromEntries(this.params) }];
      }

      return {
        recordset,
        rowsAffected: [affectedRows],
      };
    }

    return { recordset: [], rowsAffected: [0] };
  }
}

class MySQLPoolWrapper implements IDbPool {
  constructor(private pool: mysql.Pool) {}

  request(): IDbRequest {
    return new MySQLRequest(this.pool);
  }
}

class MSSQLPoolWrapper implements IDbPool {
  constructor(private pool: sql.ConnectionPool) {}

  request(): IDbRequest {
    return this.pool.request() as unknown as IDbRequest;
  }
}

export const sqlConfig: sql.config = {
  server: dbHost,
  port: dbPort,
  user: dbUser,
  password: dbPassword,
  database: dbName,
  options: {
    encrypt: process.env.DB_ENCRYPT !== 'false',
    trustServerCertificate:
      process.env.DB_TRUST_SERVER_CERTIFICATE === 'false'
        ? false
        : process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false',
  },
};

export const poolPromise: Promise<IDbPool | null> = (async () => {
  if (dbDriver === 'mysql') {
    try {
      const mysqlPool = mysql.createPool({
        host: dbHost,
        port: dbPort,
        user: dbUser,
        password: dbPassword,
        database: dbName,
        waitForConnections: true,
        connectionLimit: 45,
        queueLimit: 500,
      });

      const connection = await mysqlPool.getConnection();
      connection.release();
      console.log(`Connected to MySQL (${dbHost}:${dbPort}/${dbName}) successfully.`);
      return new MySQLPoolWrapper(mysqlPool);
    } catch (err: any) {
      console.error(`MySQL Connection Failed! (${dbHost}:${dbPort}/${dbName}) Error: `, err.message);
      return null;
    }
  } else {
    try {
      const mssqlPool = await new sql.ConnectionPool(sqlConfig).connect();
      console.log(`Connected to SQL Server (${dbHost}:${dbPort}/${dbName}) successfully.`);
      return new MSSQLPoolWrapper(mssqlPool);
    } catch (err: any) {
      console.error(`SQL Server Connection Failed! (${dbHost}:${dbPort}/${dbName}) Error: `, err.message);
      return null;
    }
  }
})();

export const jwtSecret: string =
  requiredEnv('JWT_SECRET');

export const apiKeys: Record<string, any> = {
  gemini: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
  testBackdoorKey:
    process.env.TEST_BACKDOOR_KEY || '',
};

export { sql };


