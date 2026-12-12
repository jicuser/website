import test from 'node:test';
import assert from 'node:assert/strict';
import { accountEmailEnabled } from '../src/features/account/emailDelivery.js';

test('account email is not advertised unless the release explicitly opts in', () => {
  assert.equal(accountEmailEnabled({}), false);
  for (const value of ['', 'false', 'True', '1', true]) {
    assert.equal(accountEmailEnabled({ VITE_ENABLE_ACCOUNT_EMAIL: value }), false);
  }
  assert.equal(accountEmailEnabled({ VITE_ENABLE_ACCOUNT_EMAIL: 'true' }), true);
});
