import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useContent } from '@/context/ContentContext';

const SESSION_KEY = 'jic-salawat-shown';
const SALAWAT_DELAY_MS = 650;
const SALAWAT_DURATION_MS = 5500;
const SALAWAT_FADE_MS = 180;
let shownInMemory = false;

/**
 * A brief, dismissible salawat moment on the homepage.
 * This is not a blocking dialog: it never requests credentials or changes navigation.
 */
export default function SpiritualOverlays() {
  const { editMode } = useContent();
  const { search } = useLocation();
  const preview = new URLSearchParams(search).get('preview') === '1';
  const [eligible, setEligible] = useState(() => {
    try {
      return !shownInMemory && sessionStorage.getItem(SESSION_KEY) !== '1';
    } catch {
      return !shownInMemory;
    }
  });
  const [appeared, setAppeared] = useState(false);
  const [closing, setClosing] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const note = useRef(null);
  const visible = eligible && appeared && !editMode && !preview;

  const dismiss = useCallback(() => {
    if (!visible || closing) return;
    if (note.current?.contains(document.activeElement))
      document.getElementById('main-content')?.focus({ preventScroll: true });
    setClosing(true);
  }, [visible, closing]);

  useEffect(() => {
    if (!eligible || editMode || preview) return undefined;
    const timer = window.setTimeout(() => setAppeared(true), SALAWAT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [eligible, editMode, preview]);

  useEffect(() => {
    if (!visible) return;
    shownInMemory = true;
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // The in-memory marker still prevents repeat display in this visit.
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || closing || focused || hovered) return undefined;
    const timer = window.setTimeout(dismiss, SALAWAT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [visible, closing, focused, hovered, dismiss]);

  useEffect(() => {
    if (!closing) return undefined;
    const timer = window.setTimeout(() => setEligible(false), SALAWAT_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    if (!visible) return undefined;
    // Dismiss on any background tap without stealing the user's intended link.
    const onPageTap = (event) => {
      if (!note.current?.contains(event.target)) dismiss();
    };
    document.addEventListener('click', onPageTap, true);
    return () => document.removeEventListener('click', onPageTap, true);
  }, [visible, dismiss]);

  useEffect(() => {
    if (!visible) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) dismiss();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [visible, dismiss]);

  if (!visible) return null;
  return (
    <div
      className={`jic-salawat-overlay${closing ? ' is-closing' : ''}`}
      onClick={dismiss}
      role="presentation"
    >
      <aside
        ref={note}
        className="jic-salawat-note"
        aria-label="Salawat upon the Prophet"
        aria-live="polite"
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <span className="jic-spiritual-kicker">A moment of salawat</span>
        <p className="jic-salawat-arabic" lang="ar" dir="rtl">
          صَلَّى اللّٰهُ عَلَى سَيِّدِنَا مُحَمَّدٍ
        </p>
        <p className="jic-salawat-transliteration">
          Sallallahu ‘ala Sayyidina Muhammad ﷺ
        </p>
        <p className="jic-salawat-hint">Tap anywhere to continue</p>
        <button
          type="button"
          className="jic-spiritual-dismiss"
          aria-label="Dismiss salawat"
          onClick={dismiss}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </aside>
    </div>
  );
}
