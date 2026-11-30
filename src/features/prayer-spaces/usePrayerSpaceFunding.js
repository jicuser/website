import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { readPrayerSpaceFundingResponse, validPrayerCampaignSlug } from './funding';

const empty = { byId: {}, spaces: [], campaignId: null, catalogReady: false };
export default function usePrayerSpaceFunding(slug, enabled = true) {
  const activeSlug = enabled && validPrayerCampaignSlug(slug) ? slug : '';
  const [state, setState] = useState({ ...empty, slug: '', loading: false, error: '' });
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    if (!activeSlug) {
      setState({ ...empty, slug: '', loading: false, error: '' });
      return undefined;
    }
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    setState({ ...empty, slug: activeSlug, loading: true, error: '' });
    supabase
      .rpc('public_prayer_space_funding', { p_slug: activeSlug })
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) throw error;
        setState({
          ...readPrayerSpaceFundingResponse(data),
          slug: activeSlug,
          loading: false,
          error: '',
        });
      })
      .catch(() => {
        if (active)
          setState({
            ...empty,
            slug: activeSlug,
            loading: false,
            error: 'Confirmed space funding is unavailable right now.',
          });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [activeSlug, revision]);
  useEffect(() => {
    if (!activeSlug) return undefined;
    const visibleRefresh = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const interval = window.setInterval(visibleRefresh, 60000);
    window.addEventListener('focus', visibleRefresh);
    window.addEventListener('jic-prayer-space-funding-updated', visibleRefresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', visibleRefresh);
      window.removeEventListener('jic-prayer-space-funding-updated', visibleRefresh);
    };
  }, [activeSlug, refresh]);
  if (state.slug !== activeSlug)
    return { ...empty, loading: Boolean(activeSlug), error: '', refresh };
  return { ...state, refresh };
}
