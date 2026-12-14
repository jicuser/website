import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roleHubs } from '../src/features/portal/roleHubs.js';

const authFor = ({ roles = [], permissions = [], owner = false, features = {} } = {}) => ({
  user: { id: 'fixture' },
  profile: { is_active: true, is_owner: owner, staff_kinds: roles, permissions },
  accountAccess: { ready: true, features, can_teach: false, student_links: [] },
  isAdmin: owner || permissions.length > 0,
  isOwner: owner,
  can: (key) => owner || permissions.includes(key),
});
const hub = (auth, id) => roleHubs(auth).find((h) => h.id === id);

test('a verified trustee gets a dedicated Trustee Hub; other committee accounts do not', () => {
  assert.equal(Boolean(hub(authFor({ roles: ['treasurer'] }), 'trustee')), false);
  const trustee = hub(authFor({ roles: ['trustee'] }), 'trustee');
  assert.ok(trustee);
  assert.match(trustee.title, /Trustee/);
  assert.equal(Boolean(hub(authFor({ roles: ['trustee'], features: { 'hubs.trustee': false } }), 'trustee')), false);
});

test('website administration appears as a separate hub only for users with existing admin access', () => {
  assert.equal(Boolean(hub(authFor(), 'website_admin')), false);
  const admin = hub(authFor({ permissions: ['content'] }), 'website_admin');
  assert.ok(admin);
  assert.ok(admin.tools.some((item) => item.href === '/admin?section=content'));
  assert.equal(admin.tools.some((item) => item.href === '/admin?section=finance'), false);
  assert.equal(Boolean(hub(authFor({ permissions: ['content'], features: { 'hubs.website_admin': false } }), 'website_admin')), false);
});

test('an owner sees read-only hub previews without acquiring a trustee or teacher role', () => {
  const hubs = roleHubs(authFor({ owner: true }));
  for (const id of ['member', 'staff', 'volunteer', 'committee', 'madrasah', 'trustee', 'website_admin'])
    assert.ok(hubs.find((h) => h.id === id), id);
  for (const id of ['volunteer', 'committee', 'madrasah', 'trustee'])
    assert.equal(hubs.find((h) => h.id === id).preview, true);
});

test('Salawat is a centred overlay with a blurred backdrop, delayed display and whole-layer dismissal', () => {
  const source = readFileSync(new URL('../src/components/shell/SpiritualOverlays.jsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/styles/spiritual-overlays.css', import.meta.url), 'utf8');
  assert.match(source, /jic-salawat-overlay/);
  assert.match(source, /onClick=\{dismiss\}/);
  assert.match(source, /SALAWAT_DELAY_MS/);
  assert.match(css, /backdrop-filter:\s*blur\(/);
  assert.match(css, /place-items:\s*center/);
});

test('request form leaves organisational roles to the administrator', () => {
  const source = readFileSync(new URL('../src/components/account/AccountRequestForm.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /<select[^>]*name=["'](?:role|member_kind|staff_kinds)/i);
  assert.match(source, /The JIC team decides which sections you can use/);
});

test('salawat backdrop dismisses on a tap without clicking obscured links', () => {
  const source = readFileSync(new URL('../src/components/shell/SpiritualOverlays.jsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/styles/spiritual-overlays.css', import.meta.url), 'utf8');
  assert.match(source, /className=\{\x60jic-salawat-overlay/);
  assert.doesNotMatch(source, /document\.addEventListener\('click', onPageTap/);
  assert.match(css, /\.jic-salawat-overlay\s*\{[^}]*pointer-events:\s*auto/s);
  assert.match(css, /\.jic-salawat-note\s*\{[^}]*pointer-events:\s*auto/s);
});
