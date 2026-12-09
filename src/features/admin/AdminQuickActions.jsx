import React from 'react';
import { Link } from 'react-router-dom';
import { FileText, ClipboardList, CalendarDays, Users, Wallet, Clock3, Moon } from 'lucide-react';
import { availableQuickActions } from '@/lib/adminQuickActions';
import '@/styles/connected-admin.css';

const ICONS = {
  pages: FileText,
  forms: ClipboardList,
  classes: CalendarDays,
  people: Users,
  ramadan: Moon,
  finance: Wallet,
  prayer: Clock3,
};

export default function AdminQuickActions({ can, compact = false }) {
  const actions = availableQuickActions(can);
  if (!actions.length) return null;
  return (
    <section
      className={`connected-quick-actions ${compact ? 'is-compact' : ''}`}
      aria-label={compact ? 'Quick actions' : undefined}
      aria-labelledby={compact ? undefined : 'connected-actions-title'}
    >
      {!compact && (
        <div className="admin-overview-section-heading">
          <div>
            <h2 id="connected-actions-title">Quick actions</h2>
            <p>Choose a task. Preview changes before publishing.</p>
          </div>
        </div>
      )}
      <div className="connected-action-grid">
        {actions.map((action) => {
          const Icon = ICONS[action.id];
          return (
            <Link key={action.id} to={action.href} className="connected-action-card">
              <Icon size={22} aria-hidden="true" />
              <span>
                <strong>{action.title}</strong>
                <small>{action.detail}</small>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
