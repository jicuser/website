import React from 'react';
import {
  PERMISSIONS,
  STAFF_KINDS,
  hasPermission,
} from '../../../supabase/functions/_shared/access.js';
import { ADMIN_SECTIONS, canUseAdminSection } from '@/content/adminNavigation';

const PERMISSION_GROUPS = [
  [
    'Website & media',
    ['content', 'media', 'events', 'announcements', 'team', 'livestream', 'delete_content'],
  ],
  ['Prayer times', ['prayer_times']],
  ['TV displays', ['tv', 'broadcast']],
  [
    'Forms & enquiries',
    [
      'forms_contact',
      'forms_madrassah',
      'forms_itikaaf',
      'forms_manage',
      'forms_custom',
      'certificates',
    ],
  ],
  ['Finance & fundraising', ['finance', 'fundraising']],
  ['People & restricted records', ['users', 'safeguarding', 'audit']],
];

const ROLE_GROUPS = [
  ['Staff', ['imam', 'office', 'safeguarding_lead', 'media', 'tv_team']],
  ['Committee', ['trustee', 'secretary', 'treasurer']],
  ['Volunteers', ['volunteer']],
  ['Madrasah', ['teacher']],
];

export default function AccessChecklist({ value, onChange, actor, disabled = false }) {
  const toggle = (field, id, checked) =>
    onChange({
      ...value,
      [field]: checked ? [...value[field], id] : value[field].filter((item) => item !== id),
    });
  const preview = { ...value, is_active: true, is_owner: false };
  const areas = ADMIN_SECTIONS.filter(
    (section) =>
      section.id !== 'dashboard' &&
      canUseAdminSection(section, (permission) => hasPermission(preview, permission)),
  );
  return (
    <fieldset disabled={disabled} className="admin-access-checklist">
      <legend className="sr-only">Staff tools and role labels</legend>
      <details className="admin-permission-group admin-role-labels">
        <summary>
          Role labels
          <span>
            {value.staff_kinds.length ? `${value.staff_kinds.length} selected` : 'Optional'}
          </span>
        </summary>
        <p>
          Select all roles that apply. Labels organise the directory; they do not grant staff tools.
        </p>
        <div className="admin-role-groups">
          {ROLE_GROUPS.map(([title, roles]) => (
            <fieldset key={title}>
              <legend>{title}</legend>
              <div className="admin-access-grid">
                {STAFF_KINDS.filter(([id]) => roles.includes(id)).map(([id, label]) => (
                  <label key={id} className="admin-check">
                    <input
                      type="checkbox"
                      checked={value.staff_kinds.includes(id)}
                      onChange={(event) => toggle('staff_kinds', id, event.target.checked)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </details>
      <h4>Staff tools</h4>
      <p className="admin-access-preview" aria-live="polite">
        {areas.length
          ? `Staff areas: ${areas.map((area) => area.name).join(', ')}.`
          : 'Portal only — no staff areas selected.'}
      </p>
      {PERMISSION_GROUPS.map(([title, ids]) => {
        const permissions = PERMISSIONS.filter(
          ([id]) =>
            ids.includes(id) &&
            (id !== 'certificates' || import.meta.env.VITE_ENABLE_CERTIFICATES === 'true'),
        );
        const selected = permissions.filter(([id]) => value.permissions.includes(id)).length;
        return (
          <details className="admin-permission-group" key={title}>
            <summary>
              {title}
              {selected > 0 && <span>{selected} selected</span>}
            </summary>
            <div className="admin-access-grid">
              {permissions.map(([id, label]) => (
                <label key={id} className="admin-check">
                  <input
                    type="checkbox"
                    checked={value.permissions.includes(id)}
                    disabled={!hasPermission(actor, id)}
                    onChange={(event) => toggle('permissions', id, event.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </div>
          </details>
        );
      })}
      {!value.permissions.length && (
        <p>
          Leave staff permissions blank for a portal-only account. Only records already linked to
          the person can appear in their portal.
        </p>
      )}
    </fieldset>
  );
}
