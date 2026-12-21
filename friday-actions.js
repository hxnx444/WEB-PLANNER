(function(root){'use strict';
const ALLOWED={
 create:['tasks','events','assessments','goals','workouts','habits'],
 update:['tasks','events','assessments','goals','workouts'],
 complete:['tasks','assessments','goals','habits'],
 delete:['tasks','events','assessments','goals','workouts','habits']
};
const cleanText=(v,max=240)=>typeof v==='string'?v.trim().slice(0,max):'';
const validDate=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const [y,m,d]=value.split('-').map(Number);const date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d;};
const validTime=v=>typeof v==='string'&&/^\d{2}:\d{2}$/.test(v);
const TASK_CATEGORIES=['Personal','Uni','Work','Wellness','Errands'];
const TASK_PRIORITIES=['Normal','High','Low'];
const TASK_REPEATS=['none','daily','weekly'];
const ASSESSMENT_TYPES=['Exam','Quiz','Assignment','Project','Deadline'];
const GOAL_AREAS=['Personal','Uni','Career','Wellness','Creative','Other'];
const GOAL_STATUSES=['In progress','Not started','On hold','Done'];
const WORKOUT_TYPES=['Strength','Pilates','Cardio','Stretching','Walk','Other'];

function validatePlannerAction(action){
 if(!action||typeof action!=='object'||Array.isArray(action))throw Error('Invalid FRIDAY action.');
 const op=action.op, collection=action.collection;
 if(!ALLOWED[op]?.includes(collection))throw Error('FRIDAY requested an unsupported planner action.');
 const out={op,collection};
 if(op==='create'){
  const title=cleanText(action.title||action.name,160),date=cleanText(action.date,10);
  if(!title)throw Error('A title is required.');
  if(date&&!validDate(date))throw Error('The proposed date is invalid.');
  out.title=title;
  if(collection!=='habits'){out.date=date;out.notes=cleanText(action.notes,2000);}
  if((collection==='tasks'||collection==='events')&&validTime(cleanText(action.time,5)))out.time=cleanText(action.time,5);
  if(collection==='assessments'){
   out.subject=cleanText(action.subject,100);
   out.type=ASSESSMENT_TYPES.includes(action.type)?action.type:'Deadline';
   if(action.weight!==undefined&&action.weight!==''&&Number.isFinite(Number(action.weight)))out.weight=String(Math.max(0,Math.min(100,Math.round(Number(action.weight)))));
  }
  if(collection==='tasks'){out.category=TASK_CATEGORIES.includes(action.category)?action.category:'Personal';out.priority=TASK_PRIORITIES.includes(action.priority)?action.priority:'Normal';const rep=cleanText(action.repeat,12).toLowerCase();if(TASK_REPEATS.includes(rep))out.repeat=rep;}
  if(collection==='goals'){
   out.area=GOAL_AREAS.includes(action.area)?action.area:'Personal';
   out.status=GOAL_STATUSES.includes(action.status)?action.status:'In progress';
   if(action.progress!==undefined&&Number.isFinite(Number(action.progress)))out.progress=Math.max(0,Math.min(100,Math.round(Number(action.progress))));
  }
  if(collection==='workouts'){
   out.type=WORKOUT_TYPES.includes(action.type)?action.type:'Other';
   if(action.minutes!==undefined&&Number.isFinite(Number(action.minutes)))out.minutes=Math.max(1,Math.min(600,Math.round(Number(action.minutes))));
   else out.minutes=30;
  }
 } else {
  const id=cleanText(action.id,120);if(!/^[A-Za-z0-9_-]{1,120}$/.test(id))throw Error('Invalid planner item ID.');out.id=id;
  if(op==='update'){
   out.title=cleanText(action.title||action.name,160);
   out.date=cleanText(action.date,10);
   out.notes=cleanText(action.notes,2000);
   if((collection==='tasks'||collection==='events')&&validTime(cleanText(action.time,5)))out.time=cleanText(action.time,5);
   if(collection==='tasks'){
    if(TASK_CATEGORIES.includes(action.category))out.category=action.category;
    if(TASK_PRIORITIES.includes(action.priority))out.priority=action.priority;
    const rep=cleanText(action.repeat,12).toLowerCase();
    if(TASK_REPEATS.includes(rep))out.repeat=rep;
   }
   if(collection==='assessments'){
    if(action.subject!==undefined)out.subject=cleanText(action.subject,100);
    if(ASSESSMENT_TYPES.includes(action.type))out.type=action.type;
    if(action.weight!==undefined&&action.weight!==''&&Number.isFinite(Number(action.weight)))out.weight=String(Math.max(0,Math.min(100,Math.round(Number(action.weight)))));
   }
   if(collection==='goals'){
    if(GOAL_AREAS.includes(action.area))out.area=action.area;
    if(GOAL_STATUSES.includes(action.status))out.status=action.status;
    if(action.progress!==undefined&&Number.isFinite(Number(action.progress)))out.progress=Math.max(0,Math.min(100,Math.round(Number(action.progress))));
   }
   if(collection==='workouts'){
    if(WORKOUT_TYPES.includes(action.type))out.type=action.type;
    if(action.minutes!==undefined&&Number.isFinite(Number(action.minutes)))out.minutes=Math.max(1,Math.min(600,Math.round(Number(action.minutes))));
   }
   const hasChange=Boolean(out.title||out.date||out.time||out.notes||out.category||out.priority||out.repeat||out.subject||out.type||out.weight!==undefined||out.area||out.status||out.progress!==undefined||out.minutes!==undefined);
   if(!hasChange)throw Error('No valid changes were proposed.');
   if(out.date&&!validDate(out.date))throw Error('The proposed date is invalid.');
  }
 }
 return out;
}

function applyPlannerActions(data,actions){
 const next=JSON.parse(JSON.stringify(data));const changes=[];
 for(const raw of actions){
  const a=validatePlannerAction(raw);
  if(a.collection==='habits')continue; // Habits live in diary75_habits localStorage; handled by applyHabitActions
  const list=next[a.collection];
  if(!Array.isArray(list))throw Error(`Collection ${a.collection} is unavailable.`);
  if(a.op==='create'){
   const id=`friday_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`;
   if(a.collection==='workouts'){
    const item={id,name:a.title,date:a.date||'',type:a.type||'Other',minutes:String(a.minutes||30),notes:a.notes||'',updatedAt:Date.now()};
    list.push(item);changes.push({op:'created',collection:'workouts',id:item.id,title:item.name});continue;
   }
   const item={id,title:a.title,date:a.date||'',notes:a.notes||'',updatedAt:Date.now()};
   if(a.time)item.time=a.time;
   if(a.collection==='tasks')Object.assign(item,{done:false,category:a.category,priority:a.priority,repeat:a.repeat||'none'});
   if(a.collection==='assessments'){Object.assign(item,{done:false,subject:a.subject,type:a.type});if(a.weight!==undefined)item.weight=a.weight;}
   if(a.collection==='goals')Object.assign(item,{area:a.area||'Personal',status:a.status||'In progress',progress:a.progress!==undefined?a.progress:0,milestones:[]});
   list.push(item);changes.push({op:'created',collection:a.collection,id:item.id,title:item.title});continue;
  }
  const item=list.find(x=>x.id===a.id);
  if(!item)throw Error(`The ${a.collection} item ${a.id} no longer exists. Nothing was changed.`);
  if(a.op==='delete'){list.splice(list.indexOf(item),1);changes.push({op:'deleted',collection:a.collection,id:a.id,title:item.title||item.name||a.id});}
  else if(a.op==='complete'){
   if(a.collection==='goals'){item.progress=100;item.status='Done';}
   else item.done=true;
   item.updatedAt=Date.now();changes.push({op:'completed',collection:a.collection,id:a.id,title:item.title||a.id});
  } else {
   if(a.collection==='workouts'){
    if(a.title)item.name=a.title;
    if(a.date)item.date=a.date;
    if(a.notes)item.notes=a.notes;
    if(a.type)item.type=a.type;
    if(a.minutes!==undefined)item.minutes=String(a.minutes);
    item.updatedAt=Date.now();changes.push({op:'updated',collection:'workouts',id:a.id,title:item.name});
   } else {
    for(const k of ['title','date','time','notes','category','priority','repeat','subject','type','weight','area','status'])if(a[k])item[k]=a[k];
    if(a.progress!==undefined)item.progress=a.progress;
    item.updatedAt=Date.now();changes.push({op:'updated',collection:a.collection,id:a.id,title:item.title});
   }
  }
 }
 return {data:next,changes};
}

function applyHabitActions(habits,actions,todayStr){
 const next=JSON.parse(JSON.stringify(Array.isArray(habits)?habits:[]));
 const changes=[];
 for(const raw of actions){
  const a=validatePlannerAction(raw);
  if(a.collection!=='habits')continue;
  if(a.op==='create'){
   if(!next.some(h=>String(h.title||'').toLowerCase()===a.title.toLowerCase())){
    const item={id:`friday_h_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,6)}`,title:a.title,days:{}};
    next.push(item);changes.push({op:'created',collection:'habits',id:item.id,title:item.title});
   }
  } else {
   const item=next.find(h=>h.id===a.id);
   if(!item)throw Error(`The habit ${a.id} no longer exists. Nothing was changed.`);
   if(a.op==='delete'){next.splice(next.indexOf(item),1);changes.push({op:'deleted',collection:'habits',id:item.id,title:item.title});}
   else if(a.op==='complete'){item.days=item.days||{};item.days[todayStr]=true;changes.push({op:'completed',collection:'habits',id:item.id,title:item.title});}
  }
 }
 return {habits:next,changes};
}

root.DIARY75FridayActions={validatePlannerAction,applyPlannerActions,applyHabitActions};
if(typeof module!=='undefined'&&module.exports)module.exports=root.DIARY75FridayActions;
})(typeof globalThis!=='undefined'?globalThis:window);
