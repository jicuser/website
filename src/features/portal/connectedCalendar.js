import { linkedStudents } from './model.js';
import { canViewAccountFeature } from '../access/accountExperience.js';
const list = value => Array.isArray(value) ? value : [];
function day(value) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  const get = name => parts.find(p=>p.type===name)?.value;
  return [get('year'),get('month'),get('day')].join('-');
}
const clock = value => new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));

/** The calendar scopes even an owner's wider RLS-readable records to their own assignments. */
export function calendarItems(events,data,auth,now=new Date()) {
  if (!auth?.user?.id || !auth.profile?.is_active) return [];
  const today=day(now), account=auth.user.id;
  const students=new Set(linkedStudents(data,account).filter(s=>!s.archived).map(s=>s.id));
  const ownCourses=new Set(list(data?.learning_enrolments).filter(r=>r.active===true&&students.has(r.student_id)).map(r=>r.course_id));
  const staff=new Set(list(data?.learning_staff).filter(r=>r.user_id===account).map(r=>r.course_id));
  const departments=new Set(list(data?.learning_department_heads).filter(r=>r.user_id===account).map(r=>r.department));
  const courses=new Map(list(data?.learning_courses).filter(r=>!r.archived).map(r=>[r.id,r]));
  const teaches=id=>courses.has(id)&&(staff.has(id)||departments.has(courses.get(id).department));
  const rows=[];
  for(const e of list(events)){
    if(e.published!==true||!/^\d{4}-\d{2}-\d{2}$/.test(e.event_date||'')||e.event_date<today)continue;
    rows.push({id:'event:'+e.id,type:'Events',title:e.title,date:e.event_date,time:String(e.start_time||'').slice(0,5),detail:e.location||'',href:'/events'});
  }
  for(const s of list(data?.learning_sessions)){
    const course=courses.get(s.course_id);
    if(!course||(!teaches(course.id)&&!(ownCourses.has(course.id)&&canViewAccountFeature(auth,'learning.classes'))))continue;
    const date=day(s.starts_at);
    if(!date||date<today)continue;
    rows.push({id:'class:'+s.id,type:'Classes',title:s.title||course.title,date,time:clock(s.starts_at),detail:course.title,href:'/portal?tab=learning'});
  }
  for(const m of list(data?.learning_meetings)){
    if(m.status!=='confirmed'||!m.proposed_at||!(teaches(m.course_id)||(students.has(m.student_id)&&canViewAccountFeature(auth,'learning.meetings'))))continue;
    const date=day(m.proposed_at);
    if(!date||date<today)continue;
    rows.push({id:'meeting:'+m.id,type:'Meetings',title:'Teacher meeting',date,time:clock(m.proposed_at),detail:courses.get(m.course_id)?.title||'',href:teaches(m.course_id)?'/portal?tab=learning':'/portal?tab=family'});
  }
  if(canViewAccountFeature(auth,'work.tasks'))for(const t of list(data?.work_tasks)){
    if(t.assigned_to!==account||['done','completed','cancelled','closed','resolved'].includes(t.status)||!t.due_at)continue;
    const date=day(t.due_at);
    if(!date||date<today)continue;
    rows.push({id:'task:'+t.id,type:'Tasks',title:t.title,date,time:clock(t.due_at),detail:'Assigned to you',href:'/portal?tab=tasks'});
  }
  return [...new Map(rows.map(r=>[r.id,r])).values()].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)||String(a.title).localeCompare(String(b.title),'en-GB'));
}
export async function loadCalendar(client,auth,{signal,publicEvents=true,learningEnabled=false,tasksEnabled=false}={}){
  const failures=[];
  const read=async(label,query)=>{
    try{const result=await (signal?query.abortSignal(signal):query);if(result.error||!Array.isArray(result.data))throw Error('Unavailable');return result.data;}
    catch{failures.push(label);return [];}
  };
  const today=day(new Date());
  const events=publicEvents?read('Events',client.from('events').select('id,title,event_date,start_time,location,published').eq('published',true).gte('event_date',today).order('event_date').limit(200)):Promise.resolve([]);
  const learning=learningEnabled?Promise.all([
    ['learning_courses','id,title,department,archived'],
    ['learning_staff','course_id,user_id'],
    ['learning_department_heads','department,user_id'],
    ['learning_students','id,user_id,guardian_id,archived'],
    ['learning_guardians','student_id,user_id'],
    ['learning_enrolments','student_id,course_id,active'],
    ['learning_sessions','id,course_id,title,starts_at'],
    ['learning_meetings','id,student_id,course_id,status,proposed_at'],
  ].map(async([name,fields])=>{
    let q=client.from(name).select(fields).limit(500);
    if(name==='learning_sessions')q=q.gte('starts_at',new Date(new Date().getTime()-86400000).toISOString()).order('starts_at');
    return [name,await read('Learning',q)];
  })):Promise.resolve([]);
  const tasks=tasksEnabled&&canViewAccountFeature(auth,'work.tasks')?read('Tasks',client.from('work_tasks').select('id,title,due_at,status,assigned_to').eq('assigned_to',auth.user.id).limit(200)):Promise.resolve([]);
  const [e,l,t]=await Promise.all([events,learning,tasks]);
  return {items:calendarItems(e,{...Object.fromEntries(l),work_tasks:t},auth),failures:[...new Set(failures)]};
}
