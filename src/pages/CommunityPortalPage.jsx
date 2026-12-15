import React, { lazy, Suspense, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import JamatiaLogo from '@/components/shell/JamatiaLogo';
import { useAuth } from '@/context/AuthContext';
import { adminReturnDestination, portalDestination } from '@/lib/portalDestination';
import PortalSignIn from '@/features/portal/PortalSignIn';
import PortalWorkspace from '@/features/portal/PortalWorkspace';
import RoleHubs from '@/features/portal/RoleHubs';
import { roleHubs } from '@/features/portal/roleHubs';
import PortalAccountHome from '@/features/portal/PortalAccountHome';
import useLearningAccess from '@/features/learning/useLearningAccess';
import { AdminSaveProvider } from '@/context/AdminSaveContext';
import { canViewAccountFeature, canViewAccountSection } from '@/features/access/accountExperience';
import AccountSectionGate from '@/features/access/AccountSectionGate';
import { FAJR_CLUB_NAME } from '@/features/fajr-club/model';
import useConnectedAccess from '@/features/portal/useConnectedAccess';
import useLearningOperationsAccess from '@/features/learning/useLearningOperationsAccess';
const DepartmentManagement = lazy(() => import('@/features/learning/DepartmentManagement'));
const AccountIdentityEditor = lazy(() => import('@/features/access/AccountIdentityEditor'));
const ClassCheckin = lazy(() => import('@/features/learning/ClassCheckin'));
const ConnectedMessages = lazy(() => import('@/features/portal/ConnectedMessages'));
const ConnectedAttendance = lazy(() => import('@/features/portal/ConnectedAttendance'));
const ConnectedCalendar = lazy(() => import('@/features/portal/ConnectedCalendar'));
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
  const connected = useConnectedAccess(auth);
  const learningOperations = useLearningOperationsAccess(auth, learning.enabled && connected.ready);
  const departmentAllowed = learningOperations.departments.length > 0 && canViewAccountFeature(auth, 'hubs.learning_management') && canViewAccountFeature(auth, 'hubs.staff');
  const classQrAllowed = learningOperations.teacher_qr || learningOperations.student_qr;
  const serviceTab=params.get('tab');
  const serviceRequested=['messages','attendance','attendance-admin','fajr-scanner','department-management','class-checkin','profile'].includes(serviceTab);
  const serviceAllowed=serviceTab==='profile'?auth.accountAccess?.identity_supported===true:serviceTab==='department-management'?departmentAllowed:serviceTab==='class-checkin'?classQrAllowed:serviceTab==='messages'?connected.messages:serviceTab==='attendance'?connected.attendance:serviceTab==='attendance-admin'?connected.attendance_admin&&auth.isOwner:serviceTab==='fajr-scanner'&&connected.fajr_scanner;
  const learningRequested = learningTabs.has(params.get('tab'));
  const formsRequested = params.get('tab') === 'forms';
  const calendarRequested = params.get('tab') === 'calendar';
  const requestedHub = params.get('hub');
  const hubs = roleHubs(auth, {
    learningEnabled: learning.enabled,
    workspaceEnabled: WORKSPACE_ENABLED,
    connected,
    learningOperations,
  });
  const currentHub = hubs.find(({ id }) => id === requestedHub);
  const showHubPanel = currentHub && currentHub.id !== 'member';
  const next = portalDestination(params.get('next'));
  const adminNext = adminReturnDestination(params.get('adminNext'));
  if (!auth.loading && auth.user && auth.profile?.is_active && auth.isAdmin && adminNext)
    return <Navigate to={adminNext} replace />;
  if (!auth.loading && auth.user && auth.profile?.is_active && next)
    return <Navigate to={next} replace />;
  const signOut = () =>
    auth.signOut().catch(() => setError('Sign out could not be confirmed. Please try again.'));
  return (
    <div className="community-workspace jic-member-portal jic-pattern-edge jic-pattern-canvas">
      <div className="workspace-wrap">
        <header className="workspace-header">
          <div className="portal-brand-heading">
            <Link to="/" className="portal-brand-link" aria-label="Jamatia Islamic Centre home">
              <JamatiaLogo variant="wordmark" />
            </Link>
            <h1>My JIC</h1>
          </div>
          <div className="workspace-actions">
            <Link to="/">Website</Link>
          </div>
        </header>
        {auth.user && auth.profile?.is_active && (
          <nav className="portal-workspace-switch" aria-label="Account area">
            {!WORKSPACE_ENABLED && (
              <Link to="/portal" aria-current={!learningRequested&&!calendarRequested&&!serviceRequested&&!formsRequested ? 'page' : undefined}>
                My JIC
              </Link>
            )}
            <Link to="/portal?tab=calendar" aria-current={calendarRequested?'page':undefined}>Calendar</Link>
            {connected.messages && <Link to="/portal?tab=messages">Messages</Link>}
            {connected.attendance && <Link to="/portal?tab=attendance">Attendance</Link>}
            {connected.fajr_scanner && <Link to="/portal?tab=fajr-scanner">Fajr scanner</Link>}
            {connected.attendance_admin && auth.isOwner && <Link to="/portal?tab=attendance-admin">Manage attendance</Link>}
            {classQrAllowed && <Link to="/portal?tab=class-checkin">Class attendance</Link>}
            {departmentAllowed && <Link to="/portal?tab=department-management">Department management</Link>}
            {auth.isAdmin && <Link to="/admin">Website Admin</Link>}
            <Link to="/admin/setup?mode=change">Change password</Link>
          </nav>
        )}
        {error && <p role="alert">{error}</p>}
        {!auth.loading && auth.user && auth.profile?.is_active && adminNext && !auth.isAdmin && (
          <p role="status">This account does not have administration access. Your personal hubs are available below.</p>
        )}
        <RoleHubs
          hubs={hubs}
          current={currentHub || (!params.has('tab') ? hubs[0] : undefined)}
          unavailable={Boolean(requestedHub && !currentHub && !learning.loading)}
        />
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
              <JicTopicIcon topic="community" variant="arch" size={108} />
              <h2>Your account</h2>
              <ul>
                <li>
                  <JicTopicIcon topic="education" size={38} />
                  <span>
                    <strong>Qur’an plans</strong>
                  </span>
                </li>
                <li>
                  <JicTopicIcon topic="fajr" size={38} />
                  <span>
                    <strong>{FAJR_CLUB_NAME}</strong>
                  </span>
                </li>
                <li>
                  <JicTopicIcon topic="community" size={38} />
                  <span>
                    <strong>Family profiles</strong>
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
        ) : serviceRequested ? (
          serviceAllowed ? <Suspense fallback={<p role="status">Opening My JIC…</p>}>
            {serviceTab==='profile'?<AccountIdentityEditor key={auth.user.id} accountId={auth.user.id}/>:serviceTab==='department-management'?<DepartmentManagement key={auth.user.id}/>:serviceTab==='class-checkin'?<ClassCheckin key={auth.user.id} access={learningOperations}/>:serviceTab==='messages'?<ConnectedMessages key={auth.user.id} auth={auth}/>:<ConnectedAttendance key={auth.user.id+':'+serviceTab} mode={serviceTab==='attendance-admin'?'admin':serviceTab==='fajr-scanner'?'scanner':'personal'}/>}
          </Suspense> : <section className="workspace-card"><p role="status">This service is not currently available to your account.</p><Link to="/portal">My JIC</Link></section>
        ) : calendarRequested ? (
          <Suspense fallback={<p role="status">Opening calendar…</p>}><ConnectedCalendar key={auth.user.id} auth={auth} learningEnabled={learning.enabled} tasksEnabled={WORKSPACE_ENABLED}/></Suspense>
        ) : showHubPanel ? null : !WORKSPACE_ENABLED ? (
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
