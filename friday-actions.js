(function(root){'use strict';
const ALLOWED={
 create:['tasks','events','assessments','goals','workouts','habits','journal','resources','wellness','timetable','studyDecks','alarms','focus'],
 update:['tasks','events','assessments','goals','workouts','journal','resources','wellness'],
 complete:['tasks','assessments','goals','habits','yearRing'],
 delete:['tasks','events','assessments','goals','workouts','habits','journal','resources','timetable','studyDecks','alarms']
};
const cleanText=(v,max=240)=>typeof v==='string'?v.trim().slice(0,max):'';
const validDate=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const [y,m,d]=value.split('-').map(Number);const date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d;};
const validTime=v=>typeof v==='string'&&/^\d{2}:\d{2}$/.test(v);
const safeUrl=v=>{if(typeof v!=='string'||!v.trim())return '';try{const u=new URL(v.trim());return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}};
const TASK_CATEGORIES=['Personal','Uni','Work','Wellness','Errands'];
const TASK_PRIORITIES=['Normal','High','Low'];
const TASK_REPEATS=['none','daily','weekly'];
const ASSESSMENT_TYPES=['Exam','Quiz','Assignment','Project','Deadline'];
const GOAL_AREAS=['Personal','Uni','Career','Wellness','Creative','Other'];
const GOAL_STATUSES=['In progress','Not started','Paused','On hold','Done'];
const WORKOUT_TYPES=['Strength','Pilates','Cardio','Stretching','Walk','Other'];
const JOURNAL_MOODS=['Calm','Soft','Happy','Focused','Reflective','Energised'];
const RESOURCE_CATS=['Uni','Reading','Learning','Career','Inspiration','Tools','Personal','Drive','Other'];
const RESOURCE_STATUSES=['To read','Saved','Reading','Done'];
const ALARM_CATS=['workout','prayer','focus','custom'];
const ALARM_REPEATS=['daily','weekdays','once'];
const SLEEP_OPT=['<6h','6-7h','7-8h','8h+'];
const CYCLE_OPT=['Rested','Follicular','Ovulation','Luteal','Menstrual'];
const TT_DAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const TT_COLORS=['pink','lav','sage','cream'];

function normalizeDay(raw){
 const s=cleanText(raw,12).toLowerCase();
 const hit=TT_DAYS.find(d=>d.toLowerCase()===s||d.toLowerCase()===s.slice(0,3));
 return hit||'Mon';
}
function normalizeTags(raw){
 if(Array.isArray(raw))return raw.map(x=>cleanText(String(x||''),24)).filter(Boolean).slice(0,8);
 if(typeof raw==='string')return raw.split(',').map(x=>x.trim().slice(0,24)).filter(Boolean).slice(0,8);
 return [];
}

function validatePlannerAction(action){
 if(!action||typeof action!=='object'||Array.isArray(action))throw Error('Invalid FRIDAY action.');
 const op=action.op, collection=action.collection;
 if(!ALLOWED[op]?.includes(collection))throw Error('FRIDAY requested an unsupported planner action.');
 const out={op,collection};

 if(collection==='wellness'){
  const date=cleanText(action.date,10);
  if(date&&!validDate(date))throw Error('The proposed wellness date is invalid.');
  if(date)out.date=date;
  if(action.water!==undefined&&action.water!==''&&Number.isFinite(Number(action.water)))out.water=Math.max(0,Math.min(8,Math.round(Number(action.water))));
  if(SLEEP_OPT.includes(action.sleep))out.sleep=action.sleep;
  if(CYCLE_OPT.includes(action.cycle))out.cycle=action.cycle;
  if(out.water===undefined&&!out.sleep&&!out.cycle)throw Error('Wellness update needs water, sleep, or rhythm.');
  return out;
 }

 if(op==='create'){
  const title=cleanText(action.title||action.name||action.subject,160)||(collection==='focus'?'Focus sprint':''),date=cleanText(action.date,10);
  if(!title)throw Error('A title is required.');
  if(date&&!validDate(date))throw Error('The proposed date is invalid.');
  out.title=title;
  if(!['habits','timetable','studyDecks','focus'].includes(collection)){out.date=date;out.notes=cleanText(action.notes||action.body,3000);}
  if((collection==='tasks'||collection==='events'||collection==='timetable')&&validTime(cleanText(action.time,5)))out.time=cleanText(action.time,5);
  if(collection==='focus'){
   const mins=Number(action.minutes);
   out.minutes=Number.isFinite(mins)&&mins>=1?Math.max(5,Math.min(90,Math.round(mins))):25;
   return out;
  }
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
  if(collection==='journal'){
   if(JOURNAL_MOODS.includes(action.mood))out.mood=action.mood;
   const tags=normalizeTags(action.tags);
   if(tags.length)out.tags=tags;
  }
  if(collection==='resources'){
   out.category=RESOURCE_CATS.includes(action.category)?action.category:'Other';
   out.subject=cleanText(action.subject,100);
   out.folder=cleanText(action.folder,60);
   const tags=normalizeTags(action.tags);
   if(tags.length)out.tags=tags;
   out.status=RESOURCE_STATUSES.includes(action.status)?action.status:'Saved';
   const url=safeUrl(action.url);
   if(url)out.url=url;
  }
  if(collection==='alarms'){
   out.time=validTime(cleanText(action.time,5))?cleanText(action.time,5):'07:00';
   out.category=ALARM_CATS.includes(action.category)?action.category:'custom';
   out.repeat=ALARM_REPEATS.includes(cleanText(action.repeat,12).toLowerCase())?cleanText(action.repeat,12).toLowerCase():'daily';
  }
  if(collection==='timetable'){
   out.subject=cleanText(action.subject||action.title,60)||title;
   out.day=normalizeDay(action.day);
   out.time=validTime(cleanText(action.time,5))?cleanText(action.time,5):'09:00';
   out.notes=cleanText(action.notes||action.room,50);
   out.color=TT_COLORS.includes(action.color)?action.color:'pink';
  }
  if(collection==='studyDecks'){
   out.subject=cleanText(action.subject,80)||'General';
   const cards=Array.isArray(action.cards)
    ? action.cards.slice(0,25).map(c=>({q:cleanText(c?.q||c?.question||c?.front,320),a:cleanText(c?.a||c?.answer||c?.back,480)})).filter(c=>c.q&&c.a)
    : [];
   if(!cards.length)throw Error('Study deck needs at least one flashcard.');
   out.cards=cards;
  }
 } else {
  if(collection==='yearRing'){
   const title=cleanText(action.title||action.name||action.area,160);
   const rawId=cleanText(action.id||action.areaId||title,120);
   if(!rawId&&!title)throw Error('Pearl Ring action needs an area id or name.');
   out.id=/^[A-Za-z0-9_-]{1,120}$/.test(rawId)?rawId:(cleanText(rawId.toLowerCase().replace(/[^a-z0-9_-]+/g,'-'),120)||'area');
   if(title)out.title=title;
   if(cleanText(action.areaId,60))out.areaId=cleanText(action.areaId,60);
   const d=cleanText(action.date,10);
   if(d&&!validDate(d))throw Error('The proposed Pearl Ring date is invalid.');
   if(d)out.date=d;
   return out;
  }
  const id=cleanText(action.id,120);if(!/^[A-Za-z0-9_-]{1,120}$/.test(id))throw Error('Invalid planner item ID.');out.id=id;
  if(op==='update'){
   out.title=cleanText(action.title||action.name,160);
   out.date=cleanText(action.date,10);
   out.notes=cleanText(action.notes||action.body,3000);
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
   if(collection==='journal'){
    if(JOURNAL_MOODS.includes(action.mood))out.mood=action.mood;
    const tags=normalizeTags(action.tags);
    if(tags.length)out.tags=tags;
   }
   if(collection==='resources'){
    if(RESOURCE_CATS.includes(action.category))out.category=action.category;
    if(action.subject!==undefined)out.subject=cleanText(action.subject,100);
    if(RESOURCE_STATUSES.includes(action.status))out.status=action.status;
    const url=safeUrl(action.url);
    if(url)out.url=url;
   }
   const hasChange=Boolean(out.title||out.date||out.time||out.notes||out.category||out.priority||out.repeat||out.subject||out.type||out.weight!==undefined||out.area||out.status||out.progress!==undefined||out.minutes!==undefined||out.mood||out.tags||out.url);
   if(!hasChange)throw Error('No valid changes were proposed.');
   if(out.date&&!validDate(out.date))throw Error('The proposed date is invalid.');
  }
 }
 return out;
}

function applyPlannerActions(data,actions){
 const next=JSON.parse(JSON.stringify(data));const changes=[];
 const todayIso=new Date().toISOString().slice(0,10);
 for(const raw of actions){
  const a=validatePlannerAction(raw);
  if(['habits','wellness','timetable','studyDecks','alarms','yearRing'].includes(a.collection))continue;
  const list=next[a.collection];
  if(!Array.isArray(list))throw Error(`Collection ${a.collection} is unavailable.`);
  if(a.op==='create'){
   const id=`friday_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`;
   if(a.collection==='workouts'){
    const item={id,name:a.title,date:a.date||'',type:a.type||'Other',minutes:String(a.minutes||30),notes:a.notes||'',updatedAt:Date.now()};
    list.push(item);changes.push({op:'created',collection:'workouts',id:item.id,title:item.name});continue;
   }
   if(a.collection==='journal'){
    const item={id,title:a.title,date:a.date||todayIso,body:a.notes||'',mood:a.mood||'',tags:a.tags||[],created:new Date().toISOString(),updatedAt:Date.now()};
    list.push(item);changes.push({op:'created',collection:'journal',id:item.id,title:item.title});continue;
   }
   if(a.collection==='resources'){
    const item={id,title:a.title,category:a.category||'Other',subject:a.subject||'',folder:a.folder||'',tags:a.tags||[],url:a.url||'',status:a.status||'Saved',pinned:'No',notes:a.notes||'',updatedAt:Date.now()};
    list.push(item);changes.push({op:'created',collection:'resources',id:item.id,title:item.title});continue;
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
   } else if(a.collection==='journal'){
    if(a.title)item.title=a.title;
    if(a.date)item.date=a.date;
    if(a.notes)item.body=a.notes;
    if(a.mood)item.mood=a.mood;
    if(a.tags)item.tags=a.tags;
    item.updatedAt=Date.now();changes.push({op:'updated',collection:'journal',id:a.id,title:item.title});
   } else {
    for(const k of ['title','date','time','notes','category','priority','repeat','subject','type','weight','area','status','url'])if(a[k])item[k]=a[k];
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

function applyExtraActions(extrasState,actions,todayStr){
 const state={
  wellness:JSON.parse(JSON.stringify(extrasState?.wellness&&typeof extrasState.wellness==='object'?extrasState.wellness:{})),
  timetable:JSON.parse(JSON.stringify(Array.isArray(extrasState?.timetable)?extrasState.timetable:[])),
  studyDecks:JSON.parse(JSON.stringify(Array.isArray(extrasState?.studyDecks)?extrasState.studyDecks:[])),
  alarms:JSON.parse(JSON.stringify(Array.isArray(extrasState?.alarms)?extrasState.alarms:[]))
 };
 const changes=[];
 for(const raw of actions){
  const a=validatePlannerAction(raw);
  if(a.collection==='wellness'){
   const dKey=a.date||todayStr;
   const prev=state.wellness[dKey]||{};
   state.wellness[dKey]={
    ...prev,
    ...(a.water!==undefined?{water:a.water}:{}),
    ...(a.sleep?{sleep:a.sleep}:{}),
    ...(a.cycle?{cycle:a.cycle}:{}),
    updatedAt:Date.now()
   };
   const parts=[];
   if(a.water!==undefined)parts.push(`${a.water}/8 cups`);
   if(a.sleep)parts.push(a.sleep);
   if(a.cycle)parts.push(a.cycle);
   changes.push({op:'updated',collection:'wellness',id:dKey,title:`Wellness (${parts.join(' · ')})`});
  } else if(a.collection==='timetable'){
   if(a.op==='create'){
    const item={id:`friday_tt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,6)}`,subject:a.subject||a.title,day:a.day||'Mon',time:a.time||'09:00',room:a.notes||'',color:a.color||'pink'};
    state.timetable.push(item);
    changes.push({op:'created',collection:'timetable',id:item.id,title:`${item.subject} (${item.day} ${item.time})`});
   } else if(a.op==='delete'){
    const idx=state.timetable.findIndex(x=>x.id===a.id);
    if(idx>=0){const [rem]=state.timetable.splice(idx,1);changes.push({op:'deleted',collection:'timetable',id:a.id,title:rem.subject||a.id});}
   }
  } else if(a.collection==='studyDecks'){
   if(a.op==='create'){
    const item={
     id:`friday_dk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,6)}`,
     title:a.title,
     subject:a.subject||'General',
     cards:a.cards.map((c,i)=>({id:`c_${i}_${Math.random().toString(36).slice(2,5)}`,front:c.q,back:c.a,q:c.q,a:c.a,known:false})),
     createdAt:Date.now(),
     updatedAt:Date.now()
    };
    state.studyDecks.unshift(item);
    changes.push({op:'created',collection:'studyDecks',id:item.id,title:`${item.title} (${item.cards.length} cards)`});
   } else if(a.op==='delete'){
    const idx=state.studyDecks.findIndex(x=>x.id===a.id);
    if(idx>=0){const [rem]=state.studyDecks.splice(idx,1);changes.push({op:'deleted',collection:'studyDecks',id:a.id,title:rem.title||a.id});}
   }
  } else if(a.collection==='alarms'){
   if(a.op==='create'){
    const item={id:`friday_al_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,6)}`,title:a.title,time:a.time||'07:00',category:a.category||'custom',repeat:a.repeat||'daily',enabled:true,createdAt:Date.now()};
    state.alarms.push(item);
    changes.push({op:'created',collection:'alarms',id:item.id,title:`${item.title} (${item.time})`});
   } else if(a.op==='delete'){
    const idx=state.alarms.findIndex(x=>x.id===a.id);
    if(idx>=0){const [rem]=state.alarms.splice(idx,1);changes.push({op:'deleted',collection:'alarms',id:a.id,title:rem.title||a.id});}
   }
  }
 }
 return {state,changes};
}

function applyYearRingActions(yearRingState,actions,todayStr){
 const state={
  updatedAt:Number(yearRingState?.updatedAt)||0,
  areas:JSON.parse(JSON.stringify(Array.isArray(yearRingState?.areas)?yearRingState.areas:[])),
  ticks:JSON.parse(JSON.stringify(Array.isArray(yearRingState?.ticks)?yearRingState.ticks:[]))
 };
 const changes=[];
 let newestIndex=-1;
 for(const raw of actions){
  const a=validatePlannerAction(raw);
  if(a.collection!=='yearRing'||a.op!=='complete')continue;
  const dKey=a.date||todayStr;
  const needle=cleanText(a.areaId||a.title||a.id,120).toLowerCase();
  const area=state.areas.find(ar=>String(ar.id||'').toLowerCase()===String(a.id||'').toLowerCase())
   || state.areas.find(ar=>String(ar.id||'').toLowerCase()===String(a.areaId||'').toLowerCase())
   || state.areas.find(ar=>{
    const nm=String(ar.name||'').toLowerCase();
    const dg=String(ar.dailyGoal||'').toLowerCase();
    return needle&&((nm&&(nm===needle||nm.includes(needle)||needle.includes(nm)))||(dg&&(dg.includes(needle)||needle.includes(dg))));
   });
  if(!area)throw Error(`Could not find Pearl Ring area matching "${a.title||a.id}".`);
  const already=state.ticks.some(t=>t.date===dKey&&t.areaId===area.id);
  if(!already){
   state.ticks.push({id:`friday_yr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,6)}`,areaId:area.id,date:dKey,at:Date.now()});
   newestIndex=Math.min(364,state.ticks.length-1);
   state.updatedAt=Date.now();
   changes.push({op:'completed',collection:'yearRing',id:area.id,title:`${area.name} pearl (${dKey})`});
  }
 }
 return {state,changes,newestIndex};
}

root.DIARY75FridayActions={validatePlannerAction,applyPlannerActions,applyHabitActions,applyExtraActions,applyYearRingActions};
if(typeof module!=='undefined'&&module.exports)module.exports=root.DIARY75FridayActions;
})(typeof globalThis!=='undefined'?globalThis:window);
