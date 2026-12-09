import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabaseClient';
import { CERTIFICATES_ENABLED } from '@/lib/certificates';
import { availableManagementShortcuts } from '@/lib/adminQuickActions';
import { ADMIN_GROUPS, ADMIN_GROUP_HELP, ADMIN_SECTIONS } from '@/content/adminNavigation';
import { loadAdminOverview } from './overview';
import { findAdminTasks } from './taskNavigation';
import AdminQuickActions from './AdminQuickActions';
import '@/styles/admin-overview.css';
import '@/styles/jic-admin-modern.css';

export default function AdminOverview({ onChoose, icons }) {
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
  const tasks = findAdminTasks(ADMIN_SECTIONS, auth.can);
  const filtered = findAdminTasks(tasks, auth.can, search);
  const managementShortcuts = availableManagementShortcuts(auth.can);
  const cards = [
    ...(auth.can('users')
      ? [
          {
            id: 'users',
            title: 'Account requests to review',
            detail: 'Sign-ups waiting for account creation and access',
            empty: 'No account requests waiting.',
            action: 'Review accounts',
            value: result.data.accounts?.value,
            failed: result.data.accounts?.error,
          },
        ]
      : []),
    ...(auth.can('forms')
      ? [
          {
            id: 'forms',
            title: 'Form responses to review',
            detail: 'Enquiries, registrations and applications',
            empty: 'No new responses to review.',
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
            title: 'Certificates to review',
            detail: 'Requests awaiting a decision',
            empty: 'No requests awaiting a decision.',
            action: 'Open certificates',
            value: result.data.certificates?.value,
            failed: result.data.certificates?.error,
          },
        ]
      : []),
  ];
  const summary = result.data.forms?.value;
  const total = summary ? summary.waiting + summary.complete : 0;
  const unavailable = !result.busy && cards.some((card) => card.failed || card.value == null);
  const searching = Boolean(search.trim());
  const focused = tasks.length <= 3;
  const areas = ADMIN_GROUPS.map((name) => ({
    name,
    tasks: tasks.filter((task) => task.group === name),
  })).filter((item) => item.tasks.length);
  const openedArea =
    !searching && areas.find((item) => item.name === area && item.tasks.length > 1);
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
        title={description}
        onClick={() => onChoose(id, { view, tab, group: groupFilter })}
      >
        <Icon size={22} aria-hidden="true" />
        <span>
          <strong>{name}</strong>
          <small id={`admin-tool-help-${id}`}>{description}</small>
        </span>
      </button>
    );
  };
  return (
    <div className="admin-overview jic-admin-modern">
      <section className="admin-welcome">
        <div>
          <p className="admin-eyebrow">Staff home</p>
          <h1>Welcome{auth.profile?.display_name ? `, ${auth.profile.display_name}` : ''}</h1>
          <p>
            {auth.isOwner
              ? 'Pages, people and centre updates.'
              : 'Your work and the tools available to your account.'}
          </p>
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
              placeholder="Find a task, page or setting…"
              aria-describedby={search.trim() ? 'admin-task-search-result' : undefined}
            />
          </label>
        )}
      </section>
      {managementShortcuts.length > 0 && !searching && !openedArea && (
        <section className="admin-management-shortcuts" aria-label="Accounts and bookings">
          {managementShortcuts.map((item) => {
            const Icon = icons[item.section];
            return (
              <article key={item.section}>
                <button
                  type="button"
                  className="admin-management-title"
                  aria-label={item.title}
                  onClick={() => onChoose(item.section, item.options)}
                >
                  <Icon size={21} aria-hidden="true" />
                  <span>
                    <strong>{item.title}</strong>
                    <small>{item.detail}</small>
                  </span>
                </button>
                <nav aria-label={`${item.title} shortcuts`}>
                  {item.links.map((link) => (
                    <button
                      type="button"
                      key={link.title}
                      onClick={() => onChoose(item.section, link.options)}
                    >
                      {link.title}
                    </button>
                  ))}
                </nav>
              </article>
            );
          })}
        </section>
      )}
      {cards.length > 0 && !searching && (
        <section className="admin-attention" aria-labelledby="admin-attention-title">
          <div className="admin-overview-section-heading">
            <div>
              <h2 id="admin-attention-title">Needs attention</h2>
            </div>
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
          <div className="admin-attention-grid" aria-busy={result.busy}>
            {cards.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => onChoose(card.id)}
                aria-label={`${card.action}: ${result.busy ? 'checking total' : card.failed || card.value == null ? 'total unavailable' : `${card.value.toLocaleString('en-GB')} ${card.title.toLowerCase()}`}`}
                data-state={
                  unavailable && (card.failed || card.value == null) ? 'unavailable' : undefined
                }
              >
                <span>{card.title}</span>
                <strong
                  className={
                    result.busy || card.failed || card.value == null
                      ? 'admin-attention-word'
                      : undefined
                  }
                >
                  {result.busy
                    ? 'Checking…'
                    : card.failed || card.value == null
                      ? 'Unable to load'
                      : card.value.toLocaleString('en-GB')}
                </strong>
                <small>
                  {result.busy
                    ? 'Checking the latest total.'
                    : card.failed || card.value == null
                      ? 'You can still open this area, or refresh to try again.'
                      : card.value === 0
                        ? card.empty
                        : card.detail}
                </small>
                <span className="admin-attention-link">{card.action}</span>
              </button>
            ))}
          </div>
          {unavailable && (
            <p className="admin-overview-note" role="status">
              Some totals could not be loaded. Your other staff tools are still available below.
            </p>
          )}
        </section>
      )}
      <section className="admin-tools" aria-labelledby="admin-tools-title">
        <div className="admin-heading">
          <div>
            <h2 id="admin-tools-title">Your tools</h2>
            <p>Choose an area or search for the task you need.</p>
          </div>
        </div>
        {search.trim() && (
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
          <div className="admin-tool-list">{openedArea.tasks.map(renderTool)}</div>
        ) : focused || searching ? (
          <div className="admin-tool-list">{filtered.map(renderTool)}</div>
        ) : (
          <div className="admin-tool-list admin-area-tiles">
            {areas.map((item) => {
              if (item.tasks.length === 1) return renderTool(item.tasks[0]);
              const Icon = icons[item.tasks[0].id];
              const id = `admin-area-${item.tasks[0].id}`;
              return (
                <button
                  key={item.name}
                  id={id}
                  type="button"
                  className="admin-tool-tile"
                  aria-label={item.name}
                  title={ADMIN_GROUP_HELP[item.name]}
                  onClick={() => {
                    previousArea.current = id;
                    setArea(item.name);
                  }}
                >
                  <Icon size={22} aria-hidden="true" />
                  <span>
                    <strong>{item.name}</strong>
                    <small>{item.tasks.length} tools</small>
                  </span>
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
                <p>Try a shorter word, such as pages, forms or prayer.</p>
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
      {!searching && !openedArea && !focused && (
        <details className="admin-common-tasks">
          <summary>
            Quick actions <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <AdminQuickActions can={auth.can} compact />
        </details>
      )}
      {summary && !searching && (
        <details className="admin-work-summary">
          <summary>
            <span>Form response progress</span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="admin-work-summary-content">
            <div>
              <p>
                {summary.complete} completed · {summary.waiting} awaiting review · {summary.actions}{' '}
                open follow-ups
              </p>
              <small>
                Across {summary.forms.toLocaleString('en-GB')}{' '}
                {summary.forms === 1 ? 'form' : 'forms'} you can access
                {summary.forms === 500 ? ' (showing up to 500 forms)' : ''}.
              </small>
            </div>
            {total ? (
              <div className="admin-progress">
                <meter
                  min={0}
                  max={total}
                  value={summary.complete}
                  aria-label="Completed form responses"
                />
                <strong>{Math.round((summary.complete / total) * 100)}% completed</strong>
              </div>
            ) : (
              <span className="admin-zero-state">
                <CheckCircle2 size={18} aria-hidden="true" />
                No responses recorded
              </span>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
