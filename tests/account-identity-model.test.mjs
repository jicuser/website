import test from 'node:test';
import assert from 'node:assert/strict';
import {usernameValue,requestUsernameSession} from '../src/lib/usernameLogin.js';
import {directoryAccountInGroup,accountInGroup} from '../src/features/access/accountGroups.js';
test('username aliases are normalized and never expose an email lookup',async()=>{
 assert.equal(usernameValue(' Ahmed.Khan '),'ahmed.khan');
 for(const x of ['ab','@person','admin','a..b','name@example.test','<script>'])assert.equal(usernameValue(x),'');
 const calls=[];
 const client={functions:{invoke:async(name,args)=>{calls.push([name,args]);return {data:{access_token:'access',refresh_token:'refresh',email:'not-used@example.test'}};}}};
 assert.deepEqual(await requestUsernameSession(client,'Ahmed.Khan','test password'),{access_token:'access',refresh_token:'refresh'});
 assert.deepEqual(calls,[['username-sign-in',{body:{username:'ahmed.khan',password:'test password'}}]]);
 await assert.rejects(requestUsernameSession({functions:{invoke:async()=>({error:{message:'private provider error'}})}},'ahmed','wrong'),/Sign-in failed/);
});
test('directory affiliations overlap without granting staff or Madrasah authority',()=>{
 const member={member_kind:'member',staff_kinds:[],permissions:[],affiliations:['teacher','student','vip','member']};
 for(const group of ['teachers','students','vip','members'])assert.equal(directoryAccountInGroup(member,group),true);
 assert.equal(directoryAccountInGroup(member,'madrasah'),false);
 assert.equal(accountInGroup(member,'staff'),false);
 assert.equal(accountInGroup(member,'madrasah'),false);
});
