import React from 'react';
import { ArrowRight, Building2, Clock3, ExternalLink, Monitor, Moon } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { prayerDisplayTaskGroups } from './prayerDisplayTasks';
import '@/styles/prayer-display-hub.css';

const icons = { clock: Clock3, monitor: Monitor, moon: Moon, building: Building2 };

export default function PrayerDisplayHub({ onChoose }) {
  const { can } = useAuth();
  const groups = prayerDisplayTaskGroups(can);
  return (
    <div className="prayer-display-hub">
      <header className="prayer-display-heading">
        <p className="admin-eyebrow">Prayer & displays</p>
        <h1>From the timetable to the screen.</h1>
        <p>Find the right task, make the change and check how it appears to the community.</p>
      </header>
      <div className="prayer-display-flow" aria-label="Publishing workflow">
        <span>
          <b>1</b>Update times or campaign details
        </span>
        <span>
          <b>2</b>Choose the design and display
        </span>
        <span>
          <b>3</b>Preview, save and share
        </span>
      </div>
      <div className="prayer-display-groups">
        {groups.map((group) => {
          const Icon = icons[group.icon];
          return (
            <section
              className="prayer-display-group"
              key={group.id}
              aria-labelledby={`prayer-display-${group.id}`}
            >
              <header>
                <Icon size={22} aria-hidden="true" />
                <div>
                  <h2 id={`prayer-display-${group.id}`}>{group.title}</h2>
                  <p>{group.description}</p>
                </div>
              </header>
              <div className="prayer-display-tasks">
                {group.tasks.map((task) => (
                  <button
                    type="button"
                    key={task.id}
                    onClick={() => onChoose(task.section, { view: task.view, tab: task.tab })}
                  >
                    <span>
                      <strong>{task.title}</strong>
                      <small>{task.detail}</small>
                    </span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <section className="prayer-display-public" aria-labelledby="prayer-display-public-title">
        <div>
          <h2 id="prayer-display-public-title">Check the public pages</h2>
          <p>Open a preview in a new tab while keeping your staff tools here.</p>
        </div>
        <div>
          <a href="/prayer-times" target="_blank" rel="noopener noreferrer">
            Prayer times <ExternalLink size={15} aria-hidden="true" />
          </a>
          <a href="/prayer-times/monthly" target="_blank" rel="noopener noreferrer">
            Monthly downloads <ExternalLink size={15} aria-hidden="true" />
          </a>
          <a href="/ramadan/display" target="_blank" rel="noopener noreferrer">
            Ramadan display <ExternalLink size={15} aria-hidden="true" />
          </a>
          <a href="/space" target="_blank" rel="noopener noreferrer">
            Prayer-space appeal <ExternalLink size={15} aria-hidden="true" />
          </a>
        </div>
      </section>
    </div>
  );
}
