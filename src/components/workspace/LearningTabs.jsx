import React, { useRef } from 'react';
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileText,
  MessageSquare,
  Wallet,
} from 'lucide-react';

const defaultSections = [
  ['progress', 'Progress & plans', ClipboardCheck],
  ['resources', 'Resources', BookOpen],
  ['attendance', 'Attendance', CalendarDays],
  ['meetings', 'Meetings', MessageSquare],
  ['work', 'Student work', FileText],
  ['fees', 'Fees', Wallet],
];
const sections = [['classes', 'Classes & timetable', CalendarDays], ...defaultSections];

/** The panels remain mounted in Learning so changing tabs does not discard drafts. */
export default function LearningTabs({ value, onChange, allowed }) {
  const buttons = useRef({});
  const visible = allowed ? sections.filter(([id]) => allowed.includes(id)) : defaultSections;
  const selected = visible.some(([id]) => id === value) ? value : visible[0]?.[0];
  if (!visible.length) return null;
  return (
    <div
      className="learning-section-tabs"
      role="tablist"
      aria-label="Course sections"
      onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        const current = visible.findIndex(([id]) => buttons.current[id] === document.activeElement);
        if (current < 0) return;
        const index =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? visible.length - 1
              : (current + (event.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length;
        event.preventDefault();
        onChange(visible[index][0]);
        buttons.current[visible[index][0]]?.focus();
      }}
    >
      {visible.map(([id, label, Icon]) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`learning-tab-${id}`}
          ref={(node) => {
            buttons.current[id] = node;
          }}
          aria-selected={selected === id}
          aria-controls={`learning-panel-${id}`}
          tabIndex={selected === id ? 0 : -1}
          onClick={() => onChange(id)}
        >
          <Icon size={18} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
