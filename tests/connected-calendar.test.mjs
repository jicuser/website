import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarItems} from '../src/features/portal/connectedCalendar.js';
const auth={user:{id:'a'},profile:{is_active:true},accountAccess:{ready:true,features:{}}};
const data={learning_students:[{id:'mine',guardian_id:'a'},{id:'other',guardian_id:'b'}],learning_courses:[{id:'c',title:'Arabic'},{id:'d',title:'Other'}],learning_enrolments:[{student_id:'mine',course_id:'c',active:true},{student_id:'other',course_id:'d',active:true}],learning_sessions:[{id:'s',course_id:'c',starts_at:'2027-06-01T23:30:00Z'},{id:'secret',course_id:'d',starts_at:'2027-06-02T15:00:00Z'}],work_tasks:[{id:'t',title:'My task',assigned_to:'a',due_at:'2027-06-02T15:00:00Z'},{id:'x',title:'Other task',assigned_to:'b',due_at:'2027-06-02T15:00:00Z'}]};
test('calendar shows only published events and linked learning and assigned work; handles UK daylight saving',()=>{
 const events=[{id:'e',title:'Public event',event_date:'2027-06-02',published:true},{id:'draft',title:'Draft',event_date:'2027-06-02',published:false}];
 const now=new Date('2027-06-01T00:00:00Z');
 const result=calendarItems(events,data,auth,now);
 assert.deepEqual(result.map(x=>x.id),['event:e','class:s','task:t']);
 assert.equal(result[1].date,'2027-06-02');assert.equal(result[1].time,'00:30');
 assert.deepEqual(calendarItems(events,data,{...auth,accountAccess:{ready:true,features:{learning:false,work:false}}},now).map(x=>x.id),['event:e']);
 assert.deepEqual(calendarItems(events,data,{user:null},now),[]);
});
