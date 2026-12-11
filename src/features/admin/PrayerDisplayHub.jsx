import React from 'react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import { useAuth } from '@/context/AuthContext';
import { prayerDisplayTaskGroups } from './prayerDisplayTasks';
import '@/styles/prayer-display-hub.css';

const topics = { clock: 'worship', monitor: 'screens', moon: 'ramadan', building: 'project' };

export default function PrayerDisplayHub({ onChoose }) {
  const { can } = useAuth();
  const groups = prayerDisplayTaskGroups(can);
  return (
    <div className="prayer-display-hub">
      <header className="prayer-display-heading">
        <h1>Prayer & displays</h1>
      </header>
      <div className="prayer-display-groups">
        {groups.map((group) => {
          return (
            <section
              className="prayer-display-group"
              key={group.id}
              aria-labelledby={`prayer-display-${group.id}`}
            >
              <header>
                <JicTopicIcon topic={topics[group.icon]} size={42} variant="arch" />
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
          <h2 id="prayer-display-public-title">View public pages</h2>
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
