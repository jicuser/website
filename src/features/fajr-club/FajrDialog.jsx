import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function FajrDialog({ titleId, children, onClose, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      previous?.focus?.();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`fajr-native-dialog ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="fajr-dialog-body">
        <button
          type="button"
          className="fajr-dialog-close"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={22} aria-hidden="true" />
        </button>
        {children}
      </div>
    </dialog>
  );
}
