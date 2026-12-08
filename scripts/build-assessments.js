/* Build the browser data from reviewed, editable original question sources. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../assessment-core.js');
const root = path.resolve(__dirname, '..');
const bi = (en, zh) => ({en, zh});
const catalog = [
  {id:'checkpoint-1',number:1,title:bi('Values and decisions','数值与条件判断'),description:bi('Trace values, compare carefully and choose a branch.','跟踪数值，准确比较，判断执行哪条分支。'),minutes:20,marks:20,afterLesson:4,suggestedDate:'2027-01-16',hasRoutes:false,coverage:[bi('Assignment, input/output and data types','赋值、输入输出与数据类型'),bi('Simple and compound conditions, boundary cases','简单与复合条件、边界情况')],prerequisites:bi('Lessons 1–4, including the data-type support pages.','第1–4课，包括数据类型补充页。')},
  {id:'checkpoint-2',number:2,title:bi('Loops, arrays and algorithms','循环、数组与算法'),description:bi('Use new data to test loops, totals and validation.','用新的数据检查循环、累计求和与输入验证。'),minutes:35,marks:30,afterLesson:8,suggestedDate:'2027-02-13',hasRoutes:false,coverage:[bi('Fixed/conditional loops and array traversal','固定次数／条件循环与数组遍历'),bi('Totals, averages, functions and test data','累计、平均值、预定义函数与测试数据')],prerequisites:bi('Lessons 1–8, including length, round and testing support.','第1–8课，包括length、round及测试数据补充内容。')},
  {id:'checkpoint-3',number:3,title:bi('Data and computer systems','数据与计算机系统'),description:bi('Connect representations to the components that use them.','理解数据表示，以及处理这些数据的计算机部件。'),minutes:25,marks:20,afterLesson:11,suggestedDate:'2027-03-06',hasRoutes:false,coverage:[bi('Binary, ASCII, floating point and graphics','二进制、ASCII、浮点表示与图像'),bi('Architecture, buses and translators','计算机结构、总线与程序翻译工具')],prerequisites:bi('Lessons 9–11, including ASCII and floating-point support.','第9–11课，包括ASCII与浮点表示补充页。')},
  {id:'checkpoint-4',number:4,title:bi('Your chosen design route','所选设计方向'),description:bi('Apply either Web or Database skills to fresh scenarios.','在新情境中应用网页或数据库技能。'),minutes:30,marks:25,afterLesson:14,suggestedDate:'2027-03-27',hasRoutes:true,coverage:[bi('Web: HTML/CSS, paths, events, media and testing','网页：HTML/CSS、路径、事件、媒体与测试'),bi('Database: keys, SQL, validation and data protection','数据库：键、SQL、验证与数据保护')],prerequisites:bi('Lessons 12–14 in your chosen route, including support pages.','所选方向的第12–14课，包括补充页。')},
  {id:'checkpoint-5',number:5,title:bi('The April checkpoint','四月综合检查'),description:bi('Find which skills to repair before the final revision block.','找出进入最后复习阶段前需要巩固的技能。'),minutes:45,marks:40,afterLesson:16,suggestedDate:'2027-04-10',hasRoutes:true,coverage:[bi('Software 20 + systems 8 = 28 core marks','软件20分＋系统8分＝共同部分28分'),bi('Your chosen Web or Database section: 12 marks','所选网页或数据库部分：12分')],prerequisites:bi('Lessons 1–16 and relevant support pages. Use this in the lesson 16 checkpoint slot.','第1–16课及相关补充页，可用于第16课的阶段检查。')},
  {id:'mock-1',number:6,title:bi('Full-length written mock','完整笔试模拟'),description:bi('90 minutes, 80 marks, with one chosen option.','90分钟，80分，选择一个选考方向。'),minutes:90,marks:80,afterLesson:20,suggestedDate:'2027-05-08',hasRoutes:true,coverage:[bi('Section 1: Software 43 + systems 12 = 55 marks','第1部分：软件43分＋系统12分＝55分'),bi('Database (Section 2) OR Web (Section 3): 25 marks','数据库第2部分或网页第3部分：25分')],prerequisites:bi('Lessons 1–20 and all relevant support. Reserve a separate 90-minute slot or use it before lesson 21.','第1–20课及全部相关补充内容。另留90分钟完成，或在第21课前完成。')},
  {id:'practical-1',number:7,kind:'assignment',title:bi('Assignment-style practical','Assignment 实作模拟'),description:bi('A connected software task plus your chosen Web or Database task: 40 marks.','连贯的软件开发任务，加上所选网页或数据库任务：40分。'),minutes:360,marks:40,afterLesson:19,suggestedDate:'2027-05-01',hasRoutes:true,coverage:[bi('Task 1: Software design, implementation, testing and evaluation — 25 marks','任务1：软件设计、实现、测试与评价——25分'),bi('Task 2 Database OR Task 3 Web — 15 marks','任务2数据库或任务3网页——15分')],prerequisites:bi('After lesson 19 and the related support pages, or earlier when school teaching has covered every task skill. Arrange practice around the school assignment timetable.','第19课及相关补充页后使用；若学校已经教完所需技能，也可提前。练习安排应配合学校实作考核时间。')}
];
catalog.forEach(meta=>{meta.kind ||= 'paper';});
const sources = [
 {title:bi('Official National 5 course specification','官方National 5课程规范'),url:'https://www.sqa.org.uk/sqa/files_ccc/n5-course-spec-computing-science.pdf',detail:bi('Course content pp4–10; paper pp12–14; assignment and assessment conditions pp15–16.','内容范围印刷页4–10，笔试页12–14，实作及考核条件页15–16。')},
 {title:bi('Official specimen paper and marking instructions','官方样卷及评分说明'),url:'https://www.sqa.org.uk/files_ccc/ComputingScienceSQPRN5.pdf',detail:bi('Used to align topics, command words and the 55 + 25 structure. Questions here are original.','用于对照主题、指令词及55＋25结构；本站题目为原创。')}
];
const sandbox = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,'content.js'),'utf8'),sandbox);
const topicIds = new Set(sandbox.window.N5_CONTENT.map(x=>x.id));
const sets = ['core','routes','practical-core','practical-routes'].flatMap(file=>JSON.parse(fs.readFileSync(path.join(root,'assessment-source',file+'.json'),'utf8')).sets);
const allQuestionIds = new Set(), allPartIds = new Set();
function assert(condition, message){if(!condition)throw new Error(message);}
function requireBi(value,where){assert(value&&typeof value.en==='string'&&value.en.trim()&&typeof value.zh==='string'&&value.zh.trim(),'Missing bilingual text: '+where);}
for(const set of sets){
 assert(catalog.some(x=>x.id===set.testId),'Unknown test '+set.testId);
 assert(['core','wdd','ddd'].includes(set.route),'Unknown route');
 for(const q of set.questions){
  assert(!allQuestionIds.has(q.id),'Duplicate question '+q.id);allQuestionIds.add(q.id);
  requireBi(q.title,q.id);if(q.context)requireBi(q.context,q.id+' context');
  assert(q.parts?.length,'Question has no parts: '+q.id);
  for(const p of q.parts){
   assert(!allPartIds.has(p.id),'Duplicate part '+p.id);allPartIds.add(p.id);
   requireBi(p.prompt,p.id+' prompt');requireBi(p.explanation,p.id+' explanation');
   if(p.modelAnswer)requireBi(p.modelAnswer,p.id+' model answer');
   for(const option of p.options||[])requireBi(option,p.id+' option');
   assert(topicIds.has(p.topic),'Missing topic link '+p.topic);
   assert(['knowledge','application'].includes(p.skill),'Missing cognitive tag '+p.id);
  }
 }
}
const tests = [];
for(const meta of catalog){
 for(const route of meta.hasRoutes?['wdd','ddd']:['core']){
  const selected = sets.filter(s=>s.testId===meta.id&&(s.route==='core'||s.route===route));
  assert(selected.length===(meta.hasRoutes&&meta.id!=='checkpoint-4'?2:1),'Missing or duplicated set '+meta.id+' '+route);
  const questions=selected.flatMap(s=>s.questions.map(q=>({...q,section:s.route})));
  const parts=questions.flatMap(q=>q.parts);
  const test={id:meta.id+'-'+route,baseId:meta.id,version:1,kind:meta.kind,route,durationMinutes:meta.minutes,totalMarks:meta.marks,questions,parts};
  const errors=E.validateAssessment(test);assert(!errors.length,errors.join('\n'));
  const totals={};parts.forEach(p=>{const area=p.topic.split('-')[0];totals[area]=(totals[area]||0)+p.marks;});
  if(meta.id==='checkpoint-5'){assert(totals.sdd===20&&totals.sys===8&&totals[route==='wdd'?'web':'db']===12,'Checkpoint 5 weighting mismatch');}
  if(meta.id==='mock-1'){assert(totals.sdd===43&&totals.sys===12&&totals[route==='wdd'?'web':'db']===25,'Mock weighting mismatch');}
  if(meta.id==='practical-1'){assert(totals.sdd===25&&totals[route==='wdd'?'web':'db']===15&&!totals.sys,'Practical weighting mismatch');}
  const full=Object.fromEntries(parts.map(p=>[p.id,{value:p.type==='input'?p.answers[0]:p.correct,updatedAt:0}]));
  assert(E.gradeAssessment(test,full).earned===meta.marks,'Model answers do not earn full marks');
  assert(E.gradeAssessment(test,{}).earned===0,'Blank submission earns marks');
  tests.push(test);
  console.log(test.id+': '+parts.length+' parts, '+meta.marks+' marks; '+JSON.stringify(totals));
 }
}
const data={version:1,updated:'2026-12-08',catalog,tests,sources};
fs.writeFileSync(path.join(root,'assessment-data.js'),'/* Generated by scripts/build-assessments.js; edit assessment-source/*.json. */\nwindow.N5_ASSESSMENT_DATA = '+JSON.stringify(data)+';\n');
console.log('Built '+tests.length+' variants from '+sets.length+' original sets; '+allPartIds.size+' unique marked parts.');
