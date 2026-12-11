import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import AccountRequestForm from '@/components/account/AccountRequestForm';
import '@/styles/workspace.css';

export default function AccountRequestPage() {
  const { user, profile } = useAuth();
  const location = useLocation();
  return (
    <div className="community-workspace account-request-page">
      <div className="workspace-wrap workspace-request-layout">
        <header className="workspace-header">
          <div>
            <h1>Request a JIC account</h1>
            <p className="workspace-lead">The team will review your request and arrange access.</p>
            <p className="workspace-meta">
              Adults and children, including children who do not attend the madrasah, can request an
              account. A parent or guardian should help with a child’s request.
            </p>
          </div>
          <Link to="/portal">Already have an account? Sign in</Link>
        </header>
        <section className="workspace-card account-request-panel" aria-label="Account request">
          <AccountRequestForm
            initialName={profile?.display_name || ''}
            initialEmail={user?.email || location.state?.email || ''}
          />
        </section>
      </div>
    </div>
  );
}
