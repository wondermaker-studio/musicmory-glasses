/* Musicmory scan: PDF·사진·스크린샷 악보를 읽는다 (실험 기능).
 * 그림을 Claude에게 보내 정해진 글 형식으로 받아 적게 하고, 그 글을 악보(model)로 바꾼다.
 * Claude에게 물을 수 있는 화면(미리보기 페이지)에서만 동작한다. */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});
  const MAX_PAGES = 8, MAX_SIDE = 1600, PARALLEL = 3;

  const PROMPT = [
    'The image is one page of sheet music. Transcribe the main melody staff (the vocal or top staff) exactly as written.',
    'Reply with only these lines, nothing else:',
    'TITLE: <title, or empty>',
    'COMPOSER: <composer or songwriter as printed, or empty>',
    'KEY: <key signature as a number: sharps positive, flats negative, e.g. 2 or -3>',
    'TIME: <beats>/<beat type>',
    'TEMPO: <quarter-note bpm, or 0 if none is printed>',
    'Then one line per measure in reading order:',
    '<measure number>| token token token',
    'Tokens:',
    '- note: PITCH/DUR, e.g. C4/4 F#5/2 Bb3/6. Middle C is C4. DUR is the length in sixteenth notes: whole 16, dotted half 12, half 8, dotted quarter 6, quarter 4, dotted eighth 3, eighth 2, sixteenth 1.',
    '- simultaneous notes: C4+E4+G4/8',
    '- rest: r/DUR',
    '- a note tied to the next note: add ~ after it, e.g. C4/4~',
    '- slur: put ( right before the first note under the slur and ) right after the last one, e.g. (C4/2 D4/2 E4/4)',
    '- chord symbol printed above the staff: [Am7] placed just before the note it sits over',
    '- lyric syllable under a note: put it in double quotes right after the note, e.g. C4/4"Twin-" (keep the hyphen when the word continues on the next note)',
    'Write every pitch with its accidental already applied from the key signature (in D major write F#4, not F4).',
    'If a measure is unreadable, write your best guess. Do not add commentary.',
  ].join('\n');

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('err.pdfLib'));
      document.head.appendChild(s);
    });
  }

  const canvasBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));

  // 파일(PDF 또는 그림) → JPEG 그림 목록
  async function fileToImages(file) {
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
    if (isPdf) {
      if (!window.pdfjsLib) await loadScript('vendor/pdf.min.js');
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
      let pdf;
      try {
        pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
      } catch (e) { throw new Error('err.pdfRead'); }
      const out = [];
      for (let p = 1; p <= Math.min(pdf.numPages, MAX_PAGES); p++) {
        const page = await pdf.getPage(p);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(3, MAX_SIDE / Math.max(base.width, base.height)) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const g = canvas.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: g, viewport }).promise;
        out.push(await canvasBlob(canvas));
      }
      return { images: out, pages: pdf.numPages };
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('err.imageRead'));
        el.src = url;
      });
      const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const g = canvas.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      return { images: [await canvasBlob(canvas)], pages: 1 };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function pitchToMidi(tok) {
    const m = /^([A-Ga-g])([#b]{0,2})(-?\d)$/.exec(tok);
    if (!m) return null;
    const alt = (m[2].match(/#/g) || []).length - (m[2].match(/b/g) || []).length;
    return (parseInt(m[3], 10) + 1) * 12 + PC[m[1].toUpperCase()] + alt;
  }

  // 받아 적은 글 → { title, fifths, beats, beatType, tempo, measures:[[{ dur, pitches, lyric, chord, tie }]] }
  function parseText(text) {
    const out = { title: '', composer: '', fifths: 0, beats: 4, beatType: 4, tempo: 0, measures: [] };
    text.split(/\r?\n/).forEach((line) => {
      line = line.trim();
      let m;
      if ((m = /^TITLE:\s*(.*)$/i.exec(line))) { out.title = m[1].trim(); return; }
      if ((m = /^COMPOSER:\s*(.*)$/i.exec(line))) { out.composer = m[1].trim(); return; }
      if ((m = /^KEY:\s*(-?\d+)/i.exec(line))) { out.fifths = Math.max(-7, Math.min(7, parseInt(m[1], 10))); return; }
      if ((m = /^TIME:\s*(\d+)\s*\/\s*(\d+)/i.exec(line))) { out.beats = parseInt(m[1], 10); out.beatType = parseInt(m[2], 10); return; }
      if ((m = /^TEMPO:\s*(\d+)/i.exec(line))) { out.tempo = parseInt(m[1], 10); return; }
      if (!(m = /^\d+\s*\|(.*)$/.exec(line))) return;
      const items = [];
      let chord = null;
      const re = /\[([^\]]+)\]|(\(?)((?:[A-Ga-g][#b]{0,2}-?\d(?:\+[A-Ga-g][#b]{0,2}-?\d)*)|r)\/(\d+)(~?)(?:"([^"]*)")?(\)?)/g;
      let t;
      while ((t = re.exec(m[1]))) {
        if (t[1]) { chord = t[1].trim(); continue; }
        const dur = parseInt(t[4], 10);
        if (!(dur > 0)) continue;
        const pitches = t[3] === 'r' ? [] : t[3].split('+').map(pitchToMidi).filter((p) => p !== null);
        items.push({ dur, pitches, tie: t[5] === '~', lyric: t[6] || '', chord: pitches.length ? chord : null, slurStart: t[2] === '(', slurStop: t[7] === ')' });
        if (pitches.length) chord = null;
      }
      if (items.length) out.measures.push(items);
    });
    return out;
  }

  // 여러 쪽의 결과를 하나의 model로 합친다.
  function toModel(pages, fallbackTitle) {
    const first = pages.find((p) => p.measures.length) || pages[0];
    const beatType = [2, 4, 8, 16].includes(first.beatType) ? first.beatType : 4;
    const measureLen = (first.beats * 16) / beatType;
    const events = [];
    let mi = 0;
    pages.forEach((page) => page.measures.forEach((items) => {
      let pos = mi * measureLen;
      items.forEach((it) => {
        const last = events[events.length - 1];
        const tied = last && last.tie && it.pitches.length && last.start + last.dur === pos && last.pitches.join() === it.pitches.join();
        if (tied) { last.dur += it.dur; last.tie = it.tie; if (it.slurStop) last.slurStop = true; }
        else if (it.pitches.length) events.push({ start: pos, dur: it.dur, pitches: it.pitches.slice().sort((a, b) => a - b), lyric: it.lyric, chord: it.chord, tie: it.tie, slurStart: it.slurStart, slurStop: it.slurStop });
        pos += it.dur;
      });
      mi++;
    }));
    if (!events.length) throw new Error('err.scanEmpty');
    const avg = events.reduce((s, e) => s + e.pitches[0], 0) / events.length;
    return {
      title: first.title || fallbackTitle || 'Scanned score', composer: (pages.find((p) => p.composer) || {}).composer || '', tempo: first.tempo || 100, fifths: first.fifths, beats: first.beats, beatType,
      parts: [{ name: 'Melody', clef: avg < 54 ? 'F' : 'G', events }],
    };
  }

  // sample: Claude에게 묻는 함수 (claude.use("sample")). 한 쪽씩 보내 읽는다.
  async function scan(sample, file, onProgress) {
    const { images, pages } = await fileToImages(file);
    // 여러 쪽을 동시에 읽는다 (한 번에 PARALLEL쪽). 읽는 동안 지금까지 읽은 마디 수를 알려 준다.
    const results = new Array(images.length), bars = new Array(images.length).fill(0);
    let done = 0, nextPage = 0;
    const report = () => { if (onProgress) onProgress(done, images.length, bars.reduce((a, b) => a + b, 0)); };
    report();
    const worker = async () => {
      while (nextPage < images.length) {
        const i = nextPage++;
        const res = await sample(PROMPT, {
          images: [images[i]], cache: false,
          onText: (u) => { bars[i] = ((u && u.text ? u.text : '').match(/^\s*\d+\s*\|/gm) || []).length; report(); },
        });
        results[i] = parseText(res && res.text ? res.text : '');
        bars[i] = results[i].measures.length;
        done++;
        report();
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, images.length) }, worker));
    return { model: toModel(results, (file.name || '').replace(/\.[^.]+$/, '')), pages, read: images.length, measures: results.reduce((s, r) => s + r.measures.length, 0) };
  }

  // 글 형식 설명만 (박자 바꾸기를 Claude에게 맡길 때 같이 보낸다)
  const FORMAT_HELP = PROMPT.split('\n').slice(2, -1).join('\n');

  SA.scan = { scan, fileToImages, parseText, toModel, PROMPT, FORMAT_HELP };
})();
