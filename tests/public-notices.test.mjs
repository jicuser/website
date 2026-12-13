import test from 'node:test';
import assert from 'node:assert/strict';
import { currentPublicNotice } from '../src/lib/publicNotice.js';

const now = Date.parse('2026-12-13T08:00:00Z');

test('notices stop at their exact expiry even with offset timestamps', () => {
  const expired = { id: 1, expires_at: '2026-12-13T09:00:00+01:00' };
  const older = { id: 2, expires_at: null };
  assert.equal(currentPublicNotice([expired, older], now), older);
  assert.equal(currentPublicNotice([expired], now - 1), expired);
  assert.equal(currentPublicNotice([expired], now), null);
});

test('invalid, absent or future notices are not displayed accidentally', () => {
  assert.equal(currentPublicNotice(null, now), null);
  assert.equal(currentPublicNotice([null, { expires_at: 'bad' }], now), null);
  assert.equal(
    currentPublicNotice([{ starts_at: '2026-12-13T08:01:00Z', expires_at: null }], now),
    null,
  );
});
