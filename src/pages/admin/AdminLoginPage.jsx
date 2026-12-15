import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { adminReturnDestination } from '@/lib/portalDestination';

/** Keep old bookmarks, but use My JIC as the only sign-in interface. */
export default function AdminLoginPage() {
  const location = useLocation();
  const destination = adminReturnDestination(location.state?.from) || '/admin';
  const params = new URLSearchParams({ adminNext: destination });
  return <Navigate to={`/portal?${params}`} replace />;
}
