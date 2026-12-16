import React from 'react';
import { Navigate } from 'react-router-dom';

/** Retired setup links must not consume an invitation or change a member's password. */
export default function AccountSetupPage() {
  return <Navigate to="/account/recovery" replace />;
}
