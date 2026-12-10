import React, { lazy, Suspense, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Award, BookOpen, ShieldCheck, Users, Wallet } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { portalDestination } from '@/lib/portalDestination';
import PortalSignIn from '@/features/portal/PortalSignIn';
import PortalWorkspace from '@/features/portal/PortalWorkspace';
import PortalAccountHome from '@/features/portal/PortalAccountHome';
import useLearningAccess from '@/features/learning/useLearningAccess';
import { AdminSaveProvider } from '@/context/AdminSaveContext';
import { canViewAccountFeature, canViewAccountSection } from '@/features/access/accountExperience';
import AccountSectionGate from '@/features/access/AccountSectionGate';
import { FAJR_CLUB_NAME } from '@/features/fajr-club/model';
const LearningPortal = lazy(() => import('@/features/learning/LearningPortal'));
const MemberForms = lazy(() => import('@/components/workspace/CustomFormsWorkspace'));
const learningTabs = new Set(['learning', 'family', 'fees', 'manage', 'admissions']);
import '@/styles/workspace.css';
import '@/styles/portal.css';
import '@/styles/operations.css';

export const WORKSPACE_ENABLED = import.meta.env.VITE_ENABLE_WORKSPACE === 'true';
export default function CommunityPortalPage() {
  const auth = useAuth();
  const [params] = useSearchParams();
  const [error, setError] = useState('');
  const learning = useLearningAccess(auth);
  const learningRequested = learningTabs.has(params.get('tab'));
  const formsRequested = params.get('tab') === 'forms';
  const next = portalDestination(params.get('next'));
  if (!auth.loading && auth.user && auth.profile?.is_active && next)
    return <Navigate to={next} replace />;
  const signOut = () =>
    auth.signOut().catch(() => setError('Sign out could not be confirmed. Please try again.'));
  return (
    <div className="community-workspace jic-member-portal jic-pattern-edge jic-pattern-canvas">
      <div className="workspace-wrap">
        <header className="workspace-header">
          <div>
            <p className="workspace-kicker">Jamatia Islamic Centre</p>
            <h1>{auth.user ? 'My JIC account' : 'Your JIC account'}</h1>
          </div>
          <div className="workspace-actions">
            <Link to="/">Website</Link>
          </div>
        </header>
        {auth.user && auth.profile?.is_active && (
          <nav className="portal-workspace-switch" aria-label="Account area">
            {!WORKSPACE_ENABLED && (
              <Link to="/portal" aria-current={!learningRequested ? 'page' : undefined}>
                My JIC
              </Link>
            )}
            {auth.isAdmin && <Link to="/admin">Staff home</Link>}
            <Link to="/admin/setup?mode=change">Change password</Link>
          </nav>
        )}
        {error && <p role="alert">{error}</p>}
        {!auth.user ? (
          <div className="portal-entry-layout">
            <div>
              {auth.loading && <p role="status">Checking your account…</p>}
              <PortalSignIn
                key={params.get('mode') === 'create' ? 'create' : 'signin'}
                auth={auth}
                returnTo={next}
                initialMode={params.get('mode') === 'create' ? 'create' : 'password'}
              />
            </div>
            <aside className="portal-entry-intro" aria-label="About your portal">
              <h2>After you sign in</h2>
              <p>Your plans, family connections and activities in one place.</p>
              <ul>
                <li>
                  <BookOpen aria-hidden="true" />
                  <span>
                    <strong>Qur’an & personal goals</strong>
                    <small>
                      Continue reading, track {FAJR_CLUB_NAME} progress and keep private plans.
                    </small>
                  </span>
                </li>
                <li>
                  <Users aria-hidden="true" />
                  <span>
                    <strong>Adults & children</strong>
                    <small>
                      Children can have their own member account. No madrasah enrolment needed.
                    </small>
                  </span>
                </li>
                <li>
                  <Wallet aria-hidden="true" />
                  <span>
                    <strong>Invoices & payments</strong>
                    <small>View your invoices and payment records.</small>
                  </span>
                </li>
                <li>
                  <Award aria-hidden="true" />
                  <span>
                    <strong>Your certificates</strong>
                    <small>Open certificates shared by the centre.</small>
                  </span>
                </li>
                <li>
                  <ShieldCheck aria-hidden="true" />
                  <span>
                    <strong>Private to you</strong>
                    <small>Only records linked to your account appear here.</small>
                  </span>
                </li>
              </ul>
            </aside>
          </div>
        ) : auth.loading ? (
          <p role="status">Checking your account…</p>
        ) : !auth.profile?.is_active ? (
          <section className="workspace-card">
            <h2>Account access</h2>
            <p role="alert">
              {auth.profileError || 'This account does not have active portal access.'}
            </p>
            <div className="workspace-actions">
              <button type="button" onClick={() => auth.refreshProfile().catch(() => {})}>
                Check again
              </button>
              <Link to="/account/request">Request access</Link>
              <button type="button" onClick={signOut}>
                Sign out
              </button>
            </div>
          </section>
        ) : auth.accountAccess?.loading ? (
          <p role="status">Checking your account sections…</p>
        ) : auth.accountAccess?.error ? (
          <section className="workspace-card" role="alert">
            <p>{auth.accountAccess.error}</p>
            <button type="button" onClick={auth.accountAccess.reload}>
              Try again
            </button>
          </section>
        ) : !WORKSPACE_ENABLED ? (
          formsRequested ? (
            <Suspense fallback={<p role="status">Opening your forms and replies…</p>}>
              <AccountSectionGate feature="forms.submissions">
                <AdminSaveProvider>
                  <MemberForms key={auth.user.id} auth={auth} initialMine />
                </AdminSaveProvider>
              </AccountSectionGate>
            </Suspense>
          ) : learningRequested && learning.loading ? (
            <p role="status">Checking learning access…</p>
          ) : learningRequested && learning.enabled ? (
            <Suspense fallback={<p role="status">Opening learning…</p>}>
              <LearningPortal key={auth.user.id} auth={auth} />
            </Suspense>
          ) : (
            <PortalAccountHome
              key={auth.user.id}
              auth={auth}
              onSignOut={signOut}
              learningAvailable={
                learning.enabled &&
                (auth.accountAccess?.can_teach === true ||
                  auth.can?.('finance') ||
                  canViewAccountSection(auth, 'learning') ||
                  canViewAccountFeature(auth, 'finance.invoices'))
              }
            />
          )
        ) : (
          <PortalWorkspace key={auth.user.id} auth={auth} />
        )}
      </div>
    </div>
  );
}
