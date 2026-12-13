'use strict';
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { parse, analyze, activeAt, clock } = require('../caption-qa.js');
const demo = name => readFileSync(join(__dirname, '../examples', name), 'utf8');
const srt = (...blocks) => blocks.map(([timing, text], i) => `${i + 1}\n${timing}\n${text ?? 'مثال'}`).join('\n\n');
const timing = (start, end) => `00:00:${start} --> 00:00:${end}`;
const codes = (raw, fmt) => analyze(parse(raw, fmt)).issues.map(issue => issue.code);

test('UTF-8 SRT sample: overlap, short duration, reversed time', () => {
  const parsed = parse(demo('demo.srt'));
  assert.equal(parsed.format, 'srt');
  assert.equal(parsed.cues.length, 4);
  const r = analyze(parsed);
  assert.equal(r.playable.length, 3);
  assert.equal(r.duration, 5150);
  assert.deepEqual(r.issues.map(({ code, line, severity }) => [code, line, severity]), [
    ['overlap', 6, 'warning'], ['short', 10, 'warning'], ['end-before-start', 14, 'error'],
  ]);
});
test('VTT sample handles identifiers, comments and timing settings', () => {
  const parsed = parse(demo('demo.vtt'));
  assert.equal(parsed.format, 'vtt');
  assert.deepEqual(parsed.cues.map(c => c.text), parse(demo('demo.srt')).cues.map(c => c.text));
  assert.deepEqual(codes(demo('demo.vtt')), codes(demo('demo.srt')));
});
test('VTT supports hours and skips STYLE and REGION', () => {
  const raw = 'WEBVTT description\n\nSTYLE\n::cue { color: red }\n\nREGION\nid:fred\n\n01:02:03.456 --> 01:02:06.789\nسطر';
  const parsed = parse(raw);
  assert.equal(parsed.cues[0].start, 3723456);
  assert.equal(parsed.cues[0].line, 9);
  assert.equal(parsed.issues.length, 0);
});
test('retains source line numbers with BOM, CRLF and multiline text', () => {
  const parsed = parse('\ufeff1\r\n00:00:01,000 --> 00:00:02,000\r\nسطر واحد\r\nسطر ثاني\r\n');
  assert.equal(parsed.cues[0].line, 2);
  assert.equal(parsed.cues[0].text, 'سطر واحد\nسطر ثاني');
});
test('rejects invalid minutes, seconds, fraction separators and missing arrow', () => {
  const raw = srt(['00:60:00,000 --> 01:00:02,000'], ['00:00:60,000 --> 00:01:02,000'],
    ['00:00:01.000 --> 00:00:02.000'], ['00:00:01,000 00:00:02,000']);
  assert.deepEqual(codes(raw), Array(4).fill('bad-timing'));
});
test('checks VTT header when format is explicit', () => {
  assert.deepEqual(codes('00:01.000 --> 00:02.000\nمثال', 'vtt'), ['missing-header']);
});
test('warns on inverted cue ordering and nested overlaps, but not touching edges', () => {
  const raw = srt([timing('00,000', '05,000')], [timing('03,000', '04,000')],
    [timing('02,000', '03,000')], [timing('05,000', '06,000')]);
  const findings = analyze(parse(raw)).issues;
  assert.deepEqual(findings.map(x => [x.code, x.cue, x.withCue]), [
    ['overlap', 2, 1], ['out-of-order', 3, 2], ['overlap', 3, 1],
  ]);
});
test('active timing includes start, excludes end and shows two overlapping cues', () => {
  const { playable } = analyze(parse(demo('demo.srt')));
  const n = t => activeAt(playable, t).map(c => c.number);
  assert.deepEqual(n(499), []);
  assert.deepEqual(n(500), [1]);
  assert.deepEqual(n(2200), [1, 2]);
  assert.deepEqual(n(2500), [2]);
  assert.deepEqual(n(4400), []);
  assert.deepEqual(n(6000), []);
});
test('reports empty cues, invalid equal times, and directional marks without rewriting', () => {
  const text = 'نص\u200f (Test 9)؟';
  const raw = srt([timing('00,000', '01,000'), ''], [timing('01,000', '01,000')], [timing('01,000', '02,000'), text]);
  const parsed = parse(raw);
  assert.equal(parsed.cues[2].text, text);
  assert.deepEqual(analyze(parsed).issues.map(x => x.code), ['empty', 'end-before-start', 'bidi']);
});
test('does not interpret markup as part of parsing', () => {
  const text = '<b>مثال</b> &amp; <img src=x>';
  assert.equal(parse(srt([timing('00,000', '01,000'), text])).cues[0].text, text);
});
test('default short threshold excludes exactly 800 ms', () => {
  const raw = srt([timing('00,000', '00,800')], [timing('00,800', '01,599')]);
  assert.deepEqual(codes(raw), ['short']);
});
test('blank input and large clock values have defined output', () => {
  assert.deepEqual(analyze(parse('\n\n')), { playable: [], issues: [], duration: 0 });
  assert.equal(clock(3723456), '01:02:03.456');
  assert.equal(clock(362400123), '100:40:00.123');
});
