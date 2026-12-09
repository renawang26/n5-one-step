(function () {
  'use strict';
  const app = document.getElementById('assessment-app');
  const C = window.N5Core, P = window.N5Profiles, E = window.N5AssessmentsCore;
  const data = window.N5_ASSESSMENT_DATA, lessons = window.N5_CONTENT || [];
  if (!C || !P || !E || !data?.tests?.length) {
    app.innerHTML = '<main class="empty"><h1>Tests could not load / 测试未能载入</h1><p>Reload this page and try again. / 请刷新页面后重试。</p><a href="./#/materials">Lesson materials / 课程资料</a></main>';
    return;
  }
  let storage;
  try { storage = window.localStorage; } catch (error) { storage = {getItem(){return null;},setItem(){throw new Error('Storage unavailable');}}; }
  const school = P.open(storage, C, lessons);
  let progress = school.readProgress(school.activeId), storageWarning = '', toastTimeout;
  const tests = Object.fromEntries(data.tests.map(t => [t.id,t]));
  const metas = Object.fromEntries(data.catalog.map(t => [t.id,t]));
  const topicMap = Object.fromEntries(lessons.map(t => [t.id,t]));
  const requested = new URLSearchParams(location.search).get('test');
  const state = {view:metas[requested]?'setup':'hub',baseId:metas[requested]?requested:null,variantId:null,attemptId:null,route:progress.settings.route,mode:'timed',multiplier:1,missedOnly:false};
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clone = value => JSON.parse(JSON.stringify(value));
  const currentTest = () => tests[state.variantId];
  const currentAttempt = () => progress.assessments?.[state.variantId]?.attempts?.[state.attemptId];
  const sameVersion = (attempt,test) => String(attempt.version)===String(test.version);
  const running = () => state.view === 'attempt' && currentAttempt()?.status === 'in-progress';
  const language = () => running()?currentAttempt().language:(progress.settings.language || 'both');
  const text = value => typeof value === 'string'?value:language()==='en'?value?.en||'':language()==='zh'?value?.zh||'':(value?.en===value?.zh?value?.en:(value?.en||'')+' / '+(value?.zh||''));
  const t = (en,zh) => text({en,zh});
  function bi(value) {
    if (typeof value === 'string') return esc(value);
    if (!value) return '';
    return `<span class="bi">${language()!=='zh'?`<span lang="en">${esc(value.en)}</span>`:''}${language()!=='en'&&(language()==='zh'||value.zh!==value.en)?`<span class="zh" lang="zh-CN">${esc(value.zh)}</span>`:''}</span>`;
  }
  const label = (en,zh) => bi({en,zh});
  const routeName = route => route==='wdd'?t('Web','网页'):route==='ddd'?t('Database','数据库'):t('Common core','共同部分');
  const studentName = () => school.getProfile()?.name || t('Learner','学生');
  const dateText = time => new Date(time).toLocaleString(language()==='zh'?'zh-CN':'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  function clock(ms) { const seconds=Math.max(0,Math.ceil(ms/1000));return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'); }
  function toast(message) { const node=document.getElementById('assessment-notice');node.textContent=message;node.hidden=false;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>node.hidden=true,5500); }
  function closeSubmitDialog() { const dialog=document.getElementById('assessment-dialog');if(dialog?.open)dialog.close(); }
  function resetView() { state.view=state.baseId?'setup':'hub';state.attemptId=null;closeSubmitDialog(); }
  function mergeLatest() {
    const latest=school.readProgress(school.activeId);
    if(latest.resetAt>progress.resetAt){progress=latest;resetView();toast(t('This student record was reset in another tab.','另一标签页已清空此学生的记录。'));return false;}
    if(latest.resetAt===progress.resetAt)progress=C.mergeProgress(progress,latest,lessons);
    return true;
  }
  function save() {
    progress.updatedAt=Date.now();
    const result=school.saveProgress(school.activeId,progress);
    progress=result.progress;
    storageWarning=result.saved?'':t('This browser cannot save your record. Export it before leaving.','当前浏览器无法保存记录。离开前请导出。');
    if(result.reset){resetView();toast(t('This student record was reset in another tab.','另一标签页已清空此学生的记录。'));}
    return result;
  }
  function storeAttempt(attempt) {
    progress.assessments ||= {};
    progress.assessments[attempt.testId] ||= {attempts:{}};
    progress.assessments[attempt.testId].attempts[attempt.id]=attempt;
    return save();
  }
  function settleExpired(now=Date.now()) {
    // Read the latest per-part responses before freezing any submitted result.
    // A throttled background tab may not have handled every storage event yet.
    const reset=!mergeLatest();let submitted=false;
    for(const [testId,record] of Object.entries(progress.assessments||{})){
      const test=tests[testId];if(!test)continue;
      for(const [id,attempt] of Object.entries(record.attempts||{})){
        if(attempt.status==='in-progress'&&sameVersion(attempt,test)&&attempt.mode==='timed'&&E.remainingMs(attempt,now)===0){
          record.attempts[id]=E.submitAttempt(test,attempt,now,'timeout');submitted=true;
        }
      }
    }
    if(submitted)save();
    return reset||submitted;
  }
  function variant(meta) { return tests[meta.id+'-'+(meta.hasRoutes?state.route:'core')]; }
  function attemptsFor(testId) { return Object.values(progress.assessments?.[testId]?.attempts||{}).sort((a,b)=>b.startedAt-a.startedAt); }
  function activeFor(testId) { return attemptsFor(testId).find(a=>a.status==='in-progress'&&sameVersion(a,tests[testId])); }
  function resultFor(test,attempt) { return sameVersion(attempt,test)?E.gradeAssessment(test,attempt.responses):attempt.result; }
  function complete(part,value) { return part.type==='order'?Array.isArray(value)&&value.length===part.options.length&&value.every(v=>Number.isInteger(v)):E.answered(value); }
  function completedCount(test,attempt) { return test.parts.filter(p=>complete(p,attempt.responses[p.id]?.value)).length; }
  function modeText(attempt) {
    if(attempt.mode==='untimed')return t('Untimed practice','不限时练习');
    const minutes=attempt.durationMs/60000;
    return t(`${minutes} min timed${attempt.timeMultiplier>1?' (extra time)':''}`,`${minutes}分钟限时${attempt.timeMultiplier>1?'（额外时间）':''}`);
  }
  function languageText(value) { return value==='en'?'English':value==='zh'?'中文':'English + 中文'; }
  function changePage(baseId,replace=false) {
    state.baseId=metas[baseId]?baseId:null;state.view=state.baseId?'setup':'hub';state.variantId=null;state.attemptId=null;state.missedOnly=false;
    const url=new URL(location.href);if(state.baseId)url.searchParams.set('test',state.baseId);else url.searchParams.delete('test');url.hash='';
    history[replace?'replaceState':'pushState']({},'',url);render(true);
  }
  function header() {
    const disabled=running()?'disabled':'';
    return `<header class="topbar"><a class="brand" href="./#/materials">N5 One Step<small>${label('Learn. Practise. Check.','学习、练习、检查')}</small></a><div class="header-controls"><label>${label('Student record','学生档案')}<select id="student-select" aria-label="${esc(t('Student record','学生档案'))}" ${disabled}>${school.list().map(p=>`<option value="${esc(p.id)}" ${p.id===school.activeId?'selected':''}>${esc(p.name||t('Learner','学生'))} ${esc(p.id.slice(-6))}</option>`).join('')}</select></label><label>${label('Display language','显示语言')}<select id="language-select" aria-label="${esc(t('Display language','显示语言'))}" ${disabled}><option value="en" ${language()==='en'?'selected':''}>English</option><option value="both" ${language()==='both'?'selected':''}>English + 中文</option><option value="zh" ${language()==='zh'?'selected':''}>中文</option></select></label></div></header>`;
  }
  function footer() {
    return `<footer class="footer"><strong>${label('Your results stay with your student record','成绩保存在自己的学生档案中')}</strong><p>${label('Records are saved on this browser. Export your student record to share with your tutor or import it on another device.','记录保存在当前浏览器。导出学生记录后，可发给老师，或在另一设备导入。')}</p><div class="actions"><button class="secondary small-button" data-action="export">${label('Export student record','导出学生记录')}</button><a href="./#/students">${label('Manage or import records','管理或导入档案')}</a><a href="./#/tutor">${label('Tutor view','辅导视图')}</a></div></footer>`;
  }
  function sources() { return `<div class="sources"><p>${label('Alignment references','考纲与题型依据')}</p>${data.sources.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener">${bi(s.title)}</a>`).join('')}</div>`; }
  function scopeNotice() { return `<div class="notice"><p>${label('Original practice for the question paper and assignment. Tasks use structured parts that can be marked automatically. Results show performance on these tasks; they are not official N5 grades.','面向笔试与实作考核的原创练习。任务采用可自动评分的分步作答形式。成绩反映这些任务的表现，不代表官方N5等级。')}</p></div>`; }
  function cards(catalog) {
    return `<div class="cards">${catalog.map(meta=>{
      const test=variant(meta),records=attemptsFor(test.id),active=activeFor(test.id),submitted=records.filter(a=>a.status==='submitted');
      const latest=submitted[0],first=submitted.at(-1);
      return `<article class="card test-card ${meta.id==='mock-1'?'final':''}"><div class="card-head"><span class="test-number">${String(meta.number).padStart(2,'0')}</span><span class="tag ${meta.hasRoutes?'purple':''}">${meta.hasRoutes?label('Web or Database','网页或数据库'):label('Common core','共同部分')}</span></div><h2>${bi(meta.title)}</h2><p>${bi(meta.description)}</p><div class="metrics"><div class="metric"><strong>${meta.minutes}</strong><span>${meta.kind==='assignment'?label('standard maximum minutes','标准上限（分钟）'):label('minutes','分钟')}</span></div><div class="metric"><strong>${meta.marks}</strong><span>${label('marks','分')}</span></div><div class="metric"><strong>${meta.afterLesson}</strong><span>${label('after this lesson','在此课后')}</span></div></div><p class="subtle">${bi(meta.prerequisites)}</p>${latest?`<div class="history-latest">${label('First submitted','首次提交')} ${resultFor(test,first)?.earned??'—'}/${meta.marks} · ${label('Latest','最近')} ${resultFor(test,latest)?.earned??'—'}/${meta.marks} (${esc(modeText(latest))})</div>`:''}${active?`<p class="tag amber">${label('An attempt is in progress','有一次尚未交卷')}</p>`:''}<div class="actions"><button data-action="open-test" data-test="${meta.id}">${meta.kind==='assignment'?label(active?'Continue assignment practice':'Open assignment practice',active?'继续实作模拟':'打开实作模拟'):label(active?'Continue test':'Open test',active?'继续测试':'打开测试')}</button><a class="quiet" href="./#/materials/${String(meta.afterLesson).padStart(2,'0')}">${label('Lesson materials','对应课程资料')}</a></div></article>`;
    }).join('')}</div>`;
  }
  function hub() {
    const paperSets=data.catalog.filter(meta=>meta.kind!=='assignment');
    const practicalSets=data.catalog.filter(meta=>meta.kind==='assignment');
    return `<section class="hero"><div><p class="eyebrow">${label('PREPARE FOR BOTH ASSESSMENT FORMS','准备两种考核形式')}</p><h1>${label('Assessment practice','考核模拟与阶段测试')}</h1><p>${label('Six paper practice sets and a structured assignment simulation. Work independently, then use the feedback to choose your next revision step.','六套笔试练习，加上一套分步实作模拟。先独立作答，再根据反馈选择下一步复习重点。')}</p></div><aside class="hero-aside"><strong>${label('A clear result after submission','交卷后获得清楚的反馈')}</strong><p>${label('Automatic marks, topic breakdowns, worked explanations and saved attempts. Timed attempts continue counting if you leave or reload the page.','自动评分、分主题表现、答案解析与历史记录。限时作答离开或刷新页面后仍继续计时。')}</p></aside></section>${scopeNotice()}<div class="actions" style="margin:24px 0"><label for="hub-route">${label('My option','我的选考方向')}</label><select id="hub-route"><option value="wdd" ${state.route==='wdd'?'selected':''}>Web / 网页</option><option value="ddd" ${state.route==='ddd'?'selected':''}>Database / 数据库</option></select><span class="subtle">${label('Both routes are available; each attempt uses one option.','两条方向均可使用；每次作答选择其中一条。')}</span></div><section aria-labelledby="paper-practice-heading"><h2 class="section-label" id="paper-practice-heading">${label('Question paper','笔试练习')}</h2><p>${label('The official question paper is 80 marks in 90 minutes: 55 marks for Software development and Computer systems, plus 25 for your chosen Web or Database option. Five shorter checkpoints lead to the 80-mark, 90-minute mock paper below.','正式笔试为80分、90分钟：软件开发与计算机系统55分，加上网页或数据库选考部分25分。先完成五次阶段检查，再进行下面80分、90分钟的模拟笔试。')}</p>${cards(paperSets)}</section><section aria-labelledby="assignment-practice-heading"><h2 class="section-label" id="assignment-practice-heading">${label('Assignment','实作模拟')}</h2><p>${label('The official assignment is 40 marks, with up to six hours: Software development 25 marks plus Web or Database 15 marks. This simulation uses that mark split and checks structured code, SQL or HTML/CSS gaps and expected test results.','正式实作考核为40分、最多6小时：软件开发25分，加上网页或数据库15分。这里的模拟沿用这一分值结构，自动核对代码、SQL或HTML/CSS填空，以及预期测试结果。')}</p><p class="subtle">${label('The standard 360-minute timer is a continuous maximum; shorter tasks can be finished sooner. Choose untimed practice to work at your own pace across sessions. The page checks your submitted steps; it does not run a complete program or submit an official assignment.','标准360分钟计时是连续运行的时长上限；任务较短时可提前完成。需要自行安排或分多次练习，可选择不限时。本页核对提交的分步答案，不运行完整程序，也不代交正式实作考核。')}</p>${cards(practicalSets)}</section>${sources()}`;
  }
  function historyTable(test) {
    const records=attemptsFor(test.id);if(!records.length)return '';
    return `<section class="history"><h2>${label('Previous attempts','历史作答')}</h2><p class="subtle">${label('Retakes use the same questions. Compare the first attempt with later practice, keeping the language and time setting in view.','重做使用同一套题。比较首次与之后的练习时，也要注意语言和时间设置。')}</p><div class="table-wrap"><table><thead><tr><th>${label('Started','开始时间')}</th><th>${label('Conditions','作答设置')}</th><th>${label('Result','结果')}</th><th>${label('Open','打开')}</th></tr></thead><tbody>${records.map(a=>`<tr><td>${esc(dateText(a.startedAt))}</td><td>${esc(modeText(a))}<br><span class="subtle">${esc(languageText(a.language))}</span></td><td>${a.status==='submitted'?`${resultFor(test,a)?.earned??'—'} / ${test.totalMarks}`:label('In progress','未交卷')}</td><td><button class="secondary small-button" data-action="open-attempt" data-variant="${test.id}" data-attempt="${esc(a.id)}">${label(a.status==='submitted'?'Review':'Resume',a.status==='submitted'?'查看':'继续')}</button></td></tr>`).join('')}</tbody></table></div>${progress.assessments?.[test.id]?.historyTruncated?`<p class="subtle">${label('The first and most recent attempts are retained. Older attempts have been removed from this record; keep exports if you need a longer history.','保留首次与最近的作答；较早的其他作答已移出此记录。需要更长历史时，请保留导出文件。')}</p>`:''}</section>`;
  }
  function setup() {
    const meta=metas[state.baseId],test=variant(meta),active=activeFor(test.id),count=attemptsFor(test.id).filter(a=>a.status==='submitted').length,practical=meta.kind==='assignment';
    const practicalScope=practical?`<p>${label(`Software development: 25 marks. ${test.route==='ddd'?'Database':'Web'} task: 15 marks. Complete the indicated code, SQL or HTML/CSS gaps and predict test results; these structured answers are checked automatically.`,`软件开发25分，${test.route==='ddd'?'数据库':'网页'}任务15分。完成指定的代码、SQL或HTML/CSS填空，并预测测试结果；这些分步答案会自动核对。`)}</p><p class="subtle">${label('This page does not execute a complete program or submit an official assignment.','本页不运行完整程序，也不代交正式实作考核。')}</p>`:'';
    const practicalTiming=practical?`<p class="subtle">${label('With timed practice, the standard maximum is 360 minutes (six hours). The countdown runs continuously, and you may finish sooner. Choose untimed practice to work across separate sessions.','选择限时模式时，标准上限为360分钟（6小时），倒计时连续运行，可提前完成。希望分多次练习时，请选择不限时。')}</p>`:'';
    return `<div class="paper-heading"><p class="eyebrow">${practical?label('ASSIGNMENT PRACTICE','实作模拟'):label(`PAPER CHECKPOINT ${meta.number}`,`笔试第${meta.number}个测试节点`)}</p><h1>${bi(meta.title)}</h1><p>${bi(meta.description)}</p></div><div class="setup"><section class="card"><h2>${label('What this checks','本次检查什么')}</h2>${practicalScope}<ul class="coverage-list">${meta.coverage.map(x=>`<li>${bi(x)}</li>`).join('')}</ul><p>${bi(meta.prerequisites)}</p><div class="metrics"><div class="metric"><strong>${meta.minutes}</strong><span>${practical?label('standard maximum minutes','标准上限（分钟）'):label('standard minutes','标准分钟')}</span></div><div class="metric"><strong>${meta.marks}</strong><span>${label('available marks','总分')}</span></div></div><p class="subtle">${label('Suggested point in the plan','课程计划建议节点')} ${esc(meta.suggestedDate)}</p><a class="prereq-link" href="./#/materials/${String(meta.afterLesson).padStart(2,'0')}">${label('Open the linked lesson materials','打开对应课程资料')}</a>${scopeNotice()}</section><section class="card"><h2 class="setup-card-title">${label('Before you start','开始前确认')}</h2><p>${label('Student','学生')} <strong>${esc(studentName())}</strong></p><div class="setup-form">${meta.hasRoutes?`<label>${label('Chosen option','选考方向')}<select id="setup-route"><option value="wdd" ${state.route==='wdd'?'selected':''}>Web / 网页</option><option value="ddd" ${state.route==='ddd'?'selected':''}>Database / 数据库</option></select></label>`:''}</div>${active?`<div class="notice"><p>${label('Your saved attempt is still in progress. Its original time limit and language will be used.','已保存的测试尚未提交，将继续使用原来的时间限制和语言。')}</p></div><p>${esc(modeText(active))}<br>${esc(languageText(active.language))}</p><button data-action="open-attempt" data-variant="${test.id}" data-attempt="${esc(active.id)}">${label('Resume this attempt','继续这次测试')}</button>`:`<div class="setup-form"><label>${label('Timing','时间设置')}<select id="timing-select"><option value="timed" ${state.mode==='timed'?'selected':''}>${esc(practical?t('Timed assignment practice','限时实作模拟'):t('Timed paper practice','限时笔试练习'))}</option><option value="untimed" ${state.mode==='untimed'?'selected':''}>${esc(t('Untimed practice','不限时练习'))}</option></select></label>${state.mode==='timed'?`<label>${label('Time allowance','作答时长')}<select id="allowance-select"><option value="1" ${state.multiplier===1?'selected':''}>${esc(practical?t(`Standard maximum: ${meta.minutes} min`,`标准上限：${meta.minutes}分钟`):t(`Standard: ${meta.minutes} min`,`标准：${meta.minutes}分钟`))}</option><option value="1.25" ${state.multiplier===1.25?'selected':''}>${esc(t(`25% extra: ${meta.minutes*1.25} min`,`延长25%：${meta.minutes*1.25}分钟`))}</option><option value="1.5" ${state.multiplier===1.5?'selected':''}>${esc(t(`50% extra: ${meta.minutes*1.5} min`,`延长50%：${meta.minutes*1.5}分钟`))}</option></select></label>`:''}${practicalTiming}<p class="subtle">${label('Choose English in the header for exam-language practice. The language and chosen option are fixed once an attempt starts.','如需练习考试语言，在顶部选择English。开始后，本次语言和选考方向固定。')}</p><p class="subtle">${state.mode==='timed'?label('No hints or answer checking until submission. A calculator is allowed. Your saved answers are submitted automatically when time runs out.','交卷前不显示提示或答案。可以使用计算器；时间结束后，系统自动提交已保存的答案。'):label('No hints or answer checking until submission. A calculator is allowed. Untimed practice has no automatic deadline; submit when you are ready.','交卷前不显示提示或答案，可以使用计算器。不限时练习没有自动截止时间，准备好后自行交卷。')}</p>${count?`<p class="notice warning">${label('This is a retake of the same questions. It will be saved as a separate attempt.','这是同一套题的重做，将另存为一次作答。')}</p>`:''}<button data-action="start">${label(count?'Start a new attempt':practical?'Start assignment practice':'Start test',count?'开始新一次作答':practical?'开始实作模拟':'开始测试')}</button></div>`}</section></div>${historyTable(test)}`;
  }
  function stimulus(q) {
    return `${q.context?`<div class="stimulus">${bi(q.context)}</div>`:''}${q.code?`<pre class="code" tabindex="0"><code>${esc(q.code)}</code></pre>`:''}${q.table?`<div class="table-wrap"><table><thead><tr>${q.table.headers.map(h=>`<th scope="col">${bi(h)}</th>`).join('')}</tr></thead><tbody>${q.table.rows.map(row=>`<tr>${row.map(cell=>`<td>${bi(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:''}`;
  }
  function partFields(part,value) {
    if(part.type==='choice')return `<div class="choices">${part.options.map((option,i)=>`<label class="choice"><input type="radio" name="answer-${part.id}" data-part="${part.id}" value="${i}" ${value===i?'checked':''}><span class="choice-letter">${String.fromCharCode(65+i)}.</span>${bi(option)}</label>`).join('')}</div>`;
    if(part.type==='order')return `<ol class="order-list" type="A">${part.options.map(x=>`<li>${bi(x)}</li>`).join('')}</ol><p class="subtle">${label('One mark for each correct position. Use each option once.','每个正确位置得1分，每项只用一次。')}</p><div class="order-fields">${part.options.map((_,i)=>`<label>${label('Step '+(i+1),'第'+(i+1)+'步')}<select data-part="${part.id}" data-position="${i}"><option value="">${esc(t('Choose a step','选择步骤'))}</option>${part.options.map((o,j)=>`<option value="${j}" ${value?.[i]===j?'selected':''}>${String.fromCharCode(65+j)}. ${esc(text(o))}</option>`).join('')}</select></label>`).join('')}</div>`;
    const inputId='input-'+part.id;
    const printedOutput=part.match==='output'&&((part.answers||[]).some(answer=>answer.includes('\n'))||/\b(?:output|printed)\b/i.test(part.prompt?.en||''));
    const hint=printedOutput?label('Type the output, one printed line per line. Do not add quotation marks unless printed.','输入输出内容，每个输出行占一行。除非程序会打印引号，否则不加引号。'):part.match==='output'?label('Use the exact spelling requested.','按题目要求保留准确拼写。'):part.match==='code'?label('Fill only the requested gap. Code spacing is ignored; identifier spelling matters.','只填指定空格。代码间距不影响评分，标识符拼写须准确。'):part.match==='binary'?label('Enter the requested number of bits. Grouping spaces are accepted.','按要求输入相应位数，可用空格分组。'):part.match==='numeric'?label('Enter a number without units.','输入数值，不加单位。'):label('Enter the short term or token requested.','输入题目要求的简短术语或符号。');
    return `<label class="input-label" for="${inputId}">${label('Your answer','你的答案')}</label>${printedOutput?`<textarea id="${inputId}" data-part="${part.id}" rows="3" maxlength="4000" spellcheck="false" autocomplete="off">${esc(value||'')}</textarea>`:`<input class="answer-input ${part.match==='numeric'?'numeric':''} ${part.match==='code'?'code-input':''}" id="${inputId}" data-part="${part.id}" type="text" inputmode="${part.match==='numeric'?'decimal':'text'}" value="${esc(value??'')}" maxlength="4000" spellcheck="false" autocomplete="off" autocapitalize="off">`}<p class="subtle">${hint}</p>`;
  }
  function sectionTitle(test,section) {
    const marks=test.questions.filter(q=>q.section===section).flatMap(q=>q.parts).reduce((sum,p)=>sum+p.marks,0);
    if(test.kind==='assignment'||metas[test.baseId]?.kind==='assignment')return section==='core'?label('Software development — 25 marks','软件开发——25分'):section==='ddd'?label('Database task — 15 marks','数据库任务——15分'):label('Web task — 15 marks','网页任务——15分');
    if(test.baseId==='mock-1')return section==='core'?label('Section 1 — Software and Computer systems: 55 marks','第1部分——软件与计算机系统：55分'):section==='ddd'?label('Section 2 — Database: 25 marks','第2部分——数据库：25分'):label('Section 3 — Web: 25 marks','第3部分——网页：25分');
    return label(`${section==='core'?'Common core':section==='wdd'?'Web':'Database'} — ${marks} marks`,`${section==='core'?'共同部分':section==='wdd'?'网页':'数据库'}——${marks}分`);
  }
  function paper() {
    const test=currentTest(),attempt=currentAttempt(),meta=metas[test.baseId];let previousSection='';
    return `<header class="paper-heading"><p class="eyebrow">${meta.kind==='assignment'?label('ASSIGNMENT PRACTICE','实作模拟'):label('PAPER PRACTICE','笔试练习')}</p><h1>${bi(meta.title)}</h1><p class="subtle">${esc(studentName())} · ${esc(modeText(attempt))} · ${test.totalMarks} ${label('marks','分')}${test.route!=='core'?' · '+esc(routeName(test.route)):''}</p></header><div class="paper-layout"><div>${test.questions.map((q,i)=>{
      const section=(meta.kind==='assignment'||test.baseId==='mock-1'||test.baseId==='checkpoint-5')&&q.section!==previousSection?`<h2 class="section-label">${sectionTitle(test,q.section)}</h2>`:'';previousSection=q.section;
      return section+`<section class="card question-card" id="question-${q.id}"><div class="question-head"><span class="question-no">${i+1}.</span><h2>${bi(q.title)}</h2><span class="marks">${q.parts.reduce((sum,p)=>sum+p.marks,0)} ${label('marks','分')}</span></div>${stimulus(q)}${q.parts.map((part,j)=>`<fieldset class="part" id="part-${part.id}"><legend><span class="part-label">(${String.fromCharCode(97+j)})</span><span class="part-points">${part.marks} ${label('mark'+(part.marks===1?'':'s'),'分')}</span>${bi(part.prompt)}</legend><div class="part-fields">${partFields(part,attempt.responses[part.id]?.value)}</div></fieldset>`).join('')}</section>`;
    }).join('')}<section class="card paper-bottom"><div><strong>${label('Ready to review your work?','准备好检查答案了吗？')}</strong><p class="subtle">${label('You can change answers until you submit or time runs out.','交卷或时间结束前，可以修改答案。')}</p></div><button data-action="submit">${label('Submit and mark','交卷并评分')}</button></section></div><aside class="card paper-sidebar"><div class="timer-label">${label(attempt.mode==='timed'?'Time remaining':'Practice mode',attempt.mode==='timed'?'剩余时间':'练习模式')}</div><div class="timer-value" id="timer" role="timer" aria-live="off">${attempt.mode==='timed'?clock(E.remainingMs(attempt)):label('No limit','不限时')}</div><p class="subtle" id="answered-count">${completedCount(test,attempt)} / ${test.parts.length} ${label('parts answered','小题已作答')}</p><nav class="question-jumps" aria-label="${esc(t('Question navigation','题目导航'))}">${test.questions.map((q,i)=>`<a href="#question-${q.id}" data-question-link="${q.id}" class="${q.parts.every(p=>complete(p,attempt.responses[p.id]?.value))?'answered':''}" aria-label="${esc(t('Question '+(i+1),'第'+(i+1)+'题'))}">${i+1}</a>`).join('')}</nav><div class="actions"><button data-action="submit">${label('Submit and mark','交卷并评分')}</button></div><p class="saved-indicator" id="save-indicator">${label('Answers save on this device','答案保存在此设备')}</p><p class="subtle">${attempt.mode==='timed'?label('Leaving this page does not pause the timer.','离开页面不会暂停计时。'):label('Untimed practice: save your work and return when ready.','不限时练习：保存后可随时回来继续。')}</p></aside></div>`;
  }
  function answerText(part,value) {
    if(part.type==='choice')return Number.isInteger(value)&&part.options[value]?text(part.options[value]):t('No answer','未作答');
    if(part.type==='order')return Array.isArray(value)?value.map((v,i)=>(i+1)+'. '+(part.options[v]?text(part.options[v]):t('Blank','空白'))).join('\n'):t('No answer','未作答');
    return E.answered(value)?String(value):t('No answer','未作答');
  }
  function modelText(part) {
    if(part.modelAnswer)return text(part.modelAnswer);
    return part.type==='input'?part.answers[0]:answerText(part,part.correct);
  }
  function report() {
    const test=currentTest(),attempt=currentAttempt(),meta=metas[test.baseId],result=resultFor(test,attempt);
    if(!result)return `<div class="empty">${label('This older result cannot be displayed. Your record can still be exported.','此旧版结果无法显示，仍可导出记录。')}</div>`;
    const areas={};for(const part of test.parts){const key=part.topic.split('-')[0];areas[key] ||= {earned:0,total:0};areas[key].earned+=result.parts[part.id]?.earned||0;areas[key].total+=part.marks;}
    const names={sdd:{en:'Software development',zh:'软件开发'},sys:{en:'Computer systems',zh:'计算机系统'},web:{en:'Web development',zh:'网页开发'},db:{en:'Database development',zh:'数据库开发'}};
    const missed=Object.entries(result.topics).filter(([,r])=>r.earned<r.total).sort((a,b)=>(a[1].earned/a[1].total)-(b[1].earned/b[1].total));
    const used=Math.max(0,attempt.submittedAt-attempt.startedAt);
    const first=attemptsFor(test.id).filter(a=>a.status==='submitted').at(-1);
    return `<div class="result-hero"><div class="score">${result.earned}<small> / ${result.total}</small></div><div class="result-summary"><p class="eyebrow">${meta.kind==='assignment'?label('ASSIGNMENT PRACTICE RESULT','实作模拟结果'):label('PAPER PRACTICE RESULT','笔试练习结果')}</p><h1>${bi(meta.title)}</h1><p>${Math.round(result.earned/result.total*100)}% · ${esc(studentName())}${test.route!=='core'?' · '+esc(routeName(test.route)):''}</p><p>${esc(modeText(attempt))} · ${esc(languageText(attempt.language))} · ${label('Time used','用时')} ${clock(used)}</p><p>${attempt.reason==='timeout'?label('Time ended. The answers saved before the deadline were marked.','时间已结束，系统已批改截止前保存的答案。'):label('Submitted','已交卷')} ${esc(dateText(attempt.submittedAt))}</p></div></div><div class="actions"><button class="secondary" data-action="back-setup">${label('All attempts for this test','查看本测试全部记录')}</button><button class="secondary" data-action="export">${label('Export student record','导出学生记录')}</button><button class="secondary" data-action="print">${label('Print result','打印结果')}</button></div>${scopeNotice()}${first&&first.id!==attempt.id?`<p class="subtle">${label('First submitted score','首次提交成绩')} ${resultFor(test,first)?.earned??'—'}/${test.totalMarks} (${esc(modeText(first))}, ${esc(languageText(first.language))}). ${label('This later attempt used the same questions.','这次后续作答使用同一套题。')}</p>`:''}<div class="breakdown">${Object.entries(areas).map(([key,value])=>`<section class="card"><h3>${bi(names[key]||{en:key,zh:key})}</h3><strong>${value.earned} <small>/ ${value.total}</small></strong><div class="bar"><span style="width:${value.earned/value.total*100}%"></span></div></section>`).join('')}</div><section class="card"><h2>${label('Choose the next revision step','选择下一步复习重点')}</h2>${missed.length?`<p class="subtle">${label('Open the linked topic, practise it, then use a fresh question with your tutor to check understanding.','打开对应知识点并练习，再和老师用一道新题检查理解。')}</p><div class="topic-links">${missed.slice(0,8).map(([topic,r])=>`<a href="./#/lesson/${esc(topic)}/learn">${bi(topicMap[topic]?.title||{en:topic,zh:topic})} <small>${r.earned}/${r.total}</small></a>`).join('')}</div>`:`<p>${label('Every marked part is correct. Check retention later with a new task, then continue to the next stage.','所有评分小题均正确。之后用新任务检查是否记住，再进入下一阶段。')}</p>`}</section><div class="review-tools"><h2>${label('Your answers and explanations','作答与解析')}</h2><label><input id="missed-only" type="checkbox" ${state.missedOnly?'checked':''}>${label('Show missed marks only','只看失分题')}</label></div>${test.questions.map((q,i)=>{
      const parts=state.missedOnly?q.parts.filter(p=>!result.parts[p.id]?.correct):q.parts;if(!parts.length)return '';
      return `<section class="card question-card"><div class="question-head"><span class="question-no">${i+1}.</span><h3>${bi(q.title)}</h3></div>${stimulus(q)}${parts.map(part=>{const r=result.parts[part.id]||{earned:0,total:part.marks,correct:false};return `<section class="review-part ${r.correct?'correct':r.earned?'partial':'incorrect'}"><span class="outcome">${r.earned} / ${r.total} — ${r.correct?label('Correct','正确'):r.earned?label('Partial credit','部分得分'):label('Revisit this step','复习这一步')}</span><h4>${bi(part.prompt)}</h4><p class="subtle">${label('Your saved answer','你保存的答案')}</p><div class="response-text">${esc(answerText(part,attempt.responses[part.id]?.value))}</div><div class="answer-review"><strong>${label('Model answer','参考答案')}</strong><div class="response-text">${esc(modelText(part))}</div><p>${bi(part.explanation)}</p>${part.type==='input'&&part.answers.length>1?`<details><summary>${label('Other accepted short forms','其他可接受的简短写法')}</summary><div class="response-text">${esc(part.answers.slice(1).join('\n'))}</div></details>`:''}</div><a class="review-links" href="./#/lesson/${part.topic}/learn">${label('Review this topic','复习对应知识点')}</a></section>`;}).join('')}</section>`;
    }).join('')}`;
  }
  function render(focus=false) {
    settleExpired();
    if(state.view==='attempt'&&currentAttempt()?.status==='submitted')state.view='report';
    if(['attempt','report'].includes(state.view)&&(!currentTest()||!currentAttempt()))state.view=state.baseId?'setup':'hub';
    const body=state.view==='hub'?hub():state.view==='setup'?setup():state.view==='attempt'?paper():report();
    app.innerHTML=header()+`<main class="shell" id="assessment-main" tabindex="-1"><nav class="breadcrumb"><a href="./#/materials">${label('Lesson materials','课程资料')}</a><button class="quiet" data-action="hub">${label('All assessment practice','全部考核练习')}</button></nav>${storageWarning?`<div class="notice warning">${esc(storageWarning)}</div>`:''}${body}${footer()}</main>`;
    document.documentElement.lang=language()==='zh'?'zh-CN':'en';
    document.title=(state.baseId?text(metas[state.baseId].title):t('Assessment practice','考核练习'))+' — N5 One Step';
    if(focus){document.getElementById('assessment-main').focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
  }
  function showAttempt(testId,id) {
    if(!mergeLatest()){render(true);return;}
    const test=tests[testId],attempt=progress.assessments?.[testId]?.attempts?.[id];if(!test||!attempt)return;
    state.variantId=testId;state.baseId=test.baseId;state.attemptId=id;state.route=test.route==='core'?state.route:test.route;state.missedOnly=false;
    state.view=attempt.status==='submitted'?'report':'attempt';
    if(!sameVersion(attempt,test)&&attempt.status!=='submitted'){toast(t('This saved draft uses an older question version. Start a new attempt.','此未提交作答属于旧题目版本，请开始新一次作答。'));state.view='setup';}
    const url=new URL(location.href);url.searchParams.set('test',test.baseId);url.hash='';history.replaceState({},'',url);render(true);
  }
  function start() {
    if(!mergeLatest()){render(true);return;}
    const test=variant(metas[state.baseId]),active=activeFor(test.id);if(active){showAttempt(test.id,active.id);return;}
    const attempt=E.createAttempt(test,{mode:state.mode,timeMultiplier:state.multiplier,language:progress.settings.language});
    state.variantId=test.id;state.attemptId=attempt.id;state.view='attempt';state.missedOnly=false;
    storeAttempt(attempt);render(true);
  }
  function updateResponse(element) {
    if(!running()||!element.dataset.part)return;
    if(!mergeLatest()||!running()){render(true);return;}
    const test=currentTest(),attempt=currentAttempt(),part=test.parts.find(p=>p.id===element.dataset.part);if(!part)return;
    let value;
    if(part.type==='choice')value=Number(element.value);
    else if(part.type==='order'){
      const position=Number(element.dataset.position),picked=element.value===''?null:Number(element.value);
      value=Array.isArray(attempt.responses[part.id]?.value)?attempt.responses[part.id].value.slice():Array(part.options.length).fill(null);
      value=value.map((v,i)=>i!==position&&v===picked?null:v);value[position]=picked;
      document.querySelectorAll(`select[data-part="${part.id}"]`).forEach(node=>{const v=value[Number(node.dataset.position)];node.value=v===null?'':String(v);});
    }else value=element.value;
    const next=E.setAnswer(test,attempt,part.id,value,Date.now());storeAttempt(next);
    if(!running()||currentAttempt()?.status==='submitted'){state.view=currentAttempt()?'report':state.baseId?'setup':'hub';render(true);return;}
    updateIndicators();
  }
  function updateIndicators() {
    if(!running())return;const test=currentTest(),attempt=currentAttempt();
    const count=document.getElementById('answered-count');if(count)count.innerHTML=`${completedCount(test,attempt)} / ${test.parts.length} ${label('parts answered','小题已作答')}`;
    for(const q of test.questions){const link=document.querySelector(`[data-question-link="${q.id}"]`);if(link)link.classList.toggle('answered',q.parts.every(p=>complete(p,attempt.responses[p.id]?.value)));}
    const saved=document.getElementById('save-indicator');if(saved)saved.textContent=storageWarning||t('Saved on this device','已保存在此设备');
  }
  function syncVisibleResponses() {
    if(!running())return;
    const attempt=currentAttempt();
    for(const part of currentTest().parts){
      const value=attempt.responses[part.id]?.value;
      document.querySelectorAll(`[data-part="${part.id}"]`).forEach(node=>{
        if(part.type==='choice'){node.checked=value===Number(node.value);return;}
        const next=part.type==='order'?(Number.isInteger(value?.[Number(node.dataset.position)])?String(value[Number(node.dataset.position)]):''):String(value??'');
        if(node.value===next)return;
        const focused=document.activeElement===node,start=focused?node.selectionStart:null,end=focused?node.selectionEnd:null;
        node.value=next;
        if(focused&&typeof start==='number'&&typeof node.setSelectionRange==='function')node.setSelectionRange(Math.min(start,next.length),Math.min(end,next.length));
      });
    }
  }
  function confirmSubmit() {
    if(!running())return;
    if(!mergeLatest()||!running()){render(true);return;}
    syncVisibleResponses();
    const test=currentTest(),attempt=currentAttempt(),blanks=test.parts.length-completedCount(test,attempt),dialog=document.getElementById('assessment-dialog');
    dialog.innerHTML=`<h2 id="dialog-title">${label('Submit this attempt?','提交这次作答吗？')}</h2><p>${blanks?label(`${blanks} parts are incomplete. They will earn only the marks supported by your saved answers.`,`${blanks}个小题尚未完整作答，将按已保存的内容评分。`):label('Every part has a response. Your answers will be locked after submission.','每个小题都已作答。提交后，本次答案将锁定。')}</p><p class="subtle">${currentAttempt().mode==='timed'?label('The timer continues while this message is open.','此提示打开时仍继续计时。'):label('This is untimed practice. Choose Keep working to return to your answers.','本次为不限时练习，可选择继续作答返回答案页。')}</p><div class="actions"><button class="secondary" data-dialog="cancel">${label('Keep working','继续作答')}</button><button data-dialog="submit">${label('Submit and mark','交卷并评分')}</button></div>`;
    dialog.showModal();dialog.querySelector('[data-dialog="cancel"]').focus();
  }
  function exportRecord() {
    save();const payload=school.exportStudent(school.activeId,progress),blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`N5-student-${school.activeId.slice(-8)}-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  app.addEventListener('click',event=>{
    const button=event.target.closest('[data-action]');if(!button)return;const action=button.dataset.action;
    try{
      if(action==='hub')changePage(null);
      if(action==='open-test')changePage(button.dataset.test);
      if(action==='start')start();
      if(action==='open-attempt')showAttempt(button.dataset.variant,button.dataset.attempt);
      if(action==='submit')confirmSubmit();
      if(action==='back-setup'){state.view='setup';render(true);}
      if(action==='export')exportRecord();
      if(action==='print')window.print();
    }catch(error){toast(t('That action could not be completed. Your saved record is unchanged; export it before leaving.','操作未能完成。已保存的记录保持不变，离开前可先导出。'));}
  });
  app.addEventListener('input',event=>{if(event.target.matches('input[data-part]:not([type="radio"]),textarea[data-part]'))updateResponse(event.target);});
  app.addEventListener('change',event=>{
    const node=event.target;
    if(node.matches('input[type="radio"][data-part],select[data-part]')){updateResponse(node);return;}
    if(node.id==='student-select'&&!running()){save();progress=school.select(node.value);state.route=progress.settings.route;state.view=state.baseId?'setup':'hub';state.attemptId=null;render(true);}
    if(node.id==='language-select'&&!running()){progress.settings.language=node.value;progress.settings.chinese=node.value!=='en';save();render();}
    if(node.id==='hub-route'||node.id==='setup-route'){state.route=node.value==='ddd'?'ddd':'wdd';progress.settings.route=state.route;save();render();}
    if(node.id==='timing-select'){state.mode=node.value;render();}
    if(node.id==='allowance-select'){state.multiplier=Number(node.value);}
    if(node.id==='missed-only'){const top=window.scrollY;state.missedOnly=node.checked;render();window.scrollTo({top,behavior:'instant'});document.getElementById('missed-only')?.focus({preventScroll:true});}
  });
  document.getElementById('assessment-dialog').addEventListener('click',event=>{
    const button=event.target.closest('[data-dialog]');if(!button)return;document.getElementById('assessment-dialog').close();
    if(button.dataset.dialog==='submit'&&running()){
      if(!mergeLatest()||!running()){render(true);return;}
      storeAttempt(E.submitAttempt(currentTest(),currentAttempt(),Date.now()));
      if(currentAttempt()?.status==='submitted')state.view='report';render(true);
    }
  });
  window.addEventListener('popstate',()=>{const base=new URLSearchParams(location.search).get('test');state.baseId=metas[base]?base:null;state.view=state.baseId?'setup':'hub';state.attemptId=null;render(true);});
  window.addEventListener('storage',event=>{
    if(event.key!==school.storageKey(school.activeId)||!event.newValue)return;
    try{
      const next=C.validateProgress(JSON.parse(event.newValue),lessons);
      if(next.resetAt>progress.resetAt){progress=next;resetView();toast(t('The student record was reset in another tab.','另一标签页已清空此学生记录。'));render(true);return;}
      if(next.resetAt===progress.resetAt){progress=C.mergeProgress(progress,next,lessons);const wasRunning=running();if(state.view==='attempt'&&currentAttempt()?.status==='submitted'){state.view='report';closeSubmitDialog();render(true);}else if(wasRunning){syncVisibleResponses();updateIndicators();}else render();}
    }catch(error){/* Ignore unrelated malformed external storage events. */}
  });
  let warnedFive=false,warnedOne=false,warnedAttempt=null;
  function tick() {
    const wasRunning=running();const changed=settleExpired();
    if(wasRunning&&currentAttempt()?.status==='submitted'){state.view='report';closeSubmitDialog();render(true);toast(currentAttempt().reason==='timeout'?t('Time is up. Your saved answers have been marked.','时间已到，已保存的答案已完成评分。'):t('This attempt was submitted in another tab.','这次作答已在另一标签页提交。'));return;}
    if(changed&&!running())render();
    if(!running())return;
    const warningKey=school.activeId+':'+state.variantId+':'+state.attemptId;
    if(warnedAttempt!==warningKey){warnedAttempt=warningKey;warnedFive=false;warnedOne=false;}
    syncVisibleResponses();updateIndicators();
    const remaining=E.remainingMs(currentAttempt());if(remaining===null)return;
    const timer=document.getElementById('timer');if(timer){timer.textContent=clock(remaining);timer.classList.toggle('urgent',remaining<=60000);}
    if(remaining<=300000&&!warnedFive){warnedFive=true;toast(t('Five minutes or less remaining. Check unanswered parts.','剩余时间不超过5分钟，请检查未作答的小题。'));}
    if(remaining<=60000&&!warnedOne){warnedOne=true;toast(t('One minute or less remaining. Saved answers submit automatically.','剩余时间不超过1分钟，系统将自动提交已保存的答案。'));}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
  window.addEventListener('pageshow',tick);
  setInterval(tick,1000);
  render();
})();
