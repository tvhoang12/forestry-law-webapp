import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { MilvusClient, DataType } from '@zilliz/milvus2-sdk-node';
import * as neo4j from 'neo4j-driver';

// Load .env
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(process.cwd(), '.env') });
dotenv.config({ path: path.join(process.cwd(), '../.env') });

const MILVUS_URL = process.env.MILVUS_URL || 'http://localhost:19530';
const NEO4J_URI = process.env.NEO4J_URI || 'bolt://localhost:7687';
const NEO4J_USER = process.env.NEO4J_USER || 'neo4j';
const NEO4J_PASSWORD = process.env.NEO4J_PASSWORD;

if (!NEO4J_PASSWORD) {
  throw new Error('NEO4J_PASSWORD must be configured');
}
const COLLECTION_NAME = process.env.MILVUS_COLLECTION || 'luat_lam_nghiep_2026';
const VECTOR_DIM = 384;

function extractId(prefix: string, text: string): string {
  if (!text) return `${prefix}_unknown`;
  if (prefix === 'C') {
    const match = text.match(/Chương\s+([IVXLCDM]+)/i);
    if (match) return `${prefix}_${match[1]}`;
  } else {
    const match = text.match(/Điều\s+(\d+[a-z]?)/i);
    if (match) return `${prefix}_${match[1]}`;
  }
  return `${prefix}_unknown`;
}

async function run() {
  console.log('==================================================');
  console.log('🌱 BẮT ĐẦU SEEDING DỮ LIỆU HYBRID RAG (Milvus + Neo4j)');
  console.log('==================================================');

  // 1. Load JSON file
  const pathsToTry = [
    path.join(process.cwd(), 'data/luatlamnghiep_2026.json'),
    path.join(process.cwd(), 'src/data/luatlamnghiep_2026.json'),
    path.join(process.cwd(), 'dist/data/luatlamnghiep_2026.json'),
    path.join(__dirname, '../data/luatlamnghiep_2026.json'),
    path.join(__dirname, '../../data/luatlamnghiep_2026.json'),
    path.join(__dirname, '../../../data/luatlamnghiep_2026.json'),
    path.join(process.cwd(), '../ai-engine/scripts/luatlamnghiep_2026.json'),
    path.join(process.cwd(), 'ai-engine/scripts/luatlamnghiep_2026.json'),
    path.join(__dirname, '../../../ai-engine/scripts/luatlamnghiep_2026.json'),
    path.join(__dirname, '../../../ai-engine/data/luatlamnghiep_2026.json'),
    path.join(process.cwd(), '../ai-engine/data/luatlamnghiep_2026.json'),
    path.join(process.cwd(), 'src/luatlamnghiep/luatlamnghiep_2026.json'),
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
    console.error('❌ Không tìm thấy file luatlamnghiep_2026.json!');
    process.exit(1);
  }

  const lawData = JSON.parse(rawData);
  console.log(`📖 Đã đọc ${lawData.length} đoạn luật từ: ${foundPath}`);

  // 2. Connect to Milvus
  const address = MILVUS_URL.replace('http://', '').replace('https://', '');
  console.log(`⏳ Kết nối Milvus tại ${address}...`);
  const milvusClient = new MilvusClient({ address });

  try {
    const hasCollection = await milvusClient.hasCollection({ collection_name: COLLECTION_NAME });
    if (hasCollection && hasCollection.value) {
      console.log(`🗑️ Đang xóa collection cũ "${COLLECTION_NAME}"...`);
      await milvusClient.dropCollection({ collection_name: COLLECTION_NAME });
    }

    console.log(`📦 Đang tạo collection "${COLLECTION_NAME}"...`);
    await milvusClient.createCollection({
      collection_name: COLLECTION_NAME,
      fields: [
        { name: 'id', data_type: DataType.Int64, is_primary_key: true, autoID: true },
        { name: 'chapter', data_type: DataType.VarChar, max_length: 200 },
        { name: 'article', data_type: DataType.VarChar, max_length: 500 },
        { name: 'clause_id', data_type: DataType.VarChar, max_length: 50 },
        { name: 'search_text', data_type: DataType.VarChar, max_length: 10000 },
        { name: 'parent_context', data_type: DataType.VarChar, max_length: 40000 },
        { name: 'vector', data_type: DataType.FloatVector, dim: VECTOR_DIM },
      ],
    });

    console.log('🤖 Đang tải mô hình Xenova Embedding (Xenova/paraphrase-multilingual-MiniLM-L12-v2)...');
    const transformers = await import('@xenova/transformers');
    const pipeline = await transformers.pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2');

    console.log('⚡ Đang tính toán Vector Embeddings và nạp vào Milvus...');
    const BATCH_SIZE = 50;
    const total = lawData.length;

    for (let i = 0; i < total; i += BATCH_SIZE) {
      const batch = lawData.slice(i, i + BATCH_SIZE);
      const fieldsData = [];

      for (const item of batch) {
        const out = await pipeline(item.search_text, { pooling: 'mean', normalize: true });
        const vector = Array.from(out.data) as number[];

        fieldsData.push({
          chapter: item.chapter || '',
          article: item.article || '',
          clause_id: item.clause_id || '',
          search_text: item.search_text || '',
          parent_context: item.parent_context || '',
          vector: vector,
        });
      }

      await milvusClient.insert({
        collection_name: COLLECTION_NAME,
        fields_data: fieldsData,
      });

      process.stdout.write(`   ↳ Đã nạp ${Math.min(i + BATCH_SIZE, total)}/${total} vectors vào Milvus...\r`);
    }

    console.log('\n🔍 Tạo index HNSW (COSINE) cho Milvus collection...');
    await milvusClient.createIndex({
      collection_name: COLLECTION_NAME,
      field_name: 'vector',
      index_name: 'idx_vector_hnsw',
      extra_params: {
        index_type: 'HNSW',
        metric_type: 'COSINE',
        params: JSON.stringify({ M: 8, efConstruction: 64 }),
      },
    });

    console.log('⚡ Đang load collection vào bộ nhớ Milvus...');
    await milvusClient.loadCollectionSync({ collection_name: COLLECTION_NAME });
    console.log('✅ Nạp dữ liệu Milvus Vector DB THÀNH CÔNG!');
  } catch (err: any) {
    console.error('❌ Lỗi nạp Milvus:', err.message);
  }

  // 3. Connect to Neo4j and Seed Graph
  console.log(`\n⏳ Kết nối Neo4j tại ${NEO4J_URI}...`);
  const neoDriver = neo4j.driver(NEO4J_URI, neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD));
  const session = neoDriver.session();

  try {
    console.log('🧹 Xóa dữ liệu cũ trên Neo4j (DETACH DELETE)...');
    await session.run('MATCH (n) DETACH DELETE n');

    console.log('🏛️ Tạo Node Gốc LUẬT...');
    await session.run(`
      MERGE (l:Luat {id: 'L_01'})
      SET l.ten_luat = 'Luật Lâm nghiệp VBHN 2026', l.so_hieu = '68/VBHN-VPQH'
    `);

    console.log('🌲 Đang xây dựng mạng lưới Đồ thị Tri thức (Chương, Điều, Khoản)...');
    for (const chunk of lawData) {
      const chapter = chunk.chapter || '';
      const article = chunk.article || '';
      const clause_id = chunk.clause_id || '';
      const search_text = chunk.search_text || '';
      const parent_context = chunk.parent_context || '';

      const chuong_id = extractId('C', chapter);
      const dieu_id = extractId('D', article);
      const khoan_id = clause_id !== 'Phần dẫn' ? `${dieu_id}_K_${clause_id}` : `${dieu_id}_K_PhanDan`;

      if (chapter) {
        await session.run(
          `
          MATCH (l:Luat {id: 'L_01'})
          MERGE (c:Chuong {id: $chuong_id})
          ON CREATE SET c.ten_chuong = $ten_chuong
          MERGE (c)-[:THUOC_LUAT]->(l)
          `,
          { chuong_id, ten_chuong: chapter }
        );
      }

      await session.run(
        `
        MATCH (c:Chuong {id: $chuong_id})
        MERGE (d:Dieu {id: $dieu_id})
        ON CREATE SET d.ten_dieu = $ten_dieu, d.parent_context = $parent_context
        MERGE (d)-[:THUOC_CHUONG]->(c)
        `,
        {
          chuong_id: chapter ? chuong_id : 'C_unknown',
          dieu_id,
          ten_dieu: article,
          parent_context,
        }
      );

      await session.run(
        `
        MATCH (d:Dieu {id: $dieu_id})
        MERGE (k:Khoan {id: $khoan_id})
        ON CREATE SET k.so_khoan = $so_khoan, k.search_text = $search_text
        MERGE (k)-[:THUOC_DIEU]->(d)
        `,
        {
          dieu_id,
          khoan_id,
          so_khoan: clause_id,
          search_text,
        }
      );
    }

    console.log('✅ Xây dựng Đồ thị Tri thức Neo4j THÀNH CÔNG!');
  } catch (err: any) {
    console.error('❌ Lỗi nạp Neo4j:', err.message);
  } finally {
    await session.close();
    await neoDriver.close();
  }

  console.log('\n==================================================');
  console.log('🎉 HOÀN TẤT SEEDING DỮ LIỆU HYBRID RAG!');
  console.log('==================================================');
  process.exit(0);
}

/**
 * Script này đã bị thay thế, không chạy nữa: nó ghi lược đồ Milvus cũ (một vector cho mỗi đoạn, cắt ở 128 token)
 * vào MILVUS_COLLECTION và tạo nút Dieu với id chỉ gồm số Điều (trùng giữa các văn bản, lỗi B13), nên sẽ phá
 * collection MILVUS_COLLECTION và đồ thị mới. Nạp dữ liệu RAG bằng chu trình của ai-engine:
 *   docker compose --profile ingest run --rm rag-ingest ingest
 * (xem ai-engine/README.md). Hàm run() giữ lại để tham khảo.
 */
console.error(
  '[seed:rag] Script cũ đã bị thay bằng ai-engine/scripts/rag_pipeline.py. ' +
    'Chạy: docker compose --profile ingest run --rm rag-ingest ingest (xem ai-engine/README.md).',
);
process.exit(1);
// eslint-disable-next-line @typescript-eslint/no-unused-vars
void run;
