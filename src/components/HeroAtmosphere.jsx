import React, { useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useContent } from '@/context/ContentContext';
import {
  ATMOSPHERE_PREFERENCE_EVENT,
  ATMOSPHERE_PREFERENCE_KEY,
  atmosphereState,
  defaultPageEffect,
  normaliseMotionPreference,
  normalisePageEffect,
  pageEffectKey,
} from '@/lib/pageAtmosphere';
import '@/styles/hero-atmosphere.css';

let memoryPreference = 'motion';

function readPreference() {
  try {
    return normaliseMotionPreference(
      window.localStorage.getItem(ATMOSPHERE_PREFERENCE_KEY) || memoryPreference,
    );
  } catch {
    return memoryPreference;
  }
}

function choosePreference(value) {
  memoryPreference = normaliseMotionPreference(value);
  try {
    window.localStorage.setItem(ATMOSPHERE_PREFERENCE_KEY, memoryPreference);
  } catch {
    // The preference still applies across this visit if device storage is unavailable.
  }
  window.dispatchEvent(new CustomEvent(ATMOSPHERE_PREFERENCE_EVENT, { detail: memoryPreference }));
}

export function useAtmospherePreference() {
  const [preference, setPreference] = useState(readPreference);
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const changeMotion = () => setReducedMotion(query.matches);
    const changePreference = (event) =>
      setPreference(
        event.type === ATMOSPHERE_PREFERENCE_EVENT
          ? normaliseMotionPreference(event.detail)
          : readPreference(),
      );
    const visibility = () => setHidden(document.hidden);
    query.addEventListener('change', changeMotion);
    window.addEventListener('storage', changePreference);
    window.addEventListener(ATMOSPHERE_PREFERENCE_EVENT, changePreference);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      query.removeEventListener('change', changeMotion);
      window.removeEventListener('storage', changePreference);
      window.removeEventListener(ATMOSPHERE_PREFERENCE_EVENT, changePreference);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  return { preference, reducedMotion, hidden, setPreference: choosePreference };
}

/** A visitor's choice applies to every decorated hero on the site. */
export function AtmosphereControls({ className = '' }) {
  const { preference, reducedMotion, setPreference } = useAtmospherePreference();
  const off = preference === 'off';
  const paused = preference === 'still' || reducedMotion;
  return (
    <div
      className={`jic-atmosphere-controls ${className}`}
      role="group"
      aria-label="Background effects"
    >
      {!off && (
        <button
          type="button"
          disabled={reducedMotion}
          onClick={() => setPreference(paused ? 'motion' : 'still')}
          aria-label={
            reducedMotion
              ? 'Background animation follows your reduced motion setting'
              : paused
                ? 'Play background animation'
                : 'Pause background animation'
          }
        >
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
            {paused ? (
              <path d="m4 2 6 4-6 4Z" fill="currentColor" />
            ) : (
              <path d="M3 2h2v8H3Zm4 0h2v8H7Z" fill="currentColor" />
            )}
          </svg>
          {reducedMotion ? 'Still effects' : paused ? 'Play effects' : 'Pause effects'}
        </button>
      )}
      <button
        type="button"
        aria-pressed={!off}
        onClick={() => setPreference(off ? 'still' : 'off')}
      >
        {off ? 'Show background effects' : 'Hide background effects'}
      </button>
    </div>
  );
}

// Fixed positions avoid hydration changes and keep the central reading area quiet.
const stars = [
  [44, 42],
  [145, 135],
  [245, 54],
  [352, 194],
  [487, 28],
  [563, 103],
  [640, 42],
  [723, 156],
  [821, 70],
  [936, 131],
  [977, 30],
  [72, 304],
  [207, 363],
  [420, 337],
  [582, 383],
  [737, 316],
  [867, 371],
  [960, 277],
];

function Decoration({ effect, id }) {
  if (effect === 'snow')
    return (
      <>
        {stars.map(([x, y], index) => (
          <circle
            key={x}
            className="jic-atmosphere-snow"
            cx={x}
            cy={y}
            r={index % 3 === 0 ? 2.5 : 1.5}
            style={{
              '--effect-delay': `${-index * 1.6}s`,
              '--effect-duration': `${23 + (index % 6)}s`,
              '--effect-drift': `${index % 2 ? 18 : -14}px`,
            }}
          />
        ))}
      </>
    );
  if (effect === 'lanterns')
    return (
      <>
        <defs>
          <radialGradient id={`${id}-lantern-glow`}>
            <stop stopColor="currentColor" stopOpacity=".18" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
        </defs>
        {[
          { x: 18, length: 36 },
          { x: 954, length: 92 },
          { x: 830, length: 30 },
        ].map(({ x, length }, index) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <g className="jic-atmosphere-lantern" style={{ '--effect-delay': `${-index * 3}s` }}>
              <path
                d={`M0 0v${length}`}
                fill="none"
                stroke="currentColor"
                strokeWidth=".8"
                opacity=".55"
              />
              <g transform={`translate(0 ${length})`}>
                <circle cx="0" cy="23" r="70" fill={`url(#${id}-lantern-glow)`} />
                <path
                  d="m-8 0 8-8 8 8m-14 3h12l8 8v25L0 50l-14-14V11Z"
                  fill="currentColor"
                  fillOpacity=".14"
                  stroke="currentColor"
                  strokeWidth="1.1"
                />
                <path d="M-5 13H5V34H-5Z" fill="currentColor" fillOpacity=".65" />
                <path d="M-14 36h28M0 50v7" fill="none" stroke="currentColor" />
              </g>
            </g>
          </g>
        ))}
        {stars.slice(6, 12).map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="1.3" fill="currentColor" opacity=".35" />
        ))}
      </>
    );
  return (
    <>
      {stars.map(([x, y], index) => (
        <g
          key={x}
          className="jic-atmosphere-star"
          style={{
            '--effect-delay': `${-index * 0.8}s`,
            '--effect-duration': `${7 + (index % 5)}s`,
          }}
        >
          {index % 4 === 0 ? (
            <path
              d={`M${x} ${y - 5} ${x + 1.5} ${y - 1.5} ${x + 5} ${y} ${x + 1.5} ${y + 1.5} ${x} ${y + 5} ${x - 1.5} ${y + 1.5} ${x - 5} ${y} ${x - 1.5} ${y - 1.5}Z`}
            />
          ) : (
            <circle cx={x} cy={y} r={index % 3 === 0 ? 1.8 : 1.2} />
          )}
        </g>
      ))}
    </>
  );
}

/** Place inside .jic-atmosphere-host. Controls stay in normal document flow. */
export default function HeroAtmosphere({ effect = 'none', controls = true, className = '' }) {
  const id = useId().replace(/:/g, '');
  const { preference, reducedMotion, hidden } = useAtmospherePreference();
  const state = atmosphereState(effect, preference, reducedMotion, hidden);
  if (state.effect === 'none') return null;
  return (
    <>
      {state.visible && (
        <div
          className={`jic-hero-atmosphere ${className}`}
          data-effect={state.effect}
          data-animated={state.animated ? 'true' : 'false'}
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 1000 420"
            preserveAspectRatio={state.effect === 'lanterns' ? 'xMinYMin meet' : 'xMidYMid slice'}
            focusable="false"
          >
            <Decoration effect={state.effect} id={id} />
          </svg>
        </div>
      )}
      {controls && <AtmosphereControls />}
    </>
  );
}

export function PageAtmosphere({ pagePath, fallbackEffect, ...props }) {
  const { pathname } = useLocation();
  const { getContent } = useContent();
  const path = pagePath || pathname;
  const key = pageEffectKey(path);
  const fallback = fallbackEffect ?? defaultPageEffect(path);
  const effect = normalisePageEffect(key ? getContent(key, fallback) : fallback, fallback);
  return <HeroAtmosphere effect={effect} {...props} />;
}
