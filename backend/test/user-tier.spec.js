const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { resolveUserTier } = require('../dist/common/utils/admin.util');

describe('resolveUserTier — gói gửi cho dịch vụ AI', () => {
  it('tài khoản role admin luôn là paid, kể cả khi không phải ADMIN_USER_ID', () => {
    assert.equal(resolveUserTier('Free', 'admin', false), 'paid');
    assert.equal(resolveUserTier(undefined, 'ADMIN', false), 'paid');
    assert.equal(resolveUserTier('Free', ' admin ', false), 'paid');
  });

  it('ADMIN_USER_ID (isAdmin) là paid bất kể tên gói', () => {
    assert.equal(resolveUserTier('admin', 'admin', true), 'paid');
    assert.equal(resolveUserTier('Free', 'customer', true), 'paid');
  });

  it('các gói trả phí là paid', () => {
    for (const plan of ['Plus', 'Pro', 'Max', 'Enterprise', 'Unlimited', 'Paid']) {
      assert.equal(resolveUserTier(plan, 'customer', false), 'paid', plan);
    }
  });

  it('khách gói Free là free', () => {
    assert.equal(resolveUserTier('Free', 'customer', false), 'free');
    assert.equal(resolveUserTier(undefined, undefined, false), 'free');
    assert.equal(resolveUserTier('', 'customer', false), 'free');
  });

  it('gói "admin" do checkTokenAllowance trả về cũng là paid', () => {
    assert.equal(resolveUserTier('admin', 'customer', false), 'paid');
  });
});
