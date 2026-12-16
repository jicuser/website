import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const compiled = await build({
  entryPoints: [
    new URL('../src/features/access/AdminAccountCredentials.jsx', import.meta.url).pathname,
  ],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  packages: 'external',
  write: false,
  alias: { '@': new URL('../src', import.meta.url).pathname },
  plugins: [
    {
      name: 'fixture-client',
      setup(builder) {
        builder.onResolve({ filter: /^@\/lib\/supabaseClient$/ }, () => ({
          path: 'client',
          namespace: 'fixture',
        }));
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
          contents: 'export const supabase = globalThis.__client;',
          loader: 'js',
        }));
      },
    },
  ],
});

function component(invoke, props = {}) {
  const slots = [];
  let cursor = 0;
  let pendingEffects = [];
  const mockReact = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [
        slots[index],
        (value) => {
          slots[index] = typeof value === 'function' ? value(slots[index]) : value;
        },
      ];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
    useId() {
      return `fixture-${cursor++}`;
    },
    useEffect(effect, deps) {
      const index = cursor++;
      const previous = slots[index];
      if (!previous || deps.some((value, item) => value !== previous.deps[item])) {
        slots[index] = { deps, cleanup: previous?.cleanup };
        pendingEffects.push(() => {
          slots[index].cleanup?.();
          slots[index].cleanup = effect();
        });
      }
    },
  };
  const require = createRequire(import.meta.url);
  const context = {
    module: { exports: {} },
    require: (name) => (name === 'react' ? mockReact : require(name)),
    __client: { functions: { invoke } },
    crypto: { randomUUID },
    TextEncoder,
  };
  runInNewContext(compiled.outputFiles[0].text, context);
  const Component = context.module.exports.default;
  return {
    render() {
      cursor = 0;
      pendingEffects = [];
      const tree = Component(props);
      for (const effect of pendingEffects) effect();
      return tree;
    },
    unmount() {
      for (const value of slots) value?.cleanup?.();
    },
  };
}

function nodes(tree, type) {
  if (!React.isValidElement(tree)) return [];
  return [
    ...(tree.type === type ? [tree] : []),
    ...React.Children.toArray(tree.props.children).flatMap((child) => nodes(child, type)),
  ];
}
function text(tree) {
  if (!React.isValidElement(tree)) return typeof tree === 'string' ? tree : '';
  return React.Children.toArray(tree.props.children).map(text).join('');
}
function input(tree, name) {
  const label = nodes(tree, 'label').find((value) => text(value).trim() === name);
  assert.ok(label, `Field ${name} exists`);
  return nodes(label, 'input')[0];
}
function fill(instance, name, value) {
  input(instance.render(), name).props.onChange({ target: { value } });
}
async function save(instance) {
  await nodes(instance.render(), 'form')[0].props.onSubmit({ preventDefault() {} });
}
const accountId = '73000000-0000-4000-8000-000000000001';
const password = 'Synthetic-passphrase-2030';
const done = (body) => ({
  data: {
    ok: true,
    account_id: body.account_id || accountId,
    username: body.username,
    operation_id: body.operation_id,
    requested_operation_id: body.operation_id,
    operation_status: 'done',
  },
  error: null,
});

test('only username and password are required to create an account and confirmed success clears the password', async () => {
  const calls = [],
    saved = [];
  const form = component(
    async (name, { body }) => {
      calls.push({ name, ...structuredClone(body) });
      return done(body);
    },
    { onSaved: (result) => saved.push(result) },
  );
  fill(form, 'Username', 'New.Person');
  fill(form, 'Password', password);
  await save(form);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'admin-account-credentials');
  assert.equal(calls[0].action, 'create_account');
  assert.equal(calls[0].username, 'new.person');
  assert.equal(calls[0].display_name, 'new.person');
  assert.equal(Object.hasOwn(calls[0], 'email'), false);
  assert.equal(calls[0].password, password);
  assert.equal(saved.length, 1);
  const tree = form.render();
  assert.equal(input(tree, 'Password').props.value, '');
  assert.equal(renderToStaticMarkup(tree).includes(password), false);
});

test('an uncertain save freezes its submitted fields and retries the same operation and credentials', async () => {
  const calls = [];
  const form = component(async (_name, { body }) => {
    calls.push(structuredClone(body));
    if (calls.length === 1)
      return {
        data: null,
        error: {
          context: {
            clone: () => ({
              json: async () => ({
                error: 'Still processing.',
                operation_status: 'pending',
                retryable: true,
              }),
            }),
          },
        },
      };
    return done(body);
  });
  fill(form, 'Username', 'new.person');
  fill(form, 'Password', password);
  await save(form);
  const paused = form.render();
  assert.equal(input(paused, 'Username').props.disabled, true);
  assert.equal(
    nodes(paused, 'button').find((button) => text(button) === 'Clear changes').props.disabled,
    true,
  );
  assert.ok(nodes(paused, 'button').some((button) => text(button) === 'Retry save'));
  await save(form);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], calls[0]);
  assert.equal(input(form.render(), 'Password').props.value, '');
});

test('a definite rejection unlocks corrections while another-account success is never accepted', async () => {
  const calls = [],
    saved = [];
  const form = component(
    async (_name, { body }) => {
      calls.push(structuredClone(body));
      return calls.length === 1
        ? {
            data: {
              error: 'That username is in use.',
              operation_status: 'failed',
              retryable: false,
            },
          }
        : { data: { ...done(body).data, account_id: 'another-account' } };
    },
    { accountId, initialUsername: 'current.person', onSaved: (result) => saved.push(result) },
  );
  fill(form, 'Username', 'taken.person');
  fill(form, 'New password', password);
  await save(form);
  assert.equal(input(form.render(), 'Username').props.disabled, false);
  fill(form, 'Username', 'available.person');
  await save(form);
  assert.notEqual(calls[0].operation_id, calls[1].operation_id);
  assert.equal(saved.length, 0);
  assert.equal(input(form.render(), 'Username').props.disabled, true);
  assert.match(renderToStaticMarkup(form.render()), /saved account could not be confirmed/);
});

test('closing the form while a save is pending suppresses later callbacks', async () => {
  let complete;
  const saved = [];
  const form = component(
    (_name, { body }) =>
      new Promise((resolve) => {
        complete = () => resolve(done(body));
      }),
    { onSaved: (result) => saved.push(result) },
  );
  fill(form, 'Username', 'new.person');
  fill(form, 'Password', password);
  const pendingSave = save(form);
  form.unmount();
  complete();
  await pendingSave;
  assert.equal(saved.length, 0);
});

test('a server rebind to a matching prior operation is accepted and pending retries use its canonical ID', async () => {
  const canonicalId = '73000000-0000-4000-8000-000000000099';
  const calls = [],
    saved = [];
  const form = component(
    async (_name, { body }) => {
      calls.push(structuredClone(body));
      if (calls.length === 1)
        return {
          data: {
            error: 'Still processing.',
            operation_status: 'pending',
            retryable: true,
            requested_operation_id: body.operation_id,
            operation_id: canonicalId,
          },
        };
      return { data: { ...done(body).data, operation_id: canonicalId } };
    },
    { onSaved: (result) => saved.push(result) },
  );
  fill(form, 'Username', 'new.person');
  fill(form, 'Password', password);
  await save(form);
  await save(form);
  assert.notEqual(calls[0].operation_id, canonicalId);
  assert.equal(calls[1].operation_id, canonicalId);
  assert.deepEqual({ ...calls[0], operation_id: canonicalId }, calls[1]);
  assert.equal(saved.length, 1);
  assert.equal(input(form.render(), 'Password').props.value, '');

  const direct = component(
    async (_name, { body }) => ({ data: { ...done(body).data, operation_id: canonicalId } }),
    { onSaved: (result) => saved.push(result) },
  );
  fill(direct, 'Username', 'new.person');
  fill(direct, 'Password', password);
  await save(direct);
  assert.equal(saved.length, 2);
  assert.equal(input(direct.render(), 'Password').props.value, '');
});

test('a rebound response with the wrong request echo is rejected without adopting its operation ID', async () => {
  const calls = [],
    saved = [];
  const form = component(
    async (_name, { body }) => {
      calls.push(structuredClone(body));
      return {
        data: {
          ...done(body).data,
          requested_operation_id: '73000000-0000-4000-8000-000000000098',
          operation_id: '73000000-0000-4000-8000-000000000099',
        },
      };
    },
    { onSaved: (result) => saved.push(result) },
  );
  fill(form, 'Username', 'new.person');
  fill(form, 'Password', password);
  await save(form);
  await save(form);
  assert.equal(calls[1].operation_id, calls[0].operation_id);
  assert.equal(saved.length, 0);
  assert.match(renderToStaticMarkup(form.render()), /saved account could not be confirmed/);
});

test('a definite password-policy rejection permits only a replacement password on the same operation', async () => {
  const calls = [],
    saved = [];
  const form = component(
    async (_name, { body }) => {
      calls.push(structuredClone(body));
      return calls.length === 1
        ? {
            data: {
              error: 'Choose a stronger password and try again.',
              operation_status: 'pending',
              retryable: true,
              password_rejected: true,
              requested_operation_id: body.operation_id,
              operation_id: body.operation_id,
            },
          }
        : done(body);
    },
    { onSaved: (result) => saved.push(result) },
  );
  fill(form, 'Username', 'new.person');
  fill(form, 'Password', password);
  await save(form);
  const rejected = form.render();
  assert.equal(input(rejected, 'Username').props.disabled, true);
  assert.equal(input(rejected, 'Password').props.disabled, false);
  assert.equal(input(rejected, 'Password').props.value, '');
  const replacement = 'Replacement-passphrase-2031';
  fill(form, 'Password', replacement);
  await save(form);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], { ...calls[0], password: replacement });
  assert.equal(saved.length, 1);
  assert.equal(input(form.render(), 'Password').props.value, '');
});
