'use strict';

const $ = id => document.getElementById(id);
const { parse, analyze, activeAt, clock } = CaptionQA;
const status = $('status'), seek = $('seek'), play = $('play'), file = $('file');
const demo = `1
00:00:00,500 --> 00:00:02,500
أهلًا! جاهز للتجربة؟

2
00:00:02,200 --> 00:00:04,400
الخطوة ٢: افتح «Demo 12» (نسخة تجريبية)، ثم اضغط تشغيل.

3
00:00:04,700 --> 00:00:05,150
خلصنا؟ نعم!

4
00:00:06,000 --> 00:00:05,800
هذا المقطع لن يظهر في المعاينة.
`;
const MESSAGES = {
  'bad-timing': 'صيغة التوقيت مش صحيحة', 'missing-header': 'ترويسة WebVTT مفقودة',
  'empty': 'مقطع من دون نص', 'bidi': 'النص فيه علامات اتجاه مخفية',
  'end-before-start': 'النهاية قبل البداية أو بنفس الوقت',
  'out-of-order': 'البداية قبل بداية المقطع السابق', 'short': 'مدة المقطع أقل من ٨٠٠ مللي ثانية',
  'overlap': 'تداخل مع مقطع ثاني',
};
const LIMIT = 2 * 1024 * 1024, BATCH = 100;
let result, frame = null, epoch = 0, activeKey = null, shown = 0, kept = [], rows = new Map(), loadToken = 0;

function element(tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

function report(msg, error = false) {
  status.textContent = msg;
  status.classList.toggle('status-error', error);
}

function renderPosition(force = false) {
  const ms = +seek.value;
  $('clock').textContent = clock(ms);
  const active = activeAt(result.playable, ms);
  const key = active.map(cue => cue.number).join(',');
  if (!force && activeKey === key) return;
  activeKey = key;
  $('active').textContent = active.length ? `المقاطع الظاهرة: ${active.map(cue => cue.number).join('، ')}` : 'ما في كابشن بهاللحظة';
  const subtitles = active.slice(0, 8).map(cue => {
    const el = element('div', cue.text || 'مقطع من دون نص', 'subtitle');
    el.dir = $('direction').value;
    return el;
  });
  if (!subtitles.length) subtitles.push(element('div', 'حرّك المؤشر أو اختَر مقطع.', 'subtitle empty'));
  if (active.length > 8) subtitles.push(element('div', `و ${active.length - 8} مقطع إضافي بهذا الوقت`, 'subtitle empty'));
  $('captions').replaceChildren(...subtitles);
  const activeNumbers = new Set(active.map(cue => cue.number));
  for (const [number, row] of rows) row.classList.toggle('is-current', activeNumbers.has(number));
}
function stop() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  play.textContent = 'تشغيل';
}
function tick(now) {
  seek.value = Math.min(result.duration, Math.round(now - epoch));
  renderPosition();
  if (+seek.value >= result.duration) stop();
  else frame = requestAnimationFrame(tick);
}
function jump(ms) {
  stop();
  seek.value = ms;
  renderPosition();
}
function appendCues() {
  const playable = new Set(result.playable.map(cue => cue.number));
  const fragment = document.createDocumentFragment();
  for (const cue of kept.slice(shown, shown + BATCH)) {
    const available = playable.has(cue.number);
    const row = element(available ? 'button' : 'div', null, 'cue-row');
    if (available) { row.type = 'button'; row.addEventListener('click', () => jump(cue.start)); }
    const time = element('bdi', `${clock(cue.start)} → ${clock(cue.end)}`, 'cue-time');
    time.dir = 'ltr';
    const text = element('span', cue.text || 'مقطع من دون نص', 'cue-copy'); text.dir = 'auto';
    row.append(element('span', cue.number, 'cue-number'), time, text);
    const listItem = element('li'); listItem.append(row); fragment.append(listItem); rows.set(cue.number, row);
  }
  shown += BATCH;
  $('cue-list').append(fragment);
  $('show-more').hidden = shown >= kept.length;
  renderPosition(true);
}
function load(raw, source, format = 'auto', startAt) {
  stop();
  const parsed = parse(raw, format);
  result = analyze(parsed);
  const { playable, issues, duration } = result;
  const errors = issues.filter(item => item.severity === 'error').length;
  kept = parsed.cues;
  shown = 0;
  rows = new Map();
  $('cue-list').replaceChildren();
  $('stats').replaceChildren(
    element('span', `${playable.length} مقطع صالح للمعاينة`, 'stat'),
    element('span', `${errors} خطأ`, errors ? 'stat error' : 'stat'),
    element('span', `${issues.length - errors} تنبيه`, issues.length > errors ? 'stat warning' : 'stat'),
  );
  const items = issues.slice(0, 100).map(issue => {
    const li = element('li');
    const detail = [issue.severity === 'error' ? 'خطأ' : 'تنبيه', `السطر ${issue.line}`];
    if (issue.cue !== undefined) detail.push(`مقطع ${issue.cue}`);
    if (issue.withCue !== undefined) detail.push(`مع مقطع ${issue.withCue}`);
    li.append(element('strong', MESSAGES[issue.code]), element('span', detail.join(' · '), 'small'));
    return li;
  });
  if (issues.length > 100) items.push(element('li', `المعروض أول ١٠٠ ملاحظة. العدد الكلّي: ${issues.length}.`, 'small'));
  $('issues').replaceChildren(...items);
  $('no-issues').hidden = !!issues.length;
  $('no-issues').textContent = playable.length ? 'الفحص ما لقى مشاكل ضمن القواعد المدعومة.' : 'ما لقينا مقاطع كابشن في النص.';
  seek.max = Math.max(duration, 1);
  seek.disabled = play.disabled = !duration;
  seek.value = startAt ?? playable.reduce((first, cue) => Math.min(first, cue.start), duration);
  appendCues();
  report(`${source} · ${parsed.format === 'vtt' ? 'WebVTT' : 'SRT'}`);
}

$('demo').addEventListener('click', () => { loadToken++; load(demo, 'مثال تجريبي', 'srt', 2750); });
$('check').addEventListener('click', () => {
  loadToken++;
  const text = $('paste').value;
  if (!text.trim()) return report('الصق نص الكابشن أول.', true);
  if (new Blob([text]).size > LIMIT) return report('الحد الأقصى لحجم النص ٢ ميبي بايت.', true);
  load(text, 'نص ملصوق', $('format').value);
});
file.addEventListener('change', async () => {
  const item = file.files[0];
  file.value = '';
  if (!item) return;
  const token = ++loadToken;
  const ext = /\.(srt|vtt)$/i.exec(item.name)?.[1]?.toLowerCase();
  if (!ext) return report('اختَر ملف بامتداد SRT أو VTT.', true);
  if (item.size > LIMIT) return report('الحد الأقصى لحجم الملف ٢ ميبي بايت.', true);
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await item.arrayBuffer());
    if (token === loadToken) load(text, 'ملف محلي', ext);
  } catch {
    if (token === loadToken) report('ما قدرنا نقرأ الملف. تأكّد إنه محفوظ بترميز UTF-8.', true);
  }
});
$('direction').addEventListener('change', () => renderPosition(true));
$('show-more').addEventListener('click', appendCues);
seek.addEventListener('input', stop);
seek.addEventListener('input', () => renderPosition());
play.addEventListener('click', () => {
  if (frame !== null) return stop();
  if (+seek.value >= result.duration) jump(0);
  epoch = performance.now() - +seek.value;
  play.textContent = 'إيقاف مؤقت';
  frame = requestAnimationFrame(tick);
});
load(demo, 'مثال تجريبي', 'srt', 2750);
