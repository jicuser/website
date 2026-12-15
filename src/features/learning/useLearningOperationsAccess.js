import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';

const NONE = Object.freeze({ ready: false, departments: [], teacher_qr: false, student_qr: false });

/** The database, not staff labels or the chosen hub, determines eligibility. */
export default function useLearningOperationsAccess(auth, enabled) {
  const identity = enabled && auth?.profile?.is_active ? auth.user?.id || '' : '';
  const [state, setState] = useState({ identity: '', data: NONE, loading: false });
  useEffect(() => {
    if (!identity) return;
    let active = true;
    let controller;
    const refresh = async () => {
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;
      setState({ identity, data: NONE, loading: true });
      try {
        const { data, error } = await supabase.rpc('get_learning_operations_access').abortSignal(signal);
        if (!active || signal.aborted) return;
        if (error || data?.ready !== true || !Array.isArray(data.departments)) {
          setState({ identity, data: NONE, loading: false });
          return;
        }
        setState({ identity, loading: false, data: {
          ready: true,
          departments: [...new Set(data.departments.filter(value => ['adult','madrassah'].includes(value)))],
          teacher_qr: data.teacher_qr === true,
          student_qr: data.student_qr === true,
        } });
      } catch {
        if (active && !signal.aborted) setState({ identity, data: NONE, loading: false });
      }
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; controller?.abort(); window.removeEventListener('focus', refresh); };
  }, [identity, auth?.accountAccess?.version, auth?.profile]);
  return identity && state.identity === identity ? { ...state.data, loading: state.loading } : { ...NONE, loading: Boolean(identity) };
}
