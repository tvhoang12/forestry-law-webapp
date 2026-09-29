import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import * as mysql from 'mysql2/promise';

// Load .env
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(process.cwd(), '.env') });
dotenv.config({ path: path.join(process.cwd(), '../.env') });

const dbHost = process.env.DB_HOST || 'localhost';
const dbPort = parseInt(process.env.DB_PORT || '3306', 10);
const dbUser = process.env.DB_USER || 'root';
const dbPassword = process.env.DB_PASSWORD;

if (!dbPassword) {
  throw new Error('DB_PASSWORD must be configured');
}
const dbName = process.env.DB_NAME || 'ForestryLawDB';

interface LawChunk {
  chapter: string;
  article: string;
  clause_id: string;
  search_text: string;
  parent_context: string;
}

export async function seedLawDataToMySQL(): Promise<number> {
  console.log('==================================================');
  console.log('🌱 BẮT ĐẦU SEEDING DỮ LIỆU LUẬT LÂM NGHIỆP VÀO MYSQL');
  console.log(`🎯 Kết nối tới: ${dbHost}:${dbPort}/${dbName}`);
  console.log('==================================================');

  // 1. Locate JSON file
  const pathsToTry = [
    path.join(__dirname, '../data/luatlamnghiep_2026.json'),
    path.join(__dirname, '../../data/luatlamnghiep_2026.json'),
    path.join(process.cwd(), 'data/luatlamnghiep_2026.json'),
    path.join(process.cwd(), 'src/data/luatlamnghiep_2026.json'),
    path.join(process.cwd(), '../ai-engine/scripts/luatlamnghiep_2026.json'),
    path.join(__dirname, '../../../ai-engine/scripts/luatlamnghiep_2026.json'),
    path.join(__dirname, '../../../ai-engine/data/luatlamnghiep_2026.json'),
    path.join(process.cwd(), 'ai-engine/scripts/luatlamnghiep_2026.json'),
  ];

  let rawData = '';
  let foundPath = '';
  for (const p of pathsToTry) {
    if (fs.existsSync(p)) {
      rawData = fs.readFileSync(p, 'utf-8');
      foundPath = p;
      break;
    }
  }

  if (!rawData) {
    console.error('❌ Không tìm thấy file luatlamnghiep_2026.json ở các đường dẫn cấu hình!');
    return 0;
  }

  const lawChunks: LawChunk[] = JSON.parse(rawData);
  console.log(`📖 Đã đọc ${lawChunks.length} bản ghi luật từ: ${foundPath}`);

  // 2. Connect to MySQL
  const connection = await mysql.createConnection({
    host: dbHost,
    port: dbPort,
    user: dbUser,
    password: dbPassword,
    database: dbName,
  });

  try {
    // 3. Ensure Table Exists
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`LegalChunks\` (
        \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        \`docId\` VARCHAR(50) NOT NULL DEFAULT 'luatlamnghiep_2026',
        \`chapter\` VARCHAR(255) NOT NULL,
        \`article\` VARCHAR(500) NOT NULL,
        \`clauseId\` VARCHAR(100) NOT NULL,
        \`searchText\` MEDIUMTEXT NOT NULL,
        \`parentContext\` MEDIUMTEXT NOT NULL,
        \`createdAt\` DATETIME NOT NULL DEFAULT NOW(),
        INDEX \`IX_LegalChunks_docId\` (\`docId\`),
        INDEX \`IX_LegalChunks_chapter\` (\`chapter\`),
        INDEX \`IX_LegalChunks_article\` (\`article\`(255)),
        FULLTEXT \`FT_LegalChunks_content\` (\`searchText\`, \`parentContext\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Check existing records count
    const [rows]: any = await connection.query('SELECT COUNT(*) as total FROM `LegalChunks` WHERE docId = "luatlamnghiep_2026"');
    const totalExisting = rows[0]?.total || 0;

    if (totalExisting >= lawChunks.length) {
      console.log(`✅ MySQL đã có đủ ${totalExisting} bản ghi trong bảng LegalChunks. Bỏ qua seed.`);
      return totalExisting;
    }

    console.log(`⚡ Đang nạp ${lawChunks.length} bản ghi vào bảng LegalChunks...`);
    // Clear old data for clean state
    await connection.query('DELETE FROM `LegalChunks` WHERE docId = "luatlamnghiep_2026"');

    // Batch insert in chunks of 100
    const BATCH_SIZE = 100;
    for (let i = 0; i < lawChunks.length; i += BATCH_SIZE) {
      const batch = lawChunks.slice(i, i + BATCH_SIZE);
      const values = batch.map((item) => [
        'luatlamnghiep_2026',
        item.chapter || '',
        item.article || '',
        item.clause_id || '',
        item.search_text || '',
        item.parent_context || '',
      ]);

      await connection.query(
        'INSERT INTO `LegalChunks` (docId, chapter, article, clauseId, searchText, parentContext) VALUES ?',
        [values]
      );
    }

    console.log(`🎉 Seed thành công ${lawChunks.length} bản ghi Luật Lâm nghiệp vào MySQL!`);
    return lawChunks.length;
  } catch (error: any) {
    console.error('❌ Lỗi khi seed dữ liệu luật vào MySQL:', error.message);
    throw error;
  } finally {
    await connection.end();
  }
}

// Auto execute if called directly via CLI
if (require.main === module) {
  seedLawDataToMySQL()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
