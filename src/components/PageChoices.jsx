import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { pageName } from '@/content/pageDirectory';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import { navigationName } from '@/lib/navigationConfiguration';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import { pageTopic } from '@/lib/pageTopics';

export default function PageChoices({ items, label }) {
  const { getContent } = useContent();
  const visibleItems = items.filter(({ path }) => isPageVisible(getContent, path));
  if (!visibleItems.length) return null;
  return (
    <nav className="jic-page-choices" aria-label={label}>
      {visibleItems.map(({ path, title, description, icon: Icon, featured }) => (
        <Link key={path} to={path} className={`jic-page-choice${featured ? ' is-featured' : ''}`}>
          {(pageTopic(path) || Icon) && (
            <span className="jic-page-choice-symbol" aria-hidden="true">
              {pageTopic(path) ? (
                <JicTopicIcon topic={pageTopic(path)} size={42} variant="arch" />
              ) : (
                <Icon size={24} strokeWidth={1.5} />
              )}
            </span>
          )}
          <span className="jic-page-choice-copy">
            <strong>{navigationName(getContent, path, title || pageName(path))}</strong>
            {description && <span>{description}</span>}
          </span>
          <ChevronRight className="jic-page-choice-arrow" size={18} aria-hidden="true" />
        </Link>
      ))}
    </nav>
  );
}
