(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.N5AssessmentsCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_RESPONSE_LENGTH = 4000;
  const MAX_DURATION_MINUTES = 360;
  const TIME_MULTIPLIERS = [1, 1.25, 1.5];
  const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const clone = value => JSON.parse(JSON.stringify(value));
  const safeId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value) && !['constructor', 'prototype', '__proto__'].includes(value);

  function freeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }

  function numeric(value) {
    if (typeof value !== 'string' && typeof value !== 'number') return null;
    const text = String(value).trim();
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
    const number = Number(text);
    return Number.isFinite(number) ? number : null;
  }

  // Token comparison only: learner input is never evaluated or executed.
  // Strings and identifier case remain significant. Other valid forms must
  // be explicitly listed in the question's accepted answers.
  function codeTokens(value) {
    if (typeof value !== 'string' || value.length > MAX_RESPONSE_LENGTH) return null;
    const source = value.trim().replace(/\r\n?/g, '\n');
    if (!source) return null;
    const tokens = [];
    const pattern = /\s+|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[A-Za-z_]\w*|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|==|!=|<=|>=|\*\*|\/\/|<>|[^\s]/gy;
    let match;
    while ((match = pattern.exec(source))) {
      const token = match[0];
      if (/^\s+$/.test(token)) continue;
      if (token === '"' || token === "'") return null;
      tokens.push(token);
    }
    return tokens.length ? JSON.stringify(tokens) : null;
  }

  function normalise(value, mode = 'text') {
    if (mode === 'numeric') return numeric(value);
    if (typeof value !== 'string' || value.length > MAX_RESPONSE_LENGTH) return null;
    const text = value.trim().replace(/\r\n?/g, '\n');
    if (!text) return null;
    if (mode === 'text') return text.toLocaleLowerCase('en-GB').replace(/\s+/g, ' ');
    if (mode === 'code') return codeTokens(value);
    if (mode === 'binary') {
      const bits = text.replace(/[ \t]+/g, '');
      return /^[01]+$/.test(bits) ? bits : null;
    }
    if (mode === 'output') return text.split('\n').map(line => line.trimEnd()).join('\n');
    return null;
  }

  function answered(value) {
    if (value === undefined || value === null) return false;
    if (typeof value === 'string') return Boolean(value.trim());
    if (typeof value === 'number') return Number.isFinite(value);
    if (Array.isArray(value)) return value.some(v => v !== null && v !== undefined && v !== '');
    return false;
  }

  function gradePart(part, response) {
    const total = Number.isInteger(part.marks) && part.marks > 0 ? part.marks : 0;
    let earned = 0;
    if (part.type === 'choice') {
      if (Number.isInteger(response) && response >= 0 && response < (part.options || []).length && response === part.correct) earned = total;
    } else if (part.type === 'order') {
      const count = (part.options || []).length;
      if (Array.isArray(response) && response.length === count && Array.isArray(part.correct) && part.correct.length === count && total === count) {
        const selected = response.filter(v => v !== null);
        const valid = selected.every(v => Number.isInteger(v) && v >= 0 && v < count) && new Set(selected).size === selected.length;
        if (valid) earned = response.reduce((score, value, position) => score + (value !== null && value === part.correct[position] ? 1 : 0), 0);
      }
    } else if (part.type === 'input') {
      const actual = normalise(response, part.match);
      const correct = actual !== null && Array.isArray(part.answers) && part.answers.some(value => {
        const expected = normalise(value, part.match);
        if (expected === null) return false;
        if (part.match !== 'numeric') return actual === expected;
        const tolerance = Number.isFinite(part.tolerance) && part.tolerance >= 0 ? part.tolerance : 0;
        return Math.abs(actual - expected) <= tolerance;
      });
      if (correct) earned = total;
    }
    return freeze({earned, total, correct: total > 0 && earned === total, answered: answered(response)});
  }

  function gradeAssessment(test, responses = {}) {
    const parts = {}, topics = {};
    let earned = 0, total = 0;
    for (const part of test.parts) {
      const response = isObject(responses[part.id]) ? responses[part.id].value : undefined;
      const result = gradePart(part, response);
      parts[part.id] = result;
      earned += result.earned;
      total += result.total;
      const topic = topics[part.topic] || (topics[part.topic] = {earned: 0, total: 0});
      topic.earned += result.earned;
      topic.total += result.total;
    }
    return freeze({earned, total, parts, topics});
  }

  function validateAssessment(test) {
    const errors = [];
    if (!isObject(test) || !safeId(test.id)) return ['Invalid assessment identifier.'];
    if (!Number.isFinite(test.durationMinutes) || test.durationMinutes < 1 || test.durationMinutes > MAX_DURATION_MINUTES) errors.push('Invalid duration.');
    if (!Array.isArray(test.parts) || !test.parts.length || test.parts.length > 200) return errors.concat('Invalid assessment parts.');
    const ids = new Set();
    for (const part of test.parts) {
      if (!safeId(part.id) || ids.has(part.id)) errors.push('Invalid or duplicate part identifier: ' + part.id);
      ids.add(part.id);
      if (!safeId(part.topic)) errors.push('Invalid topic: ' + part.id);
      if (!Number.isInteger(part.marks) || part.marks < 1 || part.marks > 20) errors.push('Invalid marks: ' + part.id);
      if (part.type === 'choice') {
        if (!Array.isArray(part.options) || part.options.length < 2 || !Number.isInteger(part.correct) || part.correct < 0 || part.correct >= part.options.length) errors.push('Invalid choice: ' + part.id);
      } else if (part.type === 'order') {
        const count = (part.options || []).length;
        if (count < 2 || part.marks !== count || !Array.isArray(part.correct) || part.correct.length !== count || new Set(part.correct).size !== count || part.correct.some(v => !Number.isInteger(v) || v < 0 || v >= count)) errors.push('Invalid order: ' + part.id);
      } else if (part.type === 'input') {
        if (!['numeric', 'text', 'code', 'binary', 'output'].includes(part.match) || !Array.isArray(part.answers) || !part.answers.length || part.answers.some(answer => typeof answer !== 'string' || normalise(answer, part.match) === null)) errors.push('Invalid accepted answers: ' + part.id);
      } else errors.push('Unknown part type: ' + part.id);
    }
    const total = test.parts.reduce((sum, part) => sum + (Number.isFinite(part.marks) ? part.marks : 0), 0);
    if (total !== test.totalMarks) errors.push('Total marks do not match assessment parts.');
    return errors;
  }

  function createAttempt(test, options = {}) {
    const errors = validateAssessment(test);
    if (errors.length) throw new Error(errors.join(' '));
    const now = options.now === undefined ? Date.now() : options.now;
    const id = options.id || 'attempt-' + (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : now.toString(36) + '-' + Math.random().toString(36).slice(2, 12));
    const mode = options.mode === undefined ? 'timed' : options.mode;
    const timeMultiplier = options.timeMultiplier === undefined ? 1 : options.timeMultiplier;
    const language = options.language === undefined ? 'both' : options.language;
    if (!safeId(id) || !Number.isFinite(now) || now < 0 || !['timed', 'untimed'].includes(mode) || !TIME_MULTIPLIERS.includes(timeMultiplier) || !['en', 'zh', 'both'].includes(language)) throw new Error('Invalid assessment attempt settings.');
    const durationMs = test.durationMinutes * 60000 * timeMultiplier;
    return {id, testId: test.id, version: test.version || 1, mode, timeMultiplier, language, status: 'in-progress', startedAt: now, deadlineAt: mode === 'timed' ? now + durationMs : null, durationMs, updatedAt: now, submittedAt: 0, reason: '', responses: {}, result: null};
  }

  // A null remainder identifies untimed practice; its deadline never expires.
  function remainingMs(attempt, now = Date.now()) {
    if (attempt.status === 'submitted') return 0;
    if (attempt.mode === 'untimed') return null;
    return Math.max(0, attempt.deadlineAt - now);
  }

  function checkAttempt(test, attempt) {
    if (!attempt || attempt.testId !== test.id || String(attempt.version) !== String(test.version || 1)) throw new Error('This attempt belongs to another assessment version.');
  }

  function cleanResponse(part, response) {
    if (part.type === 'choice') return Number.isInteger(response) && response >= 0 && response < (part.options || []).length ? response : null;
    if (part.type === 'order') {
      const count = (part.options || []).length;
      if (!Array.isArray(response) || response.length !== count) return Array(count).fill(null);
      return response.map(value => Number.isInteger(value) && value >= 0 && value < count ? value : null);
    }
    return typeof response === 'string' ? response.slice(0, MAX_RESPONSE_LENGTH) : typeof response === 'number' && Number.isFinite(response) ? String(response) : '';
  }

  function submitAttempt(test, attempt, now = Date.now(), reason = 'manual') {
    checkAttempt(test, attempt);
    if (attempt.status === 'submitted') return freeze(clone(attempt));
    if (!Number.isFinite(now) || now < attempt.startedAt) throw new Error('Invalid submission time.');
    const next = clone(attempt);
    const expired = next.mode === 'timed' && now >= next.deadlineAt;
    next.status = 'submitted';
    next.submittedAt = expired ? next.deadlineAt : now;
    next.updatedAt = next.submittedAt;
    next.reason = expired ? 'timeout' : (reason === 'timeout' ? 'manual' : reason === 'manual' ? reason : 'manual');
    // Ignore any externally supplied draft answers carrying an invalid or late
    // timestamp. Normal UI writes already enforce this boundary in setAnswer.
    for (const [id, response] of Object.entries(next.responses)) {
      if (!isObject(response) || !Number.isFinite(response.updatedAt) || response.updatedAt < next.startedAt || response.updatedAt > now || (next.mode === 'timed' && response.updatedAt >= next.deadlineAt)) delete next.responses[id];
    }
    next.result = gradeAssessment(test, next.responses);
    return freeze(next);
  }

  function setAnswer(test, attempt, partId, response, now = Date.now()) {
    checkAttempt(test, attempt);
    if (attempt.status === 'submitted') return freeze(clone(attempt));
    if (attempt.mode === 'timed' && now >= attempt.deadlineAt) return submitAttempt(test, attempt, now, 'timeout');
    if (!Number.isFinite(now) || now < attempt.startedAt) throw new Error('Invalid answer time.');
    const part = test.parts.find(item => item.id === partId);
    if (!part) throw new Error('Unknown assessment part.');
    const next = clone(attempt);
    next.responses[partId] = {value: cleanResponse(part, response), updatedAt: now};
    next.updatedAt = now;
    return next;
  }

  return {MAX_RESPONSE_LENGTH, MAX_DURATION_MINUTES, normalise, answered, validateAssessment, gradePart, gradeAssessment, createAttempt, setAnswer, submitAttempt, remainingMs};
});
