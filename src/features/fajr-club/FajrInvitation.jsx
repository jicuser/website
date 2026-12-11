import React, { useState } from 'react';
import { Download, Link as LinkIcon, Share2 } from 'lucide-react';
import FajrDialog from './FajrDialog';
import { FAJR_CLUB_NAME } from './model';
import './attendance.css';

const posterPath = '/social/fajr-club-invite.png';
export default function FajrInvitation({ onClose }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const url = `${window.location.origin}/fajr-club/invite`;
  const share = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      let shared = false;
      if (navigator.share && navigator.canShare) {
        const response = await fetch(posterPath, { credentials: 'omit' });
        if (response.ok) {
          const blob = await response.blob();
          const file = new File([blob], 'jic-fajr-invitation.png', { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `${FAJR_CLUB_NAME} · JIC`,
              text: `Join us for Fajr. ${url}`,
              files: [file],
            });
            shared = true;
          }
        }
      }
      if (!shared && navigator.share) {
        await navigator.share({ title: `${FAJR_CLUB_NAME} · JIC`, text: 'Join us for Fajr.', url });
        shared = true;
      }
      if (!shared) await copy();
    } catch (error) {
      if (error?.name !== 'AbortError')
        setMessage('Download the invitation or copy the link below.');
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Invitation link copied.');
    } catch {
      setMessage('Select and copy the invitation link below.');
    }
  };
  return (
    <FajrDialog
      titleId="fajr-invitation-title"
      className="fajr-invitation-dialog"
      onClose={onClose}
    >
      <h2 id="fajr-invitation-title">Invite someone</h2>
      <img
        className="fajr-invite-art"
        src="/social/fajr-club-invite.svg"
        width="1200"
        height="630"
        alt="Rijāl ul-Fajr. Men of Fajr. Join us for Fajr at Jamatia Islamic Centre."
      />
      <div className="fajr-invite-actions">
        <button className="fajr-button" type="button" disabled={busy} onClick={share}>
          <Share2 size={17} aria-hidden="true" />
          {busy ? 'Preparing…' : 'Share invitation'}
        </button>
        <a
          className="fajr-button fajr-button-outline"
          href={posterPath}
          download="jic-fajr-invitation.png"
        >
          <Download size={17} aria-hidden="true" />
          Download
        </a>
        <button className="fajr-text-button" type="button" onClick={copy}>
          <LinkIcon size={17} aria-hidden="true" />
          Copy link
        </button>
      </div>
      <a className="fajr-invite-link" href={url}>
        {url}
      </a>
      {message && <p role="status">{message}</p>}
    </FajrDialog>
  );
}
