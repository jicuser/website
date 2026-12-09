import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { accountUpdatePending, readAccountExperience } from './accountExperience';

const empty = { ready: false, features: {}, links: [], version: 0, error: '' };

export default function useMyAccountAccess(user, profile) {
  const identity = user?.id && profile?.is_active ? user.id : '';
  const [state, setState] = useState({ ...empty, identity: '', loading: false });
  const controller = useRef(null);
  const active = useRef(identity);
  active.current = identity;
  const reload = useCallback(async () => {
    controller.current?.abort();
    if (!identity) return;
    const request = new AbortController();
    controller.current = request;
    setState((current) =>
      current.identity === identity && current.ready
        ? { ...current, refreshing: true }
        : { ...empty, identity, loading: true },
    );
    const timeout = window.setTimeout(() => request.abort(), 10000);
    try {
      const result = await supabase.rpc('get_my_account_access').abortSignal(request.signal);
      if (!request.signal.aborted && accountUpdatePending(result.error, 'get_my_account_access')) {
        if (active.current === identity && controller.current === request)
          setState({ ...empty, identity, ready: true, loading: false, updatePending: true });
        return;
      }
      if (result.error || request.signal.aborted) throw new Error();
      const record = readAccountExperience(result.data);
      if (active.current === identity && controller.current === request)
        setState({
          ...record,
          identity,
          ready: true,
          loading: false,
          refreshing: false,
          error: '',
        });
    } catch {
      if (active.current === identity && controller.current === request)
        setState({
          ...empty,
          identity,
          loading: false,
          error: 'Your account sections could not be loaded. Please try again.',
        });
    } finally {
      window.clearTimeout(timeout);
    }
  }, [identity]);
  useEffect(() => {
    if (!identity) {
      controller.current?.abort();
      setState({ ...empty, identity: '', loading: false });
      return undefined;
    }
    reload();
    window.addEventListener('focus', reload);
    return () => {
      controller.current?.abort();
      window.removeEventListener('focus', reload);
    };
  }, [identity, reload]);
  return state.identity === identity
    ? { ...state, reload }
    : { ...empty, identity, loading: Boolean(identity), reload };
}
