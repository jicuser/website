import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import useMemberJourney from '@/features/portal/useMemberJourney';
import { canViewAccountFeature } from '@/features/access/accountExperience';
import {
  FAJR_PROGRESS_KEY,
  londonFajrDate,
  normaliseFajrProgress,
  updateFajrProgress,
} from './model';

export default function useFajrProgress(defaultGoal = 7) {
  const auth = useAuth();
  const member = useMemberJourney();
  const account = Boolean(auth.user) || auth.loading;
  const permitted = canViewAccountFeature(auth, 'personal.fajr');
  const [today, setToday] = useState(londonFajrDate);
  const [progress, setProgress] = useState(() => {
    if (account) return normaliseFajrProgress(null, londonFajrDate(), defaultGoal);
    try {
      return normaliseFajrProgress(
        localStorage.getItem(FAJR_PROGRESS_KEY),
        londonFajrDate(),
        defaultGoal,
      );
    } catch {
      return normaliseFajrProgress(null, londonFajrDate(), defaultGoal);
    }
  });
  const progressRef = useRef(progress);
  const [storageError, setStorageError] = useState('');
  useEffect(() => {
    if (!account)
      try {
        const next = normaliseFajrProgress(
          localStorage.getItem(FAJR_PROGRESS_KEY),
          londonFajrDate(),
          defaultGoal,
        );
        progressRef.current = next;
        setProgress(next);
      } catch {}
    const refreshDate = () => setToday(londonFajrDate());
    const timer = window.setInterval(refreshDate, 30000);
    const read = (event) => {
      if (account) return;
      if (event.key === FAJR_PROGRESS_KEY || event.key === null) {
        const next = normaliseFajrProgress(event.newValue, londonFajrDate(), defaultGoal);
        progressRef.current = next;
        setProgress(next);
      }
    };
    window.addEventListener('focus', refreshDate);
    window.addEventListener('storage', read);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshDate);
      window.removeEventListener('storage', read);
    };
  }, [defaultGoal, account]);
  const update = useCallback((action) => {
    const day = londonFajrDate();
    setToday(day);
    let current = progressRef.current;
    try {
      const stored = localStorage.getItem(FAJR_PROGRESS_KEY);
      if (stored) current = normaliseFajrProgress(stored, day, current.goal);
    } catch {}
    const next = updateFajrProgress(current, action, day);
    try {
      localStorage.setItem(FAJR_PROGRESS_KEY, JSON.stringify(next));
      setStorageError('');
    } catch {
      setStorageError(
        'This browser cannot save your progress. Your steps will stay for this visit only.',
      );
    }
    progressRef.current = next;
    setProgress(next);
  }, []);
  if (account)
    return {
      progress: normaliseFajrProgress(member.data?.fajr, today, defaultGoal),
      today,
      update: (action) =>
        permitted && member.active && !member.loading && !member.saving && !member.error
          ? member.saveSection(
              'fajr',
              updateFajrProgress(
                normaliseFajrProgress(member.data?.fajr, today, defaultGoal),
                action,
                today,
              ),
            )
          : false,
      storageError: member.error,
      storageKind: 'account',
      storageLabel:
        !permitted && auth.accountAccess?.ready
          ? 'Personal Fajr progress is not enabled for this account.'
          : member.loading
            ? 'Loading your saved account progress…'
            : 'Saved privately to your JIC account.',
      disabled:
        !permitted || !member.active || member.loading || member.saving || Boolean(member.error),
      refresh: member.reload,
    };
  return { progress, today, update, storageError, disabled: false };
}
