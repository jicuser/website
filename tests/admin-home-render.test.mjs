import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as icons from 'lucide-react';
import * as navigation from '../src/content/adminNavigation.js';
import * as taskNavigation from '../src/features/admin/taskNavigation.js';
import { hasPermission } from '../supabase/functions/_shared/access.js';

const compiled = ts.transpileModule(
  readFileSync(new URL('../src/features/admin/AdminOverview.jsx', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  },
).outputText;
function render(profile, learningAvailable = false) {
  const activeProfile = { is_active: true, ...profile };
  const auth = {
    profile: activeProfile,
    isOwner: activeProfile.is_owner === true,
    can: (permission) => hasPermission(activeProfile, permission),
  };
  const mod = { exports: {} };
  const dependencies = {
    react: React,
    'lucide-react': icons,
    '@/context/AuthContext': { useAuth: () => auth },
    '@/lib/supabaseClient': { supabase: {} },
    '@/lib/certificates': { CERTIFICATES_ENABLED: false },
    '@/content/adminNavigation': navigation,
    './overview': { loadAdminOverview: async () => ({}) },
    './taskNavigation': taskNavigation,
    '@/styles/admin-overview.css': {},
    '@/styles/jic-admin-modern.css': {},
    './simple-admin-home.css': {},
  };
  new Function('require', 'module', 'exports', compiled)(
    (name) => {
      assert.ok(name in dependencies, `Unknown dependency ${name}`);
      return dependencies[name];
    },
    mod,
    mod.exports,
  );
  const sections = navigation.adminSectionsForAccount({ isOwner: auth.isOwner, learningAvailable });
  return renderToStaticMarkup(
    React.createElement(mod.exports.default, {
      onChoose: () => {},
      sections,
      icons: Object.fromEntries(sections.map(({ id }) => [id, icons.Users])),
    }),
  );
}

test('owner home opens with six grouped choices and one closed review queue', () => {
  const html = render({ is_owner: true, display_name: 'Owner' });
  assert.equal((html.match(/class="admin-tool-tile"/g) || []).length, 6);
  for (const name of [
    'People &amp; accounts',
    'Bookings &amp; requests',
    'Prayer &amp; screens',
    'Learning &amp; events',
    'Website &amp; content',
    'Finance &amp; fundraising',
  ])
    assert.match(html, new RegExp(`aria-label="${name}"`));
  assert.match(html, /<details class="admin-review-queue">/);
  assert.match(html, /Find an admin task/);
  assert.match(html, /My JIC · Your hubs/);
  assert.doesNotMatch(
    html,
    /admin-management-shortcuts|admin-common-tasks|admin-work-summary|Accounts and bookings|Staff.*Volunteers.*Committee/,
  );
  assert.doesNotMatch(
    html,
    /aria-label="Accounts"|aria-label="Website menus"|aria-label="Hall bookings"/,
  );
});

test('a delegated account manager sees one account directory entry without other staff areas', () => {
  const html = render({ permissions: ['users'] });
  assert.equal((html.match(/class="admin-tool-tile"/g) || []).length, 1);
  assert.match(html, /aria-label="Accounts"/);
  assert.doesNotMatch(
    html,
    /aria-label="Finance"|aria-label="Website pages"|aria-label="Madrasah &amp; classes"|Form responses/,
  );
});

test('home keeps a permission-specific empty state for an inactive account', () => {
  const html = render({ is_owner: true, is_active: false });
  assert.match(html, /No staff tools are assigned to this account/);
  assert.doesNotMatch(html, /class="admin-tool-tile"|class="admin-review-queue"/);
});
