import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { usernameValue } from '@/lib/usernameLogin';
import { ACCOUNT_AFFILIATIONS } from './accountGroups';
import '../portal/connected-services.css';

export default function AccountIdentityEditor({
  accountId,
  managed = false,
  hideUsername = false,
  disabled = false,
  onChanged,
  onStateChange,
}) {
  const [record, setRecord] = useState(null);
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [affiliations, setAffiliations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const lock = useRef(false);
  const mounted = useRef(false);
  const generation = useRef(0);
  const scope = useRef({ accountId, managed });
  scope.current = { accountId, managed };
  const ready = record?.account_id === accountId;
  const sameAffiliations =
    ready &&
    affiliations.length === record.affiliations.length &&
    affiliations.every((value) => record.affiliations.includes(value));
  const dirty = Boolean(
    ready &&
    (managed
      ? (!hideUsername && username !== (record.username || '')) || !sameAffiliations
      : bio !== (record.bio || '')),
  );
  const busy = loading || saving;

  const accept = useCallback(
    (data) => {
      if (
        data?.account_id !== accountId ||
        !Number.isInteger(data.version) ||
        data.version < 0 ||
        !Array.isArray(data.affiliations) ||
        data.affiliations.some((value) => !ACCOUNT_AFFILIATIONS.some(([id]) => id === value))
      )
        throw new Error('Profile could not be confirmed.');
      setRecord(data);
      setUsername(data.username || '');
      setBio(data.bio || '');
      setAffiliations(data.affiliations);
    },
    [accountId],
  );

  useEffect(() => {
    const controller = new AbortController();
    const request = ++generation.current;
    mounted.current = true;
    lock.current = false;
    setRecord(null);
    setLoading(true);
    setSaving(false);
    setError('');
    setNotice('');
    const current = () =>
      !controller.signal.aborted &&
      generation.current === request &&
      scope.current.accountId === accountId &&
      scope.current.managed === managed;
    supabase
      .rpc('get_account_identity', { p_account: accountId })
      .abortSignal(controller.signal)
      .then(({ data, error: failure }) => {
        if (!current()) return;
        if (failure) throw new Error('Profile settings are unavailable. Reload to try again.');
        accept(data);
      })
      .catch((failure) => {
        if (current()) setError(failure.message || 'Profile settings are unavailable.');
      })
      .finally(() => {
        if (current()) setLoading(false);
      });
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [accountId, managed, revision, accept]);

  useEffect(() => {
    onStateChange?.({ dirty, busy });
  }, [dirty, busy, onStateChange]);
  useEffect(() => () => onStateChange?.({ dirty: false, busy: false }), [onStateChange]);

  async function save(event) {
    event.preventDefault();
    if (lock.current || disabled || busy || !ready || !dirty) return;
    if (managed && !hideUsername && username.trim() && !usernameValue(username)) {
      setError('Choose a username of 3–32 letters, numbers, dots, underscores or hyphens.');
      return;
    }
    const request = generation.current;
    const current = () =>
      mounted.current &&
      generation.current === request &&
      scope.current.accountId === accountId &&
      scope.current.managed === managed;
    lock.current = true;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const args = managed
        ? {
            p_account: accountId,
            p_username: hideUsername ? record.username : username,
            p_affiliations: affiliations,
            p_version: record.version,
          }
        : { p_username: record.username, p_bio: bio, p_version: record.version };
      const { data, error: failure } = await supabase.rpc(
        managed ? 'save_managed_account_identity' : 'save_my_account_identity',
        args,
      );
      if (!current()) return;
      if (failure) throw new Error(failure.message || 'Profile could not be saved.');
      accept(data);
      setNotice('Profile saved.');
      onChanged?.(data);
    } catch (failure) {
      if (current()) setError(failure.message || 'Profile could not be saved.');
    } finally {
      if (current()) {
        lock.current = false;
        setSaving(false);
      }
    }
  }

  const blocked = disabled || busy || !ready;
  return (
    <section
      className="connected-service"
      aria-label={
        managed ? (hideUsername ? 'JIC associations' : 'Login name and affiliations') : 'My profile'
      }
    >
      <h2>
        {managed ? (hideUsername ? 'JIC associations' : 'Login name & affiliations') : 'My profile'}
      </h2>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {loading ? (
        <p role="status">Loading profile…</p>
      ) : !ready ? (
        <button
          type="button"
          onClick={() => setRevision((value) => value + 1)}
          disabled={busy || disabled}
        >
          Reload profile
        </button>
      ) : (
        <form onSubmit={save}>
          {managed && !hideUsername ? (
            <label>
              Username
              <input
                aria-label="Username"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={32}
                value={username}
                disabled={blocked}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
          ) : !managed ? (
            <p>
              Username: <strong>{record.username || 'Not assigned'}</strong>
              <br />
              <small>Ask a JIC administrator to change your username or password.</small>
            </p>
          ) : null}
          {managed ? (
            <fieldset className="connected-people">
              <legend>JIC associations</legend>
              {ACCOUNT_AFFILIATIONS.map(([id, label]) => (
                <label key={id}>
                  <input
                    type="checkbox"
                    disabled={blocked}
                    checked={affiliations.includes(id)}
                    onChange={(event) =>
                      setAffiliations((current) =>
                        event.target.checked
                          ? [...current, id]
                          : current.filter((value) => value !== id),
                      )
                    }
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          ) : (
            <>
              <label>
                Private bio
                <textarea
                  aria-label="Private bio"
                  maxLength={500}
                  rows={3}
                  disabled={blocked}
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                />
              </label>
              <small>Only you can read this bio.</small>
              <p>
                {affiliations
                  .map(
                    (id) => ACCOUNT_AFFILIATIONS.find((affiliation) => affiliation[0] === id)?.[1],
                  )
                  .filter(Boolean)
                  .join(' · ') || 'No additional associations assigned.'}
              </p>
            </>
          )}
          {managed && (
            <small>Associations organise the directory. Set permissions in Staff access.</small>
          )}
          <div className="connected-service-actions">
            <button disabled={blocked || !dirty}>{saving ? 'Saving…' : 'Save profile'}</button>
            <button
              type="button"
              disabled={blocked || !dirty}
              onClick={() => {
                accept(record);
                setError('');
              }}
            >
              Cancel changes
            </button>
            {error && (
              <button
                type="button"
                disabled={blocked}
                onClick={() => setRevision((value) => value + 1)}
              >
                {dirty ? 'Discard changes and reload' : 'Reload profile'}
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
