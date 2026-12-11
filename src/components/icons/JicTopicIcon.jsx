import React, { useId } from 'react';
import '@/styles/jic-topic-icons.css';

const aliases = {
  mosque: 'worship',
  prayer: 'worship',
  quran: 'education',
  book: 'education',
  learning: 'education',
  graduation: 'education',
  madrassah: 'education',
  sunrise: 'fajr',
  breakfast: 'fajr',
  donation: 'giving',
  donate: 'giving',
  'prayer-space': 'giving',
  sparkles: 'youth',
  activities: 'youth',
  users: 'community',
  family: 'community',
  support: 'community',
  heart: 'community',
  volunteer: 'volunteering',
  certificate: 'certificates',
  award: 'certificates',
  lantern: 'ramadan',
  snow: 'winter',
  career: 'careers',
  briefcase: 'careers',
  venue: 'hall',
  building: 'hall',
  calendar: 'events',
  rings: 'nikah',
  marriage: 'nikah',
  funerals: 'funeral',
  janazah: 'funeral',
  water: 'wudu',
  wash: 'wudu',
  projects: 'project',
  construction: 'project',
  skills: 'volunteering',
  help: 'volunteering',
  tools: 'volunteering',
  form: 'forms',
  document: 'forms',
  account: 'accounts',
  profile: 'accounts',
  screen: 'screens',
  tv: 'screens',
  live: 'radio',
  map: 'location',
};

function Star({ x, y, size = 3, className = 'jic-topic-gold' }) {
  return (
    <path
      className={className}
      d={`M${x} ${y - size} ${x + size * 0.3} ${y - size * 0.3} ${x + size} ${y} ${x + size * 0.3} ${y + size * 0.3} ${x} ${y + size} ${x - size * 0.3} ${y + size * 0.3} ${x - size} ${y} ${x - size * 0.3} ${y - size * 0.3}Z`}
      stroke="none"
    />
  );
}

function Motif({ topic }) {
  switch (topic) {
    case 'worship':
      return (
        <>
          <path className="jic-topic-soft" d="M13 52V28l4-6 4 6v24M43 52V28l4-6 4 6v24" />
          <path className="jic-topic-gold" d="M22 33c0-8 10-11 10-16 0 5 10 8 10 16Z" />
          <path d="M22 33h20v19H22ZM27 52V42c0-3 5-6 5-6s5 3 5 6v10M10 52h44M15 33h4m26 0h4" />
          <path d="M32 17v-5m2-3a3 3 0 1 1-4-4" />
          <Star x={48} y={13} size={3} />
        </>
      );
    case 'education':
      return (
        <>
          <path
            className="jic-topic-soft"
            d="M11 22c8-3 15-1 21 4 6-5 13-7 21-4v25c-8-3-15-1-21 4-6-5-13-7-21-4Z"
          />
          <path d="M32 26v25M17 29c4-1 7 0 10 2m-10 5c4-1 7 0 10 2m10-7c3-2 6-3 10-2m-10 9c3-2 6-3 10-2M15 51l17 6 17-6" />
          <path className="jic-topic-gold" d="M42 21v11l4-3 4 1V21Z" />
          <Star x={25} y={14} size={4} />
          <Star x={36} y={10} size={2} />
        </>
      );
    case 'fajr':
      return (
        <>
          <path className="jic-topic-gold" d="M18 32a14 14 0 0 1 28 0Z" />
          <path d="M10 32h44M32 9v5M15 16l4 4m30-4-4 4M9 26l5 1m41-1-5 1" />
          <path className="jic-topic-soft" d="M17 39h26c0 9-4 14-13 14S17 48 17 39Z" />
          <path d="M43 41h3a5 5 0 0 1 0 10h-7M14 56h36" />
          <path className="jic-topic-gold" d="M25 36c-3-3 3-4 0-7m9 7c-3-3 3-4 0-7" fill="none" />
        </>
      );
    case 'giving':
      return (
        <>
          <path className="jic-topic-soft" d="M21 34V22c0-6 6-9 11-14 5 5 11 8 11 14v12Z" />
          <path className="jic-topic-gold" d="M27 34v-9c0-3 3-5 5-7 2 2 5 4 5 7v9Z" />
          <path d="m10 49 8-10c2-2 5-2 7-1l7 4h10c5 0 5 6 1 7H31m12 0 9-8c3-2 6 2 3 5L43 57H22l-4 3M6 48l10 12 8-8-10-12Z" />
          <Star x={51} y={22} size={3} />
        </>
      );
    case 'youth':
      return (
        <>
          <path
            className="jic-topic-soft"
            d="m32 11 6 10 12 1-6 11 3 12-15-5-15 5 3-12-6-11 12-1Z"
          />
          <path className="jic-topic-gold" d="m32 18 4 8 8 1-5 7 1 8-8-4-8 4 1-8-5-7 8-1Z" />
          <path d="M20 48v8m-4-4h8m20-4v8m-4-4h8M9 29H5m50 0h4" />
          <circle cx="32" cy="54" r="2" className="jic-topic-gold" stroke="none" />
        </>
      );
    case 'community':
      return (
        <>
          <path className="jic-topic-soft" d="M13 52V27c0-8 10-14 19-21 9 7 19 13 19 21v25Z" />
          <path d="M18 48v-4c0-5 6-7 8-7m20 11v-4c0-5-6-7-8-7M24 51V40c0-5 4-8 8-8s8 3 8 8v11" />
          <circle cx="32" cy="25" r="5" className="jic-topic-gold" />
          <circle cx="20" cy="32" r="4" />
          <circle cx="44" cy="32" r="4" />
          <path d="M10 55h44" />
        </>
      );
    case 'volunteering':
      return (
        <>
          <path
            className="jic-topic-gold"
            d="M32 30S20 24 20 17c0-7 9-9 12-3 3-6 12-4 12 3 0 7-12 13-12 13Z"
          />
          <path className="jic-topic-soft" d="m7 37 9-5 7 10-9 6Zm50 0-9-5-7 10 9 6Z" />
          <path d="m20 36 6-4c2-1 5-1 7 1l14 12-8 10c-2 2-4 2-6 0L18 43m15-10-7 6c-3 2 0 6 3 4l5-4m5 16-5-5m10 0-5-5" />
          <Star x={11} y={19} size={3} />
          <Star x={53} y={19} size={3} />
        </>
      );
    case 'certificates':
      return (
        <>
          <path className="jic-topic-soft" d="M15 10h34v35H15Z" />
          <path d="M21 17h22m-22 6h16m-16 6h11M11 10h4v35h34v5H11Z" />
          <path
            className="jic-topic-gold"
            d="m41 28 3 3 5 1v4l3 4-3 4v4l-5 1-3 3-4-3-4-1v-4l-3-4 3-4v-4l4-1Z"
          />
          <path d="m37 38 3 3 5-5m-9 13-2 11 7-4 7 4-2-11" />
        </>
      );
    case 'ramadan':
      return (
        <>
          <path d="M33 5v10m-5 0h10l3 6H25Z" />
          <path className="jic-topic-soft" d="m21 25 12-4 12 4v22L33 57 21 47Z" />
          <path className="jic-topic-gold" d="M28 29h10v18H28Z" />
          <path d="m21 25 7 4m17-4-7 4M21 47h24M33 57v3" />
          <path className="jic-topic-gold" d="M15 11a7 7 0 1 0 1 13 8 8 0 0 1-1-13Z" />
          <Star x={50} y={16} size={4} />
        </>
      );
    case 'winter':
      return (
        <>
          <path className="jic-topic-soft" d="M13 51V28c0-9 10-15 19-21 9 6 19 12 19 21v23Z" />
          <path d="M32 18v25M21 24l22 13m0-13L21 37m11-19-4 4m4-4 4 4m-4 21-4-4m4 4 4-4M21 24l1 6m-1-6 6-1m16 1-6-1m6 1-1 6M21 37l6 1m-6-1 1-6m21 6-1-6m1 6-6 1" />
          <path className="jic-topic-gold" d="M10 52q11-5 22-1t22-1v6H10Z" />
          <Star x={49} y={10} size={3} />
        </>
      );
    case 'careers':
      return (
        <>
          <path d="M25 22v-7h14v7" />
          <path className="jic-topic-soft" d="M12 22h40v29H12Z" />
          <path d="m12 29 20 9 20-9M28 35h8v8h-8Z" />
          <path className="jic-topic-gold" d="m46 8 2 4 5 1-4 3 1 5-4-2-4 2 1-5-4-3 5-1Z" />
          <path d="M18 55h28" />
        </>
      );
    case 'nikah':
      return (
        <>
          <path className="jic-topic-soft" d="M12 47V27c0-7 10-13 20-20 10 7 20 13 20 20v20Z" />
          <circle cx="25" cy="37" r="12" />
          <circle cx="40" cy="37" r="12" className="jic-topic-gold" fill="none" />
          <path d="m36 23 4-5 4 5-4 4Z" className="jic-topic-gold" />
          <path d="M14 55h36" />
          <Star x={24} y={17} size={2.5} />
        </>
      );
    case 'funeral':
      return (
        <>
          <path className="jic-topic-soft" d="M32 10c-10 5-13 14-5 21 7-2 12-10 5-21Z" />
          <path d="m28 29 6-10M12 34l-3 13 16 11h14l16-11-3-13c-1-4-6-4-6 1v8l-9 6m-19-6v-8c0-5-5-5-6-1m6 9 9 6m-2 9V47l-4-5c-4-4-8 0-5 3m23 13V47l4-5c4-4 8 0 5 3" />
          <Star x={44} y={18} size={3} />
        </>
      );
    case 'wudu':
      return (
        <>
          <path
            className="jic-topic-soft"
            d="M32 8c-3 9-13 15-13 25a13 13 0 0 0 26 0C45 23 35 17 32 8Z"
          />
          <path d="M25 33c0 5 3 8 8 8" />
          <path
            className="jic-topic-gold"
            d="M10 50q11-5 22 0t22 0M14 57q9-4 18 0t18 0"
            fill="none"
          />
          <Star x={49} y={19} size={3} />
        </>
      );
    case 'project':
      return (
        <>
          <path className="jic-topic-soft" d="M16 53V27l16-12 16 12v26Z" />
          <path d="M16 27h32M25 53V38h14v15M10 56h44M10 7v42m0-36h38m-7-6 7 6-7 6M48 13v10" />
          <path className="jic-topic-gold" d="M29 26h6v6h-6Z" />
          <path d="M51 23v7l-3 3-3-3v-7" />
        </>
      );
    case 'hall':
      return (
        <>
          <path className="jic-topic-soft" d="M12 52V26L32 10l20 16v26Z" />
          <path className="jic-topic-gold" d="M25 52V34c0-5 7-9 7-9s7 4 7 9v18Z" />
          <path d="M12 26h40M17 32v8m30-8v8M7 55h50M32 35v17" />
          <circle cx="35" cy="43" r="1" stroke="none" fill="currentColor" />
        </>
      );
    case 'events':
      return (
        <>
          <path className="jic-topic-soft" d="M12 16h40v38H12Z" />
          <path d="M12 27h40M22 11v10m20-10v10M19 34h5m-5 9h5m16-9h5m-5 9h5" />
          <path className="jic-topic-gold" d="m32 32 3 5 5 1-4 4 1 6-5-3-5 3 1-6-4-4 5-1Z" />
        </>
      );
    case 'forms':
      return (
        <>
          <path className="jic-topic-soft" d="M17 9h25l7 8v39H17Z" />
          <path d="M41 9v10h8M24 25h17m-17 7h17m-17 7h8M24 46l4 4 10-11" />
          <path className="jic-topic-gold" d="m43 35 5 4-12 15-6 2 1-6Z" />
        </>
      );
    case 'accounts':
      return (
        <>
          <path className="jic-topic-soft" d="M12 55V30c0-10 10-17 20-23 10 6 20 13 20 23v25Z" />
          <circle className="jic-topic-gold" cx="32" cy="27" r="8" />
          <path d="M19 52v-7c0-6 6-10 13-10s13 4 13 10v7M10 56h44" />
        </>
      );
    case 'screens':
      return (
        <>
          <path className="jic-topic-soft" d="M8 14h48v33H8Z" />
          <path d="M8 40h48M26 47v8m12-8v8M19 56h26" />
          <path className="jic-topic-gold" d="M24 36V25c0-5 8-9 8-9s8 4 8 9v11Z" />
          <path d="M29 36v-7l3-3 3 3v7" />
        </>
      );
    case 'radio':
      return (
        <>
          <path className="jic-topic-soft" d="M12 20h40v34H12Z" />
          <path d="m17 20 26-12M18 28h28M18 46l4-8 5 12 5-18 5 14 5-8 4 8" />
          <circle className="jic-topic-gold" cx="47" cy="17" r="5" />
        </>
      );
    case 'settings':
      return (
        <>
          <path className="jic-topic-soft" d="M13 12h38v42H13Z" />
          <path d="M21 20h23M21 32h23M21 44h23" />
          <circle className="jic-topic-gold" cx="28" cy="20" r="4" />
          <circle className="jic-topic-gold" cx="38" cy="32" r="4" />
          <circle className="jic-topic-gold" cx="26" cy="44" r="4" />
        </>
      );
    case 'location':
      return (
        <>
          <path className="jic-topic-soft" d="m8 41 14-5 20 5 14-5v20l-14 5-20-5-14 5Z" />
          <path d="M22 39v16m20-12v15" />
          <path
            className="jic-topic-gold"
            d="M32 45S18 31 18 21a14 14 0 0 1 28 0c0 10-14 24-14 24Z"
          />
          <circle className="jic-topic-paper" cx="32" cy="21" r="5" />
        </>
      );
    default:
      return <Motif topic="community" />;
  }
}

/** Original topic illustrations; the JIC identity remains the separate official logo. */
export default function JicTopicIcon({
  topic = 'community',
  size = 48,
  variant = 'icon',
  className = '',
  label,
}) {
  const id = useId().replace(/:/g, '');
  const resolved = aliases[topic] || topic;
  const framed = variant === 'arch';
  return (
    <svg
      className={`jic-topic-icon jic-topic-icon--${framed ? 'arch' : 'icon'} ${className}`}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={framed ? '0 0 80 88' : '0 0 64 64'}
      width={size}
      height={framed ? Number(size) * 1.1 || size : size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-hidden={label ? undefined : 'true'}
      aria-labelledby={label ? `${id}-title` : undefined}
      focusable="false"
      data-topic={resolved}
    >
      {label && <title id={`${id}-title`}>{label}</title>}
      {framed && (
        <>
          <path className="jic-topic-paper" d="M5 82V35C5 20 23 9 40 3c17 6 35 17 35 32v47Z" />
          <path className="jic-topic-frame" d="M10 77V36c0-13 15-23 30-29 15 6 30 16 30 29v41Z" />
        </>
      )}
      <g transform={framed ? 'translate(8 14)' : undefined}>
        <Motif topic={resolved} />
      </g>
    </svg>
  );
}
