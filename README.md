# فاحص الكابشن العربي | Arabic Caption QA

أداة خفيفة لفحص توقيت ملفات الكابشن ومعاينة اتجاه النص العربي مع الأرقام والكلمات اللاتينية. ما بترفع الملفات ولا بتعدّلها.

## الاستخدام

1. فكّ ضغط المشروع وافتح `index.html` في متصفح حديث. ما بدك تثبّت أو تشغّل أي شيء.
2. افتح ملف `SRT` أو `WebVTT` بترميز UTF-8 (حتى 2 MiB)، أو الصق محتواه. المثال التجريبي جاهز عند الفتح.
3. شوف الملاحظات وأرقام الأسطر. اضغط على مقطع أو حرّك المؤشر. بدّل بين الاتجاه العربي والتلقائي واليسار لليمين لمراجعة الترقيم والنص المختلط.

**الفحص:** صيغة التوقيت، نهاية قبل البداية أو بنفس الوقت، تداخل المقاطع، ترتيب البداية، مقاطع أقصر من 800 مللي ثانية، مقاطع فارغة، وعلامات اتجاه مخفية. التداخل والمدّة القصيرة تنبيهات للمراجعة، مش دائمًا أخطاء.

**الحدود:** المعاينة نصّية بدون فيديو. التنسيقات والوسوم تظهر كنص حرفي، وإعدادات تخطيط WebVTT لا تطبّق. العرض في المتصفح ليس بالضرورة نفس العرض في مشغّل الفيديو. الفحص لا يصحّح النص ولا يشمل كل قواعد SRT وWebVTT.

## English

A local, dependency-free checker and right-to-left text preview for Arabic SRT and WebVTT captions. Unzip the project and open `index.html`. Load a UTF-8 file (up to 2 MiB), paste text, or explore the synthetic demo. Jump to a cue, scrub through time, and compare RTL, automatic, and LTR direction. No upload, storage, or original-file changes.

Checks malformed and reversed timings, overlaps, start-time order, cues shorter than 800 ms, empty cues, and hidden bidi controls. The overlap check reports one conflicting cue per affected cue, not every pair. Times are start-inclusive and end-exclusive. This is a text-only QA pass, not a full format validator or a video renderer. Markup is shown literally and WebVTT styling and positioning are ignored. The report displays the first 100 findings and counts all findings.

### Tests

Run `node --test tests/caption-qa.test.cjs` with Node.js 22 or later. No package installation is needed. `examples/demo.srt` and `examples/demo.vtt` are synthetic and contain an overlap, a short cue, and a reversed timestamp range.

License proposed for publication: Apache-2.0 (see `LICENSE`).
