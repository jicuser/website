import test from 'node:test';
import assert from 'node:assert/strict';
import { passwordError, readSetupInvitation } from '../src/lib/accountSetup.js';
import {
  accountSetupUrl,
  isSetupProviderRedirect,
} from '../supabase/functions/manage-user/site-url.mjs';

test('invitation and recovery destination is the JIC setup page', () => {
  assert.equal(accountSetupUrl(), 'https://jicmasjid.org/admin/setup');
  assert.equal(accountSetupUrl('https://example.org'), 'https://example.org/admin/setup');
});

test('email destination rejects insecure, credential-bearing and malformed site configuration', () => {
  for (const url of [
    'http://example.org',
    '//example.org',
    'https://user:secret@example.org',
    'https://example.org?next=evil',
    'https://example.org/#token',
    'https://example.org/another-app',
    'javascript:alert(1)',
  ])
    assert.throws(() => accountSetupUrl(url));
});

test('setup requires a long matching password and preserves spaces', () => {
  assert.match(passwordError('short', 'short'), /12 characters/);
  assert.match(passwordError('a long passphrase', 'different passphrase'), /do not match/);
  assert.equal(passwordError('a long passphrase ', 'a long passphrase '), '');
  assert.match(passwordError('a long passphrase ', 'a long passphrase'), /do not match/);
});

test('manual invitation captures only a single native token hash', () => {
  const token = 'native_invite_hash_0123456789';
  assert.deepEqual(readSetupInvitation(`#invite_token=${token}`), { present: true, token });
  for (const hash of ['', '#access_token=native-session&type=invite', '#error=expired'])
    assert.deepEqual(readSetupInvitation(hash), { present: false, token: '' });
});

test('malformed manual invitations stay distinct from an existing browser session', () => {
  for (const hash of [
    '#invite_token',
    '#invite_token=short',
    '#invite_token=abc%20defghijklmnop',
    '#invite_token=one_valid_token_123&invite_token=second_valid_token_123',
    '#invite_token=one_valid_token_123&access_token=another-session',
    '#invite_token=one_valid_token_123&error=expired',
    `#invite_token=${'x'.repeat(2049)}`,
  ])
    assert.deepEqual(readSetupInvitation(hash), { present: true, token: '' });
});

test('provider redirect only accepts the configured first-party site and exact setup route', () => {
  const setup = accountSetupUrl();
  for (const url of [
    setup,
    'https://jicmasjid.org/',
    'https://www.jicmasjid.org/',
    'https://www.jicmasjid.org/admin/setup',
  ])
    assert.equal(isSetupProviderRedirect(url, setup), true, url);
  for (const url of [
    'https://outside.invalid/',
    'https://jicmasjid.org.outside.invalid/',
    'https://jicmasjid.org/portal',
    'https://jicmasjid.org/?next=wrong',
    'http://jicmasjid.org/',
    'https://user@jicmasjid.org/',
    'https://jicmasjid.org/#token',
  ])
    assert.equal(isSetupProviderRedirect(url, setup), false, url);
  const authorisedPreview = accountSetupUrl('https://preview.example.org');
  assert.equal(isSetupProviderRedirect('https://preview.example.org/', authorisedPreview), true);
  assert.equal(isSetupProviderRedirect('https://jicmasjid.org/', authorisedPreview), false);
});

test('first-time code setup passes only allowlisted portal destinations', async () => {
  const { accountSetupCodeHref } = await import('../src/lib/accountSetup.js');
  assert.equal(typeof accountSetupCodeHref, 'function', 'the code route needs a shared destination builder');
  const href = accountSetupCodeHref('/fajr-club#fajr-attendance');
  const url = new URL(href, 'https://jic.invalid');
  assert.equal(url.pathname, '/admin/setup');
  assert.equal(url.searchParams.get('mode'), 'code');
  assert.equal(url.searchParams.get('next'), '/fajr-club#fajr-attendance');
  for (const destination of ['', '//outside.invalid/fajr-club', '/admin', '/admin/setup']) {
    assert.equal(accountSetupCodeHref(destination), '/admin/setup?mode=code');
  }
});
