import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabaseClient';
import { CERTIFICATES_ENABLED } from '@/lib/certificates';
import { ADMIN_GROUPS, ADMIN_GROUP_HELP, ADMIN_SECTIONS } from '@/content/adminNavigation';
import { loadAdminOverview } from './overview';
import { findAdminTasks } from './taskNavigation';
import '@/styles/admin-overview.css';
import '@/styles/jic-admin-modern.css';
import './simple-admin-home.css';

export default function AdminOverview({ onChoose, icons, sections = ADMIN_SECTIONS }) {
  const auth = useAuth();
  const [search, setSearch] = useState('');
  const [area, setArea] = useState(null);
  const areaHeading = useRef(null);
  const previousArea = useRef(null);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState({ busy: true, data: {} });
  useEffect(() => {
    const controller = new AbortController();
    setResult({ busy: true, data: {} });
    loadAdminOverview(supabase, {
      can: auth.can,
      certificatesEnabled: CERTIFICATES_ENABLED,
      signal: controller.signal,
    }).then((data) => {
      if (!controller.signal.aborted) setResult({ busy: false, data });
    });
    return () => controller.abort();
  }, [auth.can, revision]);
  const tasks = findAdminTasks(sections, auth.can);
  const filtered = findAdminTasks(tasks, auth.can, search);
  const queues = [
    ...(auth.can('users')
      ? [
          {
            id: 'users',
            name: 'Account requests',
            action: 'Review accounts',
            view: 'requests',
            value: result.data.accounts?.value,
            failed: result.data.accounts?.error,
          },
        ]
      : []),
    ...(auth.can('forms')
      ? [
          {
            id: 'forms',
            name: 'Form responses',
            action: 'Open forms',
            value: result.data.forms?.value?.waiting,
            failed: result.data.forms?.error,
          },
        ]
      : []),
    ...(CERTIFICATES_ENABLED && auth.can('certificates')
      ? [
          {
            id: 'certificates',
            name: 'Certificate requests',
            action: 'Open certificates',
            value: result.data.certificates?.value,
            failed: result.data.certificates?.error,
          },
        ]
      : []),
  ];
  const unavailable = !result.busy && queues.some((item) => item.failed || item.value == null);
  const waiting = queues.reduce(
    (sum, item) => sum + (Number.isFinite(item.value) ? item.value : 0),
    0,
  );
  const searching = Boolean(search.trim());
  const focused = tasks.length <= 3;
  const areas = ADMIN_GROUPS.map((name) => ({
    name,
    tasks: tasks.filter((task) => task.group === name),
  })).filter((item) => item.tasks.length);
  const openedArea = !searching && areas.find((item) => item.name === area);
  useEffect(() => {
    if (area) areaHeading.current?.focus({ preventScroll: true });
    else if (previousArea.current)
      document.getElementById(previousArea.current)?.focus({ preventScroll: true });
  }, [area]);
  const renderTool = ({ id, name, description, view, tab, groupFilter }) => {
    const Icon = icons[id];
    return (
      <button
        key={id}
        className="admin-tool-tile"
        type="button"
        aria-label={name}
        aria-describedby={`admin-tool-help-${id}`}
        onClick={() => onChoose(id, { view, tab, group: groupFilter })}
      >
        <Icon size={38} aria-hidden="true" />
        <span>
          <strong>{name}</strong>
          <small id={`admin-tool-help-${id}`}>{description}</small>
        </span>
        <ChevronRight className="admin-tool-next" size={17} aria-hidden="true" />
      </button>
    );
  };
  return (
    <div className="admin-overview jic-admin-modern admin-home-simple">
      <section className="admin-welcome">
        <div>
          <h1>Staff home</h1>
          {auth.profile?.display_name && <p>{auth.profile.display_name}</p>}
          {auth.profile?.is_active && (
            <a className="admin-hub-link" href="/portal">
              My JIC · Your hubs <ChevronRight size={16} aria-hidden="true" />
            </a>
          )}
        </div>
        {!focused && (
          <label className="admin-tool-search">
            <Search size={18} aria-hidden="true" />
            <span className="sr-only">Find an admin task</span>
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setArea(null);
                previousArea.current = null;
              }}
              placeholder="Search admin…"
              aria-describedby={searching ? 'admin-task-search-result' : undefined}
            />
          </label>
        )}
      </section>
      {queues.length > 0 && !searching && !openedArea && (
        <details className="admin-review-queue">
          <summary>
            <span>Needs attention</span>
            <strong>
              {result.busy
                ? 'Checking…'
                : unavailable
                  ? 'Check totals'
                  : waiting
                    ? `${waiting} to review`
                    : 'Up to date'}
            </strong>
            <ChevronDown size={17} aria-hidden="true" />
          </summary>
          <div className="admin-review-content" aria-busy={result.busy}>
            <div className="admin-review-list">
              {queues.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  aria-label={`${item.action}: ${result.busy ? 'checking total' : item.failed || item.value == null ? 'total unavailable' : `${item.value.toLocaleString('en-GB')} ${item.name.toLowerCase()}`}`}
                  onClick={() => onChoose(item.id, { view: item.view })}
                >
                  <span>{item.name}</span>
                  <strong>
                    {result.busy
                      ? 'Checking…'
                      : item.failed || item.value == null
                        ? 'Unavailable'
                        : item.value.toLocaleString('en-GB')}
                  </strong>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              ))}
            </div>
            {unavailable && (
              <p role="status">Some totals could not be loaded. You can still open each area.</p>
            )}
            <button
              className="admin-overview-refresh"
              type="button"
              disabled={result.busy}
              onClick={() => setRevision((value) => value + 1)}
            >
              <RefreshCw size={15} aria-hidden="true" />
              {result.busy ? 'Refreshing…' : 'Refresh totals'}
            </button>
          </div>
        </details>
      )}
      <section className="admin-tools" aria-label="Admin tools">
        {searching && (
          <p className="admin-search-result" id="admin-task-search-result" role="status">
            {filtered.length} {filtered.length === 1 ? 'task matches' : 'tasks match'} your search.
          </p>
        )}
        {openedArea && (
          <div className="admin-area-heading">
            <button type="button" className="admin-button" onClick={() => setArea(null)}>
              All tools
            </button>
            <div>
              <h3 ref={areaHeading} tabIndex={-1}>
                {openedArea.name}
              </h3>
              <p>{ADMIN_GROUP_HELP[openedArea.name]}</p>
            </div>
          </div>
        )}
        {openedArea ? (
          <>
            {openedArea.name === 'Website & content' && (
              <a className="admin-hub-link" href="/" target="_blank" rel="noopener noreferrer">
                Preview published website <ChevronRight size={16} aria-hidden="true" />
              </a>
            )}
            <div className={openedArea.name === 'Website & content' ? 'admin-tool-list admin-area-tiles' : 'admin-tool-list'}>
              {openedArea.tasks.map(renderTool)}
            </div>
          </>
        ) : focused || searching ? (
          <div className="admin-tool-list">{filtered.map(renderTool)}</div>
        ) : (
          <div className="admin-tool-list admin-area-tiles">
            {areas.map((item) => {
              const Icon = icons[item.tasks[0].id];
              const id = `admin-area-${item.tasks[0].id}`;
              return (
                <button
                  key={item.name}
                  id={id}
                  type="button"
                  className="admin-tool-tile"
                  aria-label={item.name}
                  onClick={() => {
                    // A single editor needs no intermediate group screen.
                    if (item.tasks.length === 1 && ['Prayer times', 'TV displays'].includes(item.name)) {
                      onChoose(item.tasks[0].id);
                      return;
                    }
                    previousArea.current = id;
                    setArea(item.name);
                  }}
                >
                  <Icon size={42} aria-hidden="true" />
                  <span>
                    <strong>{item.name}</strong>
                    <small>{ADMIN_GROUP_HELP[item.name]}</small>
                  </span>
                  <ChevronRight className="admin-tool-next" size={17} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}
        {!filtered.length && (
          <div className="admin-task-empty">
            <Search size={24} aria-hidden="true" />
            {tasks.length ? (
              <>
                <h3>No tasks found for “{search.trim()}”</h3>
                <p>Try a shorter word, such as pages, accounts or prayer.</p>
                <button className="admin-button" type="button" onClick={() => setSearch('')}>
                  Show all my tasks
                </button>
              </>
            ) : (
              <>
                <h3>No staff tools are assigned to this account</h3>
                <p>Your centre owner can help if you need access to another area.</p>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
