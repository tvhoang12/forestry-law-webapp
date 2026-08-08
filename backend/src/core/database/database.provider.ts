import * as sql from 'mssql';
import * as fs from 'fs';
import * as path from 'path';

export const loadCredentials = () => {
  try {
    let filePath = path.join(__dirname, '../../../credential.json'); // backend/src/core/database/ → backend/
    if (!fs.existsSync(filePath)) {
      filePath = path.join(process.cwd(), 'credential.json'); // cwd = backend/
    }
    if (!fs.existsSync(filePath)) {
      filePath = path.join(process.cwd(), '../credential.json'); // fallback to workspace root
    }
    const fileContent = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(fileContent);
  } catch (error: any) {
    console.error('Error loading credential.json:', error.message);
    return null;
  }
};

const credentials = loadCredentials();

export const sqlConfig: sql.config = credentials?.database || {
  server: 'localhost',
  user: 'sa',
  password: '',
  database: 'master',
  options: {
    encrypt: true,
    trustServerCertificate: true,
  },
};

export const poolPromise: Promise<sql.ConnectionPool | null> = new sql.ConnectionPool(sqlConfig)
  .connect()
  .then((pool) => {
    console.log('Connected to SQL Server successfully.');
    return pool;
  })
  .catch((err) => {
    console.error('SQL Server Connection Failed! Error: ', err.message);
    return null;
  });

export const jwtSecret: string = credentials?.jwt?.secret || 'default_secret';
export const apiKeys: Record<string, any> = credentials?.apiKeys || {};
export { sql };
