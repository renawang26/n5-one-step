'use strict';
const assert = require('node:assert/strict');
const A = require('../assessment-core.js');
const C = require('../core.js');
const P = require('../profiles.js');

const options = [{en:'A',zh:'A'},{en:'B',zh:'B'},{en:'C',zh:'C'}];
const parts = [
  {id:'choice',type:'choice',marks:1,options,correct:0,topic:'sdd-selection'},
  {id:'zero',type:'input',match:'numeric',marks:1,answers:['0'],topic:'sdd-assignment'},
  {id:'term',type:'input',match:'text',marks:1,answers:['control unit'],topic:'sys-architecture'},
  {id:'expression',type:'input',match:'code',marks:1,answers:['age >= 12','12 <= age'],topic:'sdd-selection'},
  {id:'bits',type:'input',match:'binary',marks:1,answers:['00001101'],topic:'sys-binary'},
  {id:'output',type:'input',match:'output',marks:1,answers:['Ready\n12'],topic:'sdd-assignment'},
  {id:'steps',type:'order',marks:3,options,correct:[0,1,2],topic:'sdd-design'}
];
const test = {id:'checkpoint-1-core',baseId:'checkpoint-1',version:1,route:'core',durationMinutes:1,totalMarks:9,parts};
const T = 1700000000000;
let checks = 0;
function check(label, fn) { fn(); checks++; console.log('PASS ' + label); }
const start = (id='attempt-one',opts={}) => A.createAttempt(test,{id,now:T,...opts});
const clone = value => JSON.parse(JSON.stringify(value));
const wrap = attempt => {const p=C.freshProgress();p.assessments[test.id]={attempts:{[attempt.id]:attempt}};return p;};

check('all valid input alternatives, spacing, case and binary width', () => {
  assert.equal(A.gradePart(parts[2],'  CONTROL   UNIT ').earned,1);
  assert.equal(A.gradePart(parts[3],'age>=12').earned,1);
  assert.equal(A.gradePart(parts[3],'12<=age').earned,1);
  assert.equal(A.gradePart(parts[3],'Age >= 12').earned,0);
  assert.equal(A.gradePart(parts[4],'0000 1101').earned,1);
  assert.equal(A.gradePart(parts[4],'1101').earned,0);
  assert.equal(A.gradePart(parts[4],'00001102').earned,0);
  assert.equal(A.gradePart(parts[4],'0000\n1101').earned,0);
});
check('unselected choice and blank numeric values never become zero', () => {
  for(const value of [undefined,null,'', ' ',false,[],{},'0']) assert.equal(A.gradePart(parts[0],value).earned,0);
  assert.equal(A.gradePart(parts[0],0).earned,1);
  for(const value of [undefined,null,'',' ',false,[],{},'0x00','NaN','Infinity','0abc','0.0000000001']) assert.equal(A.gradePart(parts[1],value).earned,0);
  for(const value of ['0','0.0','-0','0e2',0]) assert.equal(A.gradePart(parts[1],value).earned,1);
});
check('string contents, code tokens, output order and output case stay significant', () => {
  const stringPart={...parts[3],answers:['name == "Ada"']};
  assert.equal(A.gradePart(stringPart,'name=="Ada"').earned,1);
  assert.equal(A.gradePart(stringPart,'name=="ada"').earned,0);
  assert.equal(A.gradePart(stringPart,'name=="A da"').earned,0);
  assert.equal(A.gradePart(stringPart,'name=="Ada').earned,0);
  assert.equal(A.gradePart(parts[5],'Ready\r\n12').earned,1);
  assert.equal(A.gradePart(parts[5],'12\nReady').earned,0);
  assert.equal(A.gradePart(parts[5],'ready\n12').earned,0);
});
check('ordering awards positions, including blanks, and rejects duplicate or malformed options', () => {
  assert.equal(A.gradePart(parts[6],[0,1,2]).earned,3);
  assert.equal(A.gradePart(parts[6],[0,2,1]).earned,1);
  assert.equal(A.gradePart(parts[6],[0,null,2]).earned,2);
  assert.equal(A.gradePart(parts[6],[null,null,null]).earned,0);
  for(const response of [[0,0,0],[0,'1',2],[0,1,9],[0,1],null]) assert.equal(A.gradePart(parts[6],response).earned,0);
});
check('assessment totals and topic totals derive from independently marked parts', () => {
  const responses={choice:{value:0},steps:{value:[0,null,2]},zero:{value:' '}};
  const result=A.gradeAssessment(test,responses);
  assert.equal(result.earned,3);assert.equal(result.total,9);
  assert.deepEqual(result.topics['sdd-design'],{earned:2,total:3});
  assert.equal(result.parts.zero.answered,false);
  assert(Object.isFrozen(result.parts.choice));
});
check('content validation rejects incorrect totals and unsupported marking types', () => {
  assert.deepEqual(A.validateAssessment(test),[]);
  assert(A.validateAssessment({...test,totalMarks:80}).length);
  assert(A.validateAssessment({...test,parts:[{...parts[0],type:'explain'}]}).length);
  assert.throws(()=>A.createAttempt({...test,durationMinutes:0}));
  assert.throws(()=>start('__proto__'));
});
check('deadline persists through JSON reload and requested time allowance', () => {
  const attempt=start('allowance',{timeMultiplier:1.25,language:'zh'});
  assert.equal(attempt.deadlineAt,T+75000);
  const restored=clone(attempt);
  assert.equal(A.remainingMs(restored,T+30000),45000);
  assert.equal(restored.deadlineAt,attempt.deadlineAt);
  assert.equal(restored.language,'zh');
  const practical={...test,id:'practical-1-wdd',durationMinutes:360};
  const standard=A.createAttempt(practical,{id:'practical-standard',now:T});
  const extended=A.createAttempt(practical,{id:'practical-extended',now:T,timeMultiplier:1.5});
  assert.equal(standard.deadlineAt,T+360*60000);
  assert.equal(extended.deadlineAt,T+540*60000);
  const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  const school=P.open(storage,C,[]),progress=school.readProgress(school.activeId);
  progress.assessments[practical.id]={attempts:{[standard.id]:standard,[extended.id]:extended}};
  school.saveProgress(school.activeId,progress);
  const imported=P.inspectImport(clone(school.exportStudent()),C,[])[0].progress.assessments[practical.id].attempts;
  assert.equal(imported[standard.id].deadlineAt,standard.deadlineAt);
  assert.equal(imported[extended.id].deadlineAt,extended.deadlineAt);
  assert.equal(imported[extended.id].durationMs,32400000);
});
check('deadline rejects late answers and submits the last saved response', () => {
  let attempt=A.setAnswer(test,start(),'choice',0,T+1000);
  attempt=A.setAnswer(test,attempt,'choice',1,T+60000);
  assert.equal(attempt.status,'submitted');
  assert.equal(attempt.reason,'timeout');
  assert.equal(attempt.submittedAt,T+60000);
  assert.equal(attempt.responses.choice.value,0);
  assert.equal(attempt.result.earned,1);
  assert.equal(A.remainingMs(attempt,T+70000),0);
});
check('expired refresh submits at the original deadline, not the reopened time', () => {
  const draft=clone(A.setAnswer(test,start(),'zero','0',T+10000));
  const submitted=A.submitAttempt(test,draft,T+180000,'timeout');
  assert.equal(submitted.submittedAt,T+60000);
  assert.equal(submitted.result.earned,1);
  assert.equal(submitted.reason,'timeout');
});
check('untimed practice survives long gaps and is clearly recorded', () => {
  let attempt=start('untimed',{mode:'untimed'});
  assert.equal(attempt.deadlineAt,null);assert.equal(A.remainingMs(attempt,T+999999),null);
  attempt=A.setAnswer(test,attempt,'choice',0,T+999999);
  const submitted=A.submitAttempt(test,attempt,T+1000000);
  assert.equal(submitted.mode,'untimed');assert.equal(submitted.reason,'manual');
});
check('submitted attempts are immutable and retakes have separate identities', () => {
  const submitted=A.submitAttempt(test,A.setAnswer(test,start(),'choice',0,T+1000),T+2000);
  assert(Object.isFrozen(submitted));assert(Object.isFrozen(submitted.responses.choice));
  assert.throws(()=>{submitted.responses.choice.value=2;},TypeError);
  assert.deepEqual(A.setAnswer(test,submitted,'choice',2,T+3000),submitted);
  assert.deepEqual(A.submitAttempt(test,submitted,T+90000,'timeout'),submitted);
  assert.notEqual(A.createAttempt(test,{now:T}).id,A.createAttempt(test,{now:T}).id);
});
check('engine rejects unknown parts, version mismatches and backwards times', () => {
  assert.throws(()=>A.setAnswer(test,start(),'missing','x',T+1));
  assert.throws(()=>A.setAnswer({...test,version:2},start(),'choice',0,T+1));
  assert.throws(()=>A.submitAttempt(test,start(),T-1));
  assert.throws(()=>A.setAnswer(test,start(),'choice',0,T-1));
});
check('legacy progress validation remains compatible and preserves assessment records', () => {
  const legacy=C.freshProgress();delete legacy.assessments;
  assert.deepEqual(C.validateProgress(legacy,[]).assessments,{});
  const attempt=A.submitAttempt(test,A.setAnswer(test,start(),'zero','0',T+1000),T+2000);
  const saved=C.validateProgress(wrap(attempt),[]).assessments[test.id].attempts[attempt.id];
  assert.equal(saved.result.earned,1);assert.equal(saved.responses.zero.value,'0');
  assert.equal(saved.deadlineAt,attempt.deadlineAt);
});
check('malformed imported answers and result bounds are sanitised', () => {
  const attempt=clone(A.submitAttempt(test,start(),T+2000));
  attempt.responses.bad={value:{nested:'bad'},updatedAt:T+1000};
  attempt.responses.late={value:'0',updatedAt:T+60000};
  attempt.responses.before={value:'0',updatedAt:T-1};
  attempt.responses.big={value:'x'.repeat(5000),updatedAt:T+1000};
  attempt.result.parts.choice.earned=500;
  const saved=C.validateProgress(wrap(attempt),[]).assessments[test.id].attempts[attempt.id];
  assert.equal(saved.responses.bad,undefined);assert.equal(saved.responses.late,undefined);assert.equal(saved.responses.before,undefined);
  assert.equal(saved.responses.big.value.length,4000);
  assert(saved.result.earned<=saved.result.total);
  const polluted=JSON.parse('{"__proto__":{"attempts":{}}}');
  const p=C.freshProgress();p.assessments=polluted;
  assert.deepEqual(C.validateProgress(p,[]).assessments,{});
});
check('cross-tab merging preserves disjoint answers and newer edits', () => {
  const initial=start();
  const left=A.setAnswer(test,initial,'choice',0,T+1000);
  let right=A.setAnswer(test,initial,'zero','0',T+2000);
  right=A.setAnswer(test,right,'choice',1,T+3000);
  const merged=C.mergeProgress(wrap(left),wrap(right),[]).assessments[test.id].attempts[initial.id];
  assert.equal(merged.responses.choice.value,1);assert.equal(merged.responses.zero.value,'0');
  assert.equal(left.responses.choice.value,0);
  assert.deepEqual(merged,C.mergeProgress(wrap(right),wrap(left),[]).assessments[test.id].attempts[initial.id]);
});
check('a submitted record wins over a stale or newer unsent draft in either merge direction', () => {
  const initial=start();
  const submitted=A.submitAttempt(test,A.setAnswer(test,initial,'choice',0,T+1000),T+2000);
  const stale=A.setAnswer(test,initial,'choice',1,T+3000);
  for(const [left,right] of [[submitted,stale],[stale,submitted]]) {
    const merged=C.mergeProgress(wrap(left),wrap(right),[]).assessments[test.id].attempts[initial.id];
    assert.equal(merged.status,'submitted');assert.equal(merged.result.earned,1);assert.equal(merged.responses.choice.value,0);
  }
});
check('conflicting imported timing metadata cannot extend a running deadline', () => {
  const original=start(),edited=clone(original);edited.durationMs=120000;edited.deadlineAt=T+120000;edited.updatedAt=T+1000;
  for(const [left,right] of [[original,edited],[edited,original]]) assert.equal(C.mergeProgress(wrap(left),wrap(right),[]).assessments[test.id].attempts[original.id].deadlineAt,T+60000);
});
check('later reset removes assessments and stale imports cannot resurrect them', () => {
  const old=wrap(start());const reset=C.freshProgress();reset.resetAt=T+1000;
  assert.deepEqual(C.mergeProgress(reset,old,[]).assessments,{});
  assert.deepEqual(C.mergeProgress(old,reset,[]).assessments,{});
  const falseReset=clone(old);falseReset.resetAt=T+1000;
  assert.deepEqual(C.validateProgress(falseReset,[]).assessments[test.id].attempts,{});
});
check('retention keeps first and latest attempts and flags truncated history', () => {
  const p=C.freshProgress();p.assessments[test.id]={attempts:{}};
  for(let i=0;i<35;i++){const a=A.createAttempt(test,{id:'attempt-'+String(i).padStart(2,'0'),now:T+i*100000});p.assessments[test.id].attempts[a.id]=a;}
  const saved=C.validateProgress(p,[]).assessments[test.id];
  assert.equal(Object.keys(saved.attempts).length,30);assert(saved.attempts['attempt-00']);assert(saved.attempts['attempt-34']);assert(saved.historyTruncated);
});
check('profile save/export/import retain assessment results and respect later resets', () => {
  const values=new Map();const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  const school=P.open(storage,C,[]);
  const initial=school.readProgress(school.activeId);
  const attempt=A.submitAttempt(test,A.setAnswer(test,start(),'choice',0,T+1000),T+2000);
  initial.assessments=wrap(attempt).assessments;
  school.saveProgress(school.activeId,initial);
  const exported=school.exportStudent();
  assert.equal(exported.assessments[test.id].attempts[attempt.id].result.earned,1);
  const values2=new Map();const storage2={getItem:k=>values2.get(k)??null,setItem:(k,v)=>values2.set(k,v)};
  const other=P.open(storage2,C,[]);other.importStudents(P.inspectImport(clone(exported),C,[]));
  assert.equal(other.readProgress(exported.student.id).assessments[test.id].attempts[attempt.id].result.earned,1);
  const reset=C.freshProgress();reset.resetAt=T+10000;other.saveProgress(exported.student.id,reset);
  other.importStudents(P.inspectImport(clone(exported),C,[]));
  assert.deepEqual(other.readProgress(exported.student.id).assessments,{});
});
console.log('\n' + checks + ' assessment engine and persistence checks passed.');
