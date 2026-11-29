import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { readPrayerSpaceConfig } from './model';

export default function usePrayerSpaceCampaign(config) {
  const slug = readPrayerSpaceConfig(config).campaignSlug;
  const [state, setState] = useState({ slug: '', campaign: null, loading: false, error: '' });
  useEffect(() => {
    if (!slug) {
      setState({ slug, campaign: null, loading: false, error: '' });
      return undefined;
    }
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);
    setState({ slug, campaign: null, loading: true, error: '' });
    supabase
      .rpc('public_community_campaigns', { p_slug: slug })
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) throw error;
        const campaign = Array.isArray(data)
          ? data.find((item) => item.slug === slug && ['published', 'closed'].includes(item.status))
          : null;
        if (!campaign) {
          setState({
            slug,
            campaign: null,
            loading: false,
            error: 'The linked campaign is not currently public.',
          });
          return;
        }
        if (
          !Number.isSafeInteger(campaign.target_pence) ||
          campaign.target_pence <= 0 ||
          !Number.isSafeInteger(campaign.raised_pence) ||
          campaign.raised_pence < 0
        )
          throw new Error('Campaign totals are unavailable.');
        setState({ slug, campaign, loading: false, error: '' });
      })
      .catch(() => {
        if (active)
          setState({
            slug,
            campaign: null,
            loading: false,
            error: 'Confirmed campaign progress is unavailable right now.',
          });
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [slug]);
  // Never flash another campaign's balance when configuration changes.
  if (state.slug !== slug) return { campaign: null, loading: Boolean(slug), error: '' };
  return { campaign: state.campaign, loading: state.loading, error: state.error };
}
