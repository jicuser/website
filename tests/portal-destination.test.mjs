import test from 'node:test';
import assert from 'node:assert/strict';
import { adminReturnDestination, portalDestination, portalLoginHref } from '../src/lib/portalDestination.js';
import { magicLinkOptions } from '../src/features/portal/model.js';

test('certificate sign-in restores only an allowlisted local destination', () => {
  assert.equal(
    portalDestination('/account/certificates?request=nikah&secret=discard'),
    '/account/certificates?request=nikah',
  );
  for (const value of [
    'https://evil.test/account/certificates',
    '//evil.test/account/certificates',
    '/admin',
    'javascript:alert(1)',
    '/account/certificates/other',
    null,
  ])
    assert.equal(portalDestination(value), '');
  assert.equal(portalDestination('/account/certificates?request=unknown'), '/account/certificates');
  const login = new URL(
    portalLoginHref('/account/certificates?request=course'),
    'https://jicmasjid.org',
  );
  assert.equal(login.searchParams.get('next'), '/account/certificates?request=course');
  const options = magicLinkOptions(
    'parent@example.test',
    'https://jicmasjid.org',
    '/account/certificates?request=nikah',
  );
  assert.equal(
    new URL(options.options.emailRedirectTo).searchParams.get('next'),
    '/account/certificates?request=nikah',
  );
  assert.equal(options.options.shouldCreateUser, false);
});

test('email links reject external return origins even when the local destination is allowlisted', () => {
  for (const origin of [
    'https://unapproved.example',
    'https://jicmasjid.org.evil.test',
    'http://jicmasjid.org',
    'https://user:secret@jicmasjid.org',
  ])
    assert.throws(() =>
      magicLinkOptions('parent@example.test', origin, '/account/certificates?request=nikah'),
    );
});

test('Fajr QR sign-in retains only the validated session, short-lived code and attendance anchor', () => {
  const session = '10000000-0000-4000-8000-000000000001';
  const code = 'a'.repeat(32);
  assert.equal(
    portalDestination(`/fajr-club?checkin=${session}&code=${code}&redirect=https://evil.test`),
    `/fajr-club?checkin=${session}&code=${code}#fajr-attendance`,
  );
  assert.equal(
    portalDestination('/fajr-club?checkin=bad&code=bad#admin'),
    '/fajr-club#fajr-attendance',
  );
  assert.equal(portalDestination('https://evil.test/fajr-club'), '');
  assert.equal(portalDestination('//evil.test/fajr-club'), '');
  assert.equal(portalDestination('/fajr-club/../admin'), '');
});

test('staff return routes preserve supported local destinations and reject external or unknown paths', () => {
  assert.equal(adminReturnDestination('/admin?section=users&view=requests'), '/admin?section=users&view=requests');
  assert.equal(adminReturnDestination('/admin/share/screen-1'), '/admin/share/screen-1');
  assert.equal(adminReturnDestination('/admin/home-tiles'), '/admin/home-tiles');
  assert.equal(adminReturnDestination('/admin?section=tv&redirect=https://evil.test'), '/admin?section=tv');
  assert.equal(adminReturnDestination('/admin?section=tv&section=users'), '/admin');
  for (const value of ['//evil.test/admin', 'https://evil.test/admin', '/admin/login', '/admin/../portal', '/admin/other', '/admin/%2e%2e/admin']) {
    assert.equal(adminReturnDestination(value), '');
  }
  assert.equal(portalDestination('/admin'), '');
});
