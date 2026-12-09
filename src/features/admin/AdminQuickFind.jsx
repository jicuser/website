import React, { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_GROUPS, ADMIN_SECTIONS } from '@/content/adminNavigation';
import { findAdminTasks } from './taskNavigation';

/** Navigation only: the parent still owns permission and unsaved-change checks. */
export default function AdminQuickFind({
  onChoose,
  active,
  disabled = false,
  sections = ADMIN_SECTIONS,
}) {
  const { can } = useAuth();
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('all');
  const disclosure = useRef(null);
  const input = useRef(null);
  const available = findAdminTasks(sections, can);
  const areas = ADMIN_GROUPS.filter((group) => available.some((item) => item.group === group));
  const results = findAdminTasks(sections, can, query).filter(
    (item) => area === 'all' || item.group === area,
  );
  useEffect(() => {
    if (disclosure.current?.open) {
      disclosure.current.open = false;
      document.getElementById('staff-content')?.focus({ preventScroll: true });
    }
    setQuery('');
    setArea('all');
  }, [active]);
  return (
    <details
      className="admin-quick-find"
      ref={disclosure}
      onToggle={(event) => {
        if (event.currentTarget.open) input.current?.focus();
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          disclosure.current.open = false;
          disclosure.current.querySelector('summary')?.focus();
        }
      }}
    >
      <summary aria-label="Find a staff tool">
        <Search size={18} aria-hidden="true" />
        <span>Find a tool</span>
      </summary>
      <div className="admin-quick-find-panel">
        <label>
          <span>Find a staff tool</span>
          <input
            ref={input}
            type="search"
            placeholder="Try timetable downloads, TV colours, sponsors…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="admin-quick-find-area">
          <span className="sr-only">Filter staff tools by area</span>
          <select value={area} onChange={(event) => setArea(event.target.value)}>
            <option value="all">All working areas</option>
            {areas.map((group) => (
              <option key={group}>{group}</option>
            ))}
          </select>
        </label>
        <p className="admin-quick-find-count" role="status">
          {results.length} {results.length === 1 ? 'tool' : 'tools'} available
        </p>
        <div className="admin-quick-find-results">
          {results.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              aria-current={active === item.id ? 'page' : undefined}
              onClick={() => {
                if (active === item.id && !item.view && !item.tab && !item.groupFilter) {
                  disclosure.current.open = false;
                  disclosure.current.querySelector('summary')?.focus();
                } else {
                  const accepted = onChoose(item.id, {
                    view: item.view,
                    tab: item.tab,
                    group: item.groupFilter,
                  });
                  if (accepted !== false) disclosure.current.open = false;
                }
              }}
            >
              <span>
                <strong>{item.name}</strong>
                <small>{item.description || item.group}</small>
              </span>
            </button>
          ))}
          {!results.length && <p>No matching tools. Try a different word.</p>}
        </div>
      </div>
    </details>
  );
}
