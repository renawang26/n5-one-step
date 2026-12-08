(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.N5Core = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SCHEMA = 1;
  const MODULES = ['sdd', 'sys', 'wdd', 'ddd', 'exam'];
  function freshProgress() {
    return {schemaVersion: SCHEMA, resetAt: 0, settings: {chinese: true, language: 'both', route: 'wdd'}, lessons: {}, classroom: {}, assessments: {}, updatedAt: 0};
  }
  const MAX_ASSESSMENT_ATTEMPTS = 30;
  const assessmentObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const assessmentId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value) && !['constructor','prototype','__proto__'].includes(value);
  function stableAssessmentJSON(value) {
    if (Array.isArray(value)) return '[' + value.map(stableAssessmentJSON).join(',') + ']';
    if (assessmentObject(value)) return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableAssessmentJSON(value[key])).join(',') + '}';
    return JSON.stringify(value);
  }
  function cleanAssessmentResult(raw) {
    if (!assessmentObject(raw) || !assessmentObject(raw.parts)) return null;
    const parts = {}, topics = {};
    let earned = 0, total = 0;
    for (const [id, part] of Object.entries(raw.parts).slice(0, 200)) {
      if (!assessmentId(id) || !assessmentObject(part) || !Number.isInteger(part.total) || part.total < 1 || part.total > 20 || !Number.isInteger(part.earned) || part.earned < 0 || part.earned > part.total) continue;
      parts[id] = {earned: part.earned, total: part.total, correct: part.earned === part.total, answered: part.answered === true};
      earned += part.earned; total += part.total;
    }
    if (!total || total > 500) return null;
    if (assessmentObject(raw.topics)) for (const [id, topic] of Object.entries(raw.topics).slice(0, 100)) {
      if (!assessmentId(id) || !assessmentObject(topic) || !Number.isInteger(topic.total) || topic.total < 1 || topic.total > total || !Number.isInteger(topic.earned) || topic.earned < 0 || topic.earned > topic.total) continue;
      topics[id] = {earned: topic.earned, total: topic.total};
    }
    // A malformed topic summary must not contradict the retained part totals.
    const topicTotals = Object.values(topics).reduce((sum, topic) => ({earned: sum.earned + topic.earned, total: sum.total + topic.total}), {earned: 0, total: 0});
    return {earned, total, parts, topics: topicTotals.earned === earned && topicTotals.total === total ? topics : {}};
  }
  function cleanAssessmentAttempt(raw, id, testId, resetAt) {
    if (!assessmentObject(raw) || !assessmentId(id) || raw.id !== id || raw.testId !== testId) return null;
    if (!['timed','untimed'].includes(raw.mode) || ![1,1.25,1.5].includes(raw.timeMultiplier) || !['in-progress','submitted'].includes(raw.status)) return null;
    if (!Number.isFinite(raw.startedAt) || raw.startedAt < resetAt || raw.startedAt < 0 || raw.startedAt > Date.now() + 86400000) return null;
    if (!Number.isFinite(raw.durationMs) || raw.durationMs < 60000 || raw.durationMs > 32400000) return null;
    if (!(Number.isInteger(raw.version) && raw.version > 0 && raw.version < 100000) && !(typeof raw.version === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,39}$/.test(raw.version))) return null;
    const startedAt = raw.startedAt;
    const deadlineAt = raw.mode === 'untimed' ? null : raw.deadlineAt;
    if (raw.mode === 'timed' && (!Number.isFinite(deadlineAt) || deadlineAt <= startedAt || deadlineAt > startedAt + raw.durationMs)) return null;
    const submitted = raw.status === 'submitted';
    if (submitted && (!Number.isFinite(raw.submittedAt) || raw.submittedAt < startedAt || raw.submittedAt > Date.now() + 86400000)) return null;
    const submittedAt = submitted ? Math.min(raw.submittedAt, deadlineAt === null ? Infinity : deadlineAt) : 0;
    const timeLimit = submitted ? submittedAt : Date.now() + 86400000;
    const responses = {};
    if (assessmentObject(raw.responses)) for (const [partId, response] of Object.entries(raw.responses).slice(0, 200)) {
      if (!assessmentId(partId) || !assessmentObject(response) || !Number.isFinite(response.updatedAt) || response.updatedAt < startedAt || response.updatedAt > timeLimit || (deadlineAt !== null && response.updatedAt >= deadlineAt)) continue;
      let value;
      if (response.value === null) value = null;
      else if (typeof response.value === 'string') value = response.value.slice(0, 4000);
      else if (Number.isInteger(response.value) && response.value >= 0 && response.value < 200) value = response.value;
      else if (Array.isArray(response.value) && response.value.length <= 30 && response.value.every(item => item === null || (Number.isInteger(item) && item >= 0 && item < 200))) value = response.value.slice();
      else continue;
      responses[partId] = {value, updatedAt: response.updatedAt};
    }
    const responseTime = Math.max(startedAt, ...Object.values(responses).map(response => response.updatedAt));
    const updatedAt = submitted ? submittedAt : Math.max(responseTime, Number.isFinite(raw.updatedAt) && raw.updatedAt >= startedAt ? Math.min(raw.updatedAt, Date.now() + 86400000) : startedAt);
    return {id, testId, version: raw.version, mode: raw.mode, timeMultiplier: raw.timeMultiplier, language: ['en','zh','both'].includes(raw.language) ? raw.language : 'both', status: raw.status, startedAt, deadlineAt, durationMs: raw.durationMs, updatedAt, submittedAt, reason: submitted ? (deadlineAt !== null && submittedAt >= deadlineAt ? 'timeout' : 'manual') : '', responses, result: submitted ? cleanAssessmentResult(raw.result) : null};
  }
  function retainAssessmentAttempts(entry) {
    const values = Object.values(entry.attempts).sort((a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id));
    if (values.length <= MAX_ASSESSMENT_ATTEMPTS) return entry;
    const retained = [values[0], ...values.slice(-(MAX_ASSESSMENT_ATTEMPTS - 1))];
    return {attempts: Object.fromEntries(retained.map(attempt => [attempt.id, attempt])), historyTruncated: true};
  }
  function validateAssessments(raw, resetAt = 0) {
    const assessments = {};
    if (!assessmentObject(raw)) return assessments;
    for (const [testId, record] of Object.entries(raw).slice(0, 60)) {
      if (!assessmentId(testId) || !assessmentObject(record) || !assessmentObject(record.attempts)) continue;
      const entry = {attempts: {}, historyTruncated: record.historyTruncated === true};
      for (const [id, rawAttempt] of Object.entries(record.attempts).slice(0, 1000)) {
        const attempt = cleanAssessmentAttempt(rawAttempt, id, testId, resetAt);
        if (attempt) entry.attempts[id] = attempt;
      }
      if (Object.keys(record.attempts).length > 1000) entry.historyTruncated = true;
      assessments[testId] = retainAssessmentAttempts(entry);
    }
    return assessments;
  }
  function mergeAssessmentAttempt(a, b) {
    // Submission closes the attempt: a newer draft cannot rewrite its answers.
    if (a.status === 'submitted' || b.status === 'submitted') {
      if (a.status !== 'submitted') return b;
      if (b.status !== 'submitted') return a;
      if (a.submittedAt !== b.submittedAt) return a.submittedAt < b.submittedAt ? a : b;
      return stableAssessmentJSON(a) <= stableAssessmentJSON(b) ? a : b;
    }
    // Identifiers name one attempt with fixed timing and mode. Conflicting
    // imported metadata must not extend a deadline or change the scoring set.
    const identity = attempt => JSON.stringify([attempt.testId, String(attempt.version), attempt.mode, attempt.timeMultiplier, attempt.startedAt, attempt.deadlineAt, attempt.durationMs]);
    if (identity(a) !== identity(b)) {
      if (a.startedAt !== b.startedAt) return a.startedAt < b.startedAt ? a : b;
      if (a.deadlineAt !== b.deadlineAt) return (a.deadlineAt === null ? Infinity : a.deadlineAt) <= (b.deadlineAt === null ? Infinity : b.deadlineAt) ? a : b;
      return stableAssessmentJSON(a) <= stableAssessmentJSON(b) ? a : b;
    }
    const next = {...a, updatedAt: Math.max(a.updatedAt, b.updatedAt), responses: {...a.responses}};
    for (const [id, response] of Object.entries(b.responses)) {
      const existing = next.responses[id];
      if (!existing || response.updatedAt > existing.updatedAt || (response.updatedAt === existing.updatedAt && stableAssessmentJSON(response) < stableAssessmentJSON(existing))) next.responses[id] = response;
    }
    return next;
  }
  function mergeAssessments(current, incoming) {
    const result = {...current};
    for (const [testId, entry] of Object.entries(incoming)) {
      if (!result[testId]) { result[testId] = entry; continue; }
      const existing = result[testId];
      const next = {attempts: {...existing.attempts}, historyTruncated: existing.historyTruncated || entry.historyTruncated};
      for (const [id, attempt] of Object.entries(entry.attempts)) next.attempts[id] = next.attempts[id] ? mergeAssessmentAttempt(next.attempts[id], attempt) : attempt;
      result[testId] = retainAssessmentAttempts(next);
    }
    return result;
  }
  function coreQuestions(lesson) { return lesson.questions.slice(0, Number.isInteger(lesson.coreQuestionCount) && lesson.coreQuestionCount > 0 ? lesson.coreQuestionCount : lesson.questions.length); }
  function extensionQuestions(lesson) { return lesson.questions.slice(coreQuestions(lesson).length); }
  function dueReview(progress, lessons, now = Date.now()) {
    const pool=[];
    for(const lesson of lessons) for(const question of lesson.questions){const r=progress.lessons[lesson.id]?.questions[question.id];if(r && !r.needsReview && r.resolved && now-r.lastAt>=3*86400000)pool.push({lesson,question,lastAt:r.lastAt});}
    return pool.sort((a,b)=>a.lastAt-b.lastAt);
  }
  function shuffle(values, random = Math.random) {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function normalise(value, mode) {
    const raw = String(value == null ? '' : value).trim().replace(/\r\n/g, '\n');
    if (mode === 'numeric') {
      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)) return null;
      const number = Number(raw);
      return Number.isFinite(number) ? number : null;
    }
    if (mode === 'casefold') return raw.toLocaleLowerCase('en-GB').replace(/\s+/g, ' ');
    if (mode === 'code') {
      // Ignore spacing between tokens, preserving whitespace inside quoted strings.
      const tokens = raw.match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[A-Za-z_]\w*|\d+(?:\.\d+)?|==|!=|<=|>=|\*\*|\/\/|[^\s]/g) || [];
      return JSON.stringify(tokens);
    }
    return raw;
  }
  function sameArray(a, b) { return a.length === b.length && a.every((v, i) => v === b[i]); }
  function grade(question, answer) {
    if (question.type === 'explain') return null;
    if (question.type === 'choice') return Number.isInteger(answer) && answer === question.correct;
    if (question.type === 'multi') {
      if (!Array.isArray(answer) || answer.some(v => !Number.isInteger(v))) return false;
      return sameArray([...new Set(answer)].sort((a,b) => a-b), question.correct.slice().sort((a,b) => a-b));
    }
    if (question.type === 'order') return Array.isArray(answer) && sameArray(answer, question.correct);
    if (question.type === 'input') {
      const actual = normalise(answer, question.match);
      return actual !== null && question.answers.some(v => {
        const expected = normalise(v, question.match);
        return question.match === 'numeric' ? Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected)) : actual === expected;
      });
    }
    return false;
  }
  function lessonRecord(progress, id) {
    if (!progress.lessons[id]) progress.lessons[id] = {visitedAt: 0, learnedAt: 0, completedAt: 0, note: '', noteAt: 0, questions: {}};
    return progress.lessons[id];
  }
  function visit(progress, id, now = Date.now()) {
    const entry = lessonRecord(progress, id);
    entry.visitedAt = now; progress.updatedAt = now;
    return entry;
  }
  function record(progress, lesson, question, outcome, now = Date.now()) {
    const entry = visit(progress, lesson.id, now);
    const old = entry.questions[question.id];
    const self = outcome.kind === 'self';
    const correct = outcome.correct === true;
    const assisted = Boolean(outcome.assisted);
    const item = {
      attempts: (old ? old.attempts : 0) + 1,
      // Zero means the first time is unknown in a legacy multi-attempt record.
      firstAt: old ? (Object.prototype.hasOwnProperty.call(old, 'firstAt') ? old.firstAt : (old.attempts === 1 ? old.lastAt : 0)) : now,
      firstCorrect: old ? old.firstCorrect : (!self && correct),
      firstAssisted: old ? old.firstAssisted : assisted,
      lastCorrect: correct,
      lastAssisted: assisted,
      selfChecked: self || Boolean(old && old.selfChecked),
      kind: self ? 'self' : 'objective',
      resolved: Boolean((old && old.resolved) || correct || outcome.revealed || self),
      needsReview: !correct || assisted,
      lastAt: now,
      response: typeof outcome.response === 'string' ? outcome.response.slice(0, 4000) : ''
    };
    entry.questions[question.id] = item;
    if (coreQuestions(lesson).every(q => entry.questions[q.id] && entry.questions[q.id].resolved)) entry.completedAt = entry.completedAt || now;
    progress.updatedAt = now;
    return item;
  }
  function status(progress, lesson) {
    const entry = progress.lessons[lesson.id];
    if (!entry) return 'new';
    const allDone = coreQuestions(lesson).every(q => entry.questions[q.id] && entry.questions[q.id].resolved);
    if (!allDone) return 'learning';
    return lesson.questions.some(q => entry.questions[q.id]?.needsReview) ? 'review' : 'complete';
  }
  function routeLessons(lessons, route) { return lessons.filter(l => l.module !== (route === 'ddd' ? 'wdd' : 'ddd')); }
  function reviewQueue(progress, lessons) {
    const list = [];
    for (const lesson of lessons) for (const question of lesson.questions) {
      const item = progress.lessons[lesson.id]?.questions[question.id];
      if (item?.needsReview) list.push({lesson, question, lastAt: item.lastAt});
    }
    return list.sort((a,b) => a.lastAt - b.lastAt);
  }
  function stats(progress, lessons) {
    let complete = 0, started = 0, checked = 0, firstCorrect = 0, objective = 0, selfChecks = 0;
    for (const lesson of lessons) {
      const state = status(progress, lesson);
      if (state !== 'new') started++;
      if (state === 'complete' || state === 'review') complete++;
      const entry = progress.lessons[lesson.id];
      for (const question of lesson.questions) {
        const item = entry?.questions[question.id];
        if (!item) continue;
        checked++;
        if (question.type === 'explain') { if (item.selfChecked) selfChecks++; }
        else { objective++; if (item.firstCorrect && !item.firstAssisted) firstCorrect++; }
      }
    }
    return {complete, started, checked, firstCorrect, objective, selfChecks, review: reviewQueue(progress, lessons).length, total: lessons.length};
  }
  function nextLesson(progress, lessons) {
    return lessons.find(l => status(progress, l) === 'learning') || lessons.find(l => status(progress,l) === 'new') || lessons.find(l => status(progress,l) === 'review') || lessons[0];
  }
  function binaryBits(number, width = 8) {
    if (!Number.isInteger(number) || number < 0 || number >= 2 ** width) throw new Error('Value outside bit range.');
    return number.toString(2).padStart(width, '0').split('').map(Number);
  }
  function binaryValue(bits) { return bits.reduce((value, bit) => value * 2 + Number(bit), 0); }
  function traceTotal(values) {
    if (!Array.isArray(values) || !values.length || values.length > 12 || values.some(v => !Number.isFinite(v))) throw new Error('Use 1–12 finite numbers.');
    let total = 0;
    return values.map((value, index) => ({index, value, before: total, total: total += value}));
  }
  function validateProgress(raw, lessons) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.schemaVersion !== SCHEMA || !raw.lessons || typeof raw.lessons !== 'object' || Array.isArray(raw.lessons)) throw new Error('This is not a supported N5 One Step progress file.');
    const clean = freshProgress();
    clean.settings.chinese = raw.settings?.chinese !== false;
    clean.settings.language = ['en','zh','both'].includes(raw.settings?.language) ? raw.settings.language : 'both';
    clean.settings.route = raw.settings?.route === 'ddd' ? 'ddd' : 'wdd';
    const time = v => Number.isFinite(v) && v >= 0 ? Math.min(v, Date.now() + 86400000) : 0;
    clean.updatedAt = time(raw.updatedAt);
    clean.resetAt = time(raw.resetAt);
    clean.assessments = validateAssessments(raw.assessments, clean.resetAt);
    if(raw.classroom && typeof raw.classroom==='object' && !Array.isArray(raw.classroom)){
      for(const [id,item] of Object.entries(raw.classroom).slice(0,60)){
        if(!/^(0[1-9]|1[0-9]|2[0-2])[wd]?$/.test(id)||!item||typeof item!=='object'||Array.isArray(item))continue;
        const entry={visitedAt:time(item.visitedAt),updatedAt:time(item.updatedAt),lastSlide:Math.max(0,Math.min(200,Number.isInteger(item.lastSlide)?item.lastSlide:0)),answers:{}};
        for(const [qid,a] of Object.entries(item.answers||{}).slice(0,80)){
          if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(qid)||!a||typeof a!=='object'||Array.isArray(a))continue;
          entry.answers[qid]={response:typeof a.response==='string'?a.response.slice(0,2000):'',firstResponse:typeof a.firstResponse==='string'?a.firstResponse.slice(0,2000):'',
            attempts:Math.max(0,Math.min(100000,Number.isInteger(a.attempts)?a.attempts:0)),firstAt:time(a.firstAt),lastAt:time(a.lastAt),
            firstAssisted:a.firstAssisted===true,helpSeen:a.helpSeen===true,revealed:a.revealed===true,
            firstCorrect:typeof a.firstCorrect==='boolean'?a.firstCorrect:null,correct:typeof a.correct==='boolean'?a.correct:null};
        }
        clean.classroom[id]=entry;
      }
    }
    for (const lesson of lessons) {
      if (!Object.prototype.hasOwnProperty.call(raw.lessons, lesson.id)) continue;
      const incoming = raw.lessons[lesson.id];
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw new Error('A lesson entry is invalid.');
      const entry = {visitedAt: time(incoming.visitedAt), learnedAt: time(incoming.learnedAt), completedAt: time(incoming.completedAt), note: typeof incoming.note === 'string' ? incoming.note.slice(0, 4000) : '', noteAt: time(incoming.noteAt), questions: {}};
      for (const question of lesson.questions) {
        const item = incoming.questions?.[question.id];
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        if (!Number.isInteger(item.attempts) || item.attempts < 1 || item.attempts > 100000) continue;
        const lastAt = time(item.lastAt);
        const suppliedFirstAt = time(item.firstAt);
        // An explicit zero remains unknown. Only an old one-attempt record can
        // safely infer its first timestamp from the last timestamp.
        const firstAt = Object.prototype.hasOwnProperty.call(item, 'firstAt')
          ? (suppliedFirstAt <= lastAt ? suppliedFirstAt : 0)
          : (item.attempts === 1 ? lastAt : 0);
        entry.questions[question.id] = {
          attempts: item.attempts, firstAt, firstCorrect: item.firstCorrect === true,
          firstAssisted: item.firstAssisted === true, lastCorrect: item.lastCorrect === true,
          lastAssisted: item.lastAssisted === true, selfChecked: question.type === 'explain' && item.selfChecked === true,
          kind: question.type === 'explain' ? 'self' : 'objective', resolved: item.resolved === true,
          needsReview: item.needsReview === true, lastAt,
          response: typeof item.response === 'string' ? item.response.slice(0, 4000) : ''
        };
      }
      clean.lessons[lesson.id] = entry;
    }
    return clean;
  }
  function mergeProgress(current, imported, lessons) {
    const result = validateProgress(current, lessons);
    const incoming = validateProgress(imported, lessons);
    // Imports or stale tabs must not revive records cleared by a later reset.
    if (incoming.resetAt > result.resetAt) return incoming;
    if (incoming.resetAt < result.resetAt) return result;
    const hasCurrentActivity = Object.values(result.lessons).some(entry =>
      entry.visitedAt || entry.learnedAt || entry.completedAt || entry.note || Object.keys(entry.questions).length
    );
    if (!hasCurrentActivity && !Object.keys(result.classroom).length && !Object.keys(result.assessments).length) result.settings = {...incoming.settings};
    result.assessments = mergeAssessments(result.assessments, incoming.assessments);
    for(const [id,next] of Object.entries(incoming.classroom)){
      if(!result.classroom[id]){result.classroom[id]=next;continue;}
      const target=result.classroom[id];
      if(next.updatedAt>target.updatedAt)target.lastSlide=next.lastSlide;
      target.updatedAt=Math.max(target.updatedAt,next.updatedAt);target.visitedAt=Math.max(target.visitedAt,next.visitedAt);
      for(const [qid,b] of Object.entries(next.answers)){
        const a=target.answers[qid];if(!a){target.answers[qid]=b;continue;}
        const latest=b.lastAt>a.lastAt?b:a;
        let first=a.firstAt&&b.firstAt?(a.firstAt<=b.firstAt?a:b):(a.firstAt?a:b);
        if(a.firstAt&&a.firstAt===b.firstAt)first={...first,firstAssisted:a.firstAssisted||b.firstAssisted,firstCorrect:a.firstCorrect===true&&b.firstCorrect===true?true:(a.firstCorrect===false||b.firstCorrect===false?false:null)};
        target.answers[qid]={...latest,attempts:Math.max(a.attempts,b.attempts),firstAt:first.firstAt,firstResponse:first.firstResponse,firstAssisted:first.firstAssisted,firstCorrect:first.firstCorrect,helpSeen:a.helpSeen||b.helpSeen,revealed:a.revealed||b.revealed};
      }
    }
    for (const lesson of lessons) {
      const next = incoming.lessons[lesson.id];
      if (!next) continue;
      if (!result.lessons[lesson.id]) { result.lessons[lesson.id] = next; continue; }
      const target = result.lessons[lesson.id];
      target.visitedAt = Math.max(target.visitedAt, next.visitedAt);
      target.learnedAt = Math.max(target.learnedAt, next.learnedAt);
      if (next.noteAt > target.noteAt) { target.note = next.note; target.noteAt = next.noteAt; }
      for (const q of lesson.questions) {
        const a = target.questions[q.id], b = next.questions[q.id];
        if (!b) continue;
        if (!a) { target.questions[q.id] = b; continue; }
        const latest = b.lastAt > a.lastAt ? b : a;
        let firstAt, firstCorrect, firstAssisted;
        if (a.firstAt > 0 && b.firstAt > 0 && a.firstAt !== b.firstAt) {
          const first = a.firstAt < b.firstAt ? a : b;
          firstAt = first.firstAt;
          firstCorrect = first.firstCorrect;
          firstAssisted = first.firstAssisted;
        } else {
          // Unknown legacy chronology, or conflicting snapshots of the same
          // first attempt, must not inflate independent first-attempt accuracy.
          firstAt = a.firstAt > 0 && a.firstAt === b.firstAt ? a.firstAt : 0;
          firstCorrect = a.firstCorrect && b.firstCorrect;
          firstAssisted = a.firstAssisted || b.firstAssisted;
        }
        target.questions[q.id] = {
          ...latest,
          attempts: Math.max(a.attempts, b.attempts),
          firstAt, firstCorrect, firstAssisted,
          resolved: a.resolved || b.resolved,
          selfChecked: a.selfChecked || b.selfChecked
        };
      }
      const completed = coreQuestions(lesson).every(q => target.questions[q.id]?.resolved);
      const knownCompletionTimes = [target.completedAt, next.completedAt].filter(time => time > 0);
      // Later reading, revision or optional extension must not rewrite when the core was first completed.
      target.completedAt = completed ? (knownCompletionTimes.length ? Math.min(...knownCompletionTimes) : Math.max(0, ...coreQuestions(lesson).map(q => target.questions[q.id]?.lastAt || 0))) : 0;
    }
    result.updatedAt = Date.now();
    return result;
  }
  function validateContent(lessons) {
    const ids = new Set(), qids = new Set(), errors = [];
    function bi(value, at) { if (!value || typeof value.en !== 'string' || !value.en.trim() || typeof value.zh !== 'string' || !value.zh.trim()) errors.push(at + ': missing bilingual text'); }
    for (const l of lessons) {
      if (ids.has(l.id)) errors.push('Duplicate lesson: ' + l.id); ids.add(l.id);
      if (!MODULES.includes(l.module)) errors.push('Unknown module: ' + l.id);
      ['title','summary','objective','takeaway','examTip'].forEach(k => bi(l[k], l.id + '.' + k));
      if (!Array.isArray(l.points) || l.points.length < 2) errors.push('Too few points: ' + l.id);
      (l.points || []).forEach((p,i) => bi(p, l.id + '.points.' + i));
      bi(l.example?.caption, l.id + '.example.caption');
      const e = l.explanation;
      ['professional','plain'].forEach(k => bi(e?.[k], l.id + '.explanation.' + k));
      ['title','story','limit'].forEach(k => bi(e?.analogy?.[k], l.id + '.analogy.' + k));
      if (!Array.isArray(e?.analogy?.mapping) || e.analogy.mapping.length < 2) errors.push('Missing analogy mappings: ' + l.id);
      (e?.analogy?.mapping || []).forEach((v,i) => bi(v,l.id + '.analogy.mapping.' + i));
      ['question','answer'].forEach(k => bi(e?.quickCheck?.[k], l.id + '.quickCheck.' + k));
      if (!Array.isArray(e?.exampleSteps) || e.exampleSteps.length < 2) errors.push('Missing example walkthrough: ' + l.id);
      (e?.exampleSteps || []).forEach((v,i) => bi(v,l.id + '.exampleSteps.' + i));
      if (!Array.isArray(l.questions) || l.questions.length < 3) errors.push('Expected at least three questions: ' + l.id);
      if (l.coreQuestionCount !== undefined && (!Number.isInteger(l.coreQuestionCount) || l.coreQuestionCount < 1 || l.coreQuestionCount > l.questions.length)) errors.push('Invalid core question count: '+l.id);
      for (const q of l.questions || []) {
        if (qids.has(q.id)) errors.push('Duplicate question: ' + q.id); qids.add(q.id);
        ['prompt','hint','explanation'].forEach(k => bi(q[k], q.id + '.' + k));
        if (['choice','multi'].includes(q.type)) {
          (q.options || []).forEach((o,i) => bi(o, q.id + '.option.' + i));
          const correct = Array.isArray(q.correct) ? q.correct : [q.correct];
          if (!q.options || q.options.length < 2 || !correct.length || correct.some(i => !Number.isInteger(i) || i < 0 || i >= q.options.length)) errors.push('Invalid options: ' + q.id);
        } else if (q.type === 'order') {
          (q.items || []).forEach((o,i) => bi(o,q.id + '.item.' + i));
          if (!q.items || !Array.isArray(q.correct) || !sameArray(q.correct.slice().sort((a,b)=>a-b), q.items.map((_,i)=>i))) errors.push('Invalid order: ' + q.id);
        } else if (q.type === 'input') {
          if (!['numeric','casefold','exact','code'].includes(q.match) || !q.answers?.length || q.answers.some(v => typeof v !== 'string' || normalise(v,q.match) === null)) errors.push('Invalid input: ' + q.id);
        } else if (q.type === 'explain') {
          bi(q.modelAnswer, q.id + '.modelAnswer');
          if (!q.criteria?.length) errors.push('Missing self-check: ' + q.id);
          (q.criteria || []).forEach((p,i) => bi(p, q.id + '.criteria.' + i));
        } else errors.push('Unknown type: ' + q.id);
      }
    }
    return {lessons: ids.size, questions: qids.size, errors};
  }
  return {SCHEMA,MODULES,freshProgress,coreQuestions,extensionQuestions,dueReview,shuffle,normalise,grade,visit,lessonRecord,record,status,routeLessons,reviewQueue,stats,nextLesson,binaryBits,binaryValue,traceTotal,validateProgress,mergeProgress,validateContent};
});
