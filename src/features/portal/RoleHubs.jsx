import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Heart,
  Landmark,
  Settings,
  Shield,
  User,
} from 'lucide-react';

const icons = {
  member: User,
  staff: Briefcase,
  volunteer: Heart,
  committee: Shield,
  trustee: Landmark,
  madrasah: BookOpen,
  website_admin: Settings,
};

/** Navigation only. Every destination continues to enforce its own permissions. */
export default function RoleHubs({ hubs, current, unavailable }) {
  if (!hubs.length) return null;
  return (
    <section className="portal-hubs" aria-labelledby="portal-hubs-heading">
      <div className="portal-hubs-heading">
        <h2 id="portal-hubs-heading">Your hubs</h2>
        <p>Only the spaces available to your JIC account.</p>
      </div>
      <nav className="portal-hubs-nav" aria-label="Switch JIC hub">
        {hubs.map(({ id, title, preview }) => {
          const Icon = icons[id] || User;
          return (
            <Link
              key={id}
              to={id === 'member' ? '/portal' : `/portal?hub=${id}`}
              aria-current={current?.id === id ? 'page' : undefined}
              className="portal-hub-tile"
            >
              <span className="portal-hub-tile-icon">
                <Icon size={22} aria-hidden="true" />
              </span>
              <span className="portal-hub-tile-label">
                <strong>{title}</strong>
                {preview && <small>Role preview</small>}
              </span>
              <ArrowRight size={16} aria-hidden="true" className="portal-hub-tile-arrow" />
            </Link>
          );
        })}
      </nav>
      {unavailable && <p role="status">This hub is not available to your account.</p>}
      {current && current.id !== 'member' && (
        <section className="portal-hub-panel" aria-labelledby="portal-hub-title">
          <header>
            <h3 id="portal-hub-title">{current.title}</h3>
            <p>{current.description}</p>
          </header>
          {current.preview && (
            <p className="portal-hub-preview" role="note">
              Role preview only. This does not assign a staff, teaching, committee or trustee
              position. You can open only the tools your account is already permitted to use.
            </p>
          )}
          {current.tools.length ? (
            <ul className="portal-hub-destinations">
              {current.tools.map(({ title, href, description }) => (
                <li key={href}>
                  <Link to={href}>
                    <span>
                      <strong>{title}</strong>
                      <small>{description}</small>
                    </span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              No additional tools are assigned here. Your JIC membership is still accessible
              through the Member Hub.
            </p>
          )}
        </section>
      )}
    </section>
  );
}
