import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabaseClient';
import { LoadState, Notice, rpc, useRecords } from '@/features/operations/shared';
import { createPrayerLayout } from './layout';
import { readPrayerSpaceConfig } from './model';
import { normalisePrayerSpaceFunding } from './funding';
import { formatPrayerMoney, parsePrayerContributionPence } from './giving';
import './prayer-space-sponsors.css';

export default function PrayerSpaceSponsors({ config, layout }) {
  const { can } = useAuth();
  const allowed = can('finance') || can('fundraising') || can('content');
  const slug = readPrayerSpaceConfig(config).campaignSlug;
  const loader = useCallback(
    async (signal) => {
      if (!allowed || !slug) return null;
      const { data, error } = await supabase
        .rpc('prayer_space_admin_state', { p_slug: slug })
        .abortSignal(signal);
      if (error) throw new Error(error.message || 'Could not load space sponsorships.');
      return data;
    },
    [allowed, slug],
  );
  const state = useRecords(loader);
  const saved = useMemo(
    () => readPrayerSpaceConfig(state.data?.page_config || config),
    [state.data?.page_config, config],
  );
  const savedLayout = useMemo(
    () =>
      state.data ? createPrayerLayout(saved.layout) : layout || createPrayerLayout(saved.layout),
    [state.data, saved.layout, layout],
  );
  const spaces = useMemo(
    () =>
      (state.data?.spaces || []).map((row) => ({
        ...row,
        funding: normalisePrayerSpaceFunding(row),
      })),
    [state.data],
  );
  const activeSpaces = spaces.filter((space) => space.active);
  const archived = spaces.filter((space) => !space.active);
  const [selectedId, setSelectedId] = useState('');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [assignmentName, setAssignmentName] = useState('');
  const [assignmentPublic, setAssignmentPublic] = useState(false);
  const [paymentId, setPaymentId] = useState('');
  const [amount, setAmount] = useState('');
  const [donorName, setDonorName] = useState('');
  const [publishName, setPublishName] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const requestRef = useRef(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [correctingId, setCorrectingId] = useState('');
  const [reason, setReason] = useState('');
  const [privacyId, setPrivacyId] = useState('');
  const [privacyName, setPrivacyName] = useState('');
  const [privacyPublic, setPrivacyPublic] = useState(false);
  const selected = spaces.find((space) => space.id === selectedId) || activeSpaces[0] || null;
  useEffect(() => {
    setAssignmentName(selected?.assignment_name || '');
    setAssignmentPublic(selected?.assignment_public === true);
    setError('');
  }, [selected?.id, selected?.version]);
  const payments = (state.data?.payments || []).filter((payment) => payment.available_pence > 0);
  const payment = payments.find((item) => item.id === paymentId);
  const records = (state.data?.allocations || []).filter(
    (item) => item.space_id === selected?.space_id,
  );
  const syncNeeded =
    activeSpaces.length !== savedLayout.slots.length ||
    activeSpaces.some(
      (space) =>
        space.target_pence !== saved.unitTargetPence ||
        !savedLayout.slots.some((slot) => slot.id === space.space_id),
    );
  const shown = activeSpaces.filter((space) => {
    const funding = space.funding;
    return (
      space.space_id.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === 'all' ||
        (filter === 'assigned' ? Boolean(funding?.assignment) : funding?.status === filter))
    );
  });
  const act = async (action, success) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
      setMessage(success);
      state.refresh();
      window.dispatchEvent(new Event('jic-prayer-space-funding-updated'));
    } catch (failure) {
      setError(failure.message || 'Could not save. Please try again.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  if (!allowed)
    return <p>Ask a staff member with fundraising or finance access to manage sponsorships.</p>;
  if (!slug)
    return (
      <div className="ps-sponsors-empty">
        <h3>Connect the appeal first</h3>
        <p>
          Choose a published campaign and an agreed amount per space in Fundraising, then save the
          page. Sponsorships will use that campaign’s confirmed donations.
        </p>
        <Link to="/admin?section=fundraising">Manage fundraising campaigns</Link>
      </div>
    );
  return (
    <section className="ps-sponsors" aria-labelledby="ps-sponsors-heading">
      <header className="ps-sponsors-heading">
        <div>
          <h3 id="ps-sponsors-heading">Spaces & sponsors</h3>
          <p>Assign a fundraising organiser, then match received donations to a space.</p>
        </div>
        <button
          type="button"
          className="ps-sponsors-secondary"
          onClick={state.refresh}
          disabled={busy || state.loading}
        >
          Refresh
        </button>
      </header>
      <LoadState state={state} />
      <Notice error={error} message={message} />
      {state.data && (
        <fieldset
          className="ps-sponsors-fields"
          disabled={busy || state.loading || Boolean(state.error)}
        >
          <div className="ps-sponsors-summary">
            <div>
              <span>Spaces on the hall plan</span>
              <strong>{activeSpaces.length}</strong>
            </div>
            <div>
              <span>Fully funded</span>
              <strong>
                {activeSpaces.filter((space) => space.funding?.status === 'funded').length}
              </strong>
            </div>
            <div>
              <span>Confirmed and allocated</span>
              <strong>
                {formatPrayerMoney(
                  activeSpaces.reduce((sum, space) => sum + (space.funding?.raisedPence || 0), 0),
                )}
              </strong>
            </div>
          </div>
          {(syncNeeded || !activeSpaces.length) && (
            <div className="ps-sponsors-setup">
              <div>
                <strong>
                  {activeSpaces.length
                    ? 'The saved hall plan has changed'
                    : 'Prepare the spaces for sponsorship'}
                </strong>
                <p>
                  Use the {savedLayout.slots.length} spaces from the saved hall and its agreed
                  amount. Previous records stay in the history if a space leaves the plan.
                </p>
                {!saved.unitTargetPence && (
                  <p>Save an agreed contribution for a whole space in Fundraising first.</p>
                )}
              </div>
              <button
                type="button"
                className="ps-sponsors-primary"
                disabled={
                  !saved.unitTargetPence || !savedLayout.slots.length || saved.campaignSlug !== slug
                }
                onClick={() =>
                  act(
                    () =>
                      rpc('sync_prayer_space_catalog', {
                        p_slug: slug,
                        p_space_ids: savedLayout.slots.map((slot) => slot.id),
                        p_config_version: state.data.config_version,
                      }),
                    'The saved hall spaces are ready. Previous sponsorship records have been retained.',
                  )
                }
              >
                Use saved hall spaces
              </button>
            </div>
          )}
          {!!archived.length && (
            <details className="ps-sponsors-archived">
              <summary>{archived.length} archived spaces with their history retained</summary>
              <p>
                These IDs are no longer on the current plan. Review their assignments and
                allocations before moving funding elsewhere.
              </p>
              {archived.map((space) => (
                <button type="button" key={space.id} onClick={() => setSelectedId(space.id)}>
                  {space.space_id} · {formatPrayerMoney(space.funding?.raisedPence || 0)}
                </button>
              ))}
            </details>
          )}
          {!!spaces.length && (
            <div className="ps-sponsors-workspace">
              <aside className="ps-sponsors-picker" aria-label="Choose a space to manage">
                <label>
                  Find a space
                  <input
                    type="search"
                    value={query}
                    placeholder="e.g. A-001"
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </label>
                <label>
                  Show
                  <select value={filter} onChange={(event) => setFilter(event.target.value)}>
                    <option value="all">All spaces</option>
                    <option value="available">Not yet funded</option>
                    <option value="partial">Part funded</option>
                    <option value="funded">Fully funded</option>
                    <option value="assigned">Assigned organisers</option>
                  </select>
                </label>
                <div className="ps-sponsors-space-list">
                  {shown.map((space) => (
                    <button
                      type="button"
                      key={space.id}
                      aria-pressed={selected?.id === space.id}
                      onClick={() => setSelectedId(space.id)}
                    >
                      <strong>{space.space_id}</strong>
                      <span>{Math.round(space.funding?.percent || 0)}% funded</span>
                      <small>
                        {space.funding?.assignment ? 'Organiser assigned' : 'No organiser assigned'}
                      </small>
                    </button>
                  ))}
                  {!shown.length && <p>No spaces match this search.</p>}
                </div>
              </aside>
              {selected && (
                <div className="ps-sponsors-detail">
                  <header>
                    <h3>
                      {selected.space_id}
                      {!selected.active && ' · archived'}
                    </h3>
                    <p>
                      {formatPrayerMoney(selected.funding?.raisedPence || 0)} of{' '}
                      {formatPrayerMoney(selected.target_pence)} received ·{' '}
                      {formatPrayerMoney(selected.funding?.remainingPence || 0)} remaining
                    </p>
                  </header>
                  {state.data.can_assign && selected.active && (
                    <details className="ps-sponsors-card" open>
                      <summary>Fundraising organiser</summary>
                      <p>
                        This person or family is helping to fund the space. An assignment does not
                        count as a donation or reserve a place to pray.
                      </p>
                      <label>
                        Name for staff
                        <input
                          value={assignmentName}
                          maxLength={100}
                          onChange={(event) => setAssignmentName(event.target.value)}
                          placeholder="Person, family or group"
                        />
                      </label>
                      <label className="ps-sponsors-check">
                        <input
                          type="checkbox"
                          checked={assignmentPublic}
                          onChange={(event) => setAssignmentPublic(event.target.checked)}
                        />
                        Permission received to display this name on the website and TV
                      </label>
                      <small>
                        {assignmentName
                          ? assignmentPublic
                            ? 'Visitors will see the name above.'
                            : 'Visitors will see “Anonymous”.'
                          : 'Leave the name blank to clear the assignment.'}
                      </small>
                      <button
                        type="button"
                        className="ps-sponsors-secondary"
                        onClick={() =>
                          act(
                            () =>
                              rpc('assign_prayer_space', {
                                p_catalog_id: selected.id,
                                p_name: assignmentName,
                                p_publish: assignmentPublic,
                                p_version: selected.version,
                              }),
                            'Fundraising organiser updated.',
                          )
                        }
                      >
                        Save organiser
                      </button>
                    </details>
                  )}
                  {state.data.can_allocate && selected.active && (
                    <details className="ps-sponsors-card" open>
                      <summary>Match a confirmed donation</summary>
                      <p>
                        Choose a payment already recorded in Finance. A payment can be split across
                        spaces without counting it twice.
                      </p>
                      <label>
                        Received payment
                        <select
                          value={paymentId}
                          onChange={(event) => setPaymentId(event.target.value)}
                        >
                          <option value="">Choose a confirmed payment</option>
                          {payments.map((item) => (
                            <option value={item.id} key={item.id}>
                              {item.happened_on} · {item.reference} ·{' '}
                              {formatPrayerMoney(item.available_pence)} available
                            </option>
                          ))}
                        </select>
                      </label>
                      {!payments.length && (
                        <p>
                          No unallocated payments are available.{' '}
                          <Link to="/admin?section=finance">
                            Record a received donation in Finance
                          </Link>
                          .
                        </p>
                      )}
                      <div className="ps-sponsors-two">
                        <label>
                          Amount for this space (£)
                          <input
                            inputMode="decimal"
                            value={amount}
                            placeholder="0.00"
                            onChange={(event) => setAmount(event.target.value)}
                          />
                        </label>
                        <label>
                          Donor name for staff
                          <input
                            value={donorName}
                            maxLength={100}
                            onChange={(event) => setDonorName(event.target.value)}
                            placeholder="Optional"
                          />
                        </label>
                      </div>
                      <label className="ps-sponsors-check">
                        <input
                          type="checkbox"
                          checked={publishName}
                          onChange={(event) => setPublishName(event.target.checked)}
                        />
                        Permission received to display this donor name on the website and TV
                      </label>
                      <small>
                        Otherwise the donor appears as “Anonymous”. Private payment references are
                        never shown publicly.
                      </small>
                      <button
                        type="button"
                        className="ps-sponsors-primary"
                        disabled={!payment || !selected.funding?.remainingPence}
                        onClick={() =>
                          act(async () => {
                            const pence = parsePrayerContributionPence(amount);
                            if (pence === null)
                              throw new Error('Enter an amount in pounds and pence.');
                            if (
                              pence > payment.available_pence ||
                              pence > selected.funding.remainingPence
                            )
                              throw new Error(
                                'Use no more than the available payment or the space remaining target.',
                              );
                            const body = {
                              p_catalog_id: selected.id,
                              p_payment_id: payment.id,
                              p_amount: pence,
                              p_name: donorName.trim(),
                              p_publish: publishName,
                            };
                            const signature = JSON.stringify(body);
                            if (requestRef.current?.signature !== signature)
                              requestRef.current = { signature, key: crypto.randomUUID() };
                            await rpc('allocate_prayer_space_payment', {
                              ...body,
                              p_key: requestRef.current.key,
                            });
                            requestRef.current = null;
                            setAmount('');
                            setDonorName('');
                            setPublishName(false);
                          }, 'Confirmed donation matched to this space.')
                        }
                      >
                        Allocate received donation
                      </button>
                    </details>
                  )}
                  {!state.data.can_allocate && (
                    <p className="ps-sponsors-note">
                      Finance staff match confirmed payments and correct allocations. Organiser
                      assignments are managed separately.
                    </p>
                  )}
                  {state.data.can_allocate && (
                    <details className="ps-sponsors-card" open>
                      <summary>Allocation history · {records.length}</summary>
                      {!records.length && (
                        <p>No received donations have been allocated to this space yet.</p>
                      )}
                      {records.map((record) => (
                        <article className="ps-sponsors-allocation" key={record.id}>
                          <div>
                            <strong>{formatPrayerMoney(record.amount_pence)}</strong>
                            <span>
                              {record.voided_at
                                ? 'Allocation corrected'
                                : record.payment_reversed
                                  ? 'Payment reversed'
                                  : 'Confirmed'}
                            </span>
                          </div>
                          <p>
                            {record.donor_name || 'No private donor name'} · Public:{' '}
                            {record.publish_name ? record.donor_name : 'Anonymous'}
                          </p>
                          {record.void_reason && <small>{record.void_reason}</small>}
                          <div className="ps-sponsors-record-actions">
                            <button
                              type="button"
                              onClick={() => {
                                setPrivacyId(record.id);
                                setPrivacyName(record.donor_name);
                                setPrivacyPublic(record.publish_name);
                              }}
                            >
                              Name & privacy
                            </button>
                            {!record.voided_at && !record.payment_reversed && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCorrectingId(record.id);
                                  setReason('');
                                }}
                              >
                                Correct allocation
                              </button>
                            )}
                          </div>
                          {privacyId === record.id && (
                            <div className="ps-sponsors-inline">
                              <label>
                                Donor name for staff
                                <input
                                  value={privacyName}
                                  maxLength={100}
                                  onChange={(event) => setPrivacyName(event.target.value)}
                                />
                              </label>
                              <label className="ps-sponsors-check">
                                <input
                                  type="checkbox"
                                  checked={privacyPublic}
                                  onChange={(event) => setPrivacyPublic(event.target.checked)}
                                />
                                Permission received to show this name publicly
                              </label>
                              <button
                                type="button"
                                className="ps-sponsors-secondary"
                                onClick={() =>
                                  act(async () => {
                                    await rpc('set_prayer_space_sponsor_privacy', {
                                      p_id: record.id,
                                      p_name: privacyName,
                                      p_publish: privacyPublic,
                                      p_version: record.version,
                                    });
                                    setPrivacyId('');
                                  }, 'Donor display preference updated.')
                                }
                              >
                                Save privacy
                              </button>
                              <button type="button" onClick={() => setPrivacyId('')}>
                                Cancel
                              </button>
                            </div>
                          )}
                          {correctingId === record.id && (
                            <div className="ps-sponsors-inline">
                              <p>
                                This releases the allocation back to the payment’s available
                                balance. It does not refund or change the received payment.
                              </p>
                              <label>
                                Reason for correction
                                <input
                                  value={reason}
                                  maxLength={500}
                                  onChange={(event) => setReason(event.target.value)}
                                />
                              </label>
                              <button
                                type="button"
                                className="ps-sponsors-secondary"
                                disabled={reason.trim().length < 5}
                                onClick={() =>
                                  act(async () => {
                                    await rpc('void_prayer_space_allocation', {
                                      p_id: record.id,
                                      p_reason: reason,
                                    });
                                    setCorrectingId('');
                                  }, 'Allocation corrected. The received payment is unchanged.')
                                }
                              >
                                Confirm correction
                              </button>
                              <button type="button" onClick={() => setCorrectingId('')}>
                                Cancel
                              </button>
                            </div>
                          )}
                        </article>
                      ))}
                    </details>
                  )}
                </div>
              )}
            </div>
          )}
        </fieldset>
      )}
    </section>
  );
}
