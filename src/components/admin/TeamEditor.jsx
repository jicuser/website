import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ExternalLink, Plus, Save, Trash2, User } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/context/AuthContext';
import { useRegisterAdminSave } from '@/context/AdminSaveContext';
import { TEAM_GROUPS, teamMemberDraft, teamMemberPayload } from '@/lib/teamMembers';
import ProfilePhotoInput from './ProfilePhotoInput';
import { JIC_PUBLIC_SOURCES } from '@/content/jicHistory';

export default function TeamEditor({ uploadImage }) {
  const { can } = useAuth();
  const id = useId();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [publicationFilter, setPublicationFilter] = useState('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(teamMemberDraft);
  const [baseline, setBaseline] = useState(teamMemberDraft);
  const [photoFile, setPhotoFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const saving = useRef(false);
  const addButton = useRef(null);
  const editorHeading = useRef(null);
  const hadEditor = useRef(false);
  const nameInput = useRef(null);
  const groupInput = useRef(null);
  const dirty =
    editorOpen && (photoFile !== null || JSON.stringify(form) !== JSON.stringify(baseline));

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const { data, error: problem } = await supabase
        .from('team_members')
        .select('*')
        .order('sort_order')
        .order('name');
      if (problem) throw problem;
      setRows(data || []);
    } catch (problem) {
      setLoadError(problem.message || 'We couldn’t load the team. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (editorOpen && !hadEditor.current) {
      editorHeading.current?.scrollIntoView({ block: 'start' });
      editorHeading.current?.focus({ preventScroll: true });
      hadEditor.current = true;
    } else if (!editorOpen && hadEditor.current && !busy) {
      addButton.current?.focus();
      hadEditor.current = false;
    }
  }, [editorOpen, busy]);

  function openEditor(member) {
    const draft = teamMemberDraft(
      member || { member_group: groupFilter === 'all' ? '' : groupFilter },
    );
    setForm(draft);
    setBaseline(draft);
    setEditing(member?.id || null);
    setPhotoFile(null);
    setMessage('');
    setError('');
    setEditorOpen(true);
  }
  function closeEditor() {
    setEditorOpen(false);
    setEditing(null);
    setPhotoFile(null);
    setForm(teamMemberDraft());
    setBaseline(teamMemberDraft());
  }

  const save = useCallback(async () => {
    if (saving.current || !editorOpen || !dirty) return;
    saving.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const payload = teamMemberPayload(form);
      if (photoFile) {
        payload.image_url = await uploadImage(photoFile, 'team');
        // Keep the uploaded URL if the profile write needs to be retried.
        setForm((current) => ({ ...current, image_url: payload.image_url }));
        setPhotoFile(null);
      }
      const query = editing
        ? supabase.from('team_members').update(payload).eq('id', editing)
        : supabase.from('team_members').insert(payload);
      const { data, error: problem } = await query.select('id');
      if (problem) throw problem;
      if (data?.length !== 1) throw new Error('This profile was not saved. Reload and try again.');
      closeEditor();
      setMessage('Team member saved.');
      await load();
    } catch (problem) {
      setError(problem.message || 'We couldn’t save this profile. Please try again.');
      if (!form.name.trim()) nameInput.current?.focus();
      else if (!TEAM_GROUPS.some(({ value }) => value === form.member_group))
        groupInput.current?.focus();
      throw problem;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }, [editorOpen, dirty, form, photoFile, editing, uploadImage, load]);
  useRegisterAdminSave(save, dirty, 'Save team member', busy);

  async function remove(member) {
    if (busy || !window.confirm(`Delete ${member.name} from the team?`)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { error: problem } = await supabase.from('team_members').delete().eq('id', member.id);
      if (problem) throw problem;
      setMessage('Team member deleted.');
      await load();
    } catch (problem) {
      setError(problem.message || 'We couldn’t delete this profile. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const visibleRows = rows.filter(
    (member) =>
      (groupFilter === 'all' || member.member_group === groupFilter) &&
      (publicationFilter === 'all' || member.published === (publicationFilter === 'published')),
  );
  return (
    <section className="admin-team-editor">
      <div className="admin-team-heading">
        <div>
          <h2>People of JIC</h2>
          <p>Founder members, management committee, trustees and staff.</p>
        </div>
        <a className="admin-button" href="/about#team" target="_blank" rel="noopener noreferrer">
          View public profiles <ExternalLink size={16} aria-hidden="true" />
        </a>
      </div>
      {message && (
        <p className="admin-hint" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="admin-field-error" role="alert">
          {error}
        </p>
      )}
      {editorOpen ? (
        <form
          className="admin-panel admin-team-form"
          aria-labelledby={`${id}-title`}
          onSubmit={(event) => {
            event.preventDefault();
            save().catch(() => {});
          }}
        >
          <h3 ref={editorHeading} id={`${id}-title`} tabIndex={-1}>
            <span className="jic-prompt">{editing ? 'Edit team member' : 'Add team member'}</span>
          </h3>
          <fieldset disabled={busy}>
            <ProfilePhotoInput
              file={photoFile}
              imageUrl={form.image_url}
              disabled={busy}
              onSelect={setPhotoFile}
              onRemove={() => {
                setPhotoFile(null);
                setForm({ ...form, image_url: '' });
              }}
            />
            <label>
              <span className="jic-prompt">Name</span>
              <input
                ref={nameInput}
                required
                maxLength={120}
                value={form.name}
                placeholder="Full name"
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </label>
            <label>
              <span className="jic-prompt">Title</span>
              <input
                value={form.role_title}
                maxLength={120}
                placeholder="Role or title"
                onChange={(event) => setForm({ ...form, role_title: event.target.value })}
              />
            </label>
            <label>
              <span className="jic-prompt">Description</span>
              <textarea
                rows={3}
                maxLength={4000}
                value={form.bio}
                placeholder="A short introduction"
                onChange={(event) => setForm({ ...form, bio: event.target.value })}
              />
            </label>
            <label>
              <span className="jic-prompt">Team section</span>
              <select
                ref={groupInput}
                required
                value={form.member_group}
                onChange={(event) => setForm({ ...form, member_group: event.target.value })}
              >
                <option value="">Choose a section</option>
                {TEAM_GROUPS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <p className="admin-hint">
              Use the person’s confirmed role and centre-approved introduction. Founder membership
              and current committee roles should be checked against JIC’s records.
            </p>
            <details className="admin-team-preview">
              <summary>Preview the public introduction</summary>
              <article>
                <h4>{form.name.trim() || 'Name'}</h4>
                {form.role_title && <p className="admin-team-role">{form.role_title}</p>}
                {form.bio && <p className="admin-team-bio">{form.bio}</p>}
                <small>
                  {TEAM_GROUPS.find((group) => group.value === form.member_group)?.label ||
                    'Choose a team section'}
                </small>
              </article>
            </details>
            <details>
              <summary>Display settings</summary>
              <label>
                Display order
                <input
                  type="number"
                  step="1"
                  value={form.sort_order}
                  onChange={(event) => setForm({ ...form, sort_order: event.target.value })}
                />
              </label>
            </details>
            <label className="admin-check admin-team-publication">
              <input
                type="checkbox"
                checked={form.published}
                onChange={(event) => setForm({ ...form, published: event.target.checked })}
              />
              Publish this profile on the website
            </label>
            {!form.published && (
              <p className="admin-hint">Saved as a draft until you switch on publication.</p>
            )}
            <div className="admin-actions">
              <button
                type="submit"
                disabled={!dirty}
                className="admin-button primary"
                aria-busy={busy}
              >
                <Save size={18} aria-hidden="true" />
                {busy ? 'Saving…' : 'Save team member'}
              </button>
              <button
                type="button"
                className="admin-button"
                onClick={() => {
                  if (dirty && !window.confirm('Discard unsaved profile changes?')) return;
                  closeEditor();
                  setError('');
                }}
              >
                Cancel
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <>
          {loading && <p role="status">Loading team…</p>}
          {loadError && (
            <div role="alert">
              <p>{loadError}</p>
              <button className="admin-button" onClick={load}>
                Try again
              </button>
            </div>
          )}
          <div className="admin-team-filters">
            <label>
              Team section
              <select value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}>
                <option value="all">All sections</option>
                {TEAM_GROUPS.map((group) => (
                  <option key={group.value} value={group.value}>
                    {group.label} (
                    {rows.filter((member) => member.member_group === group.value).length})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Publication
              <select
                value={publicationFilter}
                onChange={(event) => setPublicationFilter(event.target.value)}
              >
                <option value="all">All profiles</option>
                <option value="published">Published</option>
                <option value="draft">Drafts</option>
              </select>
            </label>
          </div>
          {!loading && !loadError && !visibleRows.length && (
            <p className="admin-hint">
              {rows.length
                ? 'No profiles match these filters.'
                : 'Add a profile to begin. New profiles are saved as drafts so you can check the introduction and role before publication.'}
            </p>
          )}
          <div className="admin-team-grid">
            {visibleRows.map((member) => (
              <article key={member.id} className="admin-panel admin-team-card">
                <div className="admin-profile-avatar">
                  {member.image_url ? (
                    <img src={member.image_url} alt={member.name} loading="lazy" />
                  ) : (
                    <User size={40} aria-hidden="true" />
                  )}
                </div>
                <h3>{member.name}</h3>
                {member.role_title && <p className="admin-team-role">{member.role_title}</p>}
                {member.bio && <p className="admin-team-bio">{member.bio}</p>}
                <p className="admin-team-group">
                  {TEAM_GROUPS.find(({ value }) => value === member.member_group)?.label ||
                    'No section selected'}
                  {!member.published && ' · Draft'}
                </p>
                <div className="admin-actions">
                  <button
                    className="admin-button"
                    disabled={busy}
                    onClick={() => openEditor(member)}
                    aria-label={`Edit ${member.name}`}
                  >
                    Edit
                  </button>
                  {can('delete_content') && (
                    <button
                      className="admin-button"
                      disabled={busy}
                      onClick={() => remove(member)}
                      aria-label={`Delete ${member.name}`}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            ))}
            <button
              ref={addButton}
              type="button"
              disabled={busy}
              className="admin-team-add"
              onClick={() => openEditor()}
            >
              <span className="admin-profile-avatar">
                <Plus size={32} aria-hidden="true" />
              </span>
              <strong>Add team member</strong>
            </button>
          </div>
          <div className="admin-team-records">
            <h3>Checking roles and history</h3>
            <p>
              Use JIC’s own records to confirm founder members and the current committee. The
              charity register provides the charity’s trustee record.
            </p>
            <a href={JIC_PUBLIC_SOURCES.register} target="_blank" rel="noopener noreferrer">
              Open the Charity Commission record <ExternalLink size={15} aria-hidden="true" />
            </a>
          </div>
        </>
      )}
    </section>
  );
}
