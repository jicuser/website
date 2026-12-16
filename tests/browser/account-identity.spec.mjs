import { test, expect } from '@playwright/test';

const id = (value) => `71000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
const person = (value, name, extra = {}) => ({
  id: id(value),
  display_name: name,
  is_active: true,
  is_owner: false,
  permissions: [],
  staff_kinds: [],
  member_kind: 'member',
  roster_version: 1,
  ...extra,
});
const owner = person(1, 'Centre owner', { is_owner: true });
const amina = person(2, 'Amina Yusuf');
const bilal = person(3, 'Bilal Ahmed');
const manager = person(4, 'Account manager', { permissions: ['users'] });
const senior = person(5, 'Finance administrator', { permissions: ['users', 'finance'] });

function sessionFor(account) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return {
    user: { id: account.id, email: 'person@example.invalid', role: 'authenticated' },
    access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: account.id, exp })}.test`,
    refresh_token: 'identity-browser-fixture',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
  };
}

async function fixture(page, { actor = owner, destination = '/admin?section=users' } = {}) {
  const people = structuredClone([owner, amina, bilal, manager, senior]);
  const identities = new Map(
    people.map((account) => [
      account.id,
      {
        account_id: account.id,
        username: account.id === amina.id ? 'amina.yusuf' : `person.${account.id.slice(-1)}`,
        bio: account.id === amina.id ? 'Private reading plan' : '',
        affiliations: account.id === amina.id ? ['member', 'student'] : ['member'],
        version: 1,
      },
    ]),
  );
  const writes = [],
    errors = [],
    reads = [];
  const controls = { conflicts: 0, saveGates: new Map(), loadGates: new Map() };
  const snapshot = (accountId) => ({
    ...structuredClone(identities.get(accountId)),
    bio: accountId === actor.id ? identities.get(accountId).bio : '',
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript((session) => {
    sessionStorage.setItem('jic-salawat-shown', '1');
    sessionStorage.setItem('sb-127-auth-token', JSON.stringify(session));
  }, sessionFor(actor));
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  await page.route('**/preview-api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const rpc = path.split('/rpc/')[1] || '';
    const body = request.method() === 'POST' ? request.postDataJSON() || {} : {};
    reads.push({ rpc, body });
    let data = [];
    if (path.includes('/auth/v1/token')) data = sessionFor(actor);
    else if (path.endsWith('/auth/v1/user')) data = sessionFor(actor).user;
    else if (rpc === 'get_my_profile') data = actor;
    else if (rpc === 'get_my_account_access')
      data = { features: {}, version: 0, links: [], student_links: [], identity_supported: true };
    else if (rpc === 'get_account_access')
      data = {
        features: {},
        version: 0,
        links: [],
        student_links: [],
        can_manage_learning_links: actor.is_owner,
      };
    else if (rpc === 'get_account_identity') {
      const target = body.p_account || actor.id;
      data = snapshot(target);
      if (controls.loadGates.has(target)) await controls.loadGates.get(target);
    } else if (rpc === 'list_account_identities')
      data = body.p_accounts.map((target) => {
        const { account_id, username, affiliations } = snapshot(target);
        return { account_id, username, affiliations };
      });
    else if (['save_my_account_identity', 'save_managed_account_identity'].includes(rpc)) {
      writes.push({ rpc, ...body });
      const target = rpc === 'save_my_account_identity' ? actor.id : body.p_account;
      const record = identities.get(target);
      if (controls.conflicts-- > 0) {
        record.version += 1;
        record.username = 'updated.by.office';
      }
      if (record.version !== body.p_version)
        return route.fulfill({
          status: 409,
          json: { message: 'Profile changed. Refresh before saving.' },
        });
      if (controls.saveGates.has(target)) await controls.saveGates.get(target);
      if (rpc === 'save_my_account_identity') {
        if (body.p_username !== record.username)
          return route.fulfill({
            status: 403,
            json: { message: 'Ask an administrator to change your username.' },
          });
        record.bio = body.p_bio.trim();
      } else {
        record.username = body.p_username.trim().toLowerCase() || null;
        record.affiliations = [...new Set(body.p_affiliations)].sort();
      }
      record.version += 1;
      data = snapshot(target);
    } else if (path.endsWith('/profiles')) data = people;
    else if (rpc === 'owner_account_roster')
      data = people.map((account) => ({
        ...account,
        email: `person-${account.id.slice(-1)}@example.invalid`,
      }));
    else if (path.endsWith('/functions/v1/manage-user'))
      data = { ok: true, requests: [], count: 0, offset: 0, limit: 25, has_more: false };
    else if (rpc === 'get_learning_access') data = false;
    else if (rpc === 'my_member_home')
      data = {
        membership_kind: 'member',
        family: [],
        activities: [],
        courses: [],
        fundraisers: [],
        invoices: { count: 0 },
      };
    else if (rpc === 'read_member_journey') data = { data: {}, version: 0, updated_at: null };
    await route.fulfill({ json: data });
  });
  await page.goto(destination);
  return { identities, people, writes, errors, reads, controls };
}

async function openPerson(page, account) {
  await page
    .getByRole('list', { name: 'Account names' })
    .getByRole('button', { name: account.display_name, exact: true })
    .click();
  const region = page.getByRole('region', {
    name: `Account for ${account.display_name}`,
    exact: true,
  });
  await expect(
    region.getByRole('heading', { name: account.display_name, exact: true }),
  ).toBeVisible();
  return region;
}

test('members can update their private bio but their username stays administrator managed', async ({
  page,
}) => {
  const evidence = await fixture(page, { actor: amina, destination: '/portal?tab=profile' });
  const profile = page.getByRole('region', { name: 'My profile', exact: true });
  await expect(profile).toContainText('amina.yusuf');
  await expect(profile.getByLabel('Username', { exact: true })).toHaveCount(0);
  await expect(profile.getByRole('checkbox')).toHaveCount(0);
  const hubs = page.getByRole('navigation', { name: 'Your hubs' });
  await expect(hubs.getByRole('link')).toHaveCount(1);
  await expect(hubs.getByRole('link', { name: 'Member Hub', exact: true })).toBeVisible();
  await profile.getByLabel('Private bio').fill('My next reading goal');
  await profile.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(profile.getByRole('status')).toHaveText('Profile saved.');
  expect(evidence.writes).toEqual([
    {
      rpc: 'save_my_account_identity',
      p_username: 'amina.yusuf',
      p_bio: 'My next reading goal',
      p_version: 1,
    },
  ]);
  expect(evidence.identities.get(amina.id).username).toBe('amina.yusuf');
  expect(evidence.identities.get(amina.id).affiliations).toEqual(['member', 'student']);
  expect(evidence.errors).toEqual([]);
});

test('administrators edit usernames and overlapping associations without granting roles', async ({
  page,
}) => {
  const evidence = await fixture(page);
  const person = await openPerson(page, amina);
  const identity = person.getByRole('region', { name: 'Login name and affiliations' });
  await expect(identity.getByLabel('Username', { exact: true })).toHaveValue('amina.yusuf');
  await expect(identity.getByLabel('Private bio')).toHaveCount(0);
  await identity.getByRole('checkbox', { name: 'Member', exact: true }).uncheck();
  await identity.getByRole('checkbox', { name: 'Member', exact: true }).check();
  await expect(identity.getByRole('button', { name: 'Save profile', exact: true })).toBeDisabled();
  await expect(person.getByRole('button', { name: 'Back to accounts', exact: true })).toBeEnabled();
  await identity.getByLabel('Username', { exact: true }).fill('Amina.New');
  await identity.getByRole('checkbox', { name: 'Teacher', exact: true }).check();
  await expect(
    person.getByRole('button', { name: 'Back to accounts', exact: true }),
  ).toBeDisabled();
  await identity.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(identity.getByRole('status')).toHaveText('Profile saved.');
  await expect(identity.getByLabel('Username', { exact: true })).toHaveValue('amina.new');
  expect(evidence.writes).toHaveLength(1);
  expect(evidence.writes[0].rpc).toBe('save_managed_account_identity');
  expect(evidence.writes[0].p_account).toBe(amina.id);
  expect(evidence.writes[0]).not.toHaveProperty('p_bio');
  expect(evidence.people.find((account) => account.id === amina.id).permissions).toEqual([]);
  expect(evidence.people.find((account) => account.id === amina.id).staff_kinds).toEqual([]);
  expect(evidence.identities.get(amina.id).bio).toBe('Private reading plan');
  await person.getByRole('button', { name: 'Back to accounts', exact: true }).click();
  await page.getByRole('combobox', { name: 'Account type', exact: true }).selectOption('teachers');
  await expect(page.getByRole('list', { name: 'Account names' }).getByRole('button')).toHaveText([
    'Amina Yusuf',
  ]);
  await page.getByRole('combobox', { name: 'Account type', exact: true }).selectOption('madrasah');
  await expect(page.getByRole('list', { name: 'Account names' }).getByRole('button')).toHaveCount(
    0,
  );
  expect(evidence.errors).toEqual([]);
});

test('a stale profile version retains edits until an explicit reload', async ({ page }) => {
  const evidence = await fixture(page);
  const person = await openPerson(page, amina);
  const identity = person.getByRole('region', { name: 'Login name and affiliations' });
  await identity.getByLabel('Username', { exact: true }).fill('amina.edited');
  evidence.controls.conflicts = 1;
  await identity.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(identity.getByRole('alert')).toHaveText('Profile changed. Refresh before saving.');
  await expect(identity.getByLabel('Username', { exact: true })).toHaveValue('amina.edited');
  await expect(
    person.getByRole('button', { name: 'Back to accounts', exact: true }),
  ).toBeDisabled();
  await identity.getByRole('button', { name: 'Discard changes and reload', exact: true }).click();
  await expect(identity.getByLabel('Username', { exact: true })).toHaveValue('updated.by.office');
  await identity.getByLabel('Username', { exact: true }).fill('amina.reviewed');
  await identity.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(identity.getByRole('status')).toHaveText('Profile saved.');
  expect(evidence.writes.map((write) => write.p_version)).toEqual([1, 2]);
  expect(evidence.errors).toEqual([]);
});

test('delegated managers cannot edit an owner or an account above their permissions', async ({
  page,
}) => {
  const evidence = await fixture(page, { actor: manager });
  for (const target of [owner, senior]) {
    const person = await openPerson(page, target);
    await expect(person.getByRole('region', { name: 'Login name and affiliations' })).toHaveCount(
      0,
    );
    await person.getByRole('button', { name: 'Back to accounts', exact: true }).click();
  }
  expect(evidence.writes).toEqual([]);
  expect(evidence.reads.filter((read) => read.rpc === 'get_account_identity')).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('an older account save cannot update the next target or report success after closing', async ({
  page,
}) => {
  const evidence = await fixture(page, { destination: '/admin?section=dashboard' });
  let release, releaseSecond;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  evidence.controls.saveGates.set(amina.id, gate);
  evidence.controls.saveGates.set(
    bilal.id,
    new Promise((resolve) => {
      releaseSecond = resolve;
    }),
  );
  // Exercise the same editor through a real React prop change, without routing away
  // and destroying the whole page before the old save can answer.
  await page.evaluate(
    async ({ first, second }) => {
      const { default: React } = await import('/node_modules/.vite/deps/react.js');
      const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
      const { default: Editor } = await import('/src/features/access/AccountIdentityEditor.jsx');
      document.getElementById('root').style.display = 'none';
      const container = document.createElement('div');
      container.id = 'identity-editor-fixture';
      document.body.append(container);
      function Harness() {
        const [target, setTarget] = React.useState(first);
        const [saved, setSaved] = React.useState('');
        return React.createElement(
          'div',
          {},
          React.createElement(
            'button',
            { onClick: () => setTarget(second) },
            'Open second account',
          ),
          React.createElement('button', { onClick: () => setTarget(null) }, 'Close profile'),
          React.createElement('output', { 'aria-label': 'Saved account' }, saved),
          target &&
            React.createElement(Editor, {
              accountId: target,
              managed: true,
              onChanged: (value) => setSaved(value.account_id),
            }),
        );
      }
      ReactDOM.createRoot(container).render(React.createElement(Harness));
    },
    { first: amina.id, second: bilal.id },
  );
  const editor = page.locator('#identity-editor-fixture');
  try {
    await editor.getByLabel('Username', { exact: true }).fill('amina.pending');
    await editor.getByRole('button', { name: 'Save profile', exact: true }).click();
    await expect.poll(() => evidence.writes.length).toBe(1);
    await editor.getByRole('button', { name: 'Open second account', exact: true }).click();
    await expect(editor.getByLabel('Username', { exact: true })).toHaveValue('person.3');
    await editor.getByLabel('Username', { exact: true }).fill('bilal.pending');
    await editor.getByRole('button', { name: 'Save profile', exact: true }).click();
    await expect.poll(() => evidence.writes.length).toBe(2);
    const firstResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith('/save_managed_account_identity') &&
        response.request().postDataJSON().p_account === amina.id,
    );
    release();
    await (await firstResponse).finished();
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await expect(editor.getByLabel('Username', { exact: true })).toHaveValue('bilal.pending');
    await expect(editor.getByRole('button', { name: 'Saving…', exact: true })).toBeDisabled();
    await expect(editor.getByLabel('Saved account')).toHaveText('');
    await editor.getByRole('button', { name: 'Close profile', exact: true }).click();
    const secondResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith('/save_managed_account_identity') &&
        response.request().postDataJSON().p_account === bilal.id,
    );
    releaseSecond();
    await (await secondResponse).finished();
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await expect(editor.getByLabel('Saved account')).toHaveText('');
    await expect(editor.getByRole('region', { name: 'Login name and affiliations' })).toHaveCount(
      0,
    );
    expect(evidence.errors).toEqual([]);
  } finally {
    release();
    releaseSecond();
  }
});
