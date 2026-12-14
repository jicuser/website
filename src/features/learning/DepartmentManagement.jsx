import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { School } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import '../portal/connected-services.css';

const names = { adult: 'Adult courses & classes', madrassah: 'Madrasah' };
const details = course => ({ title: course.title, description: course.description, capacity: course.capacity });

export default function DepartmentManagement() {
  const [rows, setRows] = useState(null);
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState(null);
  const [teacher, setTeacher] = useState('');
  const [assignCourse, setAssignCourse] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const lock = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const controller = new AbortController();
    setRows(null);
    supabase.rpc('my_department_management').abortSignal(controller.signal).then(({ data, error }) => {
      if (controller.signal.aborted) return;
      if (error || !Array.isArray(data) || data.some(row => !Array.isArray(row.courses) || !Array.isArray(row.teachers))) {
        setError('Department records could not be loaded. Check your access and refresh.');
        return;
      }
      setRows(data);
    }).catch(() => { if (!controller.signal.aborted) setError('Department records could not be loaded.'); });
    return () => controller.abort();
  }, [revision]);
  const department = rows?.find(row => row.department === selected) || rows?.[0];
  const courses = department?.courses || [];
  const editing = draft?.department === department?.department ? draft : null;
  const assignment = courses.find(course => course.id === assignCourse);
  const update = (field, value) => setDraft(previous => ({ ...previous, [field]: value }));
  const reload = () => setRevision(value => value + 1);
  async function run(name, args, success, done) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const result = await supabase.rpc(name, args);
      if (result.error) throw Error(result.error.message || 'Changes were not confirmed.');
      if (alive.current) { done?.(); setNotice(success); reload(); }
    } catch (failure) { if (alive.current) setError(failure.message); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  }
  function edit(course) {
    setError(''); setNotice(''); setAssignCourse(''); setTeacher('');
    setDraft(course ? { id: course.id, department: department.department, ...details(course), capacity: course.capacity ?? '', expected: details(course) }
      : { id: crypto.randomUUID(), department: department.department, title: '', description: '', capacity: '', expected: null });
  }
  async function save(event) {
    event.preventDefault();
    if (!editing) return;
    const capacity = editing.capacity === '' ? null : Number(editing.capacity);
    if (!editing.title.trim() || (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 1000))) {
      setError('Enter a course name and a valid capacity.'); return;
    }
    await run('save_department_course', {
      p_id: editing.id, p_department: editing.department, p_title: editing.title.trim(),
      p_description: editing.description, p_capacity: capacity, p_expected: editing.expected,
    }, editing.expected ? 'Class updated.' : 'Class created as an unpublished draft.', () => setDraft(null));
  }
  function discard() { if (!draft || window.confirm('Discard this class edit?')) { setDraft(null); return true; } return false; }
  return <main className="connected-service" aria-label="Department management">
    <header><School size={32} aria-hidden="true"/><div><h2>Department management</h2><p>Classes and teaching assignments in your department.</p></div></header>
    <div className="connected-service-actions"><Link to="/portal">My JIC</Link><Link to="/portal?tab=learning">Class registers & resources</Link><button type="button" disabled={busy || Boolean(draft)} onClick={reload}>Refresh</button></div>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {!rows && !error && <p role="status">Loading department…</p>}
    {department && <>
      {rows.length > 1 && <label>Department<select aria-label="Department" value={department.department} disabled={busy} onChange={event => { if (discard()) { setSelected(event.target.value); setAssignCourse(''); setTeacher(''); } }}>{
        rows.map(row => <option key={row.department} value={row.department}>{names[row.department]}</option>)
      }</select></label>}
      <h3>{names[department.department]}</h3>
      <div className="connected-metrics"><div><strong>{courses.length}</strong><small>Classes</small></div><div><strong>{department.teachers.length}</strong><small>Teachers</small></div><div><strong>{courses.reduce((sum,row) => sum + Number(row.students || 0),0)}</strong><small>Enrolments</small></div></div>
      <button type="button" disabled={busy || Boolean(editing)} onClick={() => edit(null)}>+ New class</button>
      {editing && <form aria-label="Edit department class" onSubmit={save}>
        <h3>{editing.expected ? 'Edit class' : 'New class'}</h3>
        <label>Course name<input required aria-label="Course name" maxLength={160} disabled={busy} value={editing.title} onChange={e=>update('title',e.target.value)}/></label>
        <label>Description<textarea aria-label="Description" maxLength={6000} rows={3} disabled={busy} value={editing.description} onChange={e=>update('description',e.target.value)}/></label>
        <label>Capacity (optional)<input aria-label="Capacity (optional)" type="number" min="1" max="1000" disabled={busy} value={editing.capacity} onChange={e=>update('capacity',e.target.value)}/></label>
        <div className="connected-service-actions"><button disabled={busy}>{busy?'Saving…':'Save class'}</button><button type="button" disabled={busy} onClick={discard}>Cancel</button></div>
      </form>}
      <div className="connected-service-list">{courses.map(course=><article key={course.id}>
        <div><h3>{course.title}</h3><small>{course.published?'Published':'Draft'} · {course.students}{course.capacity!=null?' / '+course.capacity:''} enrolments · {course.upcoming} upcoming sessions</small>
        <p>{course.teachers.map(p=>p.display_name).join(', ') || 'No teacher assigned'}</p>
        <div className="connected-service-actions"><button type="button" disabled={busy||Boolean(draft)} onClick={()=>edit(course)}>Edit class</button><button type="button" disabled={busy||Boolean(draft)} onClick={()=>{setAssignCourse(course.id);setTeacher('');setNotice('');}}>Teachers</button></div></div>
      </article>)}</div>
      {!courses.length&&<p>No classes in this department yet.</p>}
      {assignment&&<section className="workspace-card" aria-label="Class teachers">
        <h3>{assignment.title} · teachers</h3>
        {assignment.teachers.map(person=><div className="connected-service-actions" key={person.id}><span>{person.display_name}</span>{person.role==='teacher'&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm('Remove this class teaching assignment?'))run('set_department_teacher',{p_course:assignment.id,p_user:person.id,p_enabled:false},'Assignment removed.');}}>Remove</button>}</div>)}
        <form onSubmit={event=>{event.preventDefault();if(teacher)run('set_department_teacher',{p_course:assignment.id,p_user:teacher,p_enabled:true},'Teacher assigned.',()=>setTeacher(''));}}>
          <label>Existing department teacher<select required aria-label="Existing department teacher" value={teacher} disabled={busy} onChange={e=>setTeacher(e.target.value)}><option value="">Choose a teacher</option>{department.teachers.filter(p=>!assignment.teachers.some(a=>a.id===p.id)).map(p=><option key={p.id} value={p.id}>{p.display_name}</option>)}</select></label>
          <button disabled={busy||!teacher}>Assign teacher</button>
        </form><button type="button" disabled={busy} onClick={()=>{setAssignCourse('');setTeacher('');}}>Done</button>
      </section>}
      <small>New account links, admissions, fees and publication still require the separately authorised management tools.</small>
    </>}
  </main>;
}
