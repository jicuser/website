import { test, expect } from '@playwright/test';

const id = (value) => `60000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
const account = (value, name, extra = {}) => ({
  id: id(value),
  display_name: name,
  is_owner: false,
  is_active: true,
  permissions: [],
  staff_kinds: [],
  member_kind: 'member',
  roster_version: 1,
  ...extra,
});
const owner = account(1, 'Centre owner', { is_owner: true });
const amina = account(2, 'Amina Yusuf');
const bilal = account(3, 'Bilal Ahmed');
const farah = account(4, 'Farah Yusuf');
const students = [
  { student_id: id(21), display_name: 'Primary pupil' },
  { student_id: id(22), display_name: 'Safiya Yusuf' },
];
const course = { id: id(30), title: 'Evening madrasah', department: 'madrassah' };
const otherCourse = { id: id(33), title: 'Another teacher’s class', department: 'madrassah' };
const session = {
  id: id(31),
  course_id: course.id,
  title: 'Reading class',
  starts_at: '2030-01-14T17:00:00Z',
  ends_at: '2030-01-14T18:00:00Z',
};

/** Every request is fulfilled locally. The fixture rejects stale account snapshots. */
async function openFixture(
  page,
  {
    actor = owner,
    destination = '/admin?section=users',
    records: initialRecords = {},
    memberFeatures = {},
    memberFailure = '',
    adminRpcMissing = false,
    canTeach = false,
    saveFailures = 0,
  } = {},
) {
  const rows = structuredClone([owner, amina, bilal, farah]);
  if (!rows.some((row) => row.id === actor.id)) rows.push(actor);
  const records = new Map(
    rows.map((row) => [
      row.id,
      {
        features: {},
        version: 7,
        links: [],
        student_links: [],
        can_manage_learning_links: actor.is_owner,
        ...structuredClone(initialRecords[row.id] || {}),
      },
    ]),
  );
  const controls = { memberFailure, memberFeatures, saveFailures, accountGates: new Map() };
  const writes = [],
    reads = [],
    errors = [];
  let linkNumber = 50;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  await page.route('**/preview-api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const rpc = path.includes('/rpc/') ? path.split('/rpc/')[1] : '';
    const body = request.method() === 'POST' ? request.postDataJSON() || {} : {};
    reads.push({ path, rpc, body });
    let data = [];
    if (path.includes('/auth/v1/token')) {
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
      data = {
        user: {
          id: actor.id,
          email: 'person@example.invalid',
          role: 'authenticated',
          aud: 'authenticated',
          user_metadata: {},
          app_metadata: {},
        },
        access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: actor.id, exp })}.test`,
        refresh_token: 'local-test-only',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: exp,
      };
    } else if (rpc === 'get_my_profile') data = actor;
    else if (rpc === 'get_my_account_access') {
      if (controls.memberFailure === 'network')
        return route.fulfill({ status: 503, json: { message: 'Section service unavailable.' } });
      if (controls.memberFailure === 'missing')
        return route.fulfill({
          status: 404,
          json: {
            code: 'PGRST202',
            message:
              'Could not find the function public.get_my_account_access without parameters in the schema cache',
          },
        });
      data = {
        features: controls.memberFailure === 'malformed' ? [] : controls.memberFeatures,
        version: 1,
        links: [],
        can_teach: canTeach,
      };
    } else if (rpc === 'get_account_access') {
      if (adminRpcMissing)
        return route.fulfill({
          status: 404,
          json: {
            code: 'PGRST202',
            message:
              'Could not find the function public.get_account_access(p_account) in the schema cache',
          },
        });
      if (controls.accountGates.has(body.p_account))
        await controls.accountGates.get(body.p_account);
      data = records.get(body.p_account);
    } else if (
      [
        'save_account_access',
        'link_account',
        'unlink_account',
        'link_account_student',
        'unlink_account_student',
      ].includes(rpc)
    ) {
      writes.push({ rpc, ...body });
      const record = records.get(body.p_account);
      if (!record || body.p_version !== record.version)
        return route.fulfill({ status: 409, json: { message: 'This account changed elsewhere.' } });
      if (rpc === 'save_account_access') {
        if (controls.saveFailures-- > 0)
          return route.fulfill({
            status: 503,
            json: { message: 'This save could not be confirmed.' },
          });
        record.features = structuredClone(body.p_features);
      } else if (rpc === 'link_account') {
        record.links.push({
          id: id(linkNumber++),
          account_id: body.p_linked_account,
          display_name: rows.find((row) => row.id === body.p_linked_account)?.display_name,
          relationship: body.p_relationship,
        });
      } else if (rpc === 'unlink_account')
        record.links = record.links.filter((link) => link.id !== body.p_link_id);
      else if (rpc === 'link_account_student') {
        record.student_links.push({
          student_id: body.p_student,
          display_name: students.find((student) => student.student_id === body.p_student)
            ?.display_name,
          kind: 'guardian',
          relationship: body.p_relationship,
          removable: true,
        });
      } else {
        const existing = record.student_links.find((link) => link.student_id === body.p_student);
        if (existing?.removable !== true)
          return route.fulfill({ status: 403, json: { message: 'Primary links are protected.' } });
        record.student_links = record.student_links.filter(
          (link) => link.student_id !== body.p_student,
        );
      }
      record.version += 1;
      data = record;
    } else if (rpc === 'list_account_link_students')
      data = students.filter((student) =>
        student.display_name.toLowerCase().includes(body.p_search.toLowerCase()),
      );
    else if (rpc === 'owner_account_roster')
      data = rows.map((row) => ({ ...row, email: `${row.id.slice(-2)}@example.invalid` }));
    else if (path.endsWith('/profiles')) data = rows;
    else if (path.endsWith('/functions/v1/manage-user')) {
      if (body.action === 'list_access_requests')
        data = { ok: true, requests: [], count: 0, offset: 0, limit: 25, has_more: false };
      else {
        writes.push({ rpc: 'manage-user', ...body });
        data = { ok: true };
      }
    } else if (rpc === 'get_learning_access') data = true;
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
    else if (rpc === 'list_fee_requests') data = { rows: [], total: 0 };
    else if (path.endsWith('/learning_courses')) data = canTeach ? [course, otherCourse] : [course];
    else if (path.endsWith('/learning_staff'))
      data = canTeach ? [{ course_id: course.id, user_id: actor.id, role: 'teacher' }] : [];
    else if (path.endsWith('/learning_students'))
      data = [
        {
          id: students[0].student_id,
          display_name: students[0].display_name,
          guardian_id: actor.id,
        },
      ];
    else if (path.endsWith('/learning_enrolments'))
      data = [{ course_id: course.id, student_id: students[0].student_id, active: true }];
    else if (path.endsWith('/learning_sessions')) data = [session];
    else if (path.endsWith('/learning_attendance'))
      data = [{ session_id: session.id, student_id: students[0].student_id, status: 'present' }];
    else if (path.endsWith('/learning_records'))
      data = [
        {
          id: id(32),
          course_id: course.id,
          student_id: students[0].student_id,
          published: true,
          title: 'Published progress fixture',
          body: 'Previously shared assessment',
          kind: 'progress',
        },
      ];
    await route.fulfill({ json: data });
  });
  const admin = destination.startsWith('/admin');
  await page.goto(admin ? '/admin/login' : destination);
  await page.getByLabel('Username or email address', { exact: true }).fill('person@example.invalid');
  await page.getByLabel('Password', { exact: true }).fill('Local testing passphrase');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  if (admin) {
    await expect(page.locator('.admin-toolbar')).toBeVisible();
    await page.goto(destination);
    await expect(page.getByRole('list', { name: 'Account names' })).toBeVisible();
  } else
    await expect(
      page.getByRole('heading', { name: 'My JIC', level: 1, exact: true }),
    ).toBeVisible();
  return { writes, reads, errors, records, controls };
}

async function selectPerson(page, person = amina) {
  await page
    .getByRole('list', { name: 'Account names' })
    .getByRole('button', { name: person.display_name, exact: true })
    .click();
  const editor = page.getByRole('region', {
    name: 'Account sections and linked accounts',
    exact: true,
  });
  await expect(editor.getByRole('group', { name: 'Visible account sections' })).toBeEnabled();
  return editor;
}

for (const width of [320, 1280]) {
  test(`a named account saves selected section contents and parent visibility at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const evidence = await openFixture(page, {
      records: { [amina.id]: { features: { personal: false, 'learning.attendance': false } } },
    });
    const editor = await selectPerson(page);
    await expect(
      editor.getByRole('checkbox', { name: 'Personal plans', exact: true }),
    ).not.toBeChecked();
    await expect(editor.locator('.account-section-contents')).toHaveCount(0);
    await editor.getByRole('checkbox', { name: 'Personal plans', exact: true }).check();
    await editor.getByRole('checkbox', { name: 'Qur’an reading', exact: true }).uncheck();
    await expect(
      editor.getByRole('checkbox', { name: 'Rijāl ul-Fajr progress', exact: true }),
    ).toBeChecked();
    await editor.locator('.account-links-panel > summary').click();
    await expect(
      editor.getByRole('button', { name: 'Link an account', exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Back to accounts', exact: true }),
    ).toBeDisabled();
    expect(evidence.writes).toEqual([]);
    await editor.getByRole('button', { name: 'Save account sections', exact: true }).click();
    await expect(editor.getByRole('status')).toHaveText('Account sections saved.');
    expect(evidence.writes).toEqual([
      {
        rpc: 'save_account_access',
        p_account: amina.id,
        p_version: 7,
        p_features: { personal: true, 'learning.attendance': false, 'personal.quran': false },
      },
    ]);
    await editor
      .getByRole('button', { name: 'Choose contents for Madrasah and learning', exact: true })
      .click();
    await expect(
      editor.getByRole('checkbox', { name: 'Attendance', exact: true }),
    ).not.toBeChecked();
    await editor.getByRole('checkbox', { name: 'Attendance', exact: true }).check();
    await editor.getByRole('checkbox', { name: 'Madrasah and learning', exact: true }).uncheck();
    await expect(editor.getByRole('checkbox', { name: 'Attendance', exact: true })).toHaveCount(0);
    await expect(
      editor.getByRole('button', {
        name: 'Choose contents for Madrasah and learning',
        exact: true,
      }),
    ).toBeDisabled();
    await editor.getByRole('button', { name: 'Save account sections', exact: true }).click();
    await expect(editor.getByRole('status')).toHaveText('Account sections saved.');
    expect(evidence.writes[1]).toEqual({
      rpc: 'save_account_access',
      p_account: amina.id,
      p_version: 8,
      p_features: {
        personal: true,
        'learning.attendance': true,
        'personal.quran': false,
        learning: false,
      },
    });
    await expect(page.getByRole('button', { name: 'Back to accounts', exact: true })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: testInfo.outputPath('account-sections.png'), fullPage: true });
    expect(evidence.errors).toEqual([]);
  });
}

test('a failed section save retains the draft and retries the same target and version', async ({
  page,
}) => {
  const evidence = await openFixture(page, { saveFailures: 1 });
  const editor = await selectPerson(page);
  await editor
    .getByRole('button', { name: 'Choose contents for Personal plans', exact: true })
    .click();
  await editor.getByRole('checkbox', { name: 'Qada tracker', exact: true }).uncheck();
  await editor.getByRole('button', { name: 'Save account sections', exact: true }).click();
  await expect(editor.getByRole('alert')).toHaveText('This save could not be confirmed.');
  await expect(
    editor.getByRole('checkbox', { name: 'Qada tracker', exact: true }),
  ).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Back to accounts', exact: true })).toBeDisabled();
  await expect(editor.getByRole('button', { name: 'Reload sections', exact: true })).toHaveCount(0);
  await editor.getByRole('button', { name: 'Save account sections', exact: true }).click();
  await expect(editor.getByRole('status')).toHaveText('Account sections saved.');
  expect(evidence.writes).toEqual(
    Array.from({ length: 2 }, () => ({
      rpc: 'save_account_access',
      p_account: amina.id,
      p_version: 7,
      p_features: { 'personal.qada': false },
    })),
  );
  await expect(page.getByRole('button', { name: 'Back to accounts', exact: true })).toBeEnabled();
  expect(evidence.errors).toEqual([]);
});

test('family connections and madrasah guardian links use separate actions and protect primary links', async ({
  page,
}) => {
  const primary = {
    ...students[0],
    kind: 'primary_guardian',
    relationship: 'Primary guardian',
    removable: false,
  };
  const evidence = await openFixture(page, {
    records: { [amina.id]: { version: 5, student_links: [primary] } },
  });
  const editor = await selectPerson(page);
  await editor.locator('.account-links-panel > summary').click();
  await expect(editor.getByText('Primary pupil', { exact: true })).toBeVisible();
  await expect(
    editor.getByRole('button', { name: 'Remove guardian link to Primary pupil', exact: true }),
  ).toHaveCount(0);
  await editor.getByRole('button', { name: 'Link an account', exact: true }).click();
  await editor.getByLabel('Find a name', { exact: true }).fill('Bilal');
  await editor.getByRole('combobox', { name: 'Account', exact: true }).selectOption(bilal.id);
  await editor
    .getByRole('combobox', { name: 'The linked person is their', exact: true })
    .selectOption('child');
  await editor.getByRole('button', { name: 'Save account link', exact: true }).click();
  await expect(editor.getByRole('status')).toHaveText('Accounts linked.');
  expect(evidence.records.get(amina.id).student_links).toEqual([primary]);
  await expect(
    editor.getByRole('button', { name: 'Remove link to Bilal Ahmed', exact: true }),
  ).toBeVisible();
  await editor.getByRole('button', { name: 'Link a madrasah student', exact: true }).click();
  await editor.getByLabel('Student name', { exact: true }).fill('Safiya');
  await editor.getByRole('button', { name: 'Find students', exact: true }).click();
  await editor
    .getByRole('combobox', { name: 'Student', exact: true })
    .selectOption(students[1].student_id);
  await editor
    .getByRole('combobox', { name: 'This account is the student’s', exact: true })
    .selectOption('parent');
  await editor.getByRole('button', { name: 'Save guardian link', exact: true }).click();
  await expect(editor.getByRole('status')).toHaveText('Madrasah guardian link saved.');
  await editor
    .getByRole('button', { name: 'Remove guardian link to Safiya Yusuf', exact: true })
    .click();
  await expect(editor.getByRole('status')).toHaveText('Guardian link removed.');
  await expect(editor.getByText('Primary pupil', { exact: true })).toBeVisible();
  await editor.getByRole('button', { name: 'Remove link to Bilal Ahmed', exact: true }).click();
  await expect(editor.getByRole('status')).toHaveText('Account link removed.');
  expect(evidence.writes).toEqual([
    {
      rpc: 'link_account',
      p_account: amina.id,
      p_version: 5,
      p_linked_account: bilal.id,
      p_relationship: 'child',
    },
    {
      rpc: 'link_account_student',
      p_account: amina.id,
      p_version: 6,
      p_student: students[1].student_id,
      p_relationship: 'parent',
    },
    {
      rpc: 'unlink_account_student',
      p_account: amina.id,
      p_version: 7,
      p_student: students[1].student_id,
    },
    { rpc: 'unlink_account', p_account: amina.id, p_version: 8, p_link_id: id(50) },
  ]);
  expect(evidence.records.get(amina.id)).toMatchObject({
    links: [],
    student_links: [primary],
    version: 9,
  });
  expect(
    evidence.reads
      .filter(({ rpc }) => rpc === 'list_account_link_students')
      .map(({ body }) => body),
  ).toEqual([{ p_search: 'Safiya' }]);
  expect(evidence.errors).toEqual([]);
});

test('a people manager can see family links without receiving guardian management controls', async ({
  page,
}) => {
  const actor = account(9, 'People manager', { permissions: ['users'] });
  const evidence = await openFixture(page, { actor });
  const editor = await selectPerson(page);
  await editor.locator('.account-links-panel > summary').click();
  await expect(editor.getByRole('button', { name: 'Link an account', exact: true })).toBeEnabled();
  await expect(
    editor.getByRole('button', { name: 'Link a madrasah student', exact: true }),
  ).toHaveCount(0);
  expect(
    evidence.reads.some(({ rpc }) =>
      ['owner_account_roster', 'list_account_link_students'].includes(rpc),
    ),
  ).toBe(false);
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('opening another name hides the previous account sections and links until its own read finishes', async ({
  page,
}) => {
  const evidence = await openFixture(page, {
    records: {
      [amina.id]: {
        features: { personal: false },
        links: [
          {
            id: id(60),
            account_id: farah.id,
            display_name: farah.display_name,
            relationship: 'family',
          },
        ],
      },
      [bilal.id]: { features: { learning: false } },
    },
  });
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  evidence.controls.accountGates.set(bilal.id, gate);
  let editor = await selectPerson(page);
  await editor.locator('.account-links-panel > summary').click();
  await expect(editor.getByText(farah.display_name, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to accounts', exact: true }).click();
  await page
    .getByRole('list', { name: 'Account names' })
    .getByRole('button', { name: bilal.display_name, exact: true })
    .click();
  editor = page.getByRole('region', { name: 'Account sections and linked accounts', exact: true });
  await expect(editor.getByRole('status')).toHaveText('Loading account sections…');
  await expect(editor.getByRole('checkbox')).toHaveCount(0);
  await expect(editor.getByText(farah.display_name, { exact: true })).toHaveCount(0);
  release();
  await expect(editor.getByRole('checkbox', { name: 'Personal plans', exact: true })).toBeChecked();
  await expect(
    editor.getByRole('checkbox', { name: 'Madrasah and learning', exact: true }),
  ).not.toBeChecked();
  await editor.locator('.account-links-panel > summary').click();
  await expect(editor.getByText('No accounts linked yet.', { exact: true })).toBeVisible();
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('member section settings remove navigation and block direct forms, plans and learning views', async ({
  page,
}) => {
  const evidence = await openFixture(page, {
    actor: amina,
    destination: '/portal?view=quran',
    memberFeatures: {
      personal: false,
      learning: false,
      forms: false,
      finance: false,
      certificates: false,
      work: false,
    },
  });
  const home = page.getByRole('main', { name: 'My JIC member home', exact: true });
  await expect(home).toBeVisible();
  await expect(home.getByRole('button', { name: 'Today', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(home.getByRole('button', { name: 'My plans', exact: true })).toHaveCount(0);
  await expect(home.getByRole('button', { name: 'Activities', exact: true })).toHaveCount(0);
  await expect(home.getByRole('navigation', { name: 'Personal plans', exact: true })).toHaveCount(
    0,
  );
  await expect(home.getByRole('link', { name: 'Forms & replies', exact: true })).toHaveCount(0);
  await expect(home.getByRole('link', { name: 'Invoices & payments', exact: true })).toHaveCount(0);
  await expect(home.getByRole('link', { name: 'My certificates', exact: true })).toHaveCount(0);
  await page.goto('/portal?tab=forms&mine=true');
  await expect(
    page.getByRole('heading', {
      name: 'This section is not enabled for your account',
      exact: true,
    }),
  ).toBeVisible();
  expect(evidence.reads.some(({ rpc }) => rpc === 'list_public_forms')).toBe(false);
  await page.goto('/portal?tab=learning');
  await expect(
    page.getByText(
      'No learning sections are enabled for this account. Contact the office if you need access.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Learning areas', exact: true }).getByRole('link'),
  ).toHaveCount(0);
  await expect(page.locator('.learning-workspace')).toHaveCount(0);
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('a teacher with personal learning disabled can navigate to their assigned teaching course', async ({
  page,
}) => {
  const evidence = await openFixture(page, {
    actor: { ...amina, staff_kinds: ['teacher'] },
    destination: '/portal',
    canTeach: true,
    memberFeatures: { learning: false, finance: false },
  });
  const home = page.getByRole('main', { name: 'My JIC member home', exact: true });
  await home.getByRole('link', { name: 'Learning & teaching', exact: true }).click();
  await expect(page).toHaveURL(/\/portal\?tab=learning$/);
  const areas = page.getByRole('navigation', { name: 'Learning areas', exact: true });
  await expect(areas.getByRole('link')).toHaveText(['Learning & teaching']);
  await page
    .getByRole('combobox', { name: 'Learning area', exact: true })
    .selectOption('madrassah');
  const courses = page.getByRole('combobox', { name: 'Course', exact: true });
  await expect(courses.getByRole('option', { name: otherCourse.title, exact: true })).toHaveCount(
    0,
  );
  await courses.selectOption(course.id);
  await expect(page.getByRole('heading', { name: course.title, exact: true })).toBeVisible();
  const sections = page.getByRole('tablist', { name: 'Course sections' });
  await expect(sections.getByRole('tab', { name: 'Progress & plans', exact: true })).toBeVisible();
  await expect(sections.getByRole('tab', { name: 'Attendance', exact: true })).toBeVisible();
  await expect(sections.getByRole('tab', { name: 'Fees', exact: true })).toHaveCount(0);
  expect(evidence.reads.some(({ path }) => path.endsWith('/learning_staff'))).toBe(true);
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('a parent with learning disabled can open enabled fees from the learning shortcut', async ({
  page,
}) => {
  const evidence = await openFixture(page, {
    actor: { ...amina, member_kind: 'parent_guardian' },
    destination: '/portal',
    memberFeatures: { learning: false, 'finance.invoices': true },
  });
  const home = page.getByRole('main', { name: 'My JIC member home', exact: true });
  await home.getByRole('link', { name: 'Learning & fees', exact: true }).click();
  await expect(page).toHaveURL(/\/portal\?tab=learning$/);
  const areas = page.getByRole('navigation', { name: 'Learning areas', exact: true });
  await expect(areas.getByRole('link')).toHaveText(['Fees & receipts']);
  await expect(areas.getByRole('link', { name: 'Fees & receipts', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(
    page.getByRole('heading', { name: 'Fees and payment records', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('No payment requests match this view.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'My family', exact: true })).toHaveCount(0);
  await expect(page.getByRole('tablist', { name: 'Course sections' })).toHaveCount(0);
  expect(evidence.reads.some(({ rpc }) => rpc === 'list_fee_requests')).toBe(true);
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('a member sees only enabled learning contents even from a hidden family-view URL', async ({
  page,
}) => {
  const evidence = await openFixture(page, {
    actor: amina,
    destination: `/portal?tab=family&view=attendance&student=${students[0].student_id}`,
    memberFeatures: {
      'learning.attendance': false,
      'learning.records': false,
      'learning.resources': false,
      'learning.meetings': false,
      finance: false,
    },
  });
  const family = page.getByRole('region', { name: 'My family', exact: true });
  await expect(family).toBeVisible();
  await expect(
    family.getByRole('navigation', { name: 'Family information' }).getByRole('button'),
  ).toHaveText(['Classes & timetable']);
  await expect(
    family.getByRole('heading', { name: 'Classes & timetable', exact: true }),
  ).toBeVisible();
  await expect(
    family.getByRole('heading', { name: 'Recorded attendance', exact: true }),
  ).toHaveCount(0);
  await expect(family).not.toContainText('Previously shared assessment');
  await page.goto('/portal?tab=learning');
  await page
    .getByRole('combobox', { name: 'Learning area', exact: true })
    .selectOption('madrassah');
  await page.getByRole('combobox', { name: 'Course', exact: true }).selectOption(course.id);
  await expect(page.getByRole('tablist', { name: 'Course sections' }).getByRole('tab')).toHaveText([
    'Classes & timetable',
  ]);
  await expect(
    page.getByRole('tabpanel', { name: 'Classes & timetable', exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('#learning-panel-attendance, #learning-panel-progress, #learning-panel-resources'),
  ).toHaveCount(0);
  await expect(page.locator('.learning-course')).not.toContainText('Previously shared assessment');
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('an explicitly missing personal-section RPC keeps the existing member home usable', async ({
  page,
}) => {
  const evidence = await openFixture(page, {
    actor: amina,
    destination: '/portal',
    memberFailure: 'missing',
  });
  const home = page.getByRole('main', { name: 'My JIC member home', exact: true });
  await expect(home).toBeVisible();
  await expect(home.getByRole('button', { name: 'My plans', exact: true })).toBeEnabled();
  await expect(home.getByRole('link', { name: 'Forms & replies', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await home.getByRole('button', { name: 'Account & family', exact: true }).click();
  await expect(home.getByRole('heading', { name: 'Account & family', exact: true })).toBeVisible();
  expect(evidence.reads.some(({ rpc }) => rpc === 'get_my_account_access')).toBe(true);
  expect(evidence.reads.some(({ rpc }) => rpc === 'my_member_home')).toBe(true);
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('missing admin section RPC shows the pending update without exposing mutable section controls', async ({
  page,
}) => {
  const evidence = await openFixture(page, { adminRpcMissing: true });
  await page
    .getByRole('list', { name: 'Account names' })
    .getByRole('button', { name: amina.display_name, exact: true })
    .click();
  const person = page.getByRole('region', {
    name: `Account for ${amina.display_name}`,
    exact: true,
  });
  const editor = person.getByRole('region', {
    name: 'Account sections and linked accounts',
    exact: true,
  });
  await expect(editor).toContainText('awaiting the database update');
  await expect(editor.getByRole('checkbox')).toHaveCount(0);
  await expect(
    editor.getByRole('button', { name: 'Save account sections', exact: true }),
  ).toHaveCount(0);
  await expect(editor.locator('.account-links-panel')).toHaveCount(0);
  await expect(editor.getByRole('alert')).toHaveCount(0);
  await person.locator('.account-details-section > summary').click();
  await expect(person.getByLabel('Name', { exact: true })).toBeEnabled();
  await person.locator('.account-staff-tools > summary').click();
  await person
    .locator('.admin-permission-group > summary')
    .filter({ hasText: 'Prayer times' })
    .click();
  await expect(
    person.getByRole('checkbox', { name: 'Prayer timetable', exact: true }),
  ).toBeEnabled();
  await expect(person.getByRole('button', { name: 'Back to accounts', exact: true })).toBeEnabled();
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

for (const failure of ['network', 'malformed']) {
  test(`member sections fail closed on a ${failure} response and can be retried`, async ({
    page,
  }) => {
    const evidence = await openFixture(page, {
      actor: amina,
      destination: '/portal',
      memberFailure: failure,
    });
    await expect(page.getByRole('alert')).toContainText(
      'Your account sections could not be loaded. Please try again.',
    );
    await expect(page.getByRole('main', { name: 'My JIC member home', exact: true })).toHaveCount(
      0,
    );
    expect(
      evidence.reads.some(({ rpc }) =>
        ['my_member_home', 'read_member_journey', 'list_public_forms'].includes(rpc),
      ),
    ).toBe(false);
    evidence.controls.memberFailure = '';
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.getByRole('main', { name: 'My JIC member home', exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect.poll(() => evidence.reads.some(({ rpc }) => rpc === 'my_member_home')).toBe(true);
    expect(evidence.writes).toEqual([]);
    expect(evidence.errors).toEqual([]);
  });
}

test('My JIC switches between overlapping role hubs without inventing access', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const actor = account(6, 'Mixed roles fixture', {
    staff_kinds: ['volunteer', 'teacher', 'treasurer'],
  });
  const state = await openFixture(page, { actor, canTeach: true, destination: '/portal' });
  const hubs = page.getByRole('navigation', { name: 'Your hubs', exact: true });
  await expect(hubs.getByRole('link').locator('strong')).toHaveText([
    'Member Hub',
    'Staff Hub',
    'Volunteer Hub',
    'Committee Hub',
    'Learning Hub',
    'Teacher Hub',
  ]);
  await hubs.getByRole('link', { name: 'Staff Hub' }).click();
  await expect(page.getByRole('link', { name: /My classes & teaching/ })).toBeVisible();
  await hubs.getByRole('link', { name: 'Volunteer Hub' }).click();
  await expect(page.getByRole('link', { name: /Volunteer opportunities/ })).toBeVisible();
  await hubs.getByRole('link', { name: 'Committee Hub' }).click();
  await expect(page.getByRole('heading', { name: 'Committee Hub', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /Finance/, exact: false })).toHaveCount(0);
  await expect(page.locator('.portal-hub-panel').getByText('Treasurer', { exact: true })).toBeVisible();
  await hubs.getByRole('link', { name: 'Learning Hub', exact: true }).click();
  await expect(page.getByRole('link', { name: /Madrasah information/ })).toBeVisible();
  await hubs.getByRole('link', { name: 'Teacher Hub', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Teacher Hub', exact: true })).toBeVisible();
  await expect(page.locator('.portal-hub-panel').getByRole('link', { name: /My classes & teaching/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  expect(state.writes).toEqual([]);
});

test('an admin-hidden hub cannot be opened by a saved URL', async ({ page }) => {
  const actor = account(6, 'Hidden hub fixture', {
    staff_kinds: ['volunteer', 'secretary'],
  });
  await openFixture(page, {
    actor,
    memberFeatures: { 'hubs.committee': false },
    destination: '/portal?hub=committee',
  });
  const hubs = page.getByRole('navigation', { name: 'Your hubs', exact: true });
  await expect(hubs.getByRole('link', { name: 'Volunteer Hub' })).toBeVisible();
  await expect(hubs.getByRole('link', { name: 'Committee Hub' })).toHaveCount(0);
  await expect(page.getByText('This hub is not available to your account.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Committee Hub', exact: true })).toHaveCount(0);
});
