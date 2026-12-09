import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as access from '../supabase/functions/_shared/access.js';
import * as navigation from '../src/content/adminNavigation.js';

const source = readFileSync(
  new URL('../src/features/access/AccessChecklist.jsx', import.meta.url),
  'utf8',
).replaceAll('import.meta.env.VITE_ENABLE_CERTIFICATES', "'false'");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    jsx: ts.JsxEmit.React,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  },
}).outputText;
const imports = {
  react: React,
  '../../../supabase/functions/_shared/access.js': access,
  '@/content/adminNavigation': navigation,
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

function preview(permissions) {
  const html = renderToStaticMarkup(
    React.createElement(mod.exports.default, {
      value: { permissions, staff_kinds: ['volunteer'] },
      onChange() {},
      actor: { is_active: true, is_owner: true },
    }),
  );
  return html.match(/class="admin-access-preview"[^>]*>(.*?)<\/p>/)?.[1].replaceAll('&amp;', '&');
}

test('access preview includes shared guides while keeping the selected staff capabilities exact', () => {
  assert.equal(preview(['tv']), 'Staff areas: Prayer & display guide, TV screens.');
  assert.equal(
    preview(['fundraising']),
    'Staff areas: Prayer-space appeal, Prayer & display guide, Ramadan bookings, Fundraising.',
  );
  assert.equal(preview([]), 'Portal only — no staff areas selected.');
});
