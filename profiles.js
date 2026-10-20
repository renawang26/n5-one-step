(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.N5Profiles=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const META_KEY='n5-one-step-students-v1';
const LEGACY_KEY='n5-one-step-progress-v1';
const PREFIX='n5-one-step-student-';
const MAX_PROFILES=100;
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{7,80}$/.test(id)&&!['constructor','prototype','__proto__'].includes(id);
function newId(){return 'student-'+(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,14));}
function storageKey(id){if(!validId(id))throw new Error('Invalid student identifier.');return PREFIX+id;}
function cleanProfile(raw,lessonIds){
 if(!raw||!validId(raw.id))throw new Error('Invalid student profile.');
 const time=n=>Number.isFinite(n)&&n>=0?Math.min(n,Date.now()+86400000):0;
 return {id:raw.id,name:typeof raw.name==='string'?raw.name.trim().slice(0,64):'',createdAt:time(raw.createdAt),updatedAt:time(raw.updatedAt),goals:Array.isArray(raw.goals)?[...new Set(raw.goals.filter(id=>lessonIds.has(id)))].slice(0,6):[]};
}
function validateMeta(raw,lessons){
 if(!raw||raw.schemaVersion!==1||!Array.isArray(raw.profiles)||raw.profiles.length>MAX_PROFILES)throw new Error('Invalid student directory.');
 const lessonIds=new Set(lessons.map(l=>l.id)),seen=new Set(),profiles=[];
 for(const item of raw.profiles){const p=cleanProfile(item,lessonIds);if(seen.has(p.id))throw new Error('Repeated student identifier.');seen.add(p.id);profiles.push(p);}
 return {schemaVersion:1,profiles,lastActiveId:seen.has(raw.lastActiveId)?raw.lastActiveId:profiles[0]?.id||'',updatedAt:Number.isFinite(raw.updatedAt)?raw.updatedAt:0};
}
function inspectImport(raw,C,lessons){
 const items=raw?.format==='n5-classroom-v1'?raw.students:[raw];
 if(!Array.isArray(items)||!items.length||items.length>MAX_PROFILES)throw new Error('Invalid student collection.');
 const lessonIds=new Set(lessons.map(l=>l.id)),seen=new Set();
 return items.map(item=>{
  const progress=C.validateProgress(item,lessons);
  const profile=item.student?cleanProfile(item.student,lessonIds):null;
  if(profile&&seen.has(profile.id))throw new Error('Repeated student in import.');
  if(profile)seen.add(profile.id);
  return {profile,progress,legacy:!profile};
 });
}
function open(storage,C,lessons){
 const memory=new Map(),dirty=new Set(),lessonIds=new Set(lessons.map(l=>l.id));let issue=false,meta,activeId;
 const read=key=>{if(dirty.has(key))return memory.get(key)??null;try{const v=storage.getItem(key);if(v!==null)memory.set(key,v);return v??memory.get(key)??null;}catch(e){issue=true;return memory.get(key)??null;}};
 const write=(key,value)=>{memory.set(key,value);try{storage.setItem(key,value);dirty.delete(key);return true;}catch(e){issue=true;dirty.add(key);return false;}};
 const readProgress=id=>{const raw=read(storageKey(id));try{return raw?C.validateProgress(JSON.parse(raw),lessons):C.freshProgress();}catch(e){issue=true;return C.freshProgress();}};
 function saveMeta(){
  let other;try{const raw=read(META_KEY);if(raw)other=validateMeta(JSON.parse(raw),lessons);}catch(e){issue=true;}
  if(other){for(const p of other.profiles){const at=meta.profiles.findIndex(x=>x.id===p.id);if(at<0&&meta.profiles.length<MAX_PROFILES)meta.profiles.push(p);else if(at>=0&&p.updatedAt>meta.profiles[at].updatedAt)meta.profiles[at]=p;}}
  meta.lastActiveId=activeId;meta.updatedAt=Date.now();return write(META_KEY,JSON.stringify(meta));
 }
 try{const raw=read(META_KEY);if(raw)meta=validateMeta(JSON.parse(raw),lessons);}catch(e){issue=true;}
 if(!meta?.profiles.length){
  const id=newId(),now=Date.now();let initial=C.freshProgress();
  try{const legacy=read(LEGACY_KEY);if(legacy)initial=C.validateProgress(JSON.parse(legacy),lessons);}catch(e){issue=true;}
  meta={schemaVersion:1,profiles:[{id,name:'',createdAt:now,updatedAt:now,goals:[]}],lastActiveId:id,updatedAt:now};activeId=id;
  write(storageKey(id),JSON.stringify(initial));saveMeta();
 }else activeId=meta.lastActiveId;
 function getProfile(id=activeId){return meta.profiles.find(p=>p.id===id)||null;}
 function refresh(){try{const raw=read(META_KEY);if(raw){const incoming=validateMeta(JSON.parse(raw),lessons);for(const p of incoming.profiles){const i=meta.profiles.findIndex(x=>x.id===p.id);if(i<0)meta.profiles.push(p);else if(p.updatedAt>meta.profiles[i].updatedAt)meta.profiles[i]=p;}}}catch(e){issue=true;}return list();}
 function list(){return meta.profiles.map(p=>({...p,goals:p.goals.slice()}));}
 function create(name='',initial=C.freshProgress(),identity=null){
  refresh();if(meta.profiles.length>=MAX_PROFILES)throw new Error('Student limit reached.');
  const now=Date.now();const p=cleanProfile(identity||{id:newId(),name,createdAt:now,updatedAt:now,goals:[]},lessonIds);
  if(getProfile(p.id))throw new Error('This student already exists.');
  meta.profiles.push(p);write(storageKey(p.id),JSON.stringify(C.validateProgress(initial,lessons)));saveMeta();return p;
 }
 function select(id){refresh();if(!getProfile(id))throw new Error('Student not found.');activeId=id;saveMeta();return readProgress(id);}
 function update(id,changes){const p=getProfile(id);if(!p)throw new Error('Student not found.');const updated=cleanProfile({...p,...changes,id,updatedAt:Date.now()},lessonIds);meta.profiles[meta.profiles.findIndex(p=>p.id===id)]=updated;saveMeta();return updated;}
 function saveProgress(id,progress){
  if(!getProfile(id))throw new Error('Student not found.');
  const local=C.validateProgress(progress,lessons),stored=readProgress(id);
  if(stored.resetAt>local.resetAt)return {progress:stored,reset:true,saved:!issue};
  const next=stored.resetAt<local.resetAt?local:C.mergeProgress(local,stored,lessons);
  next.settings={...local.settings};next.resetAt=local.resetAt;
  const saved=write(storageKey(id),JSON.stringify(next));return {progress:next,reset:false,saved};
 }
 function exportStudent(id=activeId,current=null){const profile=getProfile(id);if(!profile)throw new Error('Student not found.');return {...C.validateProgress(current||readProgress(id),lessons),student:{...profile,goals:profile.goals.slice()},app:'N5 One Step',exportedAt:new Date().toISOString()};}
 function exportAll(){return {format:'n5-classroom-v1',app:'N5 One Step',exportedAt:new Date().toISOString(),students:list().map(p=>exportStudent(p.id))};}
 function importStudents(entries,legacyTarget=null){
  refresh();const incomingIds=new Set(entries.filter(e=>e.profile&&!getProfile(e.profile.id)).map(e=>e.profile.id));
  const legacyNew=entries.filter(e=>!e.profile&&!getProfile(legacyTarget)).length;
  if(meta.profiles.length+incomingIds.size+legacyNew>MAX_PROFILES)throw new Error('Student limit reached.');
  const imported=[];
  for(const entry of entries){
   let target=entry.profile?getProfile(entry.profile.id):legacyTarget?getProfile(legacyTarget):null;
   if(!target){target=create(entry.profile?.name||'',entry.progress,entry.profile);imported.push(target.id);continue;}
   const existing=readProgress(target.id),incoming=entry.progress;
   // Import cannot revive work cleared by a later reset in this student's record.
   const merged=incoming.resetAt<existing.resetAt?existing:incoming.resetAt>existing.resetAt?incoming:C.mergeProgress(existing,incoming,lessons);
   write(storageKey(target.id),JSON.stringify(merged));imported.push(target.id);
   if(entry.profile&&entry.profile.updatedAt>target.updatedAt){target.goals=entry.profile.goals.slice();target.updatedAt=entry.profile.updatedAt;}
  }
  saveMeta();return imported;
 }
 return {META_KEY,LEGACY_KEY,get activeId(){return activeId;},get issue(){return issue;},get hasUnsaved(){return dirty.size>0;},getProfile,list,refresh,create,select,update,readProgress,saveProgress,exportStudent,exportAll,importStudents,storageKey};
}
return {META_KEY,LEGACY_KEY,MAX_PROFILES,newId,validId,storageKey,cleanProfile,validateMeta,inspectImport,open};
});
