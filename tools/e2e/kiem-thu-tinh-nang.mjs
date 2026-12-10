#!/usr/bin/env node
// Kiểm thử tự động 22 tính năng qua HTTP API. Chỉ chạy trên môi trường thử, không chạy trên production:
// kịch bản tạo tài khoản, đơn hàng và giả lập webhook SePay.
// BASE_URL=http://127.0.0.1:3101 MAIL_SINK_URL=http://127.0.0.1:8025 AI_URL=http://127.0.0.1:18001 \
// ADMIN_USER=admin ADMIN_PASS=... SEPAY_WEBHOOK_SECRET=... node tools/e2e/kiem-thu-tinh-nang.mjs [--json out.json]
import { writeFileSync } from 'node:fs';

const env = (k, d) => process.env[k] || d;
const BASE = env('BASE_URL', 'http://127.0.0.1:3001');
const API = `${BASE}/api`;
const SINK = env('MAIL_SINK_URL', 'http://127.0.0.1:8025');
const AI = env('AI_URL', '');
const ADMIN = { username: env('ADMIN_USER', 'admin'), password: env('ADMIN_PASS', '') };
const SECRET = env('SEPAY_WEBHOOK_SECRET', '');
const RUN = Date.now().toString(36);
const ctx = {};

async function call(method, path, { body, token, headers = {}, url } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['content-type'] = 'application/json';
  if (token) h.authorization = `Bearer ${token}`;
  const res = await fetch(url || API + path, {
    method, headers: h, redirect: 'manual',
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(320_000),
  });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }
function expect(r, status, msg) {
  const want = [].concat(status);
  ok(want.includes(r.status), `${msg}: mong đợi ${want.join('/')} nhưng nhận ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
  return r.data;
}
async function otp(email) {
  for (let i = 0; i < 20; i++) {
    const r = await call('GET', '', { url: `${SINK}/otp?to=${encodeURIComponent(email)}` });
    if (r.status === 200 && r.data.otp) return r.data.otp;
    await new Promise((s) => setTimeout(s, 250));
  }
  throw new Error(`không nhận được thư OTP gửi tới ${email}`);
}
const clearMail = (email) => call('DELETE', '', { url: `${SINK}/messages?to=${encodeURIComponent(email)}` });
const login = async (username, password) =>
  expect(await call('POST', '/user/login', { body: { username, password } }), [200, 201], 'đăng nhập').token;

const user = { username: `kt_${RUN}`, email: `kt_${RUN}@example.test`, password: `KiemThu#${RUN}1A`, phone: `09${String(Date.now()).slice(-8)}` };

const cases = [
  ['TC_001', 'Đăng ký tài khoản bằng mã OTP qua email', async () => {
    await clearMail(user.email);
    const body = { username: user.username, firstName: 'Kiểm', lastName: 'Thử', phoneNumber: user.phone,
      email: user.email, password: user.password, reCheckPassword: user.password };
    expect(await call('POST', '/user/register/send-code', { body }), [200, 201], 'gửi mã đăng ký');
    const code = await otp(user.email);
    const r = expect(await call('POST', '/user/register/verify', { body: { email: user.email, code } }), [200, 201], 'xác minh mã');
    ok(r.user?.id && !('password' in r.user), 'phản hồi phải có user.id và không chứa mật khẩu');
    ctx.userId = r.user.id;
    expect(await call('POST', '/user/register/send-code', { body }), 400, 'đăng ký trùng email');
  }],
  ['TC_002', 'Đăng nhập bằng tên đăng nhập hoặc email và mật khẩu', async () => {
    expect(await call('POST', '/user/login', { body: { username: user.email, password: 'Sai#mat-khau1' } }), 400, 'sai mật khẩu');
    ctx.token = await login(user.username, user.password);
    ok(ctx.token.split('.').length === 3, 'token phải là JWT');
    ctx.admin = await login(ADMIN.username, ADMIN.password);
  }],
  ['TC_003', 'Đăng nhập bằng Google, GitHub (OAuth 2.0)', async () => {
    const p = expect(await call('GET', '/auth/providers'), 200, 'danh sách nhà cung cấp');
    ok(p.google && p.github, 'phải bật cả Google và GitHub');
    for (const [prov, host] of [['google', 'accounts.google.com'], ['github', 'github.com']]) {
      const r = await call('GET', `/auth/${prov}`);
      const loc = r.headers.get('location') || '';
      ok(r.status === 302 && loc.includes(host) && /client_id=/.test(loc) && /state=/.test(loc), `${prov}: phải chuyển hướng tới ${host} kèm client_id, state`);
    }
  }],
  ['TC_004', 'Quên mật khẩu và đặt lại mật khẩu bằng mã OTP', async () => {
    await clearMail(user.email);
    expect(await call('POST', '/user/forgot-password', { body: { email: user.email } }), [200, 201], 'gửi mã quên mật khẩu');
    const code = await otp(user.email);
    expect(await call('POST', '/user/forgot-password/verify', { body: { email: user.email, code } }), [200, 201], 'xác minh mã');
    const np = `DatLai#${RUN}2B`;
    expect(await call('POST', '/user/reset-password', { body: { email: user.email, code, password: np, reCheckPassword: np } }), [200, 201], 'đặt lại mật khẩu');
    expect(await call('POST', '/user/login', { body: { username: user.email, password: user.password } }), 400, 'mật khẩu cũ');
    user.password = np;
    ctx.token = await login(user.email, np);
  }],
  ['TC_005', 'Đăng xuất và thu hồi phiên đăng nhập', async () => {
    const t = await login(user.username, user.password);
    expect(await call('GET', '/user-info/profile', { token: t }), 200, 'hồ sơ trước khi đăng xuất');
    expect(await call('POST', '/user/logout', { token: t }), [200, 201], 'đăng xuất');
    expect(await call('GET', '/user-info/profile', { token: t }), 401, 'JWT đã thu hồi');
    expect(await call('GET', '/user-info/profile', { token: ctx.token }), 200, 'phiên khác vẫn dùng được');
  }],
  ['TC_006', 'Xem và cập nhật hồ sơ cá nhân', async () => {
    const body = { firstName: 'Minh', lastName: 'Kiểm Thử', gender: 'Nam', address: 'Hà Nội', organization: 'Nhóm kiểm thử' };
    expect(await call('PUT', '/user-info/profile', { token: ctx.token, body }), 200, 'cập nhật hồ sơ');
    const p = expect(await call('GET', '/user-info/profile', { token: ctx.token }), 200, 'đọc hồ sơ');
    const u = p.user || p.data || p;
    ok(u.firstName === 'Minh' && u.address === 'Hà Nội', 'hồ sơ phải phản ánh giá trị vừa cập nhật');
    expect(await call('PUT', '/user-info/profile', { token: ctx.token, body: { phoneNumber: '12345' } }), 400, 'số điện thoại sai định dạng');
  }],
  ['TC_007', 'Đổi email có xác minh mã OTP gửi về email hiện tại', async () => {
    const ne = `kt_${RUN}_moi@example.test`;
    await clearMail(user.email);
    expect(await call('POST', '/user-info/change-email/request', { token: ctx.token, body: { newEmail: ne } }), [200, 201], 'yêu cầu đổi email');
    const code = await otp(user.email);
    expect(await call('POST', '/user-info/change-email/verify', { token: ctx.token, body: { code: String((Number(code) + 1) % 1e6).padStart(6, '0'), newEmail: ne } }), 400, 'sai mã xác minh');
    expect(await call('POST', '/user-info/change-email/verify', { token: ctx.token, body: { code, newEmail: ne } }), [200, 201], 'xác minh đổi email');
    const p = expect(await call('GET', '/user-info/profile', { token: ctx.token }), 200, 'đọc hồ sơ');
    ok((p.user || p.data || p).email === ne, 'email trong hồ sơ phải là email mới');
    user.email = ne;
  }],
  ['TC_008', 'Đổi mật khẩu khi đã đăng nhập', async () => {
    const np = `DoiMoi#${RUN}3C`;
    expect(await call('POST', '/user-info/change-password', { token: ctx.token, body: { currentPassword: 'Sai#mat-khau1', newPassword: np, confirmPassword: np } }), [400, 401], 'sai mật khẩu hiện tại');
    expect(await call('POST', '/user-info/change-password', { token: ctx.token, body: { currentPassword: user.password, newPassword: np, confirmPassword: np } }), [200, 201], 'đổi mật khẩu');
    user.password = np;
    ctx.token = await login(user.username, np);
  }],
  ['TC_009', 'Quản trị văn bản pháp luật (thêm, sửa)', async () => {
    expect(await call('POST', '/documents', { token: ctx.token, body: { title: 'x', description: 'y' } }), 403, 'người dùng thường thêm văn bản');
    const r = expect(await call('POST', '/documents', { token: ctx.admin, body: { title: `Văn bản kiểm thử ${RUN}`, description: 'Văn bản dùng cho kiểm thử tự động', fileUrl: 'https://example.test/kiem-thu.pdf', fileType: 'pdf' } }), [200, 201], 'thêm văn bản');
    ctx.docId = (r.data || r.document || r).id;
    ok(ctx.docId, 'phải trả về id văn bản');
    expect(await call('PUT', `/documents/${ctx.docId}`, { token: ctx.admin, body: { description: 'Mô tả đã sửa' } }), 200, 'sửa văn bản');
  }],
  ['TC_010', 'Tra cứu văn bản pháp luật', async () => {
    const l = expect(await call('GET', '/documents'), 200, 'danh sách văn bản');
    ok(l.data.some((d) => d.id === ctx.docId), 'danh sách phải có văn bản vừa thêm');
    const d = expect(await call('GET', `/documents/${ctx.docId}`), 200, 'chi tiết văn bản');
    ok((d.data || d).description === 'Mô tả đã sửa', 'chi tiết phải là bản đã sửa');
    expect(await call('GET', '/documents/999999999'), 404, 'văn bản không tồn tại');
  }],
  ['TC_011', 'Quản trị tin tức (đăng, sửa, xóa)', async () => {
    const r = expect(await call('POST', '/news', { token: ctx.admin, body: { title: `Tin kiểm thử ${RUN}`, content: '<p>Nội dung tin kiểm thử</p>', categoryName: 'Kiểm thử' } }), [200, 201], 'đăng tin');
    ctx.newsId = (r.data || r.news || r).id;
    ok(ctx.newsId, 'phải trả về id tin');
    expect(await call('PUT', `/news/${ctx.newsId}`, { token: ctx.admin, body: { title: `Tin kiểm thử đã sửa ${RUN}` } }), 200, 'sửa tin');
    const tmp = expect(await call('POST', '/news', { token: ctx.admin, body: { title: `Tin tạm ${RUN}`, content: '<p>tạm</p>' } }), [200, 201], 'đăng tin tạm');
    const tmpId = (tmp.data || tmp.news || tmp).id;
    expect(await call('DELETE', `/news/${tmpId}`, { token: ctx.admin }), 200, 'xóa tin');
    expect(await call('GET', `/news/${tmpId}`), 404, 'tin đã xóa');
  }],
  ['TC_012', 'Xem danh sách và chi tiết tin tức', async () => {
    const l = expect(await call('GET', '/news?limit=10&page=1'), 200, 'danh sách tin');
    ok(l.data.some((n) => n.id === ctx.newsId), 'danh sách phải có tin vừa đăng');
    const n = expect(await call('GET', `/news/${ctx.newsId}`), 200, 'chi tiết tin');
    ok((n.data || n).title === `Tin kiểm thử đã sửa ${RUN}`, 'chi tiết phải là bản đã sửa');
  }],
  ['TC_013', 'Lưu tin tức, văn bản và lịch sử xem', async () => {
    const t = ctx.token;
    expect(await call('POST', `/user-info/saved-news/${ctx.newsId}`, { token: t }), [200, 201], 'lưu tin');
    expect(await call('POST', `/user-info/saved-documents/${ctx.docId}`, { token: t }), [200, 201], 'lưu văn bản');
    expect(await call('POST', `/user-info/news-history/${ctx.newsId}`, { token: t }), [200, 201], 'ghi lịch sử xem tin');
    expect(await call('POST', `/user-info/document-history/${ctx.docId}`, { token: t }), [200, 201], 'ghi lịch sử xem văn bản');
    for (const p of ['saved-news', 'saved-documents', 'news-history', 'document-history']) {
      const r = expect(await call('GET', `/user-info/${p}`, { token: t }), 200, `đọc ${p}`);
      ok(JSON.stringify(r).includes(`"id":${p.includes('news') ? ctx.newsId : ctx.docId}`), `${p} phải chứa mục vừa thêm`);
    }
    expect(await call('DELETE', `/user-info/saved-news/${ctx.newsId}`, { token: t }), 200, 'bỏ lưu tin');
    expect(await call('DELETE', '/user-info/news-history', { token: t }), 200, 'xóa lịch sử xem tin');
  }],
  ['TC_014', 'Hỏi đáp pháp luật với chatbot', async () => {
    const before = expect(await call('GET', '/subscription/my-plan', { token: ctx.token }), 200, 'đọc số dư').tokenBalance;
    const r = expect(await call('POST', '/chatbot/message', { token: ctx.token, body: { message: 'Chủ rừng có những nghĩa vụ chung nào theo Luật Lâm nghiệp?' } }), [200, 201], 'gửi câu hỏi');
    const answer = r.response || r.answer || r.message?.content || r.data?.response || '';
    ok(answer.length > 50, 'câu trả lời không được rỗng');
    ok(/Điều\s+\d+/.test(answer), 'câu trả lời phải trích dẫn Điều');
    ctx.sessionId = r.sessionId || r.session?.id || r.data?.sessionId;
    const after = expect(await call('GET', '/subscription/my-plan', { token: ctx.token }), 200, 'đọc số dư').tokenBalance;
    ok(after < before, `số dư token phải giảm (${before} → ${after})`);
    expect(await call('POST', '/chatbot/message', { body: { message: 'xin chào' } }), 401, 'hỏi khi chưa đăng nhập');
  }],
  ['TC_015', 'Quản lý phiên hội thoại (tạo, xem, đổi tên, xóa)', async () => {
    const t = ctx.token;
    const c = expect(await call('POST', '/chatbot/sessions', { token: t, body: { title: 'Phiên kiểm thử' } }), [200, 201], 'tạo phiên');
    const id = c.id || c.session?.id || c.data?.id;
    ok(id, 'phải trả về id phiên');
    const l = expect(await call('GET', '/chatbot/sessions', { token: t }), 200, 'danh sách phiên');
    ok(JSON.stringify(l).includes(id) && (!ctx.sessionId || JSON.stringify(l).includes(ctx.sessionId)), 'danh sách phải có các phiên của người dùng');
    if (ctx.sessionId) {
      const s = expect(await call('GET', `/chatbot/sessions/${ctx.sessionId}`, { token: t }), 200, 'mở phiên');
      ok((s.messages || s.session?.messages || s.data?.messages || []).length >= 2, 'phiên phải có câu hỏi và câu trả lời');
    }
    expect(await call('PATCH', `/chatbot/sessions/${id}`, { token: t, body: { title: 'Phiên đã đổi tên' } }), 200, 'đổi tên phiên');
    const other = expect(await call('POST', '/chatbot/sessions', { token: ctx.admin, body: { title: 'Phiên của tài khoản khác' } }), [200, 201], 'tạo phiên khác');
    expect(await call('GET', `/chatbot/sessions/${other.id || other.session?.id || other.data?.id}`, { token: t }), 403, 'mở phiên của người khác');
    expect(await call('DELETE', `/chatbot/sessions/${id}`, { token: t }), 200, 'xóa phiên');
    expect(await call('GET', `/chatbot/sessions/${id}`, { token: t }), 404, 'phiên đã xóa');
  }],
  ['TC_016', 'Xem gói dịch vụ và hạn mức token', async () => {
    const p = expect(await call('GET', '/subscription/plans'), 200, 'danh sách gói');
    ok(['free', 'plus', 'pro', 'max'].every((c) => p.plans.some((x) => x.code === c)), 'phải có đủ bốn gói');
    const m = expect(await call('GET', '/subscription/my-plan', { token: ctx.token }), 200, 'gói hiện tại');
    ok(m.subscription?.plan === 'free' && Number(m.tokenBalance) > 0, 'tài khoản mới phải ở gói free và có token');
    expect(await call('GET', '/subscription/my-plan'), 401, 'xem gói khi chưa đăng nhập');
  }],
  ['TC_017', 'Mua gói trả phí qua SePay (mã VietQR và webhook)', async () => {
    const c = expect(await call('POST', '/payment/checkout', { token: ctx.token, body: { planCode: 'pro' } }), [200, 201], 'tạo đơn');
    ok(c.orderCode && /qr\.sepay\.vn/.test(c.qrCodeUrl || ''), 'phải trả về mã đơn và ảnh VietQR');
    ctx.order = c.orderCode;
    const hook = (amount, key, id) => call('POST', '', { url: `${BASE}/hooks/sepay-payment`, headers: { 'X-Secret-Key': key },
      body: { id, gateway: 'TestBank', transactionDate: '2026-12-11 08:00:00', accountNumber: '0000000000', code: c.orderCode,
        content: c.orderCode, transferType: 'in', transferAmount: amount, referenceCode: `REF${id}` } });
    expect(await hook(c.amount, 'sai-khoa', 9001), 401, 'webhook sai khóa bí mật');
    expect(await hook(c.amount - 1000, SECRET, 9002), 409, 'webhook thiếu tiền');
    expect(await hook(c.amount, SECRET, 9003), 200, 'webhook đúng số tiền');
    const o = expect(await call('GET', `/payment/order/${c.orderCode}`, { token: ctx.token }), 200, 'xem đơn');
    ok(o.paymentStatus === 'completed', 'đơn phải chuyển sang completed');
    const m1 = expect(await call('GET', '/subscription/my-plan', { token: ctx.token }), 200, 'gói sau thanh toán');
    ok(m1.subscription?.plan === 'pro', 'gói phải là pro');
    expect(await hook(c.amount, SECRET, 9003), 200, 'webhook gửi lại');
    const m2 = expect(await call('GET', '/subscription/my-plan', { token: ctx.token }), 200, 'gói sau webhook trùng');
    ok(m2.tokenBalance === m1.tokenBalance, 'webhook trùng không được cộng token lần hai');
  }],
  ['TC_018', 'Đề xuất tin tức, văn bản (gói Pro, Max)', async () => {
    const r1 = expect(await call('POST', '/news/propose', { token: ctx.token, body: { title: `Đề xuất tin ${RUN}`, content: 'Nội dung đề xuất' } }), [200, 201], 'đề xuất tin');
    const r2 = expect(await call('POST', '/documents/propose', { token: ctx.token, body: { title: `Đề xuất văn bản ${RUN}`, description: 'Mô tả đề xuất' } }), [200, 201], 'đề xuất văn bản');
    ctx.newsProp = (r1.data || r1.news || r1).id; ctx.docProp = (r2.data || r2.document || r2).id;
    const m = expect(await call('GET', '/news/my-proposals', { token: ctx.token }), 200, 'đề xuất của tôi');
    ok(JSON.stringify(m).includes(`Đề xuất tin ${RUN}`), 'danh sách đề xuất phải có tin vừa gửi');
    expect(await call('GET', `/news/${ctx.newsProp}`), 404, 'tin chờ duyệt chưa công khai');
  }],
  ['TC_019', 'Duyệt hoặc từ chối đề xuất', async () => {
    const l = expect(await call('GET', '/news/admin/proposals?status=pending', { token: ctx.admin }), 200, 'danh sách chờ duyệt');
    ok(JSON.stringify(l).includes(`Đề xuất tin ${RUN}`), 'danh sách chờ duyệt phải có đề xuất');
    expect(await call('PATCH', `/news/admin/proposals/${ctx.newsProp}/review`, { token: ctx.token, body: { action: 'approve' } }), 403, 'người dùng thường duyệt');
    expect(await call('PATCH', `/news/admin/proposals/${ctx.newsProp}/review`, { token: ctx.admin, body: { action: 'approve', reviewNote: 'Đạt' } }), 200, 'duyệt tin');
    expect(await call('PATCH', `/documents/admin/proposals/${ctx.docProp}/review`, { token: ctx.admin, body: { action: 'reject', reviewNote: 'Trùng nội dung' } }), 200, 'từ chối văn bản');
    expect(await call('GET', `/news/${ctx.newsProp}`), 200, 'tin đã duyệt hiển thị công khai');
    expect(await call('GET', `/documents/${ctx.docProp}`), 404, 'văn bản bị từ chối không công khai');
  }],
  ['TC_020', 'Quản trị tài khoản người dùng', async () => {
    expect(await call('GET', '/user', { token: ctx.token }), 403, 'người dùng thường xem danh sách tài khoản');
    const l = expect(await call('GET', '/user', { token: ctx.admin }), 200, 'danh sách tài khoản');
    ok(JSON.stringify(l).includes(user.username), 'danh sách phải có tài khoản kiểm thử');
    const u = { username: `kt2_${RUN}`, email: `kt2_${RUN}@example.test`, password: `TaoMoi#${RUN}4D`, role: 'customer', firstName: 'Tạo', lastName: 'Bởi quản trị' };
    const c = expect(await call('POST', '/user', { token: ctx.admin, body: u }), [200, 201], 'tạo tài khoản');
    const id = (c.user || c.data || c).id;
    expect(await call('PUT', `/user/${id}`, { token: ctx.admin, body: { firstName: 'Đã sửa' } }), 200, 'sửa tài khoản');
    expect(await call('DELETE', `/user/${id}`, { token: ctx.admin }), 200, 'xóa tài khoản');
    expect(await call('GET', `/user/${id}`, { token: ctx.admin }), 404, 'tài khoản đã xóa');
  }],
  ['TC_021', 'Quản trị và xem lịch sử đơn hàng', async () => {
    expect(await call('GET', '/subscription/admin/orders', { token: ctx.token }), 403, 'người dùng thường xem mọi đơn');
    const a = expect(await call('GET', '/subscription/admin/orders', { token: ctx.admin }), 200, 'quản trị xem đơn');
    ok(JSON.stringify(a).includes(ctx.order), 'danh sách đơn phải có đơn vừa thanh toán');
    const mine = expect(await call('GET', '/subscription/orders', { token: ctx.token }), 200, 'đơn của tôi');
    ok(JSON.stringify(mine).includes(ctx.order), 'lịch sử đơn của người dùng phải có đơn vừa thanh toán');
  }],
  ['TC_022', 'Kho dữ liệu pháp luật đã dựng và nạp đủ', async () => {
    const h = expect(await call('GET', '/chatbot/health'), 200, 'trạng thái chatbot');
    ok(h.aiServiceConnected, 'backend phải kết nối được dịch vụ AI');
    if (AI) {
      const d = expect(await call('GET', '', { url: `${AI}/health` }), 200, 'trạng thái dịch vụ AI').dependencies;
      ok(d.milvus_collection_loaded && d.neo4j && d.corpus_index && d.corpus_chunks >= 4787, 'Milvus, Neo4j và chỉ mục BM25 phải sẵn sàng với đủ 4.787 Khoản');
    }
  }],
];

const results = [];
for (const [id, name, fn] of cases) {
  const t0 = Date.now();
  try { await fn(); results.push({ id, name, status: 'Đạt', ms: Date.now() - t0 }); }
  catch (e) { results.push({ id, name, status: 'Không đạt', ms: Date.now() - t0, error: e.message }); }
  const r = results.at(-1);
  console.log(`${r.status === 'Đạt' ? 'PASS' : 'FAIL'} ${id} ${name} (${r.ms} ms)${r.error ? `\n     ${r.error}` : ''}`);
}
const passed = results.filter((r) => r.status === 'Đạt').length;
console.log(`\nTổng: ${passed}/${results.length} ca đạt`);
const out = process.argv.indexOf('--json');
if (out > 0) writeFileSync(process.argv[out + 1], JSON.stringify({ run: RUN, at: new Date().toISOString(), results }, null, 2));
process.exit(passed === results.length ? 0 : 1);
