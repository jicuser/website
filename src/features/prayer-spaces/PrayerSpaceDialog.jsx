import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function PrayerSpaceDialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current;
    element.showModal();
    return () => {
      if (element.open) element.close();
    };
  }, []);
  return (
    <dialog
      className="ps-dialog"
      ref={ref}
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      aria-labelledby="ps-dialog-title"
    >
      <div className="ps-dialog-heading">
        <h2 id="ps-dialog-title">{title}</h2>
        <button
          type="button"
          className="ps-icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={22} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
