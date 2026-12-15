import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { usernameValue } from '@/lib/usernameLogin';
import { ACCOUNT_AFFILIATIONS } from './accountGroups';
import '../portal/connected-services.css';

export default function AccountIdentityEditor({ accountId, managed = false, disabled = false, onChanged, onStateChange }) {
  const [record,setRecord]=useState(null),[username,setUsername]=useState(''),[bio,setBio]=useState(''),[affiliations,setAffiliations]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0);
  const lock=useRef(false),identity=useRef(accountId);
  identity.current=accountId;
  const ready=record?.account_id===accountId;
  const dirty=ready && (username!==(record.username||'')||bio!==(record.bio||'')||JSON.stringify(affiliations)!==JSON.stringify(record.affiliations));
  function accept(data) {
    if(data?.account_id!==accountId||!Number.isInteger(data.version)||!Array.isArray(data.affiliations))throw Error('Profile could not be confirmed.');
    setRecord(data);setUsername(data.username||'');setBio(data.bio||'');setAffiliations(data.affiliations);
  }
  useEffect(()=>{
    const controller=new AbortController();setRecord(null);setError('');setNotice('');
    supabase.rpc('get_account_identity',{p_account:accountId}).abortSignal(controller.signal).then(({data,error})=>{
      if(controller.signal.aborted)return;
      if(error){setError('Profile settings are unavailable. Refresh to try again.');return;}
      accept(data);
    }).catch(()=>{if(!controller.signal.aborted)setError('Profile settings are unavailable.');});
    return()=>controller.abort();
  },[accountId,revision]);
  useEffect(()=>{onStateChange?.({dirty,busy});},[dirty,busy,onStateChange]);
  useEffect(()=>()=>onStateChange?.({dirty:false,busy:false}),[onStateChange]);
  async function save(event){
    event.preventDefault();if(lock.current||disabled||!ready||!dirty)return;
    if(username.trim()&&!usernameValue(username)){setError('Choose a username of 3–32 letters, numbers, dots, underscores or hyphens.');return;}
    lock.current=true;setBusy(true);setError('');setNotice('');
    try{
      const args=managed?{p_account:accountId,p_username:username,p_affiliations:affiliations,p_version:record.version}:{p_username:username,p_bio:bio,p_version:record.version};
      const {data,error}=await supabase.rpc(managed?'save_managed_account_identity':'save_my_account_identity',args);
      if(error)throw Error(error.message||'Profile could not be saved.');
      if(identity.current!==accountId)return;
      accept(data);setNotice('Profile saved.');onChanged?.(data);
    }catch(failure){if(identity.current===accountId)setError(failure.message);}
    finally{lock.current=false;setBusy(false);}
  }
  const blocked=disabled||busy||!ready;
  return <section className="connected-service" aria-label={managed?'Login name and affiliations':'My profile'}>
    <h2>{managed?'Login name & affiliations':'My profile'}</h2>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!ready?<button type="button" onClick={()=>setRevision(n=>n+1)} disabled={busy||disabled}>Reload profile</button>:<form onSubmit={save}>
      <label>Username<input aria-label="Username" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={32} value={username} disabled={blocked} onChange={e=>setUsername(e.target.value)}/></label>
      <small>Optional. Email sign-in and recovery remain available. Usernames are not public contact details.</small>
      {managed?<fieldset className="connected-people"><legend>JIC associations</legend>{ACCOUNT_AFFILIATIONS.map(([id,label])=><label key={id}><input type="checkbox" disabled={blocked} checked={affiliations.includes(id)} onChange={e=>setAffiliations(current=>e.target.checked?[...current,id]:current.filter(value=>value!==id))}/>{label}</label>)}</fieldset>:<>
        <label>Private bio<textarea aria-label="Private bio" maxLength={500} rows={3} disabled={blocked} value={bio} onChange={e=>setBio(e.target.value)}/></label><small>Only you can read this bio. Avoid putting confidential or sensitive information here.</small>
        <p>{affiliations.map(id=>ACCOUNT_AFFILIATIONS.find(a=>a[0]===id)?.[1]).filter(Boolean).join(' · ')||'No additional associations assigned.'}</p>
      </>}
      {managed&&<small>Associations organise the directory. Actual permissions and verified class assignments are managed separately.</small>}
      <div className="connected-service-actions"><button disabled={blocked||!dirty}>{busy?'Saving…':'Save profile'}</button><button type="button" disabled={blocked||!dirty} onClick={()=>{accept(record);setError('');}}>Cancel changes</button></div>
    </form>}
  </section>;
}
