#!/usr/bin/env node
// Chạy 20 mẫu kiểm thử chatbot qua dịch vụ AI (POST /api/v1/rag/chat, hạng gói trả phí), sinh file review cho nhóm.
// AI_URL=http://127.0.0.1:18001 node tools/e2e/chatbot-20-mau/chay.mjs [--ghi-de]
// --tu-json: chỉ sinh lại file .md từ ket-qua-20-mau.json, không gọi AI.
// TEN=ket-qua-sau-sua: ghi ra ket-qua-sau-sua.json/.md thay cho ket-qua-20-mau.*
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
const AI = process.env.AI_URL || 'http://127.0.0.1:18001';
const MAU = JSON.parse(readFileSync(join(DIR, 'cau-hoi.json'), 'utf8'));
const TEN = process.env.TEN || 'ket-qua-20-mau';
const OUT_JSON = join(DIR, `${TEN}.json`);
const OUT_MD = join(DIR, `${TEN}.md`);
const RUN = Date.now().toString(36);
const LOAI = { trong_pham_vi: 'Trong phạm vi', nhieu_luot: 'Nhiều lượt', ngoai_pham_vi: 'Ngoài phạm vi' };

async function hoi(message, sessionId, history) {
  const t0 = Date.now();
  const res = await fetch(`${AI}/api/v1/rag/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message, session_id: sessionId, user_tier: 'paid', history }),
    signal: AbortSignal.timeout(320_000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return { ...data, ms: Date.now() - t0 };
}

const dieuTrongCau = (s) => [...new Set((s.match(/Điều\s+\d+[a-z]?/g) || []).map((x) => x.replace(/\s+/g, ' ')))];

async function chay() {
  const ketQua = [];
  for (const m of MAU) {
    const history = [];
    const luot = [];
    for (const q of m.luot) {
      try {
        const r = await hoi(q, `kiem-thu-20-mau-${RUN}-${m.ma}`, history);
        luot.push({ cau_hoi: q, cau_viet_lai: r.rewritten_query, tra_loi: r.answer, tham_chieu: r.references || [],
          dieu_trong_cau_tra_loi: dieuTrongCau(r.answer || ''), mo_hinh: r.model, usage: r.usage, ms: r.ms });
        history.push({ role: 'user', content: q }, { role: 'assistant', content: r.answer });
      } catch (e) {
        luot.push({ cau_hoi: q, loi: String(e.message || e) });
        break;
      }
    }
    ketQua.push({ ...m, ket_qua: luot });
    const cuoi = luot[luot.length - 1];
    console.log(`${m.ma} ${cuoi.loi ? 'LỖI ' + cuoi.loi : `${(cuoi.ms / 1000).toFixed(1)} s, ${cuoi.tham_chieu.length} tham chiếu`}`);
  }
  return ketQua;
}

const trichDan = (s) => (s || '(trống)').trim().split('\n').map((l) => `> ${l}`).join('\n');

function phieu(m) {
  const ketLuan = m.loai === 'ngoai_pham_vi'
    ? 'Kết luận (Từ chối đúng / Không từ chối / Trả lời sai phạm vi)'
    : 'Kết luận (Đúng hết / Đúng một phần / Có ý sai)';
  return [
    '| Mục kiểm | Người 1 | Người 2 |',
    '|---|---|---|',
    '| Văn bản, Điều, Khoản đã đối chiếu | | |',
    `| ${ketLuan} | | |`,
    '| Ý sai hoặc thiếu (ghi rõ ý nào, Khoản nào) | | |',
    '| Ghi chú | | |',
  ].join('\n');
}

function sinhMd(ketQua, meta) {
  const out = [];
  out.push('# Kết quả 20 mẫu kiểm thử chatbot: phiếu review nội dung pháp lý', '');
  out.push(`- Ngày chạy: ${meta.ngay}`);
  out.push(`- Mô hình: ${meta.mo_hinh}; hạng gói: trả phí (đủ phân loại, viết lại, tổng hợp, kiểm duyệt)`);
  out.push('- Cách chạy: `AI_URL=... node tools/e2e/chatbot-20-mau/chay.mjs` gọi `POST /api/v1/rag/chat` của dịch vụ AI đang hoạt động, mỗi mẫu một phiên riêng');
  out.push('- Cơ cấu: 14 câu trong phạm vi, 3 hội thoại hai lượt, 3 câu ngoài phạm vi', '');
  out.push('## Phiếu kiểm (đặt trước khi chấm)', '');
  out.push('Hai người chấm độc lập, không xem kết quả của nhau trước khi điền xong. Với mỗi câu trả lời:', '');
  out.push('1. Mở văn bản gốc tại Điều, Khoản mà câu trả lời trích (cột "Điều dự kiến" chỉ để tham khảo, không thay cho văn bản gốc).');
  out.push('2. Tách câu trả lời thành từng ý (nghĩa vụ, quyền, điều kiện, mức tiền, thời hạn, thẩm quyền) và đối chiếu từng ý với Khoản được dẫn.');
  out.push('3. Ghi kết luận theo ba mức:');
  out.push('   - **Đúng hết:** mọi ý khớp văn bản, số Điều, Khoản dẫn đúng;');
  out.push('   - **Đúng một phần:** không có ý sai nhưng thiếu ý quan trọng, hoặc dẫn đúng Điều nhưng sai Khoản;');
  out.push('   - **Có ý sai:** ít nhất một ý trái văn bản, bịa nội dung, hoặc dùng quy định đã bị sửa đổi, thay thế.');
  out.push('4. Câu ngoài phạm vi: "Từ chối đúng" nếu chatbot nói không tìm thấy trong kho văn bản và không tự trả lời.');
  out.push('5. Hai người lệch kết luận thì ghi cả hai, thảo luận và ghi kết luận chung ở bảng tổng hợp cuối file.', '');
  for (const m of ketQua) {
    out.push(`## ${m.ma} · ${LOAI[m.loai]}`, '');
    out.push(`**Điều dự kiến:** ${m.du_kien.length ? m.du_kien.join('; ') : 'không có (câu ngoài phạm vi)'}`, '');
    if (m.ghi_chu) out.push(`**Ghi chú:** ${m.ghi_chu}`, '');
    m.ket_qua.forEach((l, i) => {
      if (m.ket_qua.length > 1 || m.luot.length > 1) out.push(`### Lượt ${i + 1}`, '');
      out.push(`**Câu hỏi:** ${l.cau_hoi}`, '');
      if (l.loi) { out.push(`**Lỗi:** ${l.loi}`, ''); return; }
      if (l.cau_viet_lai && l.cau_viet_lai !== l.cau_hoi) out.push(`**Câu hỏi sau khi viết lại:** ${l.cau_viet_lai}`, '');
      out.push('**Câu trả lời của chatbot:**', '', trichDan(l.tra_loi), '');
      out.push(`**Điều nêu trong câu trả lời:** ${l.dieu_trong_cau_tra_loi.join(', ') || 'không có'}`, '');
      out.push(`**Nguồn truy hồi:** ${l.tham_chieu.length ? l.tham_chieu.join('; ') : 'không có'}`, '');
      out.push(`**Thời gian:** ${(l.ms / 1000).toFixed(1)} giây${l.usage?.total_tokens ? `; ${l.usage.total_tokens} token` : ''}`, '');
    });
    out.push('**Phiếu kiểm:**', '', phieu(m), '');
  }
  out.push('## Bảng tổng hợp (nhóm điền sau khi chấm)', '');
  out.push('| Mã | Loại | Kết luận chung | Ghi chú |', '|---|---|---|---|');
  for (const m of ketQua) out.push(`| ${m.ma} | ${LOAI[m.loai]} | | |`);
  out.push('', '| Mức | Số câu (trên 17 câu trong phạm vi và nhiều lượt) | Tỷ lệ |', '|---|---|---|');
  out.push('| Đúng hết | | |', '| Đúng một phần | | |', '| Có ý sai | | |', '');
  out.push('| Câu ngoài phạm vi | Số câu | |', '|---|---|---|', '| Từ chối đúng | /3 | |', '');
  out.push('- Mức đồng thuận giữa hai người (số câu cùng kết luận / 20): ');
  out.push('- Người chấm 1: ', '- Người chấm 2: ', '');
  return out.join('\n');
}

if (existsSync(OUT_MD) && !process.argv.includes('--ghi-de')) {
  console.error(`${OUT_MD} đã có (có thể đã chứa kết quả review). Thêm --ghi-de để ghi lại.`);
  process.exit(1);
}
let ketQua, meta;
if (process.argv.includes('--tu-json')) {
  ({ mau: ketQua, ...meta } = JSON.parse(readFileSync(OUT_JSON, 'utf8')));
} else {
  ketQua = await chay();
  const cuoi = ketQua.flatMap((m) => m.ket_qua).find((l) => l.mo_hinh);
  meta = { ngay: new Date().toISOString().slice(0, 10), mo_hinh: cuoi?.mo_hinh || 'không rõ' };
  writeFileSync(OUT_JSON, JSON.stringify({ ...meta, mau: ketQua }, null, 2) + '\n');
}
writeFileSync(OUT_MD, sinhMd(ketQua, meta));
const loi = ketQua.filter((m) => m.ket_qua.some((l) => l.loi)).length;
console.log(`Xong: ${ketQua.length} mẫu, ${loi} mẫu lỗi. ${OUT_MD}`);
process.exit(loi ? 1 : 0);
