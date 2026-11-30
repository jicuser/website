import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';

export default function useRamadanTimetable(firstDate, lastDate) {
  const [state, setState] = useState({ key: '', rows: [], loading: false, error: '' });
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const key = firstDate && lastDate ? `${firstDate}:${lastDate}` : '';
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    setState((current) => ({
      key,
      rows: current.key === key ? current.rows : [],
      loading: true,
      error: '',
    }));
    supabase
      .from('prayer_times')
      .select(
        'd_date,fajr_begins,fajr_jamah,sunrise,zuhr_begins,zuhr_jamah,asr_begins,asr_jamah,maghrib_begins,maghrib_jamah,isha_begins,isha_jamah',
      )
      .gte('d_date', firstDate)
      .lte('d_date', lastDate)
      .order('d_date')
      .limit(31)
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (error) throw error;
        if (active) setState({ key, rows: data || [], loading: false, error: '' });
      })
      .catch(() => {
        if (active)
          setState({
            key,
            rows: [],
            loading: false,
            error: 'The Ramadan timetable could not be loaded. Please try again.',
          });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [key, firstDate, lastDate, revision]);
  useEffect(() => {
    if (!key) return undefined;
    const visibleRefresh = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const timer = window.setInterval(visibleRefresh, 60000);
    window.addEventListener('focus', visibleRefresh);
    window.addEventListener('jic-content-updated', visibleRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', visibleRefresh);
      window.removeEventListener('jic-content-updated', visibleRefresh);
    };
  }, [key, refresh]);
  return state.key === key
    ? { ...state, refresh }
    : { rows: [], loading: Boolean(key), error: '', refresh };
}
