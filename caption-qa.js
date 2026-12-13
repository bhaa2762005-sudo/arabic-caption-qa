'use strict';

// Shared by index.html and the dependency-free Node tests.
const CaptionQA = (() => {
  const stamp = (value, format) => {
    const match = (format === 'srt'
      ? /^(\d{2,}):(\d{2}):(\d{2}),(\d{3})$/
      : /^(?:(\d{2,}):)?(\d{2}):(\d{2})\.(\d{3})$/).exec(value);
    if (!match) return null;
    const [, hours = '0', minutes, seconds, millis] = match;
    const ms = (+hours * 3600 + +minutes * 60 + +seconds) * 1000 + +millis;
    return +minutes < 60 && +seconds < 60 && Number.isSafeInteger(ms) ? ms : null;
  };

  function parse(raw, format = 'auto') {
    const lines = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    const header = /^WEBVTT(?:[ \t].*)?$/;
    const detected = format === 'auto' ? (header.test(lines[0]) ? 'vtt' : 'srt') : format;
    if (!['srt', 'vtt'].includes(detected)) throw new TypeError('Unsupported format');
    const cues = [], issues = [];
    const issue = (code, line, cue) => issues.push({ code, line, cue, severity: 'error' });
    let i = 0, number = 0;
    if (detected === 'vtt') {
      if (header.test(lines[0])) {
        i = 1;
        while (i < lines.length && lines[i].trim() && !lines[i].includes('-->')) i++;
      } else {
        issue('missing-header', 1);
      }
    }
    while (i < lines.length) {
      if (!lines[i].trim()) { i++; continue; }
      const startLine = i + 1;
      const block = [];
      while (i < lines.length && lines[i].trim()) block.push(lines[i++]);
      if (detected === 'vtt' && /^(?:NOTE(?:[ \t].*)?|STYLE|REGION)[ \t]*$/.test(block[0])) continue;
      number++;
      const j = block[0].includes('-->') ? 0 : 1;
      const timing = (block[j] || '').trim().match(/^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+(.*))?$/);
      if (!timing || (detected === 'srt' && timing[3])) {
        issue('bad-timing', startLine + (j < block.length ? j : 0), number);
        continue;
      }
      const start = stamp(timing[1], detected), end = stamp(timing[2], detected);
      if (start === null || end === null) {
        issue('bad-timing', startLine + j, number);
        continue;
      }
      cues.push({ number, line: startLine + j, start, end, text: block.slice(j + 1).join('\n') });
    }
    return { format: detected, cues, issues };
  }

  function analyze(parsed, { minimum = 800 } = {}) {
    const issues = [...parsed.issues];
    const add = (severity, code, cue, withCue) => issues.push({ severity, code, cue: cue.number, line: cue.line, withCue });
    const playable = [];
    let last;
    for (const cue of parsed.cues) {
      if (!cue.text.trim()) add('warning', 'empty', cue);
      // These controls can be intentional. Flag for review, never modify them.
      if (/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u.test(cue.text)) add('warning', 'bidi', cue);
      if (cue.end <= cue.start) {
        add('error', 'end-before-start', cue);
        continue;
      }
      if (last && cue.start < last.start) add('warning', 'out-of-order', cue, last.number);
      if (cue.end - cue.start < minimum) add('warning', 'short', cue);
      last = cue;
      playable.push(cue);
    }
    const sorted = [...playable].sort((a, b) => a.start - b.start || a.number - b.number);
    let furthest;
    for (const cue of sorted) {
      if (furthest && cue.start < furthest.end) add('warning', 'overlap', cue, furthest.number);
      if (!furthest || cue.end > furthest.end) furthest = cue;
    }
    return { playable, issues: issues.sort((a, b) => a.line - b.line), duration: furthest?.end ?? 0 };
  }

  const activeAt = (playable, ms) => playable.filter(cue => cue.start <= ms && ms < cue.end);
  function clock(ms) {
    ms = Math.max(0, Math.floor(ms));
    const pad = (value, length = 2) => String(value).padStart(length, '0');
    return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`;
  }

  return { parse, analyze, activeAt, clock };
})();
if (typeof module === 'object' && module.exports) module.exports = CaptionQA;
