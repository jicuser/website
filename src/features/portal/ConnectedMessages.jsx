import React,{useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {MessageSquare} from 'lucide-react';
import {supabase} from '@/lib/supabaseClient';
import {canViewAccountFeature} from '@/features/access/accountExperience';
import {formatPortalDate} from './model';
import './connected-services.css';

export default function ConnectedMessages({auth}){
 const contacts=Array.isArray(auth.accountAccess?.links)?auth.accountAccess.links:[];
 const [selected,setSelected]=useState(''),[record,setRecord]=useState(null),[body,setBody]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[revision,setRevision]=useState(0);
 const contact=contacts.find(item=>item.id===selected);
 const id=contact?.id||'',attempt=useRef(null),lock=useRef(false),current=useRef(id);
 const rows=record?.id===id?record.rows:[];
 current.current=id;
 useEffect(()=>{
  setRecord(null);setError('');setLoading(Boolean(id));if(!id)return;
  const controller=new AbortController();
  supabase.rpc('read_connected_messages',{p_link:id}).abortSignal(controller.signal).then(({data,error})=>{
   if(controller.signal.aborted)return;
   if(error||!Array.isArray(data))setError('Messages could not be loaded. Refresh to try again.');else setRecord({id,rows:data});
  }).catch(()=>{if(!controller.signal.aborted)setError('Messages could not be loaded.');}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[id,revision]);
 async function send(event){
  event.preventDefault();if(lock.current||!id||!body.trim())return;
  const text=body.trim();if(!attempt.current||attempt.current.id!==id||attempt.current.text!==text)attempt.current={id,text,key:crypto.randomUUID()};
  lock.current=true;setBusy(true);setError('');
  try{
   const {error}=await supabase.rpc('send_connected_message',{p_link:id,p_body:text,p_client_key:attempt.current.key});
   if(error)throw Error('Message was not confirmed. Retry the same message safely.');
   if(current.current===id){setBody('');attempt.current=null;setRevision(n=>n+1);}
  }catch(failure){if(current.current===id)setError(failure.message);}
  finally{lock.current=false;setBusy(false);}
 }
 return <main className="connected-service" aria-label="My JIC messages">
 <header><MessageSquare size={30}/><div><h2>Messages</h2><p>Approved family connections and JIC replies.</p></div></header>
 <div className="connected-service-actions"><Link to="/portal">My JIC</Link>{canViewAccountFeature(auth,'forms.submissions')&&<Link to="/portal?tab=forms&mine=true">Office replies</Link>}<button type="button" disabled={busy||loading} onClick={()=>setRevision(n=>n+1)}>Refresh</button></div>
 <label>Conversation<select aria-label="Conversation" disabled={busy} value={id} onChange={event=>{setSelected(event.target.value);setBody('');attempt.current=null;}}><option value="">Choose a connection</option>{contacts.map(item=><option key={item.id} value={item.id}>{item.display_name||'Linked account'}</option>)}</select></label>
 {!contacts.length&&<p>No approved connections yet. <Link to="/account/request">Request a family connection</Link>.</p>}
 {error&&<p role="alert">{error}</p>}{loading&&<p role="status">Loading messages…</p>}
 {contact&&<><h3>{contact.display_name}</h3><div className="connected-service-list" aria-live="polite">{rows.map(row=><div className={'connected-message'+(row.mine?' own':'')} key={row.id}><small>{row.mine?'You':contact.display_name} · {formatPortalDate(row.created_at)}</small><p>{row.body}</p></div>)}{!loading&&!rows.length&&<p>No messages yet.</p>}</div><form onSubmit={send}><label>Message<textarea aria-label="Message" required maxLength={2000} rows={3} disabled={busy} value={body} onChange={event=>setBody(event.target.value)}/></label><button disabled={busy||loading||!body.trim()}>{busy?'Sending…':'Send message'}</button></form><small>Only approved connections can message one another. Contact JIC to remove a connection or report a concern.</small></>}
 </main>;
}
