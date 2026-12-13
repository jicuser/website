import React, { useState } from 'react';
import { Download, Link as LinkIcon, Share2 } from 'lucide-react';
import FajrDialog from './FajrDialog';
import { FAJR_CLUB_INVITE_PATH, FAJR_CLUB_NAME } from './model';
import { SITE_ORIGIN } from '@/lib/pageMetadata';
import './attendance.css';

export const FAJR_POSTER_PATH = '/social/fajr-club-invite.png';
export const FAJR_POSTER_ALT =
  'Rijāl ul-Fajr. Men of Fajr. Join us for Fajr at Jamatia Islamic Centre.';
export default function FajrInvitation({ onClose }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const url = `${SITE_ORIGIN}${FAJR_CLUB_INVITE_PATH}`;
  const share = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      // Share the clean page URL so WhatsApp reads its poster and the link stays tappable.
      // The full-size image remains a separate download for printing or sharing as a photo.
      if (navigator.share) {
        await navigator.share({ title: `${FAJR_CLUB_NAME} · JIC`, text: 'Join us for Fajr.', url });
      } else {
        await copy();
      }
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
        alt={FAJR_POSTER_ALT}
      />
      <div className="fajr-invite-actions">
        <button className="fajr-button" type="button" disabled={busy} onClick={share}>
          <Share2 size={17} aria-hidden="true" />
          {busy ? 'Preparing…' : 'Share invitation'}
        </button>
        <a
          className="fajr-button fajr-button-outline"
          href={FAJR_POSTER_PATH}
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
