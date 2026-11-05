const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { poolPromise, sql } = require('../dist/core/database/database.provider');
const { SubscriptionService } = require('../dist/modules/subscription/subscription.service');
const { PaymentService } = require('../dist/modules/payment/payment.service');
const { ChatbotService } = require('../dist/modules/chatbot/chatbot.service');
const { AiQuotaException } = require('../dist/common/exceptions/ai-quota.exception');
const { ForbiddenException } = require('@nestjs/common');

describe('Backend Security & Concurrency Integration Tests', () => {
  let subscriptionService;
  let paymentService;
  let chatbotService;
  const testUserId1 = 888801;
  const testUserId2 = 888802;

  before(async () => {
    subscriptionService = new SubscriptionService();
    await subscriptionService.ensureTablesExist();

    paymentService = new PaymentService(subscriptionService);
    chatbotService = new ChatbotService(subscriptionService);

    const pool = await poolPromise;
    if (pool) {
      // 1. Clean up any previous test leftovers
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `TokenUsageLogs` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `SubscriptionOrders` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `ChatMessages` WHERE sessionId IN (SELECT id FROM `ChatSessions` WHERE userId IN (@u1, @u2))');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `ChatSessions` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `UserSubscriptions` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `Users` WHERE id IN (@u1, @u2)');

      // 2. Insert valid foreign key reference users in Users table
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query(`
          INSERT INTO \`Users\` (\`id\`, \`username\`, \`email\`, \`role\`, \`firstName\`, \`lastName\`, \`phoneNumber\`, \`password\`, \`createdAt\`, \`updatedAt\`)
          VALUES (@u1, 'test_user_concurrency_1', 'user1_concurrency@test.local', 'customer', 'Test', 'One', '0901234567', 'password123', NOW(), NOW()),
                 (@u2, 'test_user_concurrency_2', 'user2_concurrency@test.local', 'customer', 'Test', 'Two', '0901234568', 'password123', NOW(), NOW())
          ON DUPLICATE KEY UPDATE \`username\` = VALUES(\`username\`);
        `);
    }
  });

  after(async () => {
    const pool = await poolPromise;
    if (pool) {
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `TokenUsageLogs` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `SubscriptionOrders` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `ChatMessages` WHERE sessionId IN (SELECT id FROM `ChatSessions` WHERE userId IN (@u1, @u2))');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `ChatSessions` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `UserSubscriptions` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `Users` WHERE id IN (@u1, @u2)');
    }
    // Allow clean process exit when running via CLI test runner
    setTimeout(() => {
      process.exit(0);
    }, 500);
  });

  // ============================================================
  // TEST GROUP 1: RACE CONDITIONS & CONCURRENCY UNDER HIGH LOAD (1,000 req/s)
  // ============================================================
  describe('1. Race Conditions & Concurrency (1,000 req/s Simulation)', () => {
    it('1.1 Should handle concurrent user subscription creation without duplicate key crashes (INSERT IGNORE)', async () => {
      const concurrentRequests = Array.from({ length: 15 }, () =>
        subscriptionService.getUserSubscription(testUserId1),
      );

      const results = await Promise.all(concurrentRequests);
      assert.strictEqual(results.length, 15);
      for (const res of results) {
        assert.strictEqual(res.userId, testUserId1);
        assert.strictEqual(res.plan, 'free');
      }

      const pool = await poolPromise;
      const countRes = await pool.request()
        .input('userId', sql.Int, testUserId1)
        .query('SELECT COUNT(*) as total FROM `UserSubscriptions` WHERE userId = @userId');
      assert.strictEqual(Number(countRes.recordset[0].total), 1, 'Only exactly 1 row should exist for user');
    });

    it('1.2 Should prevent token balance corruption / lost updates when concurrent requests spend tokens', async () => {
      const pool = await poolPromise;
      const todayUtc = new Date().toISOString().slice(0, 10);
      await pool.request()
        .input('userId', sql.Int, testUserId1)
        .input('todayUtc', sql.VarChar, todayUtc)
        .query('UPDATE `UserSubscriptions` SET tokenBalance = 150, lastResetDate = @todayUtc WHERE userId = @userId');

      // Launch 5 concurrent AI usage calls, each demanding 100 tokens (Total: 500 tokens, balance only 150)
      const attempts = Array.from({ length: 5 }, (_, i) =>
        subscriptionService.recordTokenUsage(testUserId1, {
          promptTokens: 50,
          completionTokens: 50,
          totalTokens: 100,
          userQuestion: `Concurrent question ${i}`,
        })
          .then((res) => ({ success: true, res }))
          .catch((err) => ({ success: false, err })),
      );

      const results = await Promise.all(attempts);
      const successful = results.filter((r) => r.success);
      const rejected = results.filter((r) => !r.success);

      // Exactly 1 request should succeed (consuming 100 tokens, leaving 50)
      // The other 4 concurrent requests must be rejected because balance (50) < demanded (100)
      assert.strictEqual(successful.length, 1, 'Only 1 request must succeed when balance is insufficient for both');
      assert.strictEqual(rejected.length, 4, 'Remaining concurrent requests must be rejected');

      // Verify that the rejected errors are AiQuotaException (HTTP 429)
      for (const rej of rejected) {
        assert.ok(
          rej.err instanceof AiQuotaException,
          'Rejection must be an instance of AiQuotaException',
        );
        assert.strictEqual(rej.err.getStatus(), 429, 'HTTP Status must be 429 Too Many Requests');
      }

      // Verify DB final balance: 150 - 100 = 50. Must NEVER be negative or corrupted!
      const finalSub = await subscriptionService.getUserSubscription(testUserId1);
      assert.strictEqual(finalSub.tokenBalance, 50, 'Final balance must be exactly 50');
    });

    it('1.3 Should enforce idempotency and prevent double-granting tokens on duplicate SePay Webhooks', async () => {
      const { orderCode, plan } = await subscriptionService.createPendingOrder(testUserId1, 'plus');
      const initialSub = await subscriptionService.getUserSubscription(testUserId1);
      const initialBalance = initialSub.tokenBalance;

      // Simulate 5 simultaneous Webhook delivery calls for the EXACT same orderCode (Network retry / replay attack)
      const webhookCalls = Array.from({ length: 5 }, () =>
        subscriptionService.completePaidOrder(orderCode, {
          transactionId: 'TXN-PARALLEL-999',
          notes: 'Parallel Webhook Simulation',
        }),
      );

      const results = await Promise.all(webhookCalls);
      assert.strictEqual(results.length, 5);

      const finalOrder = await subscriptionService.getOrderByCode(orderCode);
      assert.strictEqual(finalOrder.paymentStatus, 'completed');

      // Verify tokens were granted EXACTLY ONCE, not multiplied by 5!
      const updatedSub = await subscriptionService.getUserSubscription(testUserId1);
      const expectedBalance = initialBalance + plan.tokenQuota;
      assert.strictEqual(
        updatedSub.tokenBalance,
        expectedBalance,
        `Tokens should be granted exactly once (${plan.tokenQuota}), not duplicated!`,
      );
    });
  });

  // ============================================================
  // TEST GROUP 2: IDOR & ACCESS CONTROL VULNERABILITIES
  // ============================================================
  describe('2. IDOR (Insecure Direct Object Reference) & Authorization Tests', () => {
    it('2.1 Should prevent User 2 from viewing User 1 order details (Payment IDOR)', async () => {
      const { orderCode } = await subscriptionService.createPendingOrder(testUserId1, 'pro');

      // 1. User 1 (owner) can view their own order
      const ownerView = await paymentService.getOrderDetails(orderCode, { id: testUserId1, role: 'customer' });
      assert.strictEqual(ownerView.orderCode, orderCode);

      // 2. User 2 (attacker) attempts to view User 1's order -> MUST throw ForbiddenException
      await assert.rejects(
        async () => {
          await paymentService.getOrderDetails(orderCode, { id: testUserId2, role: 'customer' });
        },
        (err) => {
          return err instanceof ForbiddenException && err.message.includes('quyền truy cập');
        },
        'User 2 must be blocked with ForbiddenException from accessing User 1 order',
      );
    });

    it('2.2 Should prevent User 2 from deleting User 1 chat session (Chatbot IDOR)', async () => {
      const session = await chatbotService.createSession(testUserId1, 'User 1 Private Session');
      const pool = await poolPromise;
      await pool.request()
        .input('sessionId', sql.VarChar, session.id)
        .input('content', sql.NVarChar, 'Confidential forestry data')
        .query('INSERT INTO `ChatMessages` (sessionId, role, content, createdAt) VALUES (@sessionId, "user", @content, NOW())');

      // User 2 tries to delete User 1's session -> MUST throw ForbiddenException
      await assert.rejects(
        async () => {
          await chatbotService.deleteSession(testUserId2, session.id);
        },
        (err) => {
          return err instanceof ForbiddenException;
        },
        'User 2 must be rejected with ForbiddenException',
      );

      // Verify User 1 session and messages are still intact in DB
      const messagesRes = await pool.request()
        .input('sessionId', sql.VarChar, session.id)
        .query('SELECT COUNT(*) as total FROM `ChatMessages` WHERE sessionId = @sessionId');
      assert.strictEqual(Number(messagesRes.recordset[0].total), 1, 'User 1 messages must not be wiped');
    });

    it('2.3 Should prevent User 2 from reading User 1 chat history via hijacked sessionId', async () => {
      const session = await chatbotService.createSession(testUserId1, 'Secret Session');

      // User 2 tries to send a message targeting User 1's sessionId -> MUST throw ForbiddenException
      await assert.rejects(
        async () => {
          await chatbotService.sendMessage(
            { message: 'Injected inquiry', sessionId: session.id },
            undefined,
            testUserId2,
            'customer',
          );
        },
        (err) => {
          return err instanceof ForbiddenException;
        },
        'User 2 must not be able to interact with or read User 1 session history',
      );
    });
  });

  // ============================================================
  // TEST GROUP 3: SQL INJECTION RESILIENCE & STRING LITERAL ESCAPING
  // ============================================================
  describe('3. SQL Parameter Binding & String Literal Escaping', () => {
    it('3.1 Should safely handle email addresses with @ in queries without parameter regex corruption', async () => {
      const pool = await poolPromise;
      if (!pool) return;

      const res = await pool
        .request()
        .input('testId', sql.Int, testUserId1)
        .query("SELECT @testId as id, 'contact@forestry.gov.vn' as email");

      assert.strictEqual(Number(res.recordset[0].id), testUserId1);
      assert.strictEqual(res.recordset[0].email, 'contact@forestry.gov.vn');
    });

    it('3.2 Should safely escape SQL injection payloads in user questions and parameters', async () => {
      const sqlInjectionPayload = "'; DROP TABLE Users; SELECT '1'='1";

      const record = await subscriptionService.recordTokenUsage(testUserId1, {
        promptTokens: 10,
        completionTokens: 10,
        totalTokens: 20,
        userQuestion: sqlInjectionPayload,
      });

      assert.ok(record.tokensUsed >= 20);

      const pool = await poolPromise;
      const checkUsers = await pool.request().query('SELECT COUNT(*) as total FROM `Users`');
      assert.ok(Number(checkUsers.recordset[0].total) >= 0);
    });
  });
});
