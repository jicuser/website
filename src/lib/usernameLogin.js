/** An alias is not an email lookup; the edge service exchanges valid credentials for a native Auth session. */
export function usernameValue(value) {
  const normalized=typeof value==='string'?value.trim().toLowerCase():'';
  return /^[a-z0-9][a-z0-9_.-]{2,31}$/.test(normalized)&&!/[_.-]{2}/.test(normalized)&&!['admin','administrator','root','superadmin','support','jic','system'].includes(normalized)?normalized:'';
}
export async function requestUsernameSession(client,value,password) {
  const username=usernameValue(value);
  if(!username||typeof password!=='string'||!password||password.length>1024)throw Error('Sign-in failed. Check your details or use password recovery.');
  const {data,error}=await client.functions.invoke('username-sign-in',{body:{username,password}});
  if(error||typeof data?.access_token!=='string'||!data.access_token||typeof data?.refresh_token!=='string'||!data.refresh_token)
    throw Error('Sign-in failed. Check your details or use password recovery.');
  return {access_token:data.access_token,refresh_token:data.refresh_token};
}
