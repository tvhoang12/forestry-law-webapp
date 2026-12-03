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

const dbHost = requiredEnv('DB_HOST');
const dbPort = parseInt(requiredEnv('DB_PORT'), 10);
const dbUser = requiredEnv('DB_USER');
const dbPassword = requiredEnv('DB_PASSWORD');
const dbName = requiredEnv('DB_NAME');

export interface IDbResult {
  recordset: any[];
  rowsAffected: number[];
  /** Id của dòng vừa INSERT (AUTO_INCREMENT); 0 hoặc undefined nếu câu lệnh không tạo dòng mới. */
  insertId?: number;
}

export interface IDbRequest {
  input(name: string, typeOrValue: any, value?: any): IDbRequest;
  query(sqlStr: string): Promise<IDbResult>;
}

export interface IDbTransaction {
  request(): IDbRequest;
}

export interface IDbPool {
  request(): IDbRequest;
  /**
   * Chạy `work` trong một transaction MySQL trên cùng một kết nối.
   * `work` ném lỗi thì transaction bị ROLLBACK và lỗi được ném lại cho bên gọi.
   */
  transaction<T>(work: (tx: IDbTransaction) => Promise<T>): Promise<T>;
}

/**
 * Nhãn kiểu cho tham số truy vấn. mysql2 tự chuyển kiểu theo giá trị JavaScript,
 * nên nhãn chỉ cho người đọc biết cột mong đợi kiểu gì; nó không đổi giá trị gửi đi.
 */
export const sql = {
  Int: 'INT',
  BigInt: 'BIGINT',
  Bit: 'BOOLEAN',
  Float: 'DOUBLE',
  VarChar: 'VARCHAR',
  NVarChar: 'VARCHAR',
  Text: 'TEXT',
  DateTime: 'DATETIME',
  Date: 'DATE',
  Decimal: (_precision?: number, _scale?: number) => 'DECIMAL',
} as const;

/**
 * Câu lệnh còn cú pháp SQL Server thì dừng ngay, thay vì để MySQL hiểu sai nghĩa
 * (lỗi B4: `DELETE ... OUTPUT DELETED.id WHERE ...` từng bị biến thành `DELETE FROM Users`).
 */
const SQL_SERVER_SYNTAX: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /\bOUTPUT\s+(INSERTED|DELETED)\./i, name: 'OUTPUT INSERTED/DELETED' },
  { pattern: /\bGETDATE\s*\(\s*\)/i, name: 'GETDATE()' },
  { pattern: /\bSELECT\s+TOP\s*\(?\s*\d+/i, name: 'SELECT TOP n' },
  { pattern: /\bSCOPE_IDENTITY\s*\(\s*\)/i, name: 'SCOPE_IDENTITY()' },
];

/** Tách câu SQL thành phần mã và phần nằm trong '...', "..." hoặc `...` (giữ nguyên phần trích dẫn). */
const QUOTED_SEGMENT = /('(?:[^'\\]|\\.|'')*'|"(?:[^"\\]|\\.|"")*"|`(?:[^`]|``)*`)/g;

function assertBindableValue(name: string, value: unknown): void {
  if (value === null || value === undefined) return;
  const t = typeof value;
  if (t === 'string' || t === 'boolean' || t === 'bigint') return;
  if (t === 'number') {
    if (!Number.isFinite(value as number)) {
      throw new Error(`Tham số @${name} là số không hữu hạn (${value}); MySQL không nhận giá trị này.`);
    }
    return;
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error(`Tham số @${name} là ngày không hợp lệ.`);
    }
    return;
  }
  if (Buffer.isBuffer(value)) return;
  // mysql2 mở rộng object thành `cột = giá trị, ...` và mảng thành danh sách: một nguồn
  // injection quen thuộc của MySQL (ví dụ password = {"password": 1}). Không cho phép.
  throw new Error(
    `Tham số @${name} có kiểu ${Array.isArray(value) ? 'array' : t} không được phép; chỉ nhận chuỗi, số, boolean, Date, Buffer hoặc null.`,
  );
}

class MySQLRequest implements IDbRequest {
  private params: Map<string, unknown> = new Map();

  constructor(private readonly executor: mysql.Pool | mysql.PoolConnection) {}

  input(name: string, typeOrValue: any, value?: any): IDbRequest {
    // Dạng .input(tên, kiểu, giá trị) hoặc .input(tên, giá trị).
    const val = arguments.length >= 3 ? value : typeOrValue;
    assertBindableValue(name, val);
    this.params.set(name, val === undefined ? null : val);
    return this;
  }

  /** Đổi @tên thành ? theo thứ tự xuất hiện, bỏ qua phần nằm trong dấu nháy. */
  private bindNamedParams(sqlStr: string): { text: string; values: unknown[] } {
    const values: unknown[] = [];
    const parts = sqlStr.split(QUOTED_SEGMENT);
    for (let i = 0; i < parts.length; i += 2) {
      parts[i] = parts[i].replace(/(?<!@)@([A-Za-z_][A-Za-z0-9_]*)/g, (_match, paramName: string) => {
        if (!this.params.has(paramName)) {
          // Ở MySQL, @tên chưa gán là biến phiên có giá trị NULL: câu lệnh vẫn chạy nhưng sai nghĩa.
          throw new Error(`Tham số @${paramName} được dùng trong câu SQL nhưng chưa được truyền giá trị.`);
        }
        values.push(this.params.get(paramName));
        return '?';
      });
    }
    return { text: parts.join(''), values };
  }

  async query(sqlStr: string): Promise<IDbResult> {
    for (const { pattern, name } of SQL_SERVER_SYNTAX) {
      if (pattern.test(sqlStr)) {
        throw new Error(`Câu SQL còn cú pháp SQL Server (${name}); hãy viết lại theo cú pháp MySQL.`);
      }
    }

    const { text, values } = this.bindNamedParams(sqlStr);
    const [results]: [any, any] = await this.executor.query(text, values);

    if (Array.isArray(results)) {
      return { recordset: results, rowsAffected: [results.length] };
    }
    if (results && typeof results === 'object') {
      return {
        recordset: [],
        rowsAffected: [Number(results.affectedRows || 0)],
        insertId: results.insertId ? Number(results.insertId) : undefined,
      };
    }
    return { recordset: [], rowsAffected: [0] };
  }
}

class MySQLPoolWrapper implements IDbPool {
  constructor(private readonly pool: mysql.Pool) {}

  request(): IDbRequest {
    return new MySQLRequest(this.pool);
  }

  async transaction<T>(work: (tx: IDbTransaction) => Promise<T>): Promise<T> {
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const result = await work({ request: () => new MySQLRequest(connection) });
      await connection.commit();
      return result;
    } catch (err) {
      try {
        await connection.rollback();
      } catch (rollbackErr: any) {
        console.error('MySQL rollback failed:', rollbackErr?.message);
      }
      throw err;
    } finally {
      connection.release();
    }
  }
}

export const poolPromise: Promise<IDbPool | null> = (async () => {
  try {
    const mysqlPool = mysql.createPool({
      host: dbHost,
      port: dbPort,
      user: dbUser,
      password: dbPassword,
      database: dbName,
      charset: 'utf8mb4',
      waitForConnections: true,
      connectionLimit: 45,
      queueLimit: 500,
      // Mỗi lần gọi chỉ chạy một câu lệnh: chặn kiểu injection nối thêm "; DROP TABLE ...".
      multipleStatements: false,
      // Object lọt vào tham số sẽ thành chuỗi chứ không thành `cột = giá trị`.
      stringifyObjects: true,
    });

    const connection = await mysqlPool.getConnection();
    connection.release();
    console.log(`Connected to MySQL (${dbHost}:${dbPort}/${dbName}) successfully.`);
    return new MySQLPoolWrapper(mysqlPool);
  } catch (err: any) {
    console.error(`MySQL Connection Failed! (${dbHost}:${dbPort}/${dbName}) Error: `, err.message);
    return null;
  }
})();

export const jwtSecret: string = requiredEnv('JWT_SECRET');

export const apiKeys: Record<string, any> = {
  gemini: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
  testBackdoorKey:
    process.env.TEST_BACKDOOR_KEY || '',
};
