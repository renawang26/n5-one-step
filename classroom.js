(function(){'use strict';
 const app=document.getElementById('classroom-app');const C=window.N5Core,P=window.N5Profiles,lessons=window.N5_CONTENT||[];
 let storage;try{storage=window.localStorage;}catch(e){storage={getItem(){return null},setItem(){throw Error('Storage unavailable')}};}
 const school=P.open(storage,C,lessons);let progress=school.readProgress(school.activeId);
 const id=new URLSearchParams(location.search).get('lesson');const D=(window.N5_CLASSROOM_DATA||[]).find(x=>x.id===id);
 if(!D){app.innerHTML='<main class="empty"><h1>Lesson not found / 未找到课程</h1><a href="./#/materials">Open lesson materials / 打开课程资料</a></main>';return;}
 let lang=progress.settings.language||'both',teacher=false,optional=false,cursor=0,notice='',focusNext=false;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function bi(v){if(!v)return '';if(typeof v==='string')return esc(v);return `<span class="bi">${lang!=='zh'?`<span lang="en">${esc(v.en)}</span>`:''}${lang!=='en'&&v.zh!==v.en?`<span class="zh" lang="zh-CN">${esc(v.zh)}</span>`:lang==='zh'?`<span lang="zh-CN">${esc(v.zh)}</span>`:''}</span>`;}
 const L=(en,zh)=>bi({en,zh});const plain=(en,zh)=>lang==='zh'?zh:en;
 const record=()=>{progress.classroom ||= {};return progress.classroom[id] ||= {visitedAt:0,updatedAt:0,lastSlide:0,answers:{}};};
 const available=()=>D.slides.map((s,i)=>({...s,sourceIndex:i})).filter(s=>(optional||!s.optional)&&(teacher||s.kind!=='answer'));
 const initial=record().lastSlide||0;cursor=Math.max(0,available().findIndex(s=>s.sourceIndex===initial));
 function save(){progress.updatedAt=Date.now();const result=school.saveProgress(school.activeId,progress);progress=result.progress;if(!result.saved)notice=plain('Browser storage is unavailable. Export your record before leaving.','浏览器无法保存。离开前请导出学习记录。');}
 function selectSlide(n){const list=available();cursor=Math.min(Math.max(0,n),list.length-1);const r=record();r.visitedAt=r.updatedAt=Date.now();r.lastSlide=list[cursor].sourceIndex;save();render();document.getElementById('lesson-stage')?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
 function code(s){return s?`<pre class="code"><code>${esc(s)}</code></pre>`:'';}
 function cell(v){if(v&&typeof v==='object')return bi(v);const lines=String(v??'').split('\n');return lines.length>1?bi({en:lines[0],zh:lines.slice(1).join('\n')}):esc(v);}
 function visual(v){if(!v)return '';const headers=v.headers||[],rows=v.rows||[];
  if(v.drawing){const d=v.drawing,pal={pale:'#e5f4f1',white:'#fff',rose:'#fcede8'};
   const shape=n=>{const fill=pal[n.fill]||pal.pale,attrs=`fill="${fill}" stroke="#087f83" stroke-width="2"`;
    if(n.shape==='ellipse')return `<ellipse cx="${n.x+n.w/2}" cy="${n.y+n.h/2}" rx="${n.w/2}" ry="${n.h/2}" ${attrs}/>`;
    if(n.shape==='diamond')return `<polygon points="${n.x+n.w/2},${n.y} ${n.x+n.w},${n.y+n.h/2} ${n.x+n.w/2},${n.y+n.h} ${n.x},${n.y+n.h/2}" ${attrs}/>`;
    if(n.shape==='parallelogram')return `<polygon points="${n.x+20},${n.y} ${n.x+n.w},${n.y} ${n.x+n.w-20},${n.y+n.h} ${n.x},${n.y+n.h}" ${attrs}/>`;
    return `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" ${attrs}/>`;};
   const label=n=>{if(!n.label.en)return '';const en=lang==='zh'?[]:n.label.en.split('\n'),zh=lang==='en'||(lang==='both'&&n.label.en===n.label.zh)?[]:n.label.zh.split('\n');const lines=[...en,...zh],start=n.y+(n.h-lines.length*24)/2+19;return `<text text-anchor="middle" font-size="19" fill="#183746">${lines.map((t,i)=>`<tspan x="${n.x+n.w/2}" y="${start+i*24}">${esc(t)}</tspan>`).join('')}</text>`;};
   return `<div class="drawing-scroll"><svg role="img" aria-label="${esc(plain('Teaching diagram','教学示意图'))}" viewBox="0 0 ${d.width} ${d.height}" xmlns="http://www.w3.org/2000/svg"><defs><marker id="flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#087f83"/></marker></defs>${d.lines.map(e=>`<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="#087f83" stroke-width="2" ${e.arrow?'marker-end="url(#flow-arrow)"':''}/>`).join('')}${d.nodes.map(n=>shape(n)+label(n)).join('')}${(d.labels||[]).map(label).join('')}</svg></div>`;
  }
  if(v.type==='flow'&&rows.length&&rows.every(r=>r.length<=2))return `<ol class="flow-diagram">${rows.map(r=>`<li><strong>${cell(r[0])}</strong>${r[1]?`<div>${cell(r[1])}</div>`:''}</li>`).join('')}</ol>`;
  return `<div class="table-scroll ${v.type==='bits'?'binary-visual':''}"><table>${headers.length?`<thead><tr>${headers.map(x=>`<th scope="col">${cell(x)}</th>`).join('')}</tr></thead>`:''}<tbody>${rows.map(r=>`<tr>${r.map(x=>`<td class="${v.type==='bits'&&String(x)==='1'?'bit-on':''}">${cell(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 }
 function question(q){
  const a=record().answers[q.id]||{};let opts='';
  if(q.options)opts=`<fieldset class="choices"><legend>${L('Choose one answer','选择一个答案')}</legend>${q.options.map((o,i)=>`<label><input type="radio" name="choice-${esc(q.id)}" value="${i}" ${a.response===String(i)?'checked':''}><span>${String.fromCharCode(65+i)}.</span>${bi(o)}</label>`).join('')}</fieldset>`;
  else opts=`<label class="response-label" for="response-${esc(q.id)}">${L('Your explanation or code','你的解释或代码')}</label><textarea id="response-${esc(q.id)}" data-response="${esc(q.id)}" rows="4" maxlength="2000" spellcheck="false">${esc(a.response||'')}</textarea>`;
  let status=a.attempts?`<p class="attempt-status">${a.correct===true?L('Your choice is correct. Explain why.','选择正确。再解释为什么。'):a.correct===false?L('Revisit your choice. Try the hint if needed.','再想一想这个选择，需要时可以查看提示。'):L('Response saved for discussion with your tutor.','作答已保存，供你和老师讨论。')}${a.firstAssisted?` ${L('Help was viewed before the first saved attempt.','首次保存作答前已查看过帮助。')}`:''}</p>`:'';
  return `<section class="question" data-question="${esc(q.id)}"><div class="question-label">${esc(q.id)}</div><h3>${bi(q.prompt)}</h3>${code(q.code)}${opts}<div class="buttons"><button type="button" data-action="attempt" data-q="${esc(q.id)}">${q.options?L('Check choice','核对选择'):L('Save attempt','保存作答')}</button><button class="secondary" type="button" data-action="hint" data-q="${esc(q.id)}">${L('Show hint','查看提示')}</button><button class="secondary" type="button" data-action="answer" data-q="${esc(q.id)}">${L('Review answer','查看解析')}</button></div>${status}
   ${a.helpSeen&&!a.revealed?`<div class="hint">${bi(q.hint)}</div>`:''}${a.revealed?`<div class="model-answer"><h4>${L('Model answer and reasoning','参考答案与推理')}</h4>${bi(q.answer)}${code(q.answer_code)}<p>${L('Use a fresh question to check what you can now do independently.','换一道新题，检查现在能否独立完成。')}</p></div>`:''}</section>`;
 }
 function resources(){const b=`materials/lesson-${id}-`;return `<details class="resources"><summary>${L('Downloads and linked self-study','下载与配套自学')}</summary><div class="buttons"><a href="${b}student.pdf" target="_blank" rel="noopener">${L('Student PDF','学生版 PDF')}</a><a href="${b}answers.pdf" target="_blank" rel="noopener">${L('Review answers','答案与解析')}</a><a href="${b}slides.pptx">${L('PowerPoint','PowerPoint 课件')}</a><a href="${b}teacher.docx">${L('Teacher script (Word)','教师讲稿（Word）')}</a><a href="${b}teacher.pdf" target="_blank" rel="noopener">${L('Teacher script (PDF)','教师讲稿（PDF）')}</a></div><ul>${D.website_topics.map(t=>{const item=lessons.find(x=>x.id===t);return item?`<li><a href="./#/lesson/${t}/learn">${bi(item.title)}</a></li>`:''}).join('')}</ul></details>`;}
 function render(){
  const slides=available();cursor=Math.max(0,Math.min(cursor,slides.length-1));const s=slides[cursor];const profile=school.getProfile();
  document.documentElement.lang=lang==='zh'?'zh-CN':'en';document.title=`${D.title[lang==='zh'?'zh':'en']} — N5 One Step`;
  app.innerHTML=`<header class="class-header"><a class="brand" href="./#/materials">N5 One Step<span>${L('All lesson materials','全部课程资料')}</span></a><div class="header-controls"><label>${L('Student','学生')}<select id="student-select" aria-label="Student / 学生">${school.list().map(p=>`<option value="${esc(p.id)}" ${p.id===school.activeId?'selected':''}>${esc(p.name||plain('Student','学生'))} ${esc(p.id.slice(-6))}</option>`).join('')}</select></label><label>${L('Language','语言')}<select id="language-select" aria-label="Language / 语言"><option value="both" ${lang==='both'?'selected':''}>English + 中文</option><option value="en" ${lang==='en'?'selected':''}>English</option><option value="zh" ${lang==='zh'?'selected':''}>中文</option></select></label></div></header>
  <main class="class-shell"><div class="lesson-intro"><div><p class="kicker">${L(`LESSON ${D.number}${D.route==='core'?'':D.route==='wdd'?' / WEB':' / DATABASE'}`,`第 ${D.number} 课${D.route==='core'?'':D.route==='wdd'?' / 网页方向':' / 数据库方向'}`)}</p><h1>${bi(D.title)}</h1></div><button class="secondary" data-action="teacher" aria-pressed="${teacher}">${teacher?L('Student view','学生视图'):L('Teacher view','教师视图')}</button></div>
  ${notice?`<p class="notice" role="status">${esc(notice)}</p>`:''}
  <div class="lesson-tools"><label class="support-toggle"><input type="checkbox" id="support-toggle" ${optional?'checked':''}>${L('Include support pages','包含按需补充页')}</label><label class="slide-picker">${L('Go to','跳到')}<select id="slide-select">${slides.map((x,i)=>`<option value="${i}" ${i===cursor?'selected':''}>${i+1}. ${esc(lang==='both'?x.title.en+' / '+x.title.zh:x.title[lang==='zh'?'zh':'en'])}</option>`).join('')}</select></label></div>
  <div class="progress-track" role="progressbar" aria-label="${esc(plain('Slide position','课件位置'))}" aria-valuemin="1" aria-valuemax="${slides.length}" aria-valuenow="${cursor+1}"><span style="width:${(cursor+1)/slides.length*100}%"></span></div>
  <article class="lesson-stage ${s.kind==='cover'?'cover':''}" id="lesson-stage" tabindex="-1"><div class="stage-meta">${L(`Learning step ${s.sourceIndex+1}`,`知识步 ${s.sourceIndex+1}`)}${s.optional?`<strong>${L('Support','按需补充')}</strong>`:s.kind==='exit'?`<strong>${L('Independent check','独立检查')}</strong>`:''}</div><h2>${bi(s.title)}</h2>
  <div class="stage-copy">${(s.body||[]).map(x=>`<p>${bi(x)}</p>`).join('')}</div>${s.code&&!(s.questions||[]).some(q=>q.code===s.code)?code(s.code):''}${visual(s.visual)}${(s.questions||[]).map(question).join('')}
  ${s.kind==='cover'?`<ul class="goals">${D.goals.map(x=>`<li>${bi(x)}</li>`).join('')}</ul><p>${L('Read, predict, explain. Move on when you can show your reasoning.','阅读、预测、解释。能说明思路后，再往下学。')}</p>`:''}</article>
  ${teacher?`<aside class="teacher-notes"><h2>${L('Teacher speaking notes','教师讲稿')}</h2>${[['say','Say','讲解'],['ask','Ask','提问'],['expected','Listen for','预期思路'],['if_wrong','If the student is stuck','卡住时这样引导']].map(([k,en,zh])=>s.notes?.[k]?`<h3>${L(en,zh)}</h3><p>${bi(s.notes[k])}</p>`:'').join('')}</aside>`:''}
  <nav class="slide-nav" aria-label="${esc(plain('Slide navigation','课件导航'))}"><button class="secondary" data-action="previous" ${cursor===0?'disabled':''}>${L('Previous','上一页')}</button><span>${cursor+1} / ${slides.length}</span><button data-action="next" ${cursor===slides.length-1?'disabled':''}>${L('Next','下一页')}</button></nav>
  ${resources()}<details class="resources"><summary>${L('My saved responses for this lesson','本课已保存的作答')}</summary>${Object.entries(record().answers).filter(([,a])=>a.attempts).map(([qid,a])=>`<div class="saved-response"><strong>${esc(qid)}</strong><p>${L('First saved response','首次保存的作答')}</p><pre>${esc(a.firstResponse||a.response)}</pre>${a.response!==a.firstResponse?`<p>${L('Latest saved response','最近保存的作答')}</p><pre>${esc(a.response)}</pre>`:''}<p>${a.firstAssisted?L('Help opened before the first saved response','首次保存前已打开帮助'):L('No hint or answer was opened here before the first saved response','首次保存前未在这里打开提示或解析')} · ${a.helpSeen?L('Help has since been viewed','此题已查看过帮助'):L('No hint or answer opened here','未在这里打开提示或解析')}</p></div>`).join('')||`<p>${L('No attempts saved yet.','还没有保存作答。')}</p>`}</details>
  <footer class="class-footer"><p>${L('Responses are saved to the selected student record in this browser. Export to share with your tutor or move to another device. There is no automatic cloud sync.','作答保存在当前浏览器选中的学生档案中。给老师查看或换设备时请导出记录；目前不自动云端同步。')}</p><p>${L('Text answers need tutor or self-review. Viewing slides or downloading a file does not confirm mastery.','文字作答需要老师反馈或自行核对。浏览课件或下载文件不代表已经掌握。')}</p><div class="buttons"><button class="secondary" data-action="export">${L('Export student record','导出学生记录')}</button><a href="./#/students">${L('Manage or import records','管理或导入档案')}</a></div></footer></main>`;
 }
 function currentQuestion(qid){return D.slides.flatMap(s=>s.questions||[]).find(x=>x.id===qid);}
 function getResponse(q){return q.options?document.querySelector(`input[name="choice-${q.id}"]:checked`)?.value:document.getElementById(`response-${q.id}`)?.value;}
 function actQuestion(action,qid){
  const q=currentQuestion(qid);if(!q)return;const r=record(),old=r.answers[qid]||{response:'',firstResponse:'',attempts:0,firstAt:0,lastAt:0,firstAssisted:false,helpSeen:false,revealed:false,correct:null,firstCorrect:null};const a={...old};const now=Date.now();const value=getResponse(q);
  if(action==='attempt'){
   if(value===undefined||!String(value).trim()){notice=plain('Try an answer first.','请先尝试作答。');render();return;}
   a.response=String(value).slice(0,2000);a.correct=q.options?Number(value)===q.correct:null;
   if(!a.attempts){a.firstAt=now;a.firstResponse=a.response;a.firstAssisted=a.helpSeen;a.firstCorrect=a.correct;}
   a.attempts++;
  }else{if(value!==undefined)a.response=String(value).slice(0,2000);a.helpSeen=true;if(action==='answer')a.revealed=true;}
  a.lastAt=now;r.answers[qid]=a;r.updatedAt=now;notice='';save();render();document.querySelector(`[data-question="${qid}"]`)?.scrollIntoView({block:'nearest'});
 }
 app.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;const action=b.dataset.action;
  if(['attempt','hint','answer'].includes(action)){actQuestion(action,b.dataset.q);return;}
  if(action==='next')selectSlide(cursor+1);if(action==='previous')selectSlide(cursor-1);
  if(action==='teacher'){const src=available()[cursor].sourceIndex;teacher=!teacher;cursor=Math.max(0,available().findIndex(x=>x.sourceIndex===src));render();}
  if(action==='export'){save();const blob=new Blob([JSON.stringify(school.exportStudent(school.activeId,progress),null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`N5-student-${school.activeId.slice(-6)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
 });
 app.addEventListener('change',e=>{
  if(e.target.id==='language-select'){lang=e.target.value;progress.settings.language=lang;progress.settings.chinese=lang!=='en';save();render();}
  if(e.target.id==='student-select'){progress=school.select(e.target.value);lang=progress.settings.language;optional=false;teacher=false;cursor=Math.max(0,available().findIndex(x=>x.sourceIndex===(record().lastSlide||0)));notice='';render();}
  if(e.target.id==='slide-select')selectSlide(Number(e.target.value));
  if(e.target.id==='support-toggle'){const src=available()[cursor].sourceIndex;optional=e.target.checked;cursor=Math.max(0,available().findIndex(x=>x.sourceIndex===src));render();}
 });
 document.addEventListener('keydown',e=>{if(e.target.closest('textarea,input,select,button,a'))return;if(e.key==='ArrowRight'){e.preventDefault();selectSlide(cursor+1);}if(e.key==='ArrowLeft'){e.preventDefault();selectSlide(cursor-1);}});
 window.addEventListener('storage',e=>{if(e.key===school.storageKey(school.activeId)&&e.newValue){try{const next=C.validateProgress(JSON.parse(e.newValue),lessons);if(next.resetAt>progress.resetAt){progress=next;cursor=0;}else if(next.resetAt===progress.resetAt)progress=C.mergeProgress(progress,next,lessons);render();}catch(err){}}});
 render();
})();
