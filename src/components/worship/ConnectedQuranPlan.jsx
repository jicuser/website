import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import useMemberJourney from '@/features/portal/useMemberJourney';
import { canViewAccountFeature } from '@/features/access/accountExperience';
import QuranReadingPlan from './QuranReadingPlan';

/** Public plans and the member home use the same per-account season record. */
export default function ConnectedQuranPlan({ seasonKey = 'personal', ...props }) {
  const auth = useAuth();
  const { user, loading } = auth;
  const journey = useMemberJourney();
  const account = Boolean(user);
  const permitted = canViewAccountFeature(auth, 'personal.quran');
  return (
    <>
      <QuranReadingPlan
        {...props}
        seasonKey={seasonKey}
        progress={account || loading ? journey.data?.quran?.[seasonKey] || {} : undefined}
        onProgressChange={
          permitted && journey.active && !journey.loading && !journey.saving && !journey.error
            ? (next) => journey.saveSection('quran', { ...journey.data.quran, [seasonKey]: next })
            : undefined
        }
        saveLabel={
          account
            ? !permitted && auth.accountAccess?.ready
              ? 'Personal reading progress is not enabled for this account.'
              : journey.loading
                ? 'Loading your saved account progress…'
                : 'Saved privately to your JIC account.'
            : undefined
        }
      />
      {journey.error && (
        <p role="alert">
          {journey.error}{' '}
          <button type="button" onClick={journey.reload}>
            Refresh progress
          </button>
        </p>
      )}
      {!account && !loading && (
        <p className="jic-quran-plan-storage">
          <Link to="/portal">Sign in to keep a separate plan in your JIC account.</Link>
        </p>
      )}
    </>
  );
}
