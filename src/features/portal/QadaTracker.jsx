import React, { useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { QADA_PRAYERS, changeQada, normaliseQada, validateQadaDraft } from './memberHome';

export default function QadaTracker({ value, onSave, saving, disabled }) {
  const counts = normaliseQada(value);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(counts);
  const [notice, setNotice] = useState('');
  const [undo, setUndo] = useState(null);
  async function complete(key) {
    if (saving || disabled || !counts[key]) return;
    if (await onSave(changeQada(counts, key, -1))) {
      setUndo(key);
      setNotice('One prayer marked complete.');
    }
  }
  return (
    <section className="member-qada" aria-labelledby="qada-title">
      <header>
        <p className="member-eyebrow">Private to your account</p>
        <h2 id="qada-title">Your qada prayer record</h2>
        <p>Keep your own remaining counts and update them when you make up a prayer.</p>
      </header>
      <div className="member-qada-list">
        {QADA_PRAYERS.map(([key, label]) => (
          <div key={key}>
            <span>{label}</span>
            <strong>
              {counts[key].toLocaleString('en-GB')}
              <small> remaining</small>
            </strong>
            <button
              type="button"
              disabled={disabled || saving || !counts[key]}
              aria-label={`Mark one ${label} complete`}
              onClick={() => complete(key)}
            >
              <Check size={17} />
              Complete one
            </button>
          </div>
        ))}
      </div>
      <p role="status">{notice}</p>
      {undo && (
        <button
          type="button"
          className="member-text-button"
          disabled={saving || disabled}
          onClick={async () => {
            if (await onSave(changeQada(counts, undo, 1))) {
              setUndo(null);
              setNotice('Last completion undone.');
            }
          }}
        >
          <RotateCcw size={16} />
          Undo last completion
        </button>
      )}
      {!editing ? (
        <button
          type="button"
          className="member-secondary"
          disabled={disabled}
          onClick={() => {
            setDraft(counts);
            setEditing(true);
            setNotice('');
          }}
        >
          Set or correct my remaining counts
        </button>
      ) : (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            try {
              const next = validateQadaDraft(draft);
              if (await onSave(next)) {
                setEditing(false);
                setUndo(null);
                setNotice('Your counts are saved.');
              }
            } catch (error) {
              setNotice(error.message);
            }
          }}
        >
          <fieldset disabled={disabled || saving}>
            <legend>Remaining prayers</legend>
            <div className="member-qada-inputs">
              {QADA_PRAYERS.map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    value={draft[key]}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, [key]: event.target.value }))
                    }
                  />
                </label>
              ))}
            </div>
            <div className="member-actions">
              <button type="submit">Save counts</button>
              <button type="button" className="member-secondary" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </div>
          </fieldset>
        </form>
      )}
      <p className="member-note">
        You enter these numbers yourself. Nothing is added automatically, and this record is not
        shown to other members or staff.
      </p>
    </section>
  );
}
