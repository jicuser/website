import React from 'react';
import { useLocation } from 'react-router-dom';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import { PageAtmosphere } from '@/components/HeroAtmosphere';
import { pageTopic } from '@/lib/pageTopics';
import { pagePresentation } from '@/lib/pagePresentation';

/** A compact editorial introduction; actions and page content remain outside the heading. */
export default function PageHeading({
  title,
  children,
  eyebrow,
  icon: Icon,
  topic,
  compact,
  className = '',
}) {
  const { pathname } = useLocation();
  const selectedTopic = topic || pageTopic(pathname);
  const feature = compact === undefined ? pagePresentation(pathname).feature : !compact;
  return (
    <header
      className={`jic-page-heading jic-atmosphere-host${feature ? ' is-feature' : ' is-compact'}${selectedTopic || Icon ? ' has-symbol' : ''} ${className}`}
    >
      <div className="jic-page-heading-copy">
        {eyebrow && eyebrow !== title && <p className="jic-page-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {children && <p className="jic-page-intro">{children}</p>}
      </div>
      {(selectedTopic || Icon) && (
        <span className="jic-page-symbol" aria-hidden="true">
          {selectedTopic ? (
            <JicTopicIcon topic={selectedTopic} size={64} variant="arch" />
          ) : (
            <Icon size={42} strokeWidth={1.25} />
          )}
        </span>
      )}
      <PageAtmosphere pagePath={pathname} />
    </header>
  );
}
