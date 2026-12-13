import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useContent } from '@/context/ContentContext';

const SESSION_KEY = 'jic-salawat-shown';
const SALAWAT_DURATION_MS = 5500;
let shownInMemory = false;

export default function SpiritualOverlays() {
  const { editMode } = useContent();
  const { search } = useLocation();
  const preview = new URLSearchParams(search).get('preview') === '1';
  const [open, setOpen] = useState(() => {
    try {
      return !shownInMemory && sessionStorage.getItem(SESSION_KEY) !== '1';
    } catch {
      return !shownInMemory;
    }
  });
  const visible = open && !editMode && !preview;
  const note = useRef(null);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const dismiss = useCallback(() => {
    if (note.current?.contains(document.activeElement))
      document.getElementById('main-content')?.focus({ preventScroll: true });
    setOpen(false);
  }, []);
  useEffect(() => {
    if (!visible) return;
    shownInMemory = true;
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // The in-memory marker still keeps this greeting to one visit.
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || focused || hovered) return undefined;
    const timer = window.setTimeout(dismiss, SALAWAT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [visible, focused, hovered, dismiss]);

  useEffect(() => {
    if (!visible) return undefined;
    // Observe the tap without taking it away from the link or control underneath.
    const tap = (event) => {
      if (!note.current?.contains(event.target)) dismiss();
    };
    const escape = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) dismiss();
    };
    const pointerMove = ({ pointerType, clientX, clientY }) => {
      if (pointerType !== 'mouse' || !note.current) return;
      const { left, top, right, bottom } = note.current.getBoundingClientRect();
      setHovered(clientX >= left && clientX <= right && clientY >= top && clientY <= bottom);
    };
    const pointerLeave = () => setHovered(false);
    document.addEventListener('click', tap, true);
    document.addEventListener('keydown', escape);
    document.addEventListener('pointermove', pointerMove);
    document.documentElement.addEventListener('pointerleave', pointerLeave);
    return () => {
      document.removeEventListener('click', tap, true);
      document.removeEventListener('keydown', escape);
      document.removeEventListener('pointermove', pointerMove);
      document.documentElement.removeEventListener('pointerleave', pointerLeave);
    };
  }, [visible, dismiss]);

  if (!visible) return null;
  return (
    <aside
      ref={note}
      className="jic-salawat-note"
      aria-label="Salawat"
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <div>
        <span className="jic-spiritual-kicker">Salawat</span>
        <p className="jic-salawat-arabic" lang="ar" dir="rtl">
          صَلَّى اللّٰهُ عَلَى سَيِّدِنَا مُحَمَّدٍ
        </p>
        <p className="jic-salawat-transliteration">Sallal-lahu ‘ala Sayyidina Muhammad</p>
      </div>
      <button
        type="button"
        className="jic-spiritual-dismiss"
        aria-label="Dismiss salawat"
        onClick={dismiss}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </aside>
  );
}
