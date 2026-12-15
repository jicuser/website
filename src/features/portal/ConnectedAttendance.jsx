import React,{useEffect,useRef,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {QrCode} from 'lucide-react';
import {supabase} from '@/lib/supabaseClient';
import FajrQr from '@/features/fajr-club/FajrQr';
import {formatPortalDate} from './model';
import {readWorkCheckin,workCheckinHref,workPayload,scannerPass} from './connectedAttendance';
import './connected-services.css';

const blank={title:'',kind:'staff',start:'',end:'',people:[],location:false,lat:'',lon:'',radius:'100'};
const locate=()=>new Promise((resolve,reject)=>{
 if(!navigator.geolocation)return reject(Error('Location unavailable. Ask the supervisor.'));
 navigator.geolocation.getCurrentPosition(result=>resolve(result.coords),()=>reject(Error('Location could not be confirmed. Ask the supervisor.')),{enableHighAccuracy:true,timeout:12000,maximumAge:0});
});
export default function ConnectedAttendance({mode='personal'}){
 const location=useLocation();
 const admin=mode==='admin',scanner=mode==='scanner';
 const incoming=readWorkCheckin(location.pathname+location.search+location.hash,window.location.origin);
 const [data,setData]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0),[draft,setDraft]=useState(blank),[qr,setQr]=useState(null),[now,setNow]=useState(Date.now()),[link,setLink]=useState(''),[selected,setSelected]=useState(''),[pass,setPass]=useState(()=>scannerPass(location.pathname+location.search+location.hash,window.location.origin)),[person,setPerson]=useState(''),[reason,setReason]=useState('');
 const lock=useRef(false),alive=useRef(true),qrId=useRef('');
 qrId.current=qr?.session_id||'';
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
  const controller=new AbortController();setData(null);setError('');
  supabase.rpc(admin?'manage_work_checkins':scanner?'my_fajr_scanner_sessions':'my_work_checkins').abortSignal(controller.signal).then(({data,error})=>{
   if(controller.signal.aborted)return;
   if(error||!data||(admin?!(Array.isArray(data.sessions)&&Array.isArray(data.people)):!Array.isArray(data)))setError('Attendance could not be loaded. Refresh and try again.');
   else{setData(data);if(scanner&&data.length===1)setSelected(data[0].id);}
  }).catch(()=>{if(!controller.signal.aborted)setError('Attendance could not be loaded.');});
  return()=>controller.abort();
 },[admin,scanner,revision]);
 useEffect(()=>{
  if(!qr)return;
  let active=true;
  const timer=window.setInterval(()=>setNow(Date.now()),1000);
  const refresh=window.setInterval(async()=>{
   if(Date.parse(qr.ends_at)<=Date.now()||lock.current)return;
   try{
    const result=await supabase.rpc('refresh_work_checkin',{p_session:qr.session_id});
    if(!active||qrId.current!==qr.session_id)return;
    if(result.error){setQr(null);setError('QR refresh failed. Reopen the shift.');}else setQr(result.data);
   }catch{if(active){setQr(null);setError('QR refresh failed. Reopen the shift.');}}
  },75000);
  return()=>{active=false;window.clearInterval(timer);window.clearInterval(refresh);};
 },[qr?.session_id,qr?.ends_at]);
 async function run(name,args,message,onDone){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   const result=await supabase.rpc(name,args);
   if(result.error)throw Error(result.error.message||'Attendance could not be saved.');
   if(alive.current){onDone?.(result.data);setNotice(typeof message==='function'?message(result.data):message);if(name!=='rotate_work_checkin')setRevision(n=>n+1);}
  }catch(failure){if(alive.current)setError(failure.message);}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 const update=(key,value)=>setDraft(d=>({...d,[key]:value}));
 const code=incoming||readWorkCheckin(link,window.location.origin);
 const session=!admin&&!scanner&&Array.isArray(data)?data.find(s=>s.id===code?.session):null;
 async function record(action){
  if(!session||!code||lock.current)return;
  lock.current=true;setBusy(true);setError('');
  let position;
  try{if(session.requires_location)position=await locate();}
  catch(failure){setError(failure.message);lock.current=false;setBusy(false);return;}
  lock.current=false;setBusy(false);if(!alive.current)return;
  try{await run('record_work_checkin',workPayload(code.session,code.token,action,position),'Attendance recorded.');}
  catch(failure){setError(failure.message);}
 }
 function create(event){
  event.preventDefault();const start=new Date(draft.start),end=new Date(draft.end);
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||!draft.people.length){setError('Choose dates and at least one person.');return;}
  if(draft.location&&(!draft.lat.trim()||!draft.lon.trim()||!draft.radius.trim())){setError('Enter verified site coordinates and radius.');return;}
  run('create_work_checkin',{p_title:draft.title,p_kind:draft.kind,p_start:start.toISOString(),p_end:end.toISOString(),p_users:draft.people,p_lat:draft.location?Number(draft.lat):null,p_lon:draft.location?Number(draft.lon):null,p_radius:draft.location?Number(draft.radius):null},'Shift created.',()=>setDraft(blank));
 }
 const title=admin?'Manage attendance':scanner?'Fajr scanner':'My attendance';
 return <main className="connected-service" aria-label={title}><header><QrCode size={30}/><div><h2>{title}</h2><p>{scanner?'Confirm a personal pass for your assigned club morning.':admin?'Manage work shifts and Fajr scanner assignments.':'Check in and out using the current QR.'}</p></div></header>
 <div className="connected-service-actions"><Link to="/portal">My JIC</Link><button type="button" disabled={busy} onClick={()=>setRevision(n=>n+1)}>Refresh</button><Link to="/fajr-club#fajr-attendance">Fajr badges</Link></div>
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}{!data&&!error&&<p role="status">Loading attendance…</p>}
 {admin&&data&&<><details><summary>Create a shift</summary><form onSubmit={create}>
 <label>Shift title<input required maxLength={120} value={draft.title} onChange={e=>update('title',e.target.value)}/></label><label>Type<select value={draft.kind} onChange={e=>update('kind',e.target.value)}><option value="staff">Staff / teacher</option><option value="volunteer">Volunteer</option></select></label>
 <label>Start (local time)<input required type="datetime-local" value={draft.start} onChange={e=>update('start',e.target.value)}/></label><label>End (local time)<input required type="datetime-local" value={draft.end} onChange={e=>update('end',e.target.value)}/></label>
 <fieldset className="connected-people"><legend>Assigned people</legend>{data.people.map(p=><label key={p.id}><input type="checkbox" checked={draft.people.includes(p.id)} onChange={e=>update('people',e.target.checked?[...draft.people,p.id]:draft.people.filter(id=>id!==p.id))}/>{p.name}</label>)}</fieldset>
 <label><span><input type="checkbox" checked={draft.location} onChange={e=>update('location',e.target.checked)}/> Require one-time location check</span></label>
 {draft.location&&<><p>Use verified site coordinates. A supervisor can assist if indoor GPS is inaccurate.</p><label>Latitude<input required type="number" min="-90" max="90" step="any" value={draft.lat} onChange={e=>update('lat',e.target.value)}/></label><label>Longitude<input required type="number" min="-180" max="180" step="any" value={draft.lon} onChange={e=>update('lon',e.target.value)}/></label><label>Radius (metres)<input required type="number" min="50" max="500" value={draft.radius} onChange={e=>update('radius',e.target.value)}/></label></>}
 <button disabled={busy}>Create shift</button></form></details>
 {qr&&<div className="connected-qr">{Date.parse(qr.expires_at)>now?<><FajrQr value={window.location.origin+workCheckinHref(qr.session_id,qr.token)} label="Current shift QR"/><p>Refreshes automatically · {Math.max(0,Math.ceil((Date.parse(qr.expires_at)-now)/1000))}s left</p></>:<p>QR expired. Reopen the shift.</p>}<button type="button" disabled={busy} onClick={()=>run('close_work_checkin',{p_session:qr.session_id},'Check-in closed.',()=>setQr(null))}>Close check-in</button></div>}
 <h3>Shifts</h3><div className="connected-service-list">{data.sessions.map(s=><article key={s.id}><div><h3>{s.title}</h3><small>{formatPortalDate(s.starts_at)} · {s.people.length} assigned</small><details><summary>Register</summary>{s.people.map(p=><p key={p.id}>{p.name} · {p.checked_in_at?'In: '+formatPortalDate(p.checked_in_at):'Not checked in'}{p.checked_out_at?' · Out: '+formatPortalDate(p.checked_out_at):''}</p>)}<label>Person<select value={selected===s.id?person:''} onChange={e=>{setSelected(s.id);setPerson(e.target.value);}}><option value="">Choose</option>{s.people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Supervised attendance reason<input value={selected===s.id?reason:''} onChange={e=>{setSelected(s.id);setReason(e.target.value);}} maxLength={500}/></label>{['in','out'].map(action=><button type="button" key={action} disabled={busy||selected!==s.id||!s.people.some(p=>p.id===person)||reason.trim().length<3} onClick={()=>run('supervised_work_checkin',{p_session:s.id,p_person:person,p_action:action,p_reason:reason},'Supervised attendance recorded.',()=>setReason(''))}>Record {action}</button>)}</details></div><button type="button" disabled={busy} onClick={()=>run('rotate_work_checkin',{p_session:s.id},'Check-in opened.',value=>{setQr(value);setNow(Date.now());})}>Show QR</button></article>)}</div>
 <h3>Fajr scanner assignments</h3>{data.fajr_sessions?.map(s=><details key={s.id}><summary>{s.date}</summary><div className="connected-people">{data.people.map(p=><label key={p.id}><input type="checkbox" disabled={busy} checked={s.scanners.includes(p.id)} onChange={e=>run('set_fajr_scanner',{p_session:s.id,p_user:p.id,p_enabled:e.target.checked},'Scanner access updated.')}/>{p.name}</label>)}</div></details>)}</>}
 {scanner&&Array.isArray(data)&&<form onSubmit={e=>{e.preventDefault();const token=scannerPass(pass,window.location.origin);if(!token){setError('Use a current member pass.');return;}run('checkin_fajr_pass',{p_session:selected,p_token:token},result=>result.status==='verified'?'Verified: '+result.display_name:'Attendance needs staff review.',()=>setPass(''));}}><label>Club morning<select required value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select</option>{data.map(s=><option key={s.id} value={s.id}>{s.date}</option>)}</select></label><label>Personal QR link or code<input required value={pass} onChange={e=>setPass(e.target.value)} autoComplete="off"/></label><button disabled={busy||!selected||!pass}>Confirm check-in</button>{!data.length&&<p>No assigned check-in is currently open.</p>}</form>}
 {!admin&&!scanner&&Array.isArray(data)&&<><label>Paste the current QR link<input value={link} onChange={e=>setLink(e.target.value)} placeholder="Scan with your phone camera or paste link"/></label>{code&&!session&&<p role="status">This shift is not assigned to your account.</p>}{session&&<div><h3>{session.title}</h3>{session.requires_location&&<p>One location reading is requested at check-in and check-out. Exact coordinates are not stored.</p>}<button type="button" disabled={busy||Boolean(session.checked_in_at)} onClick={()=>record('in')}>Check in</button><button type="button" disabled={busy||!session.checked_in_at||Boolean(session.checked_out_at)} onClick={()=>record('out')}>Check out</button></div>}<h3>My shifts</h3><div className="connected-service-list">{data.map(s=><article key={s.id}><div><h3>{s.title}</h3><small>{formatPortalDate(s.starts_at)}</small><p>{s.checked_in_at?'In: '+formatPortalDate(s.checked_in_at):'Not checked in'}{s.checked_out_at?' · Out: '+formatPortalDate(s.checked_out_at):''}</p></div></article>)}{!data.length&&<p>No shifts assigned.</p>}</div></>}
 </main>;
}
