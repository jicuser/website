import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emailLinkWait,
  emailLinkErrorMessage,
  isEmailRateLimit,
  portalEmailOptions,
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

test('only explicit account creation allows a new user and sends name metadata without permissions', () => {
  const existing = portalEmailOptions(
    'email',
    ' member@example.test ',
    'Unused name',
    'https://jicmasjid.org',
    '/account/certificates?request=nikah',
  );
  assert.equal(existing.email, 'member@example.test');
  assert.equal(existing.options.shouldCreateUser, false);
  assert.equal(existing.options.data, undefined);
  assert.equal(
    existing.options.emailRedirectTo,
    'https://jicmasjid.org/portal?next=%2Faccount%2Fcertificates%3Frequest%3Dnikah',
  );
  const signup = portalEmailOptions(
    'create',
    'new@example.test',
    '  New Member  ',
    'https://jicmasjid.org',
  );
  assert.equal(signup.options.shouldCreateUser, true);
  assert.deepEqual(signup.options.data, { display_name: 'New Member' });
  assert.equal(signup.options.emailRedirectTo, 'https://jicmasjid.org/portal');
  for (const name of ['', ' ', 'A', 'A'.repeat(121)])
    assert.throws(
      () => portalEmailOptions('create', 'new@example.test', name, 'https://jicmasjid.org'),
      /2–120 characters/,
    );
  assert.throws(
    () => portalEmailOptions('password', 'new@example.test', '', 'https://jicmasjid.org'),
    /email sign-in method/,
  );
});

test('email feedback distinguishes service failures and never repeats private provider details', () => {
  assert.match(emailLinkErrorMessage({ status: 429 }, 'create'), /requests are limited/);
  assert.match(
    emailLinkErrorMessage({ code: 'signup_disabled' }, 'create'),
    /registration is temporarily unavailable/,
  );
  assert.match(
    emailLinkErrorMessage({ code: 'email_address_not_authorized' }, 'create'),
    /email service could not send/,
  );
  assert.match(emailLinkErrorMessage({ code: 'email_provider_disabled' }), /links are temporarily/);
  assert.match(emailLinkErrorMessage({ code: 'email_address_invalid' }), /valid email address/);
  assert.match(emailLinkErrorMessage({ code: 'captcha_failed' }), /could not be verified/);
  assert.match(
    emailLinkErrorMessage({ name: 'AuthRetryableFetchError', status: 0 }),
    /Check your connection/,
  );
  assert.match(
    emailLinkErrorMessage({ name: 'AuthRetryableFetchError', status: 503 }),
    /account service is temporarily unavailable/,
  );
  const hiddenDetails = [
    { code: 'user_not_found', message: 'No user with private@example.test' },
    { code: 'user_already_exists', message: 'private@example.test already exists' },
    { code: 'email_exists', message: 'Private account exists' },
    { code: 'signup_disabled', message: 'Unknown email; signup is disabled' },
    { name: 'AuthApiError', status: 400, message: 'Private provider diagnostic' },
  ];
  const fallback = emailLinkErrorMessage(null);
  for (const error of hiddenDetails) assert.equal(emailLinkErrorMessage(error), fallback);
  assert.doesNotMatch(fallback, /private|already exists|not found|account created|email sent/i);
});

test('sign-in return guidance describes the requested destination without assuming certificates', () => {
  assert.equal(signInReturnLabel('/account/invoices'), 'your invoices');
  assert.equal(signInReturnLabel('/account/certificates?request=nikah'), 'your certificates');
  assert.equal(signInReturnLabel('/fundraise/new'), 'your fundraiser');
  assert.equal(signInReturnLabel('/fajr-club'), 'Fajr Club');
  assert.equal(signInReturnLabel('/portal'), 'your JIC account');
  assert.equal(signInReturnLabel('https://example.test/unsafe'), 'your JIC account');
});
