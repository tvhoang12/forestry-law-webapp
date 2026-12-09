/**
 * Xác thực và bóc tách thông báo thanh toán SePay. Chạy không cần CSDL: SubscriptionService được
 * thay bằng bản giả, chỉ ghi lại lời gọi, nên các kiểm thử này chỉ soi đúng phần logic của
 * PaymentService (chữ ký HMAC, X-Secret-Key, tách mã đơn từ nội dung chuyển khoản).
 */
const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { PaymentService } = require('../dist/modules/payment/payment.service');

const SECRET = 'webhook-secret-dung-cho-kiem-thu';
const ORDER_CODE = 'HGHGI12345620261209';

function makeService({ order = { orderCode: ORDER_CODE, amount: 49000 } } = {}) {
  const calls = { completed: [], voided: [] };
  const subscription = {
    async getOrderByCode(orderCode) {
      return order && order.orderCode === orderCode ? order : null;
    },
    async completePaidOrder(orderCode, payment) {
      calls.completed.push({ orderCode, payment });
      return { success: true, message: `Đã kích hoạt ${orderCode}` };
    },
    async recordVoidedTransaction(orderCode, transactionId) {
      calls.voided.push({ orderCode, transactionId });
      return { success: true, message: 'voided', paymentStatus: 'voided' };
    },
  };
  return { service: new PaymentService(subscription), calls };
}

/** Body thô + header đúng chuẩn HMAC-SHA256 của SePay */
function signed(payload, { secret = SECRET, timestamp = Math.floor(Date.now() / 1000) } = {}) {
  const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody.toString('utf8')}`, 'utf8')
    .digest('hex');
  return { rawBody, headers: { signature: `sha256=${signature}`, timestamp: String(timestamp) } };
}

const bankTransfer = (overrides = {}) => ({
  id: 9123456,
  gateway: 'ACB',
  transferType: 'in',
  transferAmount: 49000,
  code: ORDER_CODE,
  content: `Thanh toan ${ORDER_CODE}`,
  referenceCode: 'FT26120912345',
  ...overrides,
});

describe('PaymentService.processWebhook — xác thực', () => {
  beforeEach(() => {
    process.env.SEPAY_WEBHOOK_SECRET = SECRET;
    process.env.SEPAY_ORDER_PREFIX = 'HGHGI';
  });

  it('nhận IPN có chữ ký HMAC-SHA256 đúng', async () => {
    const { service, calls } = makeService();
    const payload = bankTransfer();
    const { rawBody, headers } = signed(payload);

    const res = await service.processWebhook(payload, headers, rawBody);

    assert.deepEqual(res.success, true);
    assert.equal(calls.completed.length, 1);
    assert.equal(calls.completed[0].orderCode, ORDER_CODE);
    assert.equal(calls.completed[0].payment.paidAmount, 49000);
    assert.equal(calls.completed[0].payment.currency, 'VND');
    assert.equal(calls.completed[0].payment.transactionId, '9123456');
  });

  it('từ chối chữ ký ký bằng secret khác', async () => {
    const { service, calls } = makeService();
    const payload = bankTransfer();
    const { rawBody, headers } = signed(payload, { secret: 'secret-sai' });

    await assert.rejects(() => service.processWebhook(payload, headers, rawBody), (err) => {
      assert.equal(err.getStatus(), 401);
      assert.equal(err.getResponse().code, 'SEPAY_IPN_UNAUTHORIZED');
      return true;
    });
    assert.equal(calls.completed.length, 0);
  });

  it('từ chối khi body thô bị sửa sau khi ký', async () => {
    const { service, calls } = makeService();
    const payload = bankTransfer();
    const { headers } = signed(payload);
    const tampered = Buffer.from(JSON.stringify(bankTransfer({ transferAmount: 1000 })), 'utf8');

    await assert.rejects(() => service.processWebhook(payload, headers, tampered));
    assert.equal(calls.completed.length, 0);
  });

  it('từ chối chữ ký có timestamp quá cũ (chặn phát lại)', async () => {
    const { service } = makeService();
    const payload = bankTransfer();
    const stale = Math.floor(Date.now() / 1000) - 3600;
    const { rawBody, headers } = signed(payload, { timestamp: stale });

    await assert.rejects(() => service.processWebhook(payload, headers, rawBody));
  });

  it('từ chối khi có chữ ký nhưng thiếu body thô', async () => {
    const { service } = makeService();
    const payload = bankTransfer();
    const { headers } = signed(payload);

    await assert.rejects(() => service.processWebhook(payload, headers, undefined));
  });

  it('vẫn nhận kiểu X-Secret-Key khi webhook không gửi chữ ký', async () => {
    const { service, calls } = makeService();
    const res = await service.processWebhook(bankTransfer(), { secretKey: SECRET });

    assert.equal(res.success, true);
    assert.equal(calls.completed.length, 1);
  });

  it('từ chối khi không có cả chữ ký và X-Secret-Key', async () => {
    const { service } = makeService();
    await assert.rejects(() => service.processWebhook(bankTransfer(), {}));
  });
});

describe('PaymentService.processWebhook — webhook tiền vào', () => {
  beforeEach(() => {
    process.env.SEPAY_WEBHOOK_SECRET = SECRET;
    process.env.SEPAY_ORDER_PREFIX = 'HGHGI';
  });

  const auth = { secretKey: SECRET };

  it('tách mã đơn từ nội dung chuyển khoản khi SePay để trống code', async () => {
    const { service, calls } = makeService();
    const res = await service.processWebhook(
      bankTransfer({ code: '', content: `CT DEN:123 thanh toan ${ORDER_CODE} GD 456` }),
      auth,
    );

    assert.equal(res.success, true);
    assert.equal(calls.completed.length, 1);
    assert.equal(calls.completed[0].orderCode, ORDER_CODE);
  });

  it('nhận 200 và không kích hoạt gì khi nội dung không có mã đơn', async () => {
    const { service, calls } = makeService();
    const res = await service.processWebhook(
      bankTransfer({ code: '', content: 'CT DEN tien le khong lien quan' }),
      auth,
    );

    assert.equal(res.success, true);
    assert.match(res.message, /no payment code/);
    assert.equal(calls.completed.length, 0);
  });

  it('bỏ qua giao dịch tiền ra', async () => {
    const { service, calls } = makeService();
    const res = await service.processWebhook(bankTransfer({ transferType: 'out' }), auth);

    assert.equal(res.success, true);
    assert.match(res.message, /transferType out/);
    assert.equal(calls.completed.length, 0);
  });

  it('nhận 200 và không kích hoạt khi mã đơn không tồn tại', async () => {
    const { service, calls } = makeService({ order: null });
    const res = await service.processWebhook(bankTransfer(), auth);

    assert.equal(res.success, true);
    assert.match(res.message, /not found/);
    assert.equal(calls.completed.length, 0);
  });

  it('dùng referenceCode làm mã giao dịch khi thiếu id', async () => {
    const { service, calls } = makeService();
    await service.processWebhook(bankTransfer({ id: undefined }), auth);

    assert.equal(calls.completed[0].payment.transactionId, 'FT26120912345');
  });

  it('báo 400 khi thiếu cả id và referenceCode', async () => {
    const { service } = makeService();
    await assert.rejects(
      () => service.processWebhook(bankTransfer({ id: undefined, referenceCode: undefined }), auth),
      (err) => {
        assert.equal(err.getStatus(), 400);
        assert.equal(err.getResponse().code, 'SEPAY_IPN_INVALID');
        return true;
      },
    );
  });
});

describe('PaymentService.processWebhook — IPN cổng thanh toán vẫn hoạt động', () => {
  beforeEach(() => {
    process.env.SEPAY_WEBHOOK_SECRET = SECRET;
    process.env.SEPAY_ORDER_PREFIX = 'HGHGI';
  });

  it('ORDER_PAID vẫn kích hoạt đơn như trước', async () => {
    const { service, calls } = makeService();
    const payload = {
      notification_type: 'ORDER_PAID',
      order: { order_invoice_number: ORDER_CODE, order_amount: '49000.00', order_currency: 'VND' },
      transaction: { transaction_id: 'PG-TXN-1' },
    };

    const res = await service.processWebhook(payload, { secretKey: SECRET });

    assert.equal(res.success, true);
    assert.equal(calls.completed.length, 1);
    assert.equal(calls.completed[0].payment.transactionId, 'PG-TXN-1');
  });

  it('loại thông báo lạ được nhận nhưng không xử lý', async () => {
    const { service, calls } = makeService();
    const res = await service.processWebhook(
      { notification_type: 'SOMETHING_ELSE', order: { order_invoice_number: ORDER_CODE } },
      { secretKey: SECRET },
    );

    assert.equal(res.success, true);
    assert.equal(calls.completed.length, 0);
  });
});
