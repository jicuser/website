import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useContent } from '@/context/ContentContext';

const SESSION_KEY = 'jic-salawat-shown';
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
  useEffect(() => {
    if (!visible) return;
    shownInMemory = true;
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // The in-memory marker still keeps this greeting to one visit.
    }
  }, [visible]);

  if (!visible) return null;
  return (
    <aside className="jic-salawat-note" aria-label="Salawat">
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
        onClick={(event) => {
          if (document.activeElement === event.currentTarget)
            document.getElementById('main-content')?.focus({ preventScroll: true });
          setOpen(false);
        }}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </aside>
  );
}
