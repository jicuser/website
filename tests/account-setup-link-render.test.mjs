import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

async function loadComponent(path) {
  const result = await build({
    entryPoints: [new URL(path, import.meta.url).pathname],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    write: false,
    alias: { '@': new URL('../src', import.meta.url).pathname },
    define: { 'import.meta.env': '{}' },
    plugins: [
      {
        name: 'render-only-credentials',
        setup(builder) {
          builder.onResolve({ filter: /AdminAccountCredentials$/ }, () => ({
            path: 'credentials',
            namespace: 'render-only',
          }));
          builder.onLoad({ filter: /.*/, namespace: 'render-only' }, () => ({
            contents: 'export default function AdminAccountCredentials() { return null; }',
            loader: 'js',
          }));
        },
      },
    ],
  });
  const context = { module: { exports: {} }, require: createRequire(import.meta.url) };
  runInNewContext(result.outputFiles[0].text, context);
  return context.module.exports.default;
}

const [AccountSetupLink, AccountRequests] = await Promise.all([
  loadComponent('../src/features/access/AccountSetupLink.jsx'),
  loadComponent('../src/features/access/AccountRequests.jsx'),
]);

test('the private result names its recipient but never renders a credential or navigation link by default', () => {
  const html = renderToStaticMarkup(
    React.createElement(AccountSetupLink, {
      setup: {
        url: 'https://jicmasjid.org/admin/setup#invite_token=private-render-token',
        recipient: { name: '<script>Example</script>', email: 'member@example.test' },
      },
      onDismiss() {},
      onIdle() {},
    }),
  );
  assert.match(html, /member@example\.test/);
  assert.match(html, /&lt;script&gt;Example&lt;\/script&gt;/);
  assert.doesNotMatch(html, /private-render-token|<a\b|<textarea\b|<script\b/);
  assert.match(html, /Copy one-time setup link/);
  assert.match(html, /Show link/);
  assert.match(html, /Hiding it does not cancel it/);
});

test('Needs setup is a separate recovery queue with no credential fields or new-account form', () => {
  const html = renderToStaticMarkup(
    React.createElement(AccountRequests, {
      scope: 'needs_setup',
      requests: [
        {
          id: 'test-request',
          display_name: 'Member awaiting setup',
          email: 'member@example.test',
          requested_role: 'member',
          requested_features: [],
          status: 'approved',
          can_issue_setup_link: true,
          processing_until: null,
          created_at: '2026-11-30T12:00:00Z',
          setup_link: 'private-list-token-must-not-render',
        },
      ],
      drafts: {},
      setDrafts() {},
      busy: '',
      loading: false,
      loadError: false,
      total: 1,
      offset: 0,
      hasMore: false,
      actor: { id: 'manager', is_owner: true },
      onScope() {},
      onPage() {},
      onRefresh() {},
      onApprove() {},
      onReject() {},
      onGenerateSetupLink() {},
    }),
  );
  assert.match(html, /Accounts needing setup/);
  assert.match(html, /Manage setup for Member awaiting setup/);
  assert.match(html, /This does not create another account/);
  assert.doesNotMatch(html, /private-list-token|<form\b|<input[^>]+type="email"/);
});
