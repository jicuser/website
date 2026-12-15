import test from 'node:test';
import assert from 'node:assert/strict';
import { classCheckinHref,readClassCheckin } from '../src/features/learning/classCheckin.js';
test('class QR links are local, session-specific, and distinct from work or Fajr check-in',()=>{
 const session='10000000-0000-4000-8000-000000000001',token='b'.repeat(32);
 const href=classCheckinHref(session,token);
 assert.deepEqual(readClassCheckin(href),{session,token});
 assert.equal(readClassCheckin('https://evil.test'+href),null);
 assert.equal(readClassCheckin(href+'&code='+token),null);
 assert.equal(readClassCheckin(href.replace('class-checkin','attendance')),null);
 assert.equal(readClassCheckin(href.replace('/portal','/admin')),null);
 assert.equal(classCheckinHref('bad',token),'');
});
