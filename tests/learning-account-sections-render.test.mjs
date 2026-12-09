import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as icons from 'lucide-react';
import * as experience from '../src/features/access/accountExperience.js';
import { ACCOUNT_SECTIONS } from '../src/features/access/accountSections.js';
import * as portalModel from '../src/features/portal/model.js';

const noop = () => {};
const compile = (file, dependencies, document) => {
  const compiled = ts.transpileModule(
    readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'),
    {
      compilerOptions: {
        jsx: ts.JsxEmit.React,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    },
  ).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', 'document', compiled)(
    (name) => {
      assert.ok(name in dependencies, `Unknown dependency ${name}`);
      return dependencies[name];
    },
    mod,
    mod.exports,
    document,
  );
  return mod.exports;
};

const member = (features = {}, extra = {}) => ({
  user: { id: 'parent' },
  profile: { is_active: true },
  isOwner: false,
  can: () => false,
  accountAccess: { ready: true, loading: false, error: null, features },
  ...extra,
});
const hidden = Object.fromEntries([
  ...ACCOUNT_SECTIONS.find(({ id }) => id === 'learning').features.map(({ key }) => [key, false]),
  ['finance.invoices', false],
]);
const only = (key) => ({ ...hidden, [key]: true });
const data = {
  ...portalModel.emptyPortalData(),
  learning_courses: [
    { id: 'course-one', title: 'Linked course', department: 'adult' },
    { id: 'course-two', title: 'Another course', department: 'adult' },
  ],
  learning_students: [{ id: 'pupil', display_name: 'Linked pupil', guardian_id: 'parent' }],
  learning_enrolments: [
    { course_id: 'course-one', student_id: 'pupil', active: true },
    { course_id: 'course-two', student_id: 'pupil', active: true },
  ],
  learning_sessions: [
    {
      id: 'session',
      course_id: 'course-one',
      title: 'Scheduled lesson',
      starts_at: '2027-01-12T16:00:00Z',
    },
  ],
  learning_attendance: [{ session_id: 'session', student_id: 'pupil', status: 'present' }],
  learning_records: [
    {
      id: 'record',
      course_id: 'course-one',
      student_id: 'pupil',
      title: 'Private progress detail',
      kind: 'plan',
      body: 'Learning notes',
      published: true,
    },
  ],
  learning_meetings: [
    {
      id: 'meeting',
      course_id: 'course-one',
      student_id: 'pupil',
      notes: 'Private meeting detail',
      status: 'requested',
    },
  ],
  student_contributions: [
    {
      id: 'work',
      course_id: 'course-one',
      student_id: 'pupil',
      title: 'Private pupil writing',
      body: 'Writing notes',
    },
  ],
};

function fixtures() {
  const mounts = { resources: [], fees: [] };
  const Resources = (props) => {
    mounts.resources.push(props);
    return React.createElement('aside', { 'data-resources': props.courseId }, 'Course resources');
  };
  const Fees = (props) => {
    mounts.fees.push(props);
    return React.createElement('aside', { 'data-fees': props.studentId }, 'Course fees');
  };
  const common = {
    react: React,
    '@/lib/supabaseClient': { supabase: {} },
    '@/features/access/accountExperience': experience,
  };
  return { mounts, Resources, Fees, common };
}

function renderLearning(auth, options = {}) {
  const fixture = fixtures();
  const state = [
    options.panel || 'progress',
    'adult',
    options.course || 'course-one',
    'pupil',
    'progress',
  ];
  let hook = 0;
  const react = {
    ...React,
    useState: (initial) => React.useState(hook < state.length ? state[hook++] : initial),
  };
  const tabs = compile('src/components/workspace/LearningTabs.jsx', {
    react: React,
    'lucide-react': icons,
  }).default;
  const shared = compile('src/components/workspace/shared.jsx', { react: React });
  const module = compile('src/components/workspace/Learning.jsx', {
    ...fixture.common,
    react,
    './LearningResources': fixture.Resources,
    './FeeLedger': fixture.Fees,
    './LearningTabs': tabs,
    './shared': shared,
  });
  const html = renderToStaticMarkup(
    React.createElement(module.default, {
      data: options.data || data,
      auth,
      reload: noop,
      onError: noop,
    }),
  );
  return { html, mounts: fixture.mounts, module };
}

function renderFamily(auth, requested = 'progress', extra = {}) {
  const fixture = fixtures();
  const params = new URLSearchParams({ view: requested, student: 'pupil', course: 'course-one' });
  const module = compile('src/features/portal/FamilyDashboard.jsx', {
    ...fixture.common,
    'react-router-dom': { useSearchParams: () => [params, noop] },
    '@/components/workspace/LearningResources': fixture.Resources,
    '@/components/workspace/FeeLedger': fixture.Fees,
    './model': portalModel,
  });
  const html = renderToStaticMarkup(
    React.createElement(module.default, {
      data,
      auth,
      reload: noop,
      ...extra,
    }),
  );
  return { html, mounts: fixture.mounts, module };
}

const renderedPanels = (html) =>
  [...html.matchAll(/<section id="learning-panel-([^"]+)"/g)].map((match) => match[1]);
const selectedTab = (html, id) =>
  assert.match(
    html,
    new RegExp(`id="learning-tab-${id}"[^>]*aria-selected="true"[^>]*tabindex="0"`),
  );

test('records-only learning keeps course context and never mounts disabled content', () => {
  const { html, mounts } = renderLearning(member(only('learning.records')));
  assert.deepEqual(renderedPanels(html), ['progress']);
  selectedTab(html, 'progress');
  assert.match(html, /Linked course|Private progress detail|Mark plan complete/);
  assert.doesNotMatch(
    html,
    /Private meeting detail|Request a meeting|Private pupil writing|Save register|Scheduled lesson/,
  );
  assert.deepEqual(mounts, { resources: [], fees: [] });
});

test('classes and attendance are independent and stale hidden selections fall back', () => {
  const classes = renderLearning(member(only('learning.classes')), { panel: 'meetings' });
  assert.deepEqual(renderedPanels(classes.html), ['classes']);
  selectedTab(classes.html, 'classes');
  assert.match(classes.html, /Scheduled lesson/);
  assert.doesNotMatch(classes.html, /present|Private progress detail|Request a meeting/);
  const attendance = renderLearning(member(only('learning.attendance')));
  assert.deepEqual(renderedPanels(attendance.html), ['attendance']);
  selectedTab(attendance.html, 'attendance');
  assert.match(attendance.html, /Scheduled lesson|present/);
  assert.doesNotMatch(attendance.html, /Save register|Add a learning record/);
});

test('resources also control student work while fees use their own feature', () => {
  const resources = renderLearning(member(only('learning.resources')));
  assert.deepEqual(renderedPanels(resources.html), ['resources', 'work']);
  selectedTab(resources.html, 'resources');
  assert.match(resources.html, /Private pupil writing|Share your writing/);
  assert.equal(resources.mounts.resources.length, 1);
  assert.equal(resources.mounts.fees.length, 0);
  const fees = renderLearning(member({ learning: false, 'finance.invoices': true }));
  assert.deepEqual(renderedPanels(fees.html), ['fees']);
  selectedTab(fees.html, 'fees');
  assert.equal(fees.mounts.resources.length, 0);
  assert.equal(fees.mounts.fees.length, 1);
  assert.equal(fees.mounts.fees[0].canManage, false);
});

test('no enabled sections or unready account settings expose only the empty state', () => {
  for (const auth of [
    member(hidden),
    member({}, { accountAccess: { ready: false, loading: true } }),
    member({}, { profile: { is_active: false } }),
  ]) {
    const { html, mounts } = renderLearning(auth);
    assert.match(html, /No learning sections are enabled/);
    assert.doesNotMatch(html, /Linked pupil|Linked course|role="tab"|<form/);
    assert.deepEqual(mounts, { resources: [], fees: [] });
  }
});

test('assigned teaching survives personal restrictions only within the assigned course', () => {
  const teacherData = { ...data, learning_staff: [{ user_id: 'parent', course_id: 'course-one' }] };
  const teacher = renderLearning(member(hidden), { data: teacherData });
  assert.match(teacher.html, /Add a learning record|Save register|Approve and publish/);
  assert.equal(teacher.mounts.resources[0].canTeach, true);
  assert.equal(teacher.mounts.fees.length, 0);
  assert.doesNotMatch(teacher.html, /Another course/);
  const outside = renderLearning(member(hidden), { data: teacherData, course: 'course-two' });
  assert.deepEqual(renderedPanels(outside.html), []);
  assert.doesNotMatch(outside.html, /Add a learning record|Save register|Private progress detail/);
});

test('finance authority retains fee management without opening learning content', () => {
  const { html, mounts } = renderLearning(
    member(hidden, { can: (permission) => permission === 'finance' }),
  );
  assert.deepEqual(renderedPanels(html), ['fees']);
  assert.equal(mounts.fees[0].canManage, true);
  assert.equal(mounts.resources.length, 0);
});

test('family links respect each enabled leaf and refuse hidden view URLs', () => {
  for (const [feature, label, visibleText, hiddenText] of [
    ['learning.classes', 'Classes &amp; timetable', 'Scheduled lesson', 'present'],
    ['learning.records', 'Progress', 'Private progress detail', 'Private meeting detail'],
    ['learning.attendance', 'Attendance', 'present', 'Private progress detail'],
    ['learning.meetings', 'Meetings', 'Private meeting detail', 'Private progress detail'],
  ]) {
    const { html, mounts } = renderFamily(member(only(feature)), 'fees');
    assert.match(html, new RegExp(`aria-current="page">${label}</button>`));
    assert.match(html, new RegExp(visibleText));
    assert.doesNotMatch(html, new RegExp(hiddenText));
    if (feature !== 'learning.meetings')
      assert.doesNotMatch(html, /Request a meeting|Send meeting request/);
    assert.deepEqual(mounts, { resources: [], fees: [] });
  }
});

test('family resources and fees mount only their enabled service', () => {
  const resources = renderFamily(member(only('learning.resources')));
  assert.equal(resources.mounts.resources.length, 1);
  assert.equal(resources.mounts.fees.length, 0);
  assert.match(resources.html, /aria-current="page">Materials/);
  const fees = renderFamily(member({ learning: false, 'finance.invoices': true }));
  assert.equal(fees.mounts.resources.length, 0);
  assert.equal(fees.mounts.fees.length, 1);
  assert.match(fees.html, /aria-current="page">Fees/);
  assert.doesNotMatch(fees.html, /Private progress detail|Request a meeting/);
});

test('personal family view never gains teaching bypass and ignores disabled-area failures', () => {
  const closed = renderFamily(member(hidden, { isOwner: true }));
  assert.match(closed.html, /No family information sections are enabled/);
  assert.doesNotMatch(closed.html, /Linked pupil|<nav|<form/);
  assert.deepEqual(closed.mounts, { resources: [], fees: [] });
  const { html } = renderFamily(member(only('learning.records')), 'meetings', {
    failures: ['learning_meetings'],
  });
  assert.match(html, /Private progress detail/);
  assert.doesNotMatch(html, /Some family information could not be loaded|Request a meeting/);
});

test('restricted course tab keyboard navigation skips disabled panels and preserves default tabs', () => {
  const document = { activeElement: null };
  const changes = [];
  const Tabs = compile(
    'src/components/workspace/LearningTabs.jsx',
    {
      react: { ...React, useRef: () => ({ current: {} }) },
      'lucide-react': icons,
    },
    document,
  ).default;
  const tree = Tabs({
    value: 'progress',
    allowed: ['resources', 'meetings'],
    onChange: (id) => changes.push(id),
  });
  const buttons = tree.props.children;
  for (const button of buttons) {
    const node = {
      focus: () => {
        document.activeElement = node;
      },
    };
    button.ref(node);
    if (button.props.tabIndex === 0) node.focus();
  }
  assert.equal(buttons[0].props.id, 'learning-tab-resources');
  assert.equal(buttons[0].props['aria-selected'], true);
  for (const key of ['ArrowRight', 'ArrowRight', 'End', 'Home'])
    tree.props.onKeyDown({ key, preventDefault: noop });
  assert.deepEqual(changes, ['meetings', 'resources', 'meetings', 'resources']);
  const defaultTree = Tabs({ value: 'progress', onChange: noop });
  assert.equal(defaultTree.props.children.length, 6);
  assert.equal(Tabs({ value: 'progress', allowed: [], onChange: noop }), null);
});
