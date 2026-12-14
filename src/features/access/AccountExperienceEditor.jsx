import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Link2, Users } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useRegisterAdminSave } from '@/context/AdminSaveContext';
import { canManageAccount } from '../../../supabase/functions/_shared/access.js';
import { ACCOUNT_SECTIONS, accountFeatureEnabled } from './accountSections';
import { accountUpdatePending, readAccountExperience } from './accountExperience';
import { previewAccountHubs } from '../portal/roleHubs';
import './account-experience.css';

const empty = { features: {}, version: 0, links: [], student_links: [] };
const availableSections = ACCOUNT_SECTIONS.filter(
  (section) =>
    (section.id !== 'certificates' || import.meta.env.VITE_ENABLE_CERTIFICATES === 'true') &&
    (section.id !== 'work' || import.meta.env.VITE_ENABLE_WORKSPACE === 'true'),
);
const relationships = [
  ['family', 'Family member'],
  ['parent', 'Parent or guardian'],
  ['child', 'Child'],
  ['spouse', 'Spouse'],
  ['household', 'Household member'],
];

export default function AccountExperienceEditor({
  account,
  actor,
  disabled = false,
  onStateChange,
}) {
  const manageable = account?.id !== actor?.id && canManageAccount(actor, account);
  const [record, setRecord] = useState({ ...empty, id: '' });
  const [features, setFeatures] = useState({});
  const [open, setOpen] = useState('');
  const [loading, setLoading] = useState(manageable);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [updatePending, setUpdatePending] = useState(false);
  const [linkForm, setLinkForm] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [query, setQuery] = useState('');
  const [linkedId, setLinkedId] = useState('');
  const [relationship, setRelationship] = useState('family');
  const [studentOptions, setStudentOptions] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentId, setStudentId] = useState('');
  const [studentRelationship, setStudentRelationship] = useState('guardian');
  const inFlight = useRef(false);
  const identity = useRef(account?.id);
  identity.current = account?.id;
  const ready = record.id === account?.id;
  const dirty = ready && JSON.stringify(record.features) !== JSON.stringify(features);
  const blocked = disabled || loading || saving || !manageable || !ready;

  const accept = useCallback((data, id) => {
    const next = readAccountExperience(data);
    setRecord((current) => ({
      ...next,
      id,
      connected_supported: next.connected_supported === true || (current.id === id && current.connected_supported === true),
      hub_visibility_supported:
        next.hub_visibility_supported === true ||
        (current.id === id && current.hub_visibility_supported === true),
    }));
    setFeatures(next.features);
  }, []);
  const load = useCallback(
    async (signal) => {
      if (!manageable) return;
      const id = account.id;
      setLoading(true);
      setError('');
      setUpdatePending(false);
      try {
        const result = await supabase
          .rpc('get_account_access', { p_account: id })
          .abortSignal(signal);
        if (signal?.aborted || identity.current !== id) return;
        if (accountUpdatePending(result.error, 'get_account_access')) {
          setUpdatePending(true);
          return;
        }
        if (result.error)
          throw new Error('Account sections and links could not be loaded. Please try again.');
        accept(result.data, id);
      } catch (failure) {
        if (!signal?.aborted && identity.current === id) setError(failure.message);
      } finally {
        if (!signal?.aborted && identity.current === id) setLoading(false);
      }
    },
    [account?.id, manageable, accept],
  );
  useEffect(() => {
    const controller = new AbortController();
    setRecord({ ...empty, id: '' });
    setFeatures({});
    setOpen('');
    setLinkForm('');
    setMessage('');
    setError('');
    load(controller.signal);
    return () => controller.abort();
  }, [load]);
  useEffect(() => {
    onStateChange?.({ dirty, busy: saving || (manageable && loading) });
    return () => onStateChange?.({ dirty: false, busy: false });
  }, [dirty, saving, loading, manageable, onStateChange]);

  const save = useCallback(async () => {
    if (!manageable || loading || saving || !ready || !dirty || inFlight.current) return false;
    inFlight.current = true;
    setSaving(true);
    setError('');
    setMessage('');
    const id = account.id;
    try {
      const result = await supabase.rpc('save_account_access', {
        p_account: id,
        p_features: features,
        p_version: record.version,
      });
      if (result.error)
        throw new Error(result.error.message || 'Account sections could not be saved.');
      if (identity.current !== id) return false;
      accept(result.data, id);
      setMessage('Account sections saved.');
      return true;
    } catch (failure) {
      if (identity.current === id) setError(failure.message);
      throw failure;
    } finally {
      inFlight.current = false;
      if (identity.current === id) setSaving(false);
    }
  }, [manageable, loading, saving, ready, dirty, account?.id, features, record.version, accept]);
  useRegisterAdminSave(save, dirty, 'Save account sections', saving);

  async function updateLink(name, body, success) {
    if (blocked || dirty || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError('');
    setMessage('');
    const id = account.id;
    try {
      const result = await supabase.rpc(name, {
        p_account: id,
        p_version: record.version,
        ...body,
      });
      if (result.error)
        throw new Error(result.error.message || 'The account link could not be saved.');
      if (identity.current !== id) return;
      accept(result.data, id);
      setMessage(success);
      setLinkedId('');
      setStudentId('');
      setLinkForm('');
    } catch (failure) {
      if (identity.current === id) setError(failure.message);
    } finally {
      inFlight.current = false;
      if (identity.current === id) setSaving(false);
    }
  }
  async function openAccountLink() {
    if (blocked || dirty || inFlight.current) return;
    setLinkForm('account');
    setError('');
    const id = account.id;
    setSaving(true);
    inFlight.current = true;
    try {
      const result = await supabase
        .from('profiles')
        .select('id,display_name,is_active,is_owner,permissions')
        .order('display_name')
        .limit(1000);
      if (result.error) throw new Error('Accounts could not be loaded. Please try again.');
      if (identity.current === id)
        setCandidates(
          (result.data || []).filter(
            (person) =>
              person.id !== id &&
              person.id !== actor.id &&
              person.is_active &&
              canManageAccount(actor, person),
          ),
        );
    } catch (failure) {
      if (identity.current === id) setError(failure.message);
    } finally {
      inFlight.current = false;
      if (identity.current === id) setSaving(false);
    }
  }
  async function findStudents(event) {
    event.preventDefault();
    if (blocked || dirty || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError('');
    const id = account.id;
    try {
      const result = await supabase.rpc('list_account_link_students', {
        p_search: studentSearch.trim(),
      });
      if (result.error) throw new Error('Student names could not be loaded. Please try again.');
      if (identity.current === id) {
        setStudentOptions(Array.isArray(result.data) ? result.data : []);
        setStudentId('');
      }
    } catch (failure) {
      if (identity.current === id) setError(failure.message);
    } finally {
      inFlight.current = false;
      if (identity.current === id) setSaving(false);
    }
  }
  if (!manageable) return null;
  const filtered = candidates.filter(
    (person) =>
      !record.links.some((link) => link.account_id === person.id) &&
      (person.display_name || '').toLowerCase().includes(query.toLowerCase().trim()),
  );
  return (
    <section className="account-experience" aria-label="Account sections and linked accounts">
      <div className="account-experience-heading">
        <h3>What they see in their account</h3>
        <p>Enable a section, then choose what appears inside it.</p>
      </div>
      {loading && <p role="status">Loading account sections…</p>}
      {updatePending && (
        <p role="status" className="account-experience-note">
          Account section controls and linked accounts are awaiting the database update. Existing
          account access is unchanged.
        </p>
      )}
      {error && (
        <p className="account-experience-error" role="alert">
          {error}
          {!dirty && !saving && (
            <button type="button" onClick={() => load(new AbortController().signal)}>
              Reload sections
            </button>
          )}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {ready && (
        <>
          {actor?.is_owner === true && (
            <details className="connected-hub-preview">
              <summary>Preview their hubs</summary>
              <p>Read-only preview of the selected visibility settings. Private records and account credentials are not shown.</p>
              <div className="connected-hub-preview-grid">
                {previewAccountHubs(actor, account, { ...record, features }, {
                  workspaceEnabled: import.meta.env.VITE_ENABLE_WORKSPACE === 'true',
                }).map((hub) => (
                  <article key={hub.id}>
                    <h4>{hub.title}</h4>
                    <p>{hub.description}</p>
                    {hub.tools.length > 0 && <ul>{hub.tools.map((title) => <li key={title}>{title}</li>)}</ul>}
                  </article>
                ))}
              </div>
            </details>
          )}
          <fieldset disabled={blocked} className="account-section-options">
            <legend className="sr-only">Visible account sections</legend>
            {availableSections
              .filter(
                (section) => (section.id !== 'hubs' || record.hub_visibility_supported === true) && (!section.staged || record.connected_supported === true),
              )
              .map(section => ({...section,features:section.features.filter(feature=>!feature.staged||record.connected_supported===true)}))
              .map((section) => {
                const enabled = accountFeatureEnabled(features, section.id);
                const count = section.features.filter(({ key }) =>
                  accountFeatureEnabled(features, key),
                ).length;
                return (
                  <div className="account-section-choice" key={section.id}>
                    <div className="account-section-choice-heading">
                      <label>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(event) => {
                            setFeatures((current) => ({
                              ...current,
                              [section.id]: event.target.checked,
                            }));
                            if (event.target.checked) setOpen(section.id);
                            else if (open === section.id) setOpen('');
                            setMessage('');
                          }}
                        />
                        {section.label}
                      </label>
                      <button
                        type="button"
                        disabled={!enabled}
                        aria-label={`Choose contents for ${section.label}`}
                        aria-expanded={enabled && open === section.id}
                        onClick={() => setOpen(open === section.id ? '' : section.id)}
                      >
                        {enabled ? `${count} of ${section.features.length}` : 'Off'}
                        <ChevronDown size={16} aria-hidden="true" />
                      </button>
                    </div>
                    {enabled && open === section.id && (
                      <div className="account-section-contents">
                        <p>{section.description}</p>
                        {section.features.map(({ key, label }) => (
                          <label key={key}>
                            <input
                              type="checkbox"
                              checked={accountFeatureEnabled(features, key)}
                              onChange={(event) => {
                                setFeatures((current) => ({
                                  ...current,
                                  [key]: event.target.checked,
                                }));
                                setMessage('');
                              }}
                            />
                            {label}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </fieldset>
          <p className="account-experience-note">
            These choices show records already available to this person. Staff tools are managed
            separately below.
          </p>
          {dirty && (
            <div className="account-experience-actions">
              <button
                type="button"
                className="admin-button"
                disabled={blocked}
                onClick={() => save().catch(() => {})}
              >
                {saving ? 'Saving…' : 'Save account sections'}
              </button>
              <button
                type="button"
                className="admin-button"
                disabled={blocked}
                onClick={() => {
                  setFeatures(record.features);
                  setError('');
                }}
              >
                Discard section changes
              </button>
            </div>
          )}

          <details className="account-links-panel">
            <summary>
              <Users size={18} aria-hidden="true" />
              <span>Linked accounts and madrasah</span>
              <small>{record.links.length + record.student_links.length} linked</small>
            </summary>
            <div className="account-links-content">
              <h4>Family and household accounts</h4>
              <p>
                Connect people so the office can see their relationship. This does not share their
                private records.
              </p>
              {!record.links.length && (
                <p className="account-experience-note">No accounts linked yet.</p>
              )}
              <ul className="account-linked-list">
                {record.links.map((link) => (
                  <li key={link.id}>
                    <div>
                      <strong>{link.display_name || 'Unnamed account'}</strong>
                      <small>
                        {relationships.find(([value]) => value === link.relationship)?.[1] ||
                          'Family member'}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="admin-button"
                      disabled={blocked || dirty}
                      aria-label={`Remove link to ${link.display_name || 'account'}`}
                      onClick={() =>
                        updateLink(
                          'unlink_account',
                          { p_link_id: link.id },
                          'Account link removed.',
                        )
                      }
                    >
                      Unlink
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="admin-button"
                disabled={blocked || dirty}
                onClick={openAccountLink}
              >
                <Link2 size={16} aria-hidden="true" />
                Link an account
              </button>
              {linkForm === 'account' && (
                <form
                  className="account-link-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (linkedId)
                      updateLink(
                        'link_account',
                        { p_linked_account: linkedId, p_relationship: relationship },
                        'Accounts linked.',
                      );
                  }}
                >
                  <label>
                    Find a name
                    <input
                      value={query}
                      maxLength={120}
                      disabled={blocked}
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setLinkedId('');
                      }}
                    />
                  </label>
                  <label>
                    Account
                    <select
                      value={linkedId}
                      required
                      disabled={blocked}
                      onChange={(event) => setLinkedId(event.target.value)}
                    >
                      <option value="">Choose an account</option>
                      {filtered.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.display_name || 'Unnamed account'}
                          {candidates.filter((other) => other.display_name === person.display_name)
                            .length > 1
                            ? ` (${person.id.slice(-6)})`
                            : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    The linked person is their
                    <select
                      value={relationship}
                      disabled={blocked}
                      onChange={(event) => setRelationship(event.target.value)}
                    >
                      {relationships.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="account-experience-actions">
                    <button className="admin-button" disabled={blocked || !linkedId} type="submit">
                      Save account link
                    </button>
                    <button
                      className="admin-button"
                      disabled={saving}
                      type="button"
                      onClick={() => setLinkForm('')}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <h4>Madrasah students</h4>
              <p>Linked parents and guardians can see the student’s permitted learning records.</p>
              {!record.student_links.length && (
                <p className="account-experience-note">No students linked yet.</p>
              )}
              <ul className="account-linked-list">
                {record.student_links.map((student) => (
                  <li key={`${student.student_id}:${student.kind}`}>
                    <div>
                      <strong>{student.display_name || 'Student'}</strong>
                      <small>{student.relationship || student.kind?.replaceAll('_', ' ')}</small>
                    </div>
                    {record.can_manage_learning_links && student.removable === true && (
                      <button
                        type="button"
                        className="admin-button"
                        disabled={blocked || dirty}
                        aria-label={`Remove guardian link to ${student.display_name || 'student'}`}
                        onClick={() =>
                          updateLink(
                            'unlink_account_student',
                            { p_student: student.student_id },
                            'Guardian link removed.',
                          )
                        }
                      >
                        Unlink
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {record.can_manage_learning_links && (
                <button
                  type="button"
                  className="admin-button"
                  disabled={blocked || dirty}
                  onClick={() => {
                    setLinkForm('student');
                    setStudentOptions([]);
                    setStudentId('');
                  }}
                >
                  Link a madrasah student
                </button>
              )}
              {linkForm === 'student' && (
                <div className="account-link-form">
                  <form onSubmit={findStudents}>
                    <label>
                      Student name
                      <input
                        value={studentSearch}
                        maxLength={120}
                        disabled={blocked}
                        onChange={(event) => setStudentSearch(event.target.value)}
                      />
                    </label>
                    <button type="submit" className="admin-button" disabled={blocked}>
                      Find students
                    </button>
                  </form>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (studentId)
                        updateLink(
                          'link_account_student',
                          { p_student: studentId, p_relationship: studentRelationship },
                          'Madrasah guardian link saved.',
                        );
                    }}
                  >
                    <label>
                      Student
                      <select
                        value={studentId}
                        required
                        disabled={blocked}
                        onChange={(event) => setStudentId(event.target.value)}
                      >
                        <option value="">Choose a student</option>
                        {studentOptions
                          .filter(
                            (student) =>
                              !record.student_links.some(
                                (link) => link.student_id === (student.student_id || student.id),
                              ),
                          )
                          .map((student) => (
                            <option
                              key={student.student_id || student.id}
                              value={student.student_id || student.id}
                            >
                              {student.display_name || 'Student'}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      This account is the student’s
                      <select
                        value={studentRelationship}
                        disabled={blocked}
                        onChange={(event) => setStudentRelationship(event.target.value)}
                      >
                        <option value="guardian">Guardian</option>
                        <option value="parent">Parent</option>
                      </select>
                    </label>
                    <p className="account-experience-note">
                      Saving this link gives access to the student’s enabled learning sections,
                      including attendance and published reports. Personal prayer plans remain
                      private.
                    </p>
                    <div className="account-experience-actions">
                      <button
                        type="submit"
                        className="admin-button"
                        disabled={blocked || !studentId}
                      >
                        Save guardian link
                      </button>
                      <button
                        className="admin-button"
                        type="button"
                        disabled={saving}
                        onClick={() => setLinkForm('')}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </div>
              )}
              {dirty && (
                <p className="account-experience-note">
                  Save or discard your section changes before changing links.
                </p>
              )}
            </div>
          </details>
        </>
      )}
    </section>
  );
}
