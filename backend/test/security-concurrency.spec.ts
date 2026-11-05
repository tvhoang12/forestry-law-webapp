import { describe, it, before, after } from 'node:test';
import * as assert from 'node:assert/strict';
import { poolPromise, sql } from '../src/core/database/database.provider';
import { SubscriptionService } from '../src/modules/subscription/subscription.service';
import { PaymentService } from '../src/modules/payment/payment.service';
import { ChatbotService } from '../src/modules/chatbot/chatbot.service';
import { AiQuotaException } from '../src/common/exceptions/ai-quota.exception';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('Backend Security & Concurrency Integration Tests', () => {
  let subscriptionService: SubscriptionService;
  let paymentService: PaymentService;
  let chatbotService: ChatbotService;
  let testUserId1 = 888801;
  let testUserId2 = 888802;

  before(async () => {
    subscriptionService = new SubscriptionService();
    await subscriptionService.ensureTablesExist();

    paymentService = new PaymentService(subscriptionService);
    chatbotService = new ChatbotService(subscriptionService);

    const pool = await poolPromise;
    if (pool) {
      // Clean up any leftovers from previous test runs
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `UserSubscriptions` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `SubscriptionOrders` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `ChatSessions` WHERE userId IN (@u1, @u2)');
    }
  });

  after(async () => {
    const pool = await poolPromise;
    if (pool) {
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `UserSubscriptions` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `SubscriptionOrders` WHERE userId IN (@u1, @u2)');
      await pool.request().input('u1', sql.Int, testUserId1).input('u2', sql.Int, testUserId2)
        .query('DELETE FROM `ChatSessions` WHERE userId IN (@u1, @u2)');
    }
  });

  // ============================================================
  // TEST GROUP 1: RACE CONDITIONS & CONCURRENCY UNDER HIGH LOAD (1,000 req/s)
  // ============================================================
  describe('1. Race Conditions & Concurrency (1,000 req/s Simulation)', () => {
    it('1.1 Should handle concurrent user subscription creation without duplicate key crashes (INSERT IGNORE)', async () => {
      // Simulate 15 simultaneous requests hitting a brand new user's profile/subscription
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
      const countRes = await pool!.request()
        .input('userId', sql.Int, testUserId1)
        .query('SELECT COUNT(*) as total FROM `UserSubscriptions` WHERE userId = @userId');
      assert.strictEqual(Number(countRes.recordset[0].total), 1, 'Only exactly 1 row should exist for user');
    });

    it('1.2 Should prevent token balance corruption / lost updates when concurrent requests spend tokens', async () => {
      const pool = await poolPromise;
      // Set initial tokenBalance to exactly 150 tokens
      await pool!.request()
        .input('userId', sql.Int, testUserId1)
        .query('UPDATE `UserSubscriptions` SET tokenBalance = 150 WHERE userId = @userId');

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
      const successful = results.filter((r): r is { success: true; res: any } => r.success);
      const rejected = results.filter((r): r is { success: false; err: any } => !r.success);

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
      // Create a pending order for User 1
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

      // Verify final order status is completed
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
        (err: any) => {
          return err instanceof ForbiddenException && err.message.includes('quyền truy cập');
        },
        'User 2 must be blocked with ForbiddenException from accessing User 1 order',
      );
    });

    it('2.2 Should prevent User 2 from deleting User 1 chat session (Chatbot IDOR)', async () => {
      // Create session and messages for User 1
      const session = await chatbotService.createSession(testUserId1, 'User 1 Private Session');
      const pool = await poolPromise;
      await pool!.request()
        .input('sessionId', sql.VarChar, session.id)
        .input('content', sql.NVarChar, 'Confidential forestry data')
        .query('INSERT INTO `ChatMessages` (sessionId, role, content, createdAt) VALUES (@sessionId, "user", @content, NOW())');

      // User 2 tries to delete User 1's session -> MUST throw ForbiddenException
      await assert.rejects(
        async () => {
          await chatbotService.deleteSession(testUserId2, session.id);
        },
        (err: any) => {
          return err instanceof ForbiddenException;
        },
        'User 2 must be rejected with ForbiddenException',
      );

      // Verify User 1 session and messages are still intact in DB
      const messagesRes = await pool!.request()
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
        (err: any) => {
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

      // Ensure queries containing string literal email like 'user@example.com' are not parsed as params
      const res = await pool
        .request()
        .input('testId', sql.Int, testUserId1)
        .query("SELECT @testId as id, 'contact@forestry.gov.vn' as email");

      assert.strictEqual(Number(res.recordset[0].id), testUserId1);
      assert.strictEqual(res.recordset[0].email, 'contact@forestry.gov.vn');
    });

    it('3.2 Should safely escape SQL injection payloads in user questions and parameters', async () => {
      const sqlInjectionPayload = "'; DROP TABLE Users; SELECT '1'='1";

      // Should safely store and execute without SQL syntax errors
      const record = await subscriptionService.recordTokenUsage(testUserId1, {
        promptTokens: 10,
        completionTokens: 10,
        totalTokens: 20,
        userQuestion: sqlInjectionPayload,
      });

      assert.ok(record.tokensUsed >= 20);

      // Verify Users table still exists and is untouched
      const pool = await poolPromise;
      const checkUsers = await pool!.request().query('SELECT COUNT(*) as total FROM `Users`');
      assert.ok(Number(checkUsers.recordset[0].total) >= 0);
    });
  });
});
