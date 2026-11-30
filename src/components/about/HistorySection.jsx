import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import ManagedPageContent from '@/components/ManagedPageContent';
import { JIC_PUBLIC_SOURCES } from '@/content/jicHistory';

export default function HistorySection() {
  return (
    <div className="about-history-story">
      <div className="about-section-intro">
        <p className="about-eyebrow">From the beginning</p>
        <ManagedPageContent
          pagePath="/about/history"
          className="is-unframed"
          headingLevel={2}
          fallbackTitle="Built around our community."
          fallbackBody="From our founding members to the community we serve today."
        />
        <Link className="about-text-link" to="/about#team">
          About the people of JIC <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <ol className="about-timeline">
        <li>
          <span>1979</span>
          <div>
            <h3>Jamatia Islamic Centre begins</h3>
            <p>JIC’s community story begins in 1979.</p>
            <a
              className="about-history-source"
              href={JIC_PUBLIC_SOURCES.campaign}
              target="_blank"
              rel="noopener noreferrer"
            >
              JIC’s own account of its beginnings
            </a>
          </div>
        </li>
        <li>
          <span>1982</span>
          <div>
            <h3>A registered charitable foundation</h3>
            <p>
              A charitable trust deed was established on 11 July 1982. The charity was registered on
              7 September 1982, under number 512810.
            </p>
            <a
              className="about-history-source"
              href={JIC_PUBLIC_SOURCES.accounts2023}
              target="_blank"
              rel="noopener noreferrer"
            >
              Read the charity’s filed history
            </a>
          </div>
        </li>
        <li>
          <span>Today</span>
          <div>
            <h3>The story continues</h3>
            <p>Prayer, learning and care in Sparkhill.</p>
            <Link className="about-text-link" to="/projects">
              Explore the masjid project <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </li>
      </ol>
    </div>
  );
}
