import React from 'react';
import { ADMIN_SECTIONS } from '@/content/adminNavigation';
import { getAdminWorkspaceTools } from './taskNavigation';

/** Keep related work within reach while the parent protects the current draft. */
export default function AdminWorkspaceLinks({ active, can, onChoose, disabled = false }) {
  const related = getAdminWorkspaceTools(ADMIN_SECTIONS, can, active);
  if (!related.length) return null;
  const current = ADMIN_SECTIONS.find((item) => item.id === active);
  return (
    <nav className="admin-workspace-links" aria-label={`${current.group} tools`}>
      <span>{current.group}</span>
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
  );
}
