import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as icons from 'lucide-react';
import * as router from 'react-router-dom';
import * as actions from '../src/lib/adminQuickActions.js';
import { hasPermission } from '../supabase/functions/_shared/access.js';

const compiled = ts.transpileModule(
  readFileSync(new URL('../src/features/admin/AdminQuickActions.jsx', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  },
).outputText;
const imports = {
  react: React,
  'lucide-react': icons,
  'react-router-dom': router,
  '@/lib/adminQuickActions': actions,
  '@/styles/connected-admin.css': {},
};
const mod = { exports: {} };
new Function('require', 'module', 'exports', compiled)(
  (name) => {
    assert.ok(name in imports, `Unresolved import ${name}`);
    return imports[name];
  },
  mod,
  mod.exports,
);

function render(profile, compact = false) {
  const can = (permission) => hasPermission({ is_active: true, ...profile }, permission);
  return renderToStaticMarkup(
    React.createElement(
      router.StaticRouter,
      { location: '/admin' },
      React.createElement(mod.exports.default, { can, compact }),
    ),
  );
}

test('owner quick actions render an icon and the correct link for every permitted task', () => {
  for (const compact of [false, true]) {
    const html = render({ is_owner: true }, compact);
    const links = [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gs)];
    const catalogue = actions.availableQuickActions(() => true);
    assert.equal(links.length, catalogue.length);
    for (const action of catalogue) {
      const link = links.find(([, href]) => href.replaceAll('&amp;', '&') === action.href);
      assert.ok(link, action.title);
      assert.match(link[2], /<svg\b[^>]*aria-hidden="true"/);
      assert.ok(link[2].includes(action.title.replaceAll('&', '&amp;')), action.title);
    }
    assert.match(html, /Ramadan bookings/);
    assert.equal(html.includes('<h2'), !compact);
  }
});

test('finance staff render Ramadan bookings while private account management remains hidden', () => {
  const html = render({ permissions: ['finance'] });
  assert.match(html, /href="\/admin\?section=ramadan&amp;view=bookings"/);
  assert.match(html, /Invoices &amp; payments/);
  assert.doesNotMatch(html, /section=users/);
  assert.equal((html.match(/<a\b/g) || []).length, 2);
});

test('unauthorised and inactive accounts render no quick actions', () => {
  assert.equal(render({ permissions: [] }), '');
  assert.equal(render({ is_owner: true, is_active: false }), '');
});
