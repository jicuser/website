import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabaseClient';
import { canViewAccountFeature } from '@/features/access/accountExperience';

export const MEMBER_JOURNEY_EVENT = 'jic-member-progress-updated';
const blank = { data: {}, version: 0, updated_at: null };

/** Account and linked-child plans never read or copy a guest's device storage. */
export default function useMemberJourney(subject = 'self', enabled = true) {
  const auth = useAuth();
  const { user, profile, accountAccess } = auth;
  const sectionsReady =
    !accountAccess || (accountAccess.ready && !accountAccess.loading && !accountAccess.error);
  const active = Boolean(enabled && user?.id && profile?.is_active && sectionsReady);
  const identity = active ? `${user.id}:${subject}` : '';
  const [record, setRecord] = useState({ identity: '', ...blank });
  const [loading, setLoading] = useState(active);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const latest = useRef({ identity, ...blank });
  const mountedIdentity = useRef(identity);
  mountedIdentity.current = identity;
  const savingRef = useRef(false);
  const readController = useRef(null);
  const writeController = useRef(null);

  const reload = useCallback(async () => {
    if (savingRef.current) return;
    readController.current?.abort();
    if (!identity) {
      setRecord({ identity: '', ...blank });
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    readController.current = controller;
    setLoading(true);
    setError('');
    try {
      const result = await supabase
        .rpc('read_member_journey', { p_subject: subject })
        .abortSignal(controller.signal);
      if (controller.signal.aborted || mountedIdentity.current !== identity) return;
      if (result.error || !result.data || !Number.isInteger(result.data.version)) throw new Error();
      const next = { ...result.data, identity };
      latest.current = next;
      setRecord(next);
    } catch {
      if (!controller.signal.aborted && mountedIdentity.current === identity) {
        latest.current = { identity, ...blank };
        setRecord({ identity, ...blank });
        setError('Your saved progress could not be loaded. Refresh before making changes.');
      }
    } finally {
      if (!controller.signal.aborted && mountedIdentity.current === identity) setLoading(false);
    }
  }, [identity, subject]);

  useEffect(() => {
    latest.current = { identity, ...blank };
    savingRef.current = false;
    setSaving(false);
    reload();
    const refresh = (event) => {
      if (savingRef.current) return;
      if (event.type === 'focus' || event.detail?.identity === identity) reload();
    };
    window.addEventListener('focus', refresh);
    window.addEventListener(MEMBER_JOURNEY_EVENT, refresh);
    return () => {
      readController.current?.abort();
      writeController.current?.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener(MEMBER_JOURNEY_EVENT, refresh);
    };
  }, [identity, reload]);

  const saveSection = useCallback(
    async (section, value) => {
      if (
        !identity ||
        (section !== 'preferences' && !canViewAccountFeature(auth, `personal.${section}`)) ||
        latest.current.identity !== identity ||
        loading ||
        error ||
        savingRef.current
      )
        return false;
      savingRef.current = true;
      readController.current?.abort();
      setSaving(true);
      const controller = new AbortController();
      writeController.current = controller;
      try {
        const result = await supabase
          .rpc('save_member_journey', {
            p_subject: subject,
            p_section: section,
            p_value: value,
            p_version: latest.current.version,
          })
          .abortSignal(controller.signal);
        if (controller.signal.aborted || mountedIdentity.current !== identity) return false;
        if (result.error || !result.data) {
          setError(
            result.error?.message?.includes('another window')
              ? 'Your progress changed in another window. Refresh, then try this change again.'
              : 'This change could not be saved. Refresh and try again.',
          );
          return false;
        }
        const next = { ...result.data, identity };
        latest.current = next;
        setRecord(next);
        window.dispatchEvent(new CustomEvent(MEMBER_JOURNEY_EVENT, { detail: { identity } }));
        return true;
      } catch {
        if (!controller.signal.aborted && mountedIdentity.current === identity)
          setError('This change could not be saved. Refresh and try again.');
        return false;
      } finally {
        if (mountedIdentity.current === identity) {
          savingRef.current = false;
          setSaving(false);
        }
      }
    },
    [identity, subject, loading, error, auth],
  );

  return {
    active,
    data: record.identity === identity ? record.data : {},
    version: record.identity === identity ? record.version : 0,
    loading: active && (loading || record.identity !== identity),
    saving,
    error,
    reload,
    saveSection,
  };
}
