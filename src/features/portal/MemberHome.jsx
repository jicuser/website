import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Award,
  BookOpen,
  CalendarDays,
  Check,
  Heart,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sunrise,
  Users,
  Wallet,
} from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import QuranReadingPlan from '@/components/worship/QuranReadingPlan';
import { FajrJourney, FajrLearning, FajrBadges } from '@/features/fajr-club/FajrClubPage';
import {
  FAJR_CLUB_NAME,
  FAJR_CLUB_PATH,
  londonFajrDate,
  normaliseFajrProgress,
  updateFajrProgress,
  earnedFajrBadges,
} from '@/features/fajr-club/model';
import { normaliseQuranPlanProgress } from '@/lib/quranPlan';
import useMemberJourney from './useMemberJourney';
import QadaTracker from './QadaTracker';
import { MEMBER_AGE_GROUPS, memberView, memberStatus } from './memberHome';
import { canViewAccountFeature, canViewAccountSection } from '@/features/access/accountExperience';
import './member-home.css';

const blankHome = {
  family: [],
  activities: [],
  courses: [],
  fundraisers: [],
  invoices: { count: 0 },
};
const records = [
  ['/account/invoices', 'Invoices & payments', Wallet, 'finance.invoices'],
  ['/account/certificates', 'My certificates', Award, 'certificates.issued'],
  ['/portal?tab=forms&mine=true', 'Forms & replies', CalendarDays, 'forms.submissions'],
];

export default function MemberHome({ auth, onSignOut, learningAvailable = false }) {
  const [params, setParams] = useSearchParams();
  const { getContent } = useContent();
  const [home, setHome] = useState(blankHome);
  const [homeError, setHomeError] = useState('');
  const [homeLoading, setHomeLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const requestedSubject = params.get('person') || 'self';
  const subject =
    requestedSubject === 'self' || home.family.some((person) => person.id === requestedSubject)
      ? requestedSubject
      : 'self';
  const profileAvailable =
    requestedSubject === 'self' || (!homeLoading && subject === requestedSubject);
  const journey = useMemberJourney(subject, profileAvailable);
  const visible = (feature) => canViewAccountFeature(auth, feature);
  const requestedView = memberView(params.get('view'));
  const view =
    ['quran', 'fajr', 'qada', 'activities'].includes(requestedView) &&
    !visible(`personal.${requestedView}`)
      ? 'today'
      : requestedView;
  const visibleRecords = [
    ...records.filter(([, , , feature]) => visible(feature)),
    ...(learningAvailable
      ? [
          [
            '/portal?tab=learning',
            auth.accountAccess?.can_teach ? 'Learning & teaching' : 'Learning & fees',
            BookOpen,
          ],
        ]
      : []),
  ];
  const linkedAccounts = auth.accountAccess?.links || [];
  const age = journey.data?.preferences?.ageBand || 'unset';
  const isChild = age === 'child';
  const planViews = [
    ['quran', 'Qur’an'],
    ['fajr', FAJR_CLUB_NAME],
    ...(!isChild ? [['qada', 'Qada prayers']] : []),
  ].filter(([id]) => visible(`personal.${id}`));
  const firstPlan = planViews[0]?.[0];
  const person =
    subject === 'self'
      ? { display_name: auth.profile.display_name || 'You' }
      : home.family.find((item) => item.id === subject);
  const today = londonFajrDate();
  const fajr = normaliseFajrProgress(journey.data?.fajr, today);
  const savedPlans = Object.keys(journey.data?.quran || {}).filter(
    (key) => key !== 'personal' && key !== 'reader',
  );
  const requestedPlan = params.get('plan') || 'personal';
  const planKey = savedPlans.includes(requestedPlan) ? requestedPlan : 'personal';
  const quran = normaliseQuranPlanProgress(journey.data?.quran?.[planKey]);
  const complete = quran.plans[quran.activeDays] || [];
  const nextDay =
    Array.from({ length: quran.activeDays }, (_, index) => index + 1).find(
      (day) => !complete.includes(day),
    ) || quran.activeDays;
  const canSave = journey.active && !journey.loading && !journey.saving && !journey.error;
  const storageLabel =
    subject === 'self'
      ? 'Saved privately to your JIC account.'
      : `Saved privately in your account for ${person?.display_name || 'this family profile'}.`;
  const fajrController = {
    progress: fajr,
    today,
    storageKind: 'account',
    storageLabel,
    storageError: journey.error,
    update: async (action) => {
      if (canSave) return journey.saveSection('fajr', updateFajrProgress(fajr, action, today));
      return false;
    },
  };
  const go = (next) =>
    setParams((current) => {
      const result = new URLSearchParams(current);
      result.delete('tab');
      result.set('view', next);
      return result;
    });
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    setHomeLoading(true);
    setHomeError('');
    setHome(blankHome);
    supabase
      .rpc('my_member_home')
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (!live) return;
        if (error || !data) {
          setHomeError('Your linked records could not be loaded. Refresh to try again.');
          return;
        }
        setHome({ ...blankHome, ...data });
      })
      .catch(() => {
        if (live) setHomeError('Your linked records could not be loaded. Refresh to try again.');
      })
      .finally(() => {
        if (live) setHomeLoading(false);
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [auth.user.id, attempt]);
  useEffect(() => {
    const refresh = () => setAttempt((value) => value + 1);
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  return (
    <main className="member-hub" aria-label="My JIC member home">
      <header className="member-welcome">
        <div>
          <p className="member-eyebrow">Your place at JIC</p>
          <h2>
            Assalamu alaikum
            {auth.profile.display_name ? `, ${auth.profile.display_name.split(' ')[0]}` : ''}.
          </h2>
          <p>Your plans, your family and the things you’re part of.</p>
        </div>
        <div className="member-welcome-mark" aria-hidden="true">
          <BookOpen size={42} />
          <span>Learn. Pray. Belong.</span>
        </div>
      </header>
      <div className="member-profile-bar">
        <label>
          <Users size={18} />
          Profile
          <select
            value={subject}
            disabled={homeLoading}
            onChange={(event) => {
              const value = event.target.value;
              setParams((current) => {
                const next = new URLSearchParams(current);
                if (value === 'self') next.delete('person');
                else next.set('person', value);
                return next;
              });
            }}
          >
            <option value="self">My account</option>
            {home.family.map((item) => (
              <option key={item.id} value={item.id}>
                {item.display_name}
              </option>
            ))}
          </select>
        </label>
        <span>
          <ShieldCheck size={16} />
          Private member area
        </span>
      </div>
      <nav className="member-main-nav" aria-label="Member area">
        {[
          ['today', 'Today', Sunrise],
          ...(firstPlan ? [[firstPlan, 'My plans', BookOpen]] : []),
          ...(visible('personal.activities') ? [['activities', 'Taking part', CalendarDays]] : []),
          ['account', 'Account & family', Users],
        ].map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            aria-current={
              view === id || (id === firstPlan && ['quran', 'fajr', 'qada'].includes(view))
                ? 'page'
                : undefined
            }
            onClick={() => go(id)}
          >
            <Icon size={19} />
            {label}
          </button>
        ))}
      </nav>
      {!profileAvailable && !homeLoading && (
        <div className="member-error" role="alert">
          This family profile is not available to this account. Choose My account above or ask the
          centre to check your family connection.
        </div>
      )}
      {journey.error && (
        <div className="member-error" role="alert">
          {journey.error}
          <button type="button" onClick={journey.reload}>
            <RefreshCw size={16} />
            Refresh progress
          </button>
        </div>
      )}
      {journey.loading && (
        <p role="status" className="member-note">
          Loading your private progress…
        </p>
      )}
      {['quran', 'fajr', 'qada'].includes(view) && (
        <nav className="member-plan-nav" aria-label="Personal plans">
          {planViews.map(([id, label]) => (
            <button type="button" key={id} aria-pressed={view === id} onClick={() => go(id)}>
              {label}
            </button>
          ))}
        </nav>
      )}
      {view === 'today' && (
        <>
          {(visible('personal.quran') || visible('personal.fajr')) && (
            <section className="member-today-grid" aria-label="Your personal plans">
              {visible('personal.quran') && (
                <article className="member-reading-card">
                  <p className="member-eyebrow">Your next quiet moment</p>
                  <BookOpen size={30} />
                  <h3 id="member-next-title">Continue your Qur’an plan.</h3>
                  <p>
                    {journey.loading
                      ? 'Loading your saved reading progress…'
                      : journey.error
                        ? 'Open your plan to reload your saved progress.'
                        : complete.length
                          ? `${complete.length} of ${quran.activeDays} portions complete.`
                          : 'Choose a pace that works for you, with a clear portion to read each day.'}
                  </p>
                  <button type="button" onClick={() => go('quran')}>
                    Open my reading plan
                  </button>
                </article>
              )}
              {visible('personal.fajr') && (
                <article className="member-fajr-card">
                  <Sunrise size={31} />
                  <p className="member-eyebrow">Your morning progress</p>
                  <h3>{FAJR_CLUB_NAME}</h3>
                  <p>
                    {journey.loading
                      ? 'Loading your saved Fajr progress…'
                      : journey.error
                        ? 'Open your journey to reload your saved progress.'
                        : fajr.days.length
                          ? `${fajr.days.length} daily steps saved. Your progress stays with you.`
                          : 'Save a small step, build a morning routine and collect your first badge.'}
                  </p>
                  <p className="member-fajr-membership">
                    For adults and children. No madrasah enrolment needed.
                  </p>
                  {!journey.loading && !journey.error && (
                    <span className="member-badge-summary">
                      <Award size={19} />
                      {earnedFajrBadges(fajr).length} badges earned
                    </span>
                  )}
                  <button type="button" onClick={() => go('fajr')}>
                    Open {FAJR_CLUB_NAME}
                  </button>
                </article>
              )}
            </section>
          )}
          {subject === 'self' && visibleRecords.length > 0 && (
            <section className="member-quick-section" aria-labelledby="member-quick-title">
              <h3 id="member-quick-title">Useful tasks</h3>
              <div className="member-record-shortcuts">
                {visibleRecords.map(([to, label, Icon]) => (
                  <Link to={to} key={to}>
                    <Icon size={22} aria-hidden="true" />
                    {label}
                  </Link>
                ))}
              </div>
            </section>
          )}
          <section className="member-centre-section">
            <h3>At the centre</h3>
            <div className="member-centre-links">
              <Link to="/prayer-times">
                <CalendarDays />
                <span>
                  <strong>Your prayer timetable</strong>
                  <small>Today’s times and the monthly download.</small>
                </span>
              </Link>
              {isPageVisible(getContent, '/ramadan') && (
                <Link to="/ramadan">
                  <Moon />
                  <span>
                    <strong>Ramadan at JIC</strong>
                    <small>Iftar, timetable and a daily reading plan.</small>
                  </span>
                </Link>
              )}
              {isPageVisible(getContent, '/education/programmes') && (
                <Link to="/education/programmes">
                  <Users />
                  <span>
                    <strong>Classes & programmes</strong>
                    <small>Find courses, activities and registration.</small>
                  </span>
                </Link>
              )}
              {isPageVisible(getContent, '/fund-a-prayer-space') && (
                <Link to="/space">
                  <Heart />
                  <span>
                    <strong>Fund a prayer space</strong>
                    <small>Be part of the masjid’s future.</small>
                  </span>
                </Link>
              )}
            </div>
          </section>
        </>
      )}
      {view === 'quran' && (
        <section>
          {savedPlans.length > 0 && (
            <label className="member-age-label member-saved-plan">
              Reading plan
              <select
                value={planKey}
                onChange={(event) => {
                  const value = event.target.value;
                  setParams((current) => {
                    const next = new URLSearchParams(current);
                    if (value === 'personal') next.delete('plan');
                    else next.set('plan', value);
                    return next;
                  });
                }}
              >
                <option value="personal">My everyday plan</option>
                {savedPlans.map((key, index) => (
                  <option value={key} key={key}>
                    Ramadan reading plan{savedPlans.length > 1 ? ` ${index + 1}` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          <QuranReadingPlan
            key={`${auth.user.id}:${subject}:${planKey}`}
            seasonKey={planKey}
            dayCount={quran.activeDays}
            allowPace={planKey === 'personal'}
            title={planKey === 'personal' ? 'Your Qur’an plan' : 'Your Ramadan reading plan'}
            currentDay={nextDay}
            progress={journey.data?.quran?.[planKey] || {}}
            onProgressChange={
              canSave
                ? (next) => journey.saveSection('quran', { ...journey.data.quran, [planKey]: next })
                : undefined
            }
            saveLabel={storageLabel}
            profileId={subject !== 'self' ? subject : undefined}
          />
        </section>
      )}
      {view === 'fajr' && (
        <div className="fajr-club-page member-fajr-plan">
          <header className="member-rijal-heading">
            <div>
              <p className="member-eyebrow">Your own progress</p>
              <h2>{FAJR_CLUB_NAME}</h2>
              <p>
                A little learning, a morning routine and progress to keep. Every member can take
                part, including children who do not attend the madrasah.
              </p>
            </div>
            <Link className="member-rijal-holiday-link" to={FAJR_CLUB_PATH}>
              Holiday mornings at JIC
            </Link>
          </header>
          <fieldset disabled={!canSave} className="member-plan-fieldset">
            <FajrJourney key={subject} controller={fajrController} />
            <FajrLearning key={`learn:${subject}`} controller={fajrController} />
          </fieldset>
          <FajrBadges key={`badges:${subject}`} controller={fajrController} />
        </div>
      )}
      {view === 'qada' &&
        (isChild ? (
          <div className="member-panel">
            <h3>Your learning journey</h3>
            <p>Explore the personal plans available in your account.</p>
            {firstPlan && (
              <button type="button" onClick={() => go(firstPlan)}>
                Open my plans
              </button>
            )}
          </div>
        ) : (
          <QadaTracker
            key={subject}
            value={journey.data?.qada}
            onSave={(next) => journey.saveSection('qada', next)}
            saving={journey.saving}
            disabled={!canSave}
          />
        ))}
      {view === 'activities' && (
        <section className="member-activities">
          <h2>What you’re taking part in</h2>
          <p>Registrations, enquiries and learning linked to your account.</p>
          {homeLoading && <p role="status">Loading your records…</p>}
          {homeError && (
            <p role="alert">
              {homeError}
              <button type="button" onClick={() => setAttempt((value) => value + 1)}>
                Refresh records
              </button>
            </p>
          )}
          {visible('learning.classes') && !!home.courses.length && (
            <div className="member-panel">
              <h3>Classes & learning</h3>
              <ul className="member-record-list">
                {home.courses
                  .filter((item) => subject === 'self' || item.student_id === subject)
                  .map((item) => (
                    <li key={`${item.id}:${item.student_id}`}>
                      <BookOpen size={20} />
                      <span>
                        <strong>{item.title}</strong>
                        <small>{item.student_name}</small>
                      </span>
                      <Link to={`/portal?tab=family&student=${item.student_id}`}>
                        Open learning
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          )}
          {subject === 'self' && visible('forms.submissions') && (
            <div className="member-panel">
              <h3>My registrations & enquiries</h3>
              {!homeLoading && !home.activities.length ? (
                <p>
                  {homeError
                    ? 'Refresh to check your records.'
                    : 'No submissions are linked to this account yet. Sign in when registering so your request can appear here.'}
                </p>
              ) : (
                <ul className="member-record-list">
                  {home.activities.map((item) => (
                    <li key={item.id}>
                      <CalendarDays size={20} />
                      <span>
                        <strong>{item.title}</strong>
                        <small>
                          {new Date(item.created_at).toLocaleDateString('en-GB', {
                            timeZone: 'Europe/London',
                            dateStyle: 'medium',
                          })}
                        </small>
                      </span>
                      <span className="member-status">{memberStatus(item.status)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Link className="member-text-button" to="/portal?tab=forms&mine=true">
                Open forms and replies
              </Link>
            </div>
          )}
          {subject === 'self' && !!home.fundraisers.length && (
            <div className="member-panel">
              <h3>My fundraising</h3>
              <ul className="member-record-list">
                {home.fundraisers.map((item) => (
                  <li key={item.id}>
                    <Heart size={20} />
                    <span>
                      <strong>{item.title}</strong>
                      <small>{memberStatus(item.status)}</small>
                    </span>
                    <Link to="/fundraise/new">Manage</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="member-support-links">
            <Link to="/education/programmes">Find a programme</Link>
            <Link to="/ramadan">Ramadan</Link>
            <Link to="/funerals">Funeral support</Link>
            <Link to="/services/hall-booking">Hall bookings</Link>
          </div>
        </section>
      )}
      {view === 'account' && (
        <section className="member-settings">
          <h2>Account & family</h2>
          <div className="member-panel">
            <h3>{person?.display_name || 'Your profile'}</h3>
            {subject === 'self' && (
              <p className="member-note">
                Account type:{' '}
                {{
                  member: 'Member',
                  parent_guardian: 'Parent or guardian',
                  student: 'Student',
                  volunteer: 'Volunteer',
                }[home.membership_kind] || 'Member'}
              </p>
            )}
            <p>
              Choose an age group to tailor the personal area. This preference does not change
              account permissions or approved membership.
            </p>
            {subject === 'self' && (
              <p className="member-note">
                Children can have their own member account and personal plans without a madrasah
                place. A parent or guardian can help them get started.
              </p>
            )}
            <label className="member-age-label">
              Age group
              <select
                value={age}
                disabled={!canSave}
                onChange={async (event) => {
                  setNotice('');
                  if (await journey.saveSection('preferences', { ageBand: event.target.value }))
                    setNotice('Your preference is saved.');
                }}
              >
                {MEMBER_AGE_GROUPS.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <p role="status">{notice}</p>
          </div>
          <div className="member-panel">
            <h3>Family connections</h3>
            <p>
              Each member keeps their own progress. Learning profiles linked by the centre appear in
              the profile selector, with their plans separate from yours.
            </p>
            {home.family.length || linkedAccounts.length ? (
              <ul className="member-family-list">
                {linkedAccounts.map((item) => (
                  <li key={`account:${item.id}`}>
                    <Users size={18} />
                    {item.display_name || 'Family member'}
                    <Check size={16} />
                    <span>Linked account</span>
                  </li>
                ))}
                {home.family.map((item) => (
                  <li key={item.id}>
                    <Users size={18} />
                    {item.display_name}
                    <Check size={16} />
                    <span>Linked</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No family profiles are linked to this account yet.</p>
            )}
            <div className="member-actions">
              <Link to="/account/request">Request or correct a family link</Link>
              {learningAvailable && canViewAccountSection(auth, 'learning') && (
                <Link to="/portal?tab=family">Family learning records</Link>
              )}
            </div>
          </div>
          <div className="member-record-shortcuts">
            {visibleRecords.map(([to, label, Icon]) => (
              <Link to={to} key={to}>
                <Icon size={22} />
                {label}
              </Link>
            ))}
          </div>
          <div className="member-panel">
            <h3>Sign-in & privacy</h3>
            <p>
              Personal Qur’an, Fajr and qada progress is private to this account. Family and staff
              access is managed separately by the centre.
            </p>
            <div className="member-actions">
              <Link to="/admin/setup?mode=change">Change my password</Link>
              <Link to="/privacy">Privacy information</Link>
              <Link to="/account/request">Account help</Link>
            </div>
          </div>
        </section>
      )}
      <footer className="member-footer">
        <Link to="/account/request">Need a hand?</Link>
        <button type="button" onClick={onSignOut}>
          Sign out
        </button>
      </footer>
    </main>
  );
}
