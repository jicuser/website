import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { QrCode } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import FajrQr from '@/features/fajr-club/FajrQr';
import { formatPortalDate } from '../portal/model';
import { classCheckinHref, readClassCheckin } from './classCheckin';
import '../portal/connected-services.css';

export default function ClassCheckin({ access }) {
  const location = useLocation();
  const [rows,setRows]=useState(null);
  const [link,setLink]=useState('');
  const [qr,setQr]=useState(null);
  const [now,setNow]=useState(Date.now());
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const lock=useRef(false);
  const alive=useRef(true);
  const currentQr=useRef('');
  currentQr.current=qr?.session_id||'';
  const incoming=readClassCheckin(location.pathname+location.search+location.hash,window.location.origin);
  const code=incoming||readClassCheckin(link,window.location.origin);
  const studentSession=rows?.find(row=>row.id===code?.session&&row.student===true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{
    const controller=new AbortController();setRows(null);
    supabase.rpc('list_class_qr_sessions').abortSignal(controller.signal).then(({data,error})=>{
      if(controller.signal.aborted)return;
      if(error||!Array.isArray(data))setError('Class sessions could not be loaded. Refresh to try again.');
      else setRows(data);
    }).catch(()=>{if(!controller.signal.aborted)setError('Class sessions could not be loaded.');});
    return()=>controller.abort();
  },[revision]);
  useEffect(()=>{
    if(!qr)return;
    let active=true;
    const session=qr.session_id;
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    const refresh=window.setInterval(async()=>{
      if(lock.current||Date.parse(qr.ends_at)<=Date.now())return;
      try{
        const result=await supabase.rpc('rotate_class_qr',{p_session:session,p_open:false});
        if(!active||currentQr.current!==session)return;
        if(result.error||!classCheckinHref(result.data?.session_id,result.data?.token)){setQr(null);setError('The QR closed or could not refresh. Open it again.');}
        else setQr(result.data);
      }catch{if(active&&currentQr.current===session){setQr(null);setError('The QR could not refresh.');}}
    },75000);
    return()=>{active=false;window.clearInterval(timer);window.clearInterval(refresh);};
  },[qr?.session_id,qr?.ends_at]);
  async function run(name,args,onDone,reload=true){
    if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
    try{
      const result=await supabase.rpc(name,args);
      if(result.error)throw Error(result.error.message||'Class attendance could not be confirmed.');
      if(alive.current){onDone?.(result.data);if(reload)setRevision(n=>n+1);}
    }catch(failure){if(alive.current)setError(failure.message);}
    finally{lock.current=false;if(alive.current)setBusy(false);}
  }
  const open=row=>run('rotate_class_qr',{p_session:row.id,p_open:true},value=>{
    if(!classCheckinHref(value?.session_id,value?.token))throw Error('The classroom QR could not be confirmed.');
    setQr(value);setNow(Date.now());setNotice('Class check-in open.');
  });
  const close=id=>run('close_class_qr',{p_session:id},()=>{if(currentQr.current===id)setQr(null);setNotice('Class check-in closed.');});
  const record=()=>{if(!code||!studentSession||!access.student_qr)return;run('record_class_qr',{p_session:code.session,p_token:code.token},result=>{
    if(!result?.status)throw Error('Attendance was not confirmed.');
    if(result.status==='present')setNotice(result.recorded?'Attendance recorded.':'Your attendance is already recorded.');
    else setNotice('Your existing register mark is '+result.status+'. Ask the teacher if it needs to be changed.');
    setLink('');
  });};
  return <main className="connected-service" aria-label="Class attendance">
    <header><QrCode size={32} aria-hidden="true"/><div><h2>Class attendance</h2><p>Class registers are separate from work attendance and Fajr badges.</p></div></header>
    <div className="connected-service-actions"><Link to="/portal">My JIC</Link><Link to="/portal?tab=learning">Learning</Link><button type="button" disabled={busy} onClick={()=>setRevision(n=>n+1)}>Refresh</button></div>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}{!rows&&!error&&<p role="status">Loading classes…</p>}
    {access.teacher_qr&&rows&&<section><h3>Open a classroom QR</h3>
      {qr&&<div className="connected-qr">
        {Date.parse(qr.expires_at)>now?<><FajrQr value={window.location.origin+classCheckinHref(qr.session_id,qr.token)} label="Current classroom attendance QR"/><p>Refreshes automatically · {Math.ceil((Date.parse(qr.expires_at)-now)/1000)}s left</p><small>Students scan and sign in to their own account.</small></>:<p>QR expired. Reopen the lesson.</p>}
        <button type="button" disabled={busy} onClick={()=>close(qr.session_id)}>Close QR</button>
      </div>}
      <div className="connected-service-list">{rows.filter(row=>row.teacher).map(row=><article key={row.id}><div><h3>{row.title||row.course}</h3><small>{row.course} · {formatPortalDate(row.starts_at)}</small></div><div className="connected-service-actions">
        <button type="button" disabled={busy||Boolean(qr&&qr.session_id!==row.id)} onClick={()=>open(row)}>Show QR</button>{row.qr_open&&<button type="button" disabled={busy} onClick={()=>close(row.id)}>Close</button>}
      </div></article>)}</div>{!rows.some(row=>row.teacher)&&<p>No assigned classroom sessions in this period.</p>}
    </section>}
    {access.student_qr&&<section><h3>Check in to class</h3><label>Classroom QR link<input aria-label="Classroom QR link" value={link} disabled={busy} onChange={e=>setLink(e.target.value)} placeholder="Scan using your phone camera or paste the link"/></label>
      {code&&rows&&!studentSession&&<p role="status">This class is not linked to your own active enrolment.</p>}
      {studentSession&&<><p>{studentSession.title||studentSession.course} · {formatPortalDate(studentSession.starts_at)}</p><button type="button" disabled={busy} onClick={record}>Confirm attendance</button></>}
      {rows&&<><h3>My lessons</h3><div className="connected-service-list">{rows.filter(row=>row.student).map(row=><article key={row.id}><div><h3>{row.title||row.course}</h3><small>{formatPortalDate(row.starts_at)}</small><p>{row.my_status||'Not marked'}</p></div></article>)}</div></>}
    </section>}
  </main>;
}
