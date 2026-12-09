import React from 'react';
import { ChevronDown } from 'lucide-react';
import { ADMIN_SECTIONS } from '@/content/adminNavigation';
import { getAdminWorkspaceTools } from './taskNavigation';

/** Keep related work within reach while the parent protects the current draft. */
export default function AdminWorkspaceLinks({
  active,
  can,
  onChoose,
  disabled = false,
  sections = ADMIN_SECTIONS,
}) {
  const related = getAdminWorkspaceTools(sections, can, active);
  if (!related.length) return null;
  const current = sections.find((item) => item.id === active);
  return (
    <details className="admin-related-tools" key={active}>
      <summary>
        More in {current.group}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <nav className="admin-workspace-links" aria-label={`${current.group} tools`}>
        <div>
          {related.map((item) => (
            <button
              type="button"
              key={item.id}
              disabled={disabled}
              aria-label={`Open ${item.name} workspace`}
              onClick={() => onChoose(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      </nav>
    </details>
  );
}
