const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN=/^[0-9a-f]{32}$/;
export function readWorkCheckin(value,origin='https://jicmasjid.org'){
 try{
  const url=new URL(value,origin),p=new URLSearchParams(url.hash.slice(1));
  if(url.origin!==new URL(origin).origin||url.pathname!=='/portal'||url.searchParams.get('tab')!=='attendance'||url.searchParams.getAll('tab').length!==1)return null;
  if(p.getAll('session').length!==1||p.getAll('code').length!==1)return null;
  const session=p.get('session'),token=p.get('code');
  return UUID.test(session||'')&&TOKEN.test(token||'')?{session,token}:null;
 }catch{return null;}
}
export function workCheckinHref(session,token){
 return UUID.test(session||'')&&TOKEN.test(token||'')?'/portal?tab=attendance#'+new URLSearchParams({session,code:token}):'';
}
export function workPayload(session,token,action,position){
 if(!UUID.test(session||'')||!TOKEN.test(token||'')||!['in','out'].includes(action))throw Error('Scan the current QR.');
 const args={p_session:session,p_token:token,p_action:action};
 if(position){
  const {latitude,longitude,accuracy}=position;
  if(![latitude,longitude,accuracy].every(Number.isFinite)||Math.abs(latitude)>90||Math.abs(longitude)>180||accuracy<0||accuracy>100)throw Error('Location could not be confirmed. Ask the supervisor.');
  Object.assign(args,{p_lat:latitude,p_lon:longitude,p_accuracy:accuracy});
 }
 return args;
}
export function scannerPass(value,origin='https://jicmasjid.org'){
 if(TOKEN.test(value||''))return value;
 try{
  const url=new URL(value,origin);
  if(url.origin!==new URL(origin).origin)return '';
  const params=url.pathname==='/admin'?url.searchParams:url.pathname==='/portal'&&url.searchParams.get('tab')==='fajr-scanner'?new URLSearchParams(url.hash.slice(1)):null;
  if(!params)return '';
  const key=url.pathname==='/admin'?'attendancePass':'pass';
  return params.getAll(key).length===1&&TOKEN.test(params.get(key)||'')?params.get(key):'';
 }catch{return '';}
}
