import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Briefcase, GraduationCap, Heart, Monitor, Shield, User, Users } from 'lucide-react';

const icons = {
  member: User,
  staff: Briefcase,
  volunteer: Heart,
  committee: Shield,
  madrasah: BookOpen,
  teacher: BookOpen,
  student: GraduationCap,
  parent: Users,
  website: Monitor,
  'learning-management': GraduationCap,
  'department-management': GraduationCap,
};

export default function RoleHubs({ hubs, current, unavailable }) {
  if (!hubs.length) return null;
  return (
    <section className="portal-hubs" aria-labelledby="portal-hubs-heading">
      <h2 id="portal-hubs-heading">Your hubs</h2>
      <nav className="portal-hubs-nav" aria-label="Your hubs">
        {hubs.map(({ id, title, description }) => {
          const Icon = icons[id] || User;
          return (
            <Link
              key={id}
              to={id === 'member' ? '/portal' : `/portal?hub=${id}`}
              aria-current={current?.id === id ? 'page' : undefined}
            >
              <Icon size={25} aria-hidden="true" />
              <strong>{title}</strong>
              <small aria-hidden="true">{description}</small>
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
              No tools are assigned to this hub. Contact the JIC office if something is missing.
            </p>
          )}
        </section>
      )}
    </section>
  );
}
