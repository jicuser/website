import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
const NONE=Object.freeze({ready:false,messages:false,attendance:false,attendance_admin:false,fajr_scanner:false});
export default function useConnectedAccess(auth){
 const id=auth?.profile?.is_active?auth.user?.id||'':'';
 const [state,setState]=useState({id:'',data:NONE});
 useEffect(()=>{
  if(!id)return;
  let active=true;
  let controller;
  const refresh=()=>{
   controller?.abort();controller=new AbortController();const signal=controller.signal;
   supabase.rpc('get_connected_workspace_access').abortSignal(signal).then(({data,error})=>{
    if(!active||signal.aborted)return;
    setState({id,data:error||data?.ready!==true?NONE:Object.fromEntries(Object.keys(NONE).map(key=>[key,data[key]===true]))});
   }).catch(()=>{if(active&&!signal.aborted)setState({id,data:NONE});});
  };
  refresh();window.addEventListener('focus',refresh);
  return()=>{active=false;controller?.abort();window.removeEventListener('focus',refresh);};
 },[id,auth?.accountAccess?.version,auth?.profile]);
 return state.id===id?state.data:NONE;
}
