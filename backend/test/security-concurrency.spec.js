// Kiểm thử tích hợp bảo mật và đồng thời, chạy trên MySQL thật (DB_* trong backend/.env).
//
// `npm test` chạy `npm run build` trước (script pretest), nên file này luôn kiểm tra bản biên dịch
// mới nhất của src/ trong dist/. Không có MySQL thì bộ test dừng ngay với lỗi rõ ràng, không bỏ qua.
// Dữ liệu thử dùng hai người dùng id 888801, 888802; được xóa trước và sau khi chạy.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { poolPromise, sql } = require('../dist/core/database/database.provider');
const { SubscriptionService } = require('../dist/modules/subscription/subscription.service');
const { PaymentService } = require('../dist/modules/payment/payment.service');
const { ChatbotService } = require('../dist/modules/chatbot/chatbot.service');
const { ForbiddenException, ConflictException } = require('@nestjs/common');

const TEST_MODEL = 'integration-test-model';

async function requirePool() {
  const pool = await poolPromise;
  if (!pool) {
    throw new Error('Không kết nối được MySQL (xem DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME trong backend/.env).');
  }
  return pool;
}

describe('Backend Security & Concurrency Integration Tests', () => {
  let subscriptionService;
  let paymentService;
  let chatbotService;
  const testUserId1 = 888801;
  const testUserId2 = 888802;

  async function cleanUp(pool) {
    const run = (query) =>
      pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2).query(query);
    await run('DELETE FROM `TokenUsageLogs` WHERE userId IN (@u1, @u2)');
    await run('DELETE FROM `SubscriptionOrders` WHERE userId IN (@u1, @u2)');
    await run('DELETE FROM `ChatMessages` WHERE sessionId IN (SELECT id FROM `ChatSessions` WHERE userId IN (@u1, @u2))');
    await run('DELETE FROM `ChatSessions` WHERE userId IN (@u1, @u2)');
    await run('DELETE FROM `UserSubscriptions` WHERE userId IN (@u1, @u2)');
    await run('DELETE FROM `Users` WHERE id IN (@u1, @u2)');
  }

  before(async () => {
    const pool = await requirePool();

    subscriptionService = new SubscriptionService();
    await subscriptionService.ensureTablesExist();
    paymentService = new PaymentService(subscriptionService);
    chatbotService = new ChatbotService(subscriptionService);

    await cleanUp(pool);
    await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
      .query(`
        INSERT INTO \`Users\` (\`id\`, \`username\`, \`email\`, \`role\`, \`firstName\`, \`lastName\`, \`phoneNumber\`, \`password\`, \`createdAt\`, \`updatedAt\`)
        VALUES (@u1, 'test_user_concurrency_1', 'user1_concurrency@test.local', 'customer', 'Test', 'One', '0901234567', 'not-a-valid-hash', NOW(), NOW()),
               (@u2, 'test_user_concurrency_2', 'user2_concurrency@test.local', 'customer', 'Test', 'Two', '0901234568', 'not-a-valid-hash', NOW(), NOW())
      `);
  });

  after(async () => {
    const pool = await poolPromise;
    if (pool) await cleanUp(pool);
  });

  // ============================================================
  // TEST GROUP 1: RACE CONDITIONS & CONCURRENCY
  // ============================================================
  describe('1. Race Conditions & Concurrency', () => {
    it('1.1 Should handle concurrent user subscription creation without duplicate key crashes (INSERT IGNORE)', async () => {
      const results = await Promise.all(
        Array.from({ length: 15 }, () => subscriptionService.getUserSubscription(testUserId1)),
      );
      assert.strictEqual(results.length, 15);
      for (const res of results) {
        assert.strictEqual(res.userId, testUserId1);
        assert.strictEqual(res.plan, 'free');
      }

      const pool = await requirePool();
      const countRes = await pool.request()
        .input('userId', sql.Int, testUserId1)
        .query('SELECT COUNT(*) as total FROM `UserSubscriptions` WHERE userId = @userId');
      assert.strictEqual(Number(countRes.recordset[0].total), 1, 'Only exactly 1 row should exist for user');
    });

    it('1.2 Concurrent answers that cost more than the balance drain it to exactly 0 without lost updates (B9)', async () => {
      const pool = await requirePool();
      const todayUtc = new Date().toISOString().slice(0, 10);
      await pool.request()
        .input('userId', sql.Int, testUserId1)
        .input('todayUtc', sql.VarChar, todayUtc)
        .query('UPDATE `UserSubscriptions` SET tokenBalance = 150, dailyTokensUsed = 0, lastResetDate = @todayUtc WHERE userId = @userId');
      await pool.request().input('userId', sql.Int, testUserId1)
        .query('DELETE FROM `TokenUsageLogs` WHERE userId = @userId');

      // 5 câu trả lời đã tạo xong, mỗi câu 100 token, số dư chỉ 150.
      const results = await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          subscriptionService.recordTokenUsage(testUserId1, {
            promptTokens: 50,
            completionTokens: 50,
            totalTokens: 100,
            model: TEST_MODEL,
            userQuestion: `Concurrent question ${i}`,
          }),
        ),
      );

      // Không câu nào bị từ chối sau khi AI đã trả lời: trừ tới hết số dư rồi dừng ở 0.
      assert.strictEqual(results.length, 5);
      const totalCharged = results.reduce((sum, r) => sum + r.tokensCharged, 0);
      assert.strictEqual(totalCharged, 150, 'Tổng token thực trừ phải bằng đúng số dư ban đầu');
      for (const r of results) {
        assert.strictEqual(r.tokensUsed, 100);
        assert.ok(r.tokensAfter >= 0);
      }
      assert.ok(results.some((r) => r.isOutOfTokens), 'Phải báo hết token khi số dư về 0');

      const finalSub = await subscriptionService.getUserSubscription(testUserId1);
      assert.strictEqual(finalSub.tokenBalance, 0, 'Final balance must be exactly 0, never negative');
      assert.strictEqual(finalSub.dailyTokensUsed, 150, 'dailyTokensUsed cộng đúng số token thực trừ');

      // Mỗi lượt trừ bắt đầu từ số dư lượt trước để lại: không có lượt nào đọc số dư cũ.
      const logs = await pool.request().input('userId', sql.Int, testUserId1)
        .query('SELECT tokensBefore, tokensAfter, totalTokens FROM `TokenUsageLogs` WHERE userId = @userId ORDER BY id ASC');
      assert.strictEqual(logs.recordset.length, 5);
      let expectedBefore = 150;
      for (const log of logs.recordset) {
        assert.strictEqual(Number(log.tokensBefore), expectedBefore);
        assert.strictEqual(Number(log.totalTokens), 100);
        expectedBefore = Number(log.tokensAfter);
      }
      assert.strictEqual(expectedBefore, 0);
    });

    it('1.3 Duplicate SePay ORDER_PAID notifications grant tokens exactly once (B10)', async () => {
      const { orderCode, plan } = await subscriptionService.createPendingOrder(testUserId1, 'plus');
      const initialBalance = (await subscriptionService.getUserSubscription(testUserId1)).tokenBalance;
      const paidAmount = Math.round(Number(plan.price)).toFixed(2);

      // 5 lần SePay gửi lại cùng một IPN đồng thời.
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          subscriptionService.completePaidOrder(orderCode, {
            transactionId: 'TXN-PARALLEL-999',
            paidAmount,
            currency: 'VND',
          }),
        ),
      );
      assert.strictEqual(results.length, 5);
      assert.strictEqual(results.filter((r) => r.message === 'Kích hoạt đơn hàng thành công.').length, 1);

      const finalOrder = await subscriptionService.getOrderByCode(orderCode);
      assert.strictEqual(finalOrder.paymentStatus, 'completed');
      assert.match(finalOrder.notes, /Mã GD SePay: TXN-PARALLEL-999/);

      const updatedSub = await subscriptionService.getUserSubscription(testUserId1);
      assert.strictEqual(
        updatedSub.tokenBalance,
        initialBalance + plan.tokenQuota,
        `Tokens should be granted exactly once (${plan.tokenQuota}), not duplicated!`,
      );
    });

    it('1.4 An underpaid SePay notification does not activate the order (B10)', async () => {
      const { orderCode } = await subscriptionService.createPendingOrder(testUserId1, 'pro');
      const balanceBefore = (await subscriptionService.getUserSubscription(testUserId1)).tokenBalance;

      await assert.rejects(
        () => subscriptionService.completePaidOrder(orderCode, {
          transactionId: 'TXN-UNDERPAID-1',
          paidAmount: '1000.00',
          currency: 'VND',
        }),
        (err) => err instanceof ConflictException,
      );

      const order = await subscriptionService.getOrderByCode(orderCode);
      assert.strictEqual(order.paymentStatus, 'pending');
      const balanceAfter = (await subscriptionService.getUserSubscription(testUserId1)).tokenBalance;
      assert.strictEqual(balanceAfter, balanceBefore);
    });
  });

  // ============================================================
  // TEST GROUP 2: IDOR & ACCESS CONTROL VULNERABILITIES
  // ============================================================
  describe('2. IDOR (Insecure Direct Object Reference) & Authorization Tests', () => {
    it('2.1 Should prevent User 2 from viewing User 1 order details (Payment IDOR)', async () => {
      const { orderCode } = await subscriptionService.createPendingOrder(testUserId1, 'pro');

      const ownerView = await paymentService.getOrderDetails(orderCode, { id: testUserId1, role: 'customer' });
      assert.strictEqual(ownerView.orderCode, orderCode);

      await assert.rejects(
        () => paymentService.getOrderDetails(orderCode, { id: testUserId2, role: 'customer' }),
        (err) => err instanceof ForbiddenException && err.message.includes('quyền truy cập'),
        'User 2 must be blocked with ForbiddenException from accessing User 1 order',
      );
    });

    it('2.2 Should prevent User 2 from deleting User 1 chat session (Chatbot IDOR)', async () => {
      const session = await chatbotService.createSession(testUserId1, 'User 1 Private Session');
      const pool = await requirePool();
      await pool.request()
        .input('sessionId', sql.VarChar, session.id)
        .input('role', sql.VarChar, 'user')
        .input('content', sql.NVarChar, 'Confidential forestry data')
        .query('INSERT INTO `ChatMessages` (sessionId, role, content, createdAt) VALUES (@sessionId, @role, @content, NOW())');

      await assert.rejects(
        () => chatbotService.deleteSession(testUserId2, session.id),
        (err) => err instanceof ForbiddenException,
        'User 2 must be rejected with ForbiddenException',
      );

      const messagesRes = await pool.request()
        .input('sessionId', sql.VarChar, session.id)
        .query('SELECT COUNT(*) as total FROM `ChatMessages` WHERE sessionId = @sessionId');
      assert.strictEqual(Number(messagesRes.recordset[0].total), 1, 'User 1 messages must not be wiped');
    });

    it('2.3 Should prevent User 2 from reading User 1 chat history via hijacked sessionId', async () => {
      const session = await chatbotService.createSession(testUserId1, 'Secret Session');
      await assert.rejects(
        () => chatbotService.sendMessage({ message: 'Injected inquiry', sessionId: session.id }, undefined, testUserId2, 'customer'),
        (err) => err instanceof ForbiddenException,
        'User 2 must not be able to interact with or read User 1 session history',
      );
    });
  });

  // ============================================================
  // TEST GROUP 3: SQL INJECTION RESILIENCE & STRING LITERAL ESCAPING
  // ============================================================
  describe('3. SQL Parameter Binding & String Literal Escaping', () => {
    it('3.1 Should safely handle email addresses with @ in queries without parameter regex corruption', async () => {
      const pool = await requirePool();
      const res = await pool
        .request()
        .input('testId', sql.Int, testUserId1)
        .query("SELECT @testId as id, 'contact@forestry.gov.vn' as email");

      assert.strictEqual(Number(res.recordset[0].id), testUserId1);
      assert.strictEqual(res.recordset[0].email, 'contact@forestry.gov.vn');
    });

    it('3.2 Stores SQL injection payloads verbatim as data in TokenUsageLogs', async () => {
      const sqlInjectionPayload = "'; DROP TABLE Users; SELECT '1'='1";

      const record = await subscriptionService.recordTokenUsage(testUserId1, {
        promptTokens: 10,
        completionTokens: 10,
        totalTokens: 20,
        model: TEST_MODEL,
        userQuestion: sqlInjectionPayload,
      });
      assert.strictEqual(record.tokensUsed, 20);

      const pool = await requirePool();
      // Chuỗi được lưu nguyên văn, như dữ liệu.
      const logRes = await pool.request()
        .input('userId', sql.Int, testUserId1)
        .query('SELECT userQuestion FROM `TokenUsageLogs` WHERE userId = @userId ORDER BY id DESC LIMIT 1');
      assert.strictEqual(logRes.recordset[0].userQuestion, sqlInjectionPayload);

      // Bảng Users vẫn còn và vẫn có người dùng thử.
      const userRes = await pool.request()
        .input('userId', sql.Int, testUserId1)
        .query('SELECT COUNT(*) as total FROM `Users` WHERE id = @userId');
      assert.strictEqual(Number(userRes.recordset[0].total), 1);
    });
  });
});
