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
            <p className="workspace-kicker">Your place at JIC</p>
            <h1>Request a JIC account</h1>
            <p className="workspace-lead">
              Tell us what you need. If your request is approved, an admin will create your account
              and choose the access you need.
            </p>
            <p className="workspace-meta">
              Member accounts are available for adults and children, including children who do not
              attend the madrasah. A parent or guardian should help with a child’s request.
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
