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

interface NewsItem {
  title: string;
  content: string;
  mediaUrl?: string;
  mediaType?: string;
}

export async function seedNewsDataToMySQL(): Promise<number> {
  console.log('==================================================');
  console.log('🌱 BẮT ĐẦU SEEDING DỮ LIỆU TIN TỨC (NEWS) VÀO MYSQL');
  console.log(`🎯 Kết nối tới: ${dbHost}:${dbPort}/${dbName}`);
  console.log('==================================================');

  // 1. Locate JSON file
  const pathsToTry = [
    path.join(__dirname, '../data/news-seed.json'),
    path.join(__dirname, '../../data/news-seed.json'),
    path.join(process.cwd(), 'src/data/news-seed.json'),
    path.join(process.cwd(), 'backend/src/data/news-seed.json'),
    path.join(process.cwd(), 'data/news-seed.json'),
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
    console.error('❌ Không tìm thấy file news-seed.json ở các đường dẫn cấu hình!');
    return 0;
  }

  const newsList: NewsItem[] = JSON.parse(rawData);
  console.log(`📖 Đã đọc ${newsList.length} bài viết tin tức từ: ${foundPath}`);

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
      CREATE TABLE IF NOT EXISTS \`News\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`title\` VARCHAR(255) NOT NULL,
        \`content\` LONGTEXT NOT NULL,
        \`mediaUrl\` VARCHAR(1000) NULL,
        \`mediaType\` VARCHAR(50) NULL DEFAULT 'image',
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX \`IX_News_createdAt\` (\`createdAt\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Check existing records count
    const [rows]: any = await connection.query('SELECT COUNT(*) as total FROM `News`');
    const totalExisting = rows[0]?.total || 0;

    console.log(`📊 Số lượng bản ghi hiện có trong bảng News: ${totalExisting}`);

    if (totalExisting >= newsList.length) {
      console.log(`✅ MySQL đã có ${totalExisting} bản ghi trong bảng News. (Bỏ qua nạp lại để tránh trùng lặp)`);
      return totalExisting;
    }

    console.log(`⚡ Đang nạp ${newsList.length} bài viết tin tức vào bảng News...`);

    const values = newsList.map((item) => [
      item.title,
      item.content,
      item.mediaUrl || null,
      item.mediaType || 'image',
    ]);

    await connection.query(
      'INSERT INTO `News` (title, content, mediaUrl, mediaType) VALUES ?',
      [values]
    );

    const [updatedRows]: any = await connection.query('SELECT COUNT(*) as total FROM `News`');
    const newTotal = updatedRows[0]?.total || 0;

    console.log(`🎉 Seed thành công! Tổng số bản ghi trong bảng News hiện tại: ${newTotal}`);
    return newTotal;
  } catch (error: any) {
    console.error('❌ Lỗi khi seed dữ liệu tin tức vào MySQL:', error.message);
    throw error;
  } finally {
    await connection.end();
  }
}

// Auto execute if called directly via CLI
if (require.main === module) {
  seedNewsDataToMySQL()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
