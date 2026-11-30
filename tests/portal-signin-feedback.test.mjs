import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emailLinkWait,
  isEmailRateLimit,
  signInReturnLabel,
} from '../src/features/portal/signInFeedback.js';

test('a first email-link request never starts with an artificial cooldown', () => {
  assert.equal(emailLinkWait(null, 'member@example.test', 0), 0);
  assert.equal(emailLinkWait(null, 'member@example.test', 1000), 0);
  assert.equal(
    emailLinkWait({ sentAt: NaN, email: 'member@example.test' }, 'member@example.test', 1000),
    0,
  );
});

test('successful email requests receive a per-address countdown with a precise expiry', () => {
  const last = { sentAt: 1000, email: 'member@example.test' };
  assert.equal(emailLinkWait(last, ' Member@Example.test ', 1000), 60);
  assert.equal(emailLinkWait(last, 'member@example.test', 30500), 31);
  assert.equal(emailLinkWait(last, 'member@example.test', 61000), 0);
  assert.equal(emailLinkWait(last, 'other@example.test', 2000), 0);
  assert.equal(emailLinkWait(last, 'member@example.test', -1000), 60);
});

test('service throttling is distinct from other failures without exposing account existence', () => {
  assert.equal(isEmailRateLimit({ status: 429 }), true);
  assert.equal(isEmailRateLimit({ code: 'over_email_send_rate_limit' }), true);
  assert.equal(isEmailRateLimit({ code: 'over_request_rate_limit' }), true);
  assert.equal(isEmailRateLimit({ status: 400, code: 'validation_failed' }), false);
  assert.equal(isEmailRateLimit(null), false);
});

test('sign-in return guidance describes the requested destination without assuming certificates', () => {
  assert.equal(signInReturnLabel('/account/invoices'), 'your invoices');
  assert.equal(signInReturnLabel('/account/certificates?request=nikah'), 'your certificates');
  assert.equal(signInReturnLabel('/fundraise/new'), 'your fundraiser');
  assert.equal(signInReturnLabel('/fajr-club'), 'Fajr Club');
  assert.equal(signInReturnLabel('/portal'), 'your JIC account');
  assert.equal(signInReturnLabel('https://example.test/unsafe'), 'your JIC account');
});
