import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import AccountRequestForm from '@/components/account/AccountRequestForm';
import '@/styles/workspace.css';

export default function AccountRequestPage() {
  const { user, profile } = useAuth();
  const location = useLocation();
  const existingAccount = Boolean(user?.email && profile?.is_active);
  const mode = new URLSearchParams(location.search).get('mode');
  const purpose = existingAccount ? (mode === 'family' ? 'family' : 'access') : 'new';
  return (
    <div className="community-workspace account-request-page">
      <div className="workspace-wrap workspace-request-layout">
        <header className="workspace-header">
          <div>
            <h1>{purpose === 'family' ? 'Request a family connection' : existingAccount ? 'Request additional access' : 'Request a JIC account'}</h1>
            <p className="workspace-lead">The team will review your request and arrange access.</p>
            <p className="workspace-meta">
              Adults and children, including children who do not attend the madrasah, can request an
              account. A parent or guardian should help with a child’s request.
            </p>
          </div>
          <Link to="/portal">{existingAccount ? 'Back to My JIC' : 'Already have an account? Sign in'}</Link>
        </header>
        <section className="workspace-card account-request-panel" aria-label="Account request">
          <AccountRequestForm
            key={user?.id || 'visitor'}
            existingAccount={existingAccount}
            purpose={purpose}
            initialName={profile?.display_name || ''}
            initialEmail={user?.email || location.state?.email || ''}
          />
        </section>
      </div>
    </div>
  );
}
