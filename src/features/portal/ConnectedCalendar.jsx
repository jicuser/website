import React,{useEffect,useState} from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import { loadCalendar } from './connectedCalendar';
import './connected-services.css';

export default function ConnectedCalendar({auth,learningEnabled,tasksEnabled}){
 const {getContent}=useContent();
 const publicEvents=isPageVisible(getContent,'/events');
 const [state,setState]=useState({items:[],failures:[],loading:true});
 const [filter,setFilter]=useState('All'),[revision,setRevision]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  setState({items:[],failures:[],loading:true});
  loadCalendar(supabase,auth,{signal:controller.signal,publicEvents,learningEnabled,tasksEnabled})
    .then(result=>{if(!controller.signal.aborted)setState({...result,loading:false});})
    .catch(()=>{if(!controller.signal.aborted)setState({items:[],failures:['Calendar'],loading:false});});
  return ()=>controller.abort();
 },[auth,publicEvents,learningEnabled,tasksEnabled,revision]);
 const rows=state.items.filter(item=>filter==='All'||item.type===filter);
 return <main className="connected-service" aria-label="My JIC calendar">
  <header><CalendarDays size={30} aria-hidden="true"/><div><h2>Calendar</h2><p>Your events, classes and activities.</p></div></header>
  <nav className="connected-service-actions"><Link to="/portal">My JIC</Link><button type="button" disabled={state.loading} onClick={()=>setRevision(n=>n+1)}>Refresh</button></nav>
  <nav className="connected-service-actions" aria-label="Calendar filters">{['All',...(publicEvents?['Events']:[]),...(learningEnabled?['Classes','Meetings']:[]),...(tasksEnabled?['Tasks']:[])].map(name=><button type="button" key={name} aria-pressed={filter===name} onClick={()=>setFilter(name)}>{name}</button>)}</nav>
  {state.loading&&<p role="status">Loading calendar…</p>}
  {state.failures.length>0&&<p role="alert">Some records could not be loaded: {state.failures.join(', ')}. Refresh to try again.</p>}
  {!state.loading&&!rows.length&&<p>No upcoming items in this view.</p>}
  <div className="connected-service-list">{rows.map(item=><article key={item.id}><div className="connected-date"><strong>{item.date.slice(8)}</strong><small>{new Date(item.date+'T12:00:00Z').toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'})}</small></div><div><small>{item.type}{item.time?' · '+item.time:''}</small><h3>{item.title}</h3>{item.detail&&<p>{item.detail}</p>}</div><Link to={item.href}>Open</Link></article>)}</div>
 </main>;
}
