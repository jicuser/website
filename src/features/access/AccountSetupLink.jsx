import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Eye, ShieldCheck, X } from 'lucide-react';

/** Keep the setup credential in this mounted view only; never turn it into a navigation link. */
export default function AccountSetupLink({ setup, onDismiss, onIdle }) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState('');
  const [copyError, setCopyError] = useState(false);
  const title = useRef(null);
  const field = useRef(null);
  const idleTimer = useRef(null);
  const idleAction = useRef(onIdle);

  useEffect(() => {
    idleAction.current = onIdle;
  }, [onIdle]);

  const keepVisible = useCallback(() => {
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => idleAction.current(), 5 * 60 * 1000);
  }, []);

  useEffect(() => {
    keepVisible();
    return () => clearTimeout(idleTimer.current);
  }, [keepVisible]);

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (revealed) {
      field.current?.focus({ preventScroll: true });
      field.current?.select();
    }
  }, [revealed]);

  const copy = async (codeOnly = false) => {
    setCopied('');
    setCopyError(false);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      const token = new URLSearchParams(new URL(setup.url).hash.slice(1)).get('invite_token');
      if (codeOnly && !token) throw Error('Setup code unavailable');
      await navigator.clipboard.writeText(codeOnly ? token : setup.url);
      setCopied(codeOnly ? 'code' : 'link');
    } catch {
      setCopyError(true);
    }
  };

  return (
    <section
      className="account-setup-result"
      aria-labelledby="account-setup-result-title"
      onPointerDown={keepVisible}
      onKeyDown={keepVisible}
      onFocusCapture={keepVisible}
    >
      <div className="account-setup-result-icon">
        <ShieldCheck size={24} aria-hidden="true" />
      </div>
      <h4 id="account-setup-result-title" ref={title} tabIndex={-1}>
        One-time setup link ready
      </h4>
      <p className="account-setup-recipient">
        <strong>{setup.recipient.name}</strong>
        <span>{setup.recipient.email}</span>
      </p>
      <p id="account-setup-private-note">
        Check the recipient’s identity and share this link only with them. They accept the
        invitation to sign in and finish setup. Keep it private and do not accept it in your own
        admin session.
      </p>
      <div className="admin-actions">
        <button type="button" className="admin-button primary" onClick={() => copy(false)}>
          {copied === 'link' ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
          {copied === 'link' ? 'Copy link again' : 'Copy one-time setup link'}
        </button>
        <button type="button" className="admin-button" onClick={() => copy(true)}>Copy temporary setup code</button>
        <button
          type="button"
          className="admin-button"
          aria-expanded={revealed}
          aria-controls="account-setup-link-field"
          onClick={() => setRevealed((current) => !current)}
        >
          <Eye size={17} aria-hidden="true" />
          {revealed ? 'Hide link' : 'Show link'}
        </button>
      </div>
      {copied && (
        <p role="status">
          {copied === 'code'
            ? 'Setup code copied. Give it privately to this person.'
            : 'Setup link copied. Share it privately with this person.'}
        </p>
      )}
      {copyError && (
        <p className="admin-error" role="alert">
          Copy was not available. Choose Show link, then select and copy it yourself.
        </p>
      )}
      {revealed && (
        <label className="account-setup-link-field" id="account-setup-link-field">
          Private one-time setup link
          <textarea
            ref={field}
            value={setup.url}
            readOnly
            rows={3}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-describedby="account-setup-private-note"
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
      <p className="account-setup-recovery-note">
        The recipient can use the link or enter the code from First-time setup on My JIC. The link is hidden when you close this view or leave it idle for five minutes. Hiding it
        does not cancel it; the account service controls its validity. If it expires or is lost,
        open Needs setup to create another for the same account.
      </p>
      <button type="button" className="admin-button" onClick={onDismiss}>
        <X size={16} aria-hidden="true" />
        Close and clear link
      </button>
    </section>
  );
}
