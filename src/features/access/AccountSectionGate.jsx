import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { canViewAccountFeature } from './accountExperience';

export default function AccountSectionGate({ feature, children }) {
  const auth = useAuth();
  if (auth.accountAccess?.loading) return <p role="status">Checking your account sections…</p>;
  if (auth.accountAccess?.error)
    return (
      <section className="workspace-card" role="alert">
        <p>{auth.accountAccess.error}</p>
        <button type="button" onClick={auth.accountAccess.reload}>
          Try again
        </button>
        <Link to="/portal">Back to my account</Link>
      </section>
    );
  if (!canViewAccountFeature(auth, feature))
    return (
      <section className="workspace-card">
        <h2>This section is not enabled for your account</h2>
        <p>Contact the office if you need access.</p>
        <Link to="/portal">Back to my account</Link>
      </section>
    );
  return children;
}
