(function(root){'use strict';
const ALLOWED={create:['tasks','events','assessments'],update:['tasks','events','assessments'],complete:['tasks','assessments'],delete:['tasks','events','assessments']};
const cleanText=(v,max=240)=>typeof v==='string'?v.trim().slice(0,max):'';
const validDate=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const [y,m,d]=value.split('-').map(Number);const date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d;};
const TASK_CATEGORIES=['Personal','Uni','Work','Wellness','Errands'];
const TASK_PRIORITIES=['Normal','High','Low'];
const TASK_REPEATS=['none','daily','weekly'];
const ASSESSMENT_TYPES=['Exam','Quiz','Assignment','Project','Deadline'];

function validatePlannerAction(action){
 if(!action||typeof action!=='object'||Array.isArray(action))throw Error('Invalid FRIDAY action.');
 const op=action.op, collection=action.collection;
 if(!ALLOWED[op]?.includes(collection))throw Error('FRIDAY requested an unsupported planner action.');
 const out={op,collection};
 if(op==='create'){
  const title=cleanText(action.title,160),date=cleanText(action.date,10);
  if(!title)throw Error('A title is required.');
  if(date&&!validDate(date))throw Error('The proposed date is invalid.');
  out.title=title;out.date=date;out.notes=cleanText(action.notes,2000);
  if(collection==='assessments'){out.subject=cleanText(action.subject,100);out.type=ASSESSMENT_TYPES.includes(action.type)?action.type:'Deadline';}
  if(collection==='tasks'){out.category=TASK_CATEGORIES.includes(action.category)?action.category:'Personal';out.priority=TASK_PRIORITIES.includes(action.priority)?action.priority:'Normal';const rep=cleanText(action.repeat,12).toLowerCase();if(TASK_REPEATS.includes(rep))out.repeat=rep;}
 } else {
  const id=cleanText(action.id,120);if(!/^[A-Za-z0-9_-]{1,120}$/.test(id))throw Error('Invalid planner item ID.');out.id=id;
  if(op==='update'){
   out.title=cleanText(action.title,160);
   out.date=cleanText(action.date,10);
   out.notes=cleanText(action.notes,2000);
   if(collection==='tasks'){
    if(TASK_CATEGORIES.includes(action.category))out.category=action.category;
    if(TASK_PRIORITIES.includes(action.priority))out.priority=action.priority;
    const rep=cleanText(action.repeat,12).toLowerCase();
    if(TASK_REPEATS.includes(rep))out.repeat=rep;
   }
   if(collection==='assessments'){
    if(action.subject!==undefined)out.subject=cleanText(action.subject,100);
    if(ASSESSMENT_TYPES.includes(action.type))out.type=action.type;
   }
   const hasChange=Boolean(out.title||out.date||out.notes||out.category||out.priority||out.repeat||out.subject||out.type);
   if(!hasChange)throw Error('No valid changes were proposed.');
   if(out.date&&!validDate(out.date))throw Error('The proposed date is invalid.');
  }
 }
 return out;
}

function applyPlannerActions(data,actions){
 const next=JSON.parse(JSON.stringify(data));const changes=[];
 for(const raw of actions){
  const a=validatePlannerAction(raw),list=next[a.collection];
  if(a.op==='create'){
   const item={id:`friday_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`,title:a.title,date:a.date||'',notes:a.notes||'',updatedAt:Date.now()};
   if(a.collection==='tasks')Object.assign(item,{done:false,category:a.category,priority:a.priority,repeat:a.repeat||'none'});
   if(a.collection==='assessments')Object.assign(item,{done:false,subject:a.subject,type:a.type});
   list.push(item);changes.push({op:'created',collection:a.collection,id:item.id,title:item.title});continue;
  }
  const item=list.find(x=>x.id===a.id);
  if(!item)throw Error(`The ${a.collection} item ${a.id} no longer exists. Nothing was changed.`);
  if(a.op==='delete'){list.splice(list.indexOf(item),1);changes.push({op:'deleted',collection:a.collection,id:a.id,title:item.title});}
  else if(a.op==='complete'){item.done=true;item.updatedAt=Date.now();changes.push({op:'completed',collection:a.collection,id:a.id,title:item.title});}
  else {
   for(const k of ['title','date','notes','category','priority','repeat','subject','type'])if(a[k])item[k]=a[k];
   item.updatedAt=Date.now();changes.push({op:'updated',collection:a.collection,id:a.id,title:item.title});
  }
 }
 return {data:next,changes};
}

root.DIARY75FridayActions={validatePlannerAction,applyPlannerActions};
if(typeof module!=='undefined'&&module.exports)module.exports=root.DIARY75FridayActions;
})(typeof globalThis!=='undefined'?globalThis:window);
