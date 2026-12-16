import test from 'node:test';import assert from 'node:assert/strict';
import {readWorkCheckin,workCheckinHref,workPayload,scannerPass} from '../src/features/portal/connectedAttendance.js';
test('attendance links use local fragment tokens, reject duplicate and external links',()=>{
 const session='10000000-0000-4000-8000-000000000001',token='a'.repeat(32),href=workCheckinHref(session,token);
 assert.deepEqual(readWorkCheckin(href),{session,token});
 assert.equal(readWorkCheckin('https://evil.test'+href),null);
 assert.equal(readWorkCheckin(href+'&code='+token),null);
 assert.equal(readWorkCheckin(href.replace('/portal','/admin')),null);
 assert.deepEqual(workPayload(session,token,'in'),{p_session:session,p_token:token,p_action:'in'});
 assert.throws(()=>workPayload(session,token,'out',{latitude:0,longitude:0,accuracy:101}));
 assert.equal(scannerPass('/portal?tab=fajr-scanner#pass='+token),token);
 assert.equal(scannerPass('/admin?section=fajr_club&attendancePass='+token),token);
 assert.equal(scannerPass('https://evil.test/portal?tab=fajr-scanner#pass='+token),'');
});
