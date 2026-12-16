import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import * as icons from 'lucide-react';
import * as experience from '../src/features/access/accountExperience.js';
import * as model from '../src/features/fajr-club/model.js';
import * as attendance from '../src/features/fajr-club/attendanceModel.js';

const source = readFileSync(
  new URL('../src/features/fajr-club/FajrAttendance.jsx', import.meta.url),
  'utf8',
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    jsx: ts.JsxEmit.React,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  },
}).outputText;

function deniedProfile(suppliedSubject) {
  const state = [
    'linked-child',
    {
      identity: 'parent:self',
      data: {
        display_name: 'Parent attendance',
        profiles: [{ id: 'self', display_name: 'My attendance' }],
        seasons: [
          {
            id: 'winter',
            title: 'Winter mornings',
            starts_on: '2026-12-19',
            ends_on: '2027-01-03',
          },
        ],
        sessions: [{ id: 'morning', season_id: 'winter', date: '2026-12-19' }],
        attendance: [{ session_id: 'morning', status: 'verified' }],
      },
    },
    false,
    'Attendance is unavailable right now. Please refresh or ask the club team.',
  ];
  let hook = 0;
  const dependencies = {
    react: {
      ...React,
      useState(initial) {
        const index = hook++;
        if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
        return [
          state[index],
          (value) => {
            state[index] = typeof value === 'function' ? value(state[index]) : value;
          },
        ];
      },
      useRef: (current) => ({ current }),
      useCallback: (callback) => callback,
      useEffect: () => {},
    },
    'lucide-react': icons,
    'react-router-dom': { useLocation: () => ({ pathname: '/fajr-club', search: '' }) },
    '@/context/AuthContext': {
      useAuth: () => ({
        user: { id: 'parent' },
        profile: { is_active: true },
        accountAccess: { ready: true, features: { 'personal.fajr': true } },
      }),
    },
    '@/features/portal/useConnectedAccess': () => ({ ready: false }),
    '@/features/access/accountExperience': experience,
    '@/lib/supabaseClient': { supabase: {} },
    '@/components/icons/JicTopicIcon': () => null,
    './model': model,
    './attendanceModel': attendance,
    './FajrQr': () => null,
    './FajrDialog': () => null,
    './attendance.css': {},
  };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', 'window', compiled)(
    (name) => {
      assert.ok(name in dependencies, `Unknown dependency ${name}`);
      return dependencies[name];
    },
    module,
    module.exports,
    { location: { origin: 'https://jicmasjid.org' } },
  );
  return () => {
    hook = 0;
    const tree = module.exports.default({ subject: suppliedSubject });
    return { tree, html: renderToStaticMarkup(tree) };
  };
}

function buttons(tree) {
  if (!React.isValidElement(tree)) return [];
  return [
    ...(tree.type === 'button' ? [tree] : []),
    ...React.Children.toArray(tree.props.children).flatMap(buttons),
  ];
}

test('a denied public child profile hides old records and offers a working return to own attendance', () => {
  const render = deniedProfile();
  const denied = render();
  assert.match(denied.html, /role="alert"/);
  assert.doesNotMatch(denied.html, /Parent attendance|fajr-attendance-badge/);
  const recovery = buttons(denied.tree).find((button) => button.props.children === 'My attendance');
  assert.ok(recovery, 'A denied public child profile needs a return to My attendance');
  assert.equal(recovery.props.disabled, false);
  recovery.props.onClick();
  const own = render();
  assert.match(own.html, /Parent attendance/);
  assert.match(own.html, /fajr-attendance-badge/);
  assert.equal(
    buttons(own.tree).some((button) => button.props.children === 'My attendance'),
    false,
  );
});

test('a denied MemberHome subject keeps recovery with its parent profile selector', () => {
  const { tree, html } = deniedProfile('linked-child')();
  assert.match(html, /role="alert"/);
  assert.doesNotMatch(html, /Parent attendance|fajr-attendance-badge/);
  assert.equal(
    buttons(tree).some((button) => button.props.children === 'My attendance'),
    false,
  );
});
