import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { canonicalPagePath } from '@/content/pageAliases';
import { prayerSpaceShortLinkTarget } from '@/lib/prayerSpaceRoutes';

export default function CanonicalPageRedirect() {
  const { pathname, search, hash, state } = useLocation();
  if (pathname.replace(/\/+$/, '') === '/space')
    return <Navigate to={prayerSpaceShortLinkTarget(search, hash)} replace />;
  return (
    <Navigate to={{ pathname: canonicalPagePath(pathname), search, hash }} state={state} replace />
  );
}
