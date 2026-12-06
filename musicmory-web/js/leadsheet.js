/* Musicmory leadsheet: 가사·코드 악보(PDF, 스크린샷, 사진)를 읽어 깔끔한 코드 악보로 정리한다.
 * 글자 읽기는 인터넷 없이 기기 안에서 한다:
 *   PDF에 글자가 들어 있으면 그 글자를 그대로 쓰고 (가장 정확),
 *   그림이거나 스캔한 PDF면 글자 인식을 쓴다 — 휴대폰 앱은 iPhone의 글자 인식, 웹은 Tesseract.
 * 각 낱말의 위치를 보고 코드 줄을 바로 아래 가사 줄에 맞춰 붙인다.
 * 결과는 ChordPro 비슷한 글로 저장한다 (직접 고치기 쉽게):
 *   {title: 제목} {artist: 가수} {key: G}
 *   # Verse 1
 *   [G]가사가 [D]이렇게 [Em]이어져요
 */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});
  const MAX_PAGES = 12, OCR_SIDE = 2200;

  /* ---------- 코드 이름 ---------- */
  const ACC = '(?:#|b|♯|♭)?';
  const QUAL = '(?:maj|Maj|MAJ|ma|M|min|mi|m|dim|aug|sus|add|°|ø|\\+|-|Δ)?';
  const EXT = '(?:(?:maj|Maj|M|add|sus|dim|aug|b|#|♭|♯|\\+|-|no|omit|alt)?\\d{1,2})*';
  const PAREN = '(?:\\((?:[#b♭♯+\\-]?\\d{1,2}|add\\d|sus\\d|omit\\d|,|\\s)+\\))?';
  const CHORD_RE = new RegExp('^(?:N\\.?C\\.?|[A-G]' + ACC + QUAL + EXT + '(?:alt)?' + PAREN + EXT + '(?:\\/[A-G]' + ACC + ')?)$');
  const NEUTRAL_RE = /^(?:[|/%\-–—.:,()*~>=]+|x\d+|\(x\d+\)|×\d+|\d{1,3}\.?|\|\|?:?|:?\|\|?)$/i;
  const isChord = (tok) => CHORD_RE.test(clean(tok));
  // 앞뒤의 마디줄·괄호·쉼표를 떼어 낸다 (E7(b9)처럼 코드 안의 괄호는 남긴다)
  const clean = (tok) => {
    let x = tok.replace(/^[|\[{]+|[|\]},.]+$/g, '');
    if (/^\(/.test(x) && !/\)$/.test(x.slice(1)) || /^\(.*\)$/.test(x)) x = x.replace(/^\(/, '');
    const open = (x.match(/\(/g) || []).length, close = (x.match(/\)/g) || []).length;
    if (close > open) x = x.replace(/\)+$/, '');
    return x;
  };

  const SECTION_RE = /^[\[(]?\s*(intro|verse|pre[\s-]?chorus|chorus|bridge|outro|interlude|instrumental|solo|tag|coda|ending|refrain|hook|break|rap|vamp|turnaround|v\s?\d|ch\s?\d?|전주|간주|후주|인트로|아웃트로|벌스|프리\s?코러스|코러스|후렴|브릿지|브리지|엔딩|마무리|\d\s?절|[1-9]\s?(?:st|nd|rd|th)\s+verse|サビ|Aメロ|Bメロ|イントロ|間奏|アウトロ|副歌|主歌|前奏|间奏|尾奏|estribillo|estrofa|puente)(?![a-z])[\s\d.:'’x×()\-–#]{0,12}[\])]?\s*:?$/i;
  const META_RES = [
    ['key', /^(?:key|키|원키|調|调|tonalidad)\s*(?:of)?\s*[:：=]?\s*([A-G](?:#|b|♯|♭)?m?)\b/i],
    ['capo', /^capo\s*[:：]?\s*(\d{1,2})/i],
    ['artist', /^(?:artist|by|singer|가수|노래|아티스트|歌手|演唱|artista)\s*[:：]\s*(.+)$/i],
  ];
  const JUNK_RE = /^(?:\d{1,2}:\d{2}(?:\s?[AP]M)?|\d{1,3}\s?%|LTE|5G|4G|Wi-?Fi|©.*|copyright.*|page\s*\d+.*|\d+\s*\/\s*\d+|-\s*\d+\s*-)$/i;

  /* ---------- 글자 모으기: 쪽마다 { width, height, lines:[{ text, x, y, w, h, words:[{text,x,y,w,h}] }] } ---------- */
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('err.pdfLib'));
      document.head.appendChild(s);
    });
  }
  const base = () => window.SA_BASE || '';

  async function pdfLib() {
    if (!window.pdfjsLib) await loadScript(base() + 'vendor/pdf.min.js');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = base() + 'vendor/pdf.worker.min.js';
    return window.pdfjsLib;
  }

  // 낱말 조각 → 줄. 세로로 겹치는 조각끼리 한 줄.
  function groupLines(words) {
    words = words.filter((w) => w.text && w.text.trim()).sort((a, b) => (a.y + a.h / 2) - (b.y + b.h / 2));
    const lines = [];
    words.forEach((w) => {
      const cy = w.y + w.h / 2;
      const ln = lines.find((l) => Math.abs(l.cy - cy) < Math.min(l.h, w.h) * 0.5);
      if (ln) { ln.words.push(w); ln.h = Math.max(ln.h, w.h); }
      else lines.push({ cy, h: w.h, words: [w] });
    });
    return lines.map((l) => {
      l.words.sort((a, b) => a.x - b.x);
      const x = Math.min(...l.words.map((w) => w.x)), y = Math.min(...l.words.map((w) => w.y));
      const r = Math.max(...l.words.map((w) => w.x + w.w)), btm = Math.max(...l.words.map((w) => w.y + w.h));
      return { text: l.words.map((w) => w.text).join(' '), x, y, w: r - x, h: btm - y, words: l.words };
    }).sort((a, b) => a.y - b.y);
  }

  // PDF 안에 든 글자 (악보 기호 글꼴의 특수 문자는 빼고)
  async function pdfTextPage(page, L) {
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const words = [];
    let letters = 0, bad = 0;
    tc.items.forEach((it) => {
      if (!it.str) return;
      const str = it.str.replace(/[-]|[\uD834][\uDD00-\uDDFF]/g, ' ');
      if (!str.trim()) return;
      const m = L.Util.transform(vp.transform, it.transform);
      const fh = Math.hypot(m[2], m[3]) || it.height || 10;
      const width = (it.width || 0) * (vp.scale || 1) || fh * 0.55 * str.length;
      const cw = width / Math.max(1, str.length);
      const top = m[5] - fh * 0.85;
      letters += (str.match(/\p{L}/gu) || []).length;
      bad += (str.match(/[�\u0000-\u0008]/g) || []).length;
      // 띄어쓰기로 나눠 낱말마다 위치를 잡는다 (한 조각에 "Am      F"처럼 여러 코드가 든 PDF가 많다)
      const re = /\S+/g;
      let k;
      while ((k = re.exec(str))) words.push({ text: k[0], x: m[4] + k.index * cw, y: top, w: k[0].length * cw, h: fh });
    });
    return { ok: letters >= 12 && bad < letters * 0.1, page: { width: vp.width, height: vp.height, lines: groupLines(words) } };
  }

  async function pdfPageImage(page) {
    const v1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(4, OCR_SIDE / Math.max(v1.width, v1.height)) });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp }).promise;
    return c;
  }

  async function imageCanvas(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('err.imageRead'));
        el.src = url;
      });
      const s = Math.min(1, OCR_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s);
      c.height = Math.round(img.naturalHeight * s);
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      return c;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* ---------- 글자 인식 ---------- */
  function nativePlugin() {
    const cap = window.Capacitor;
    if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return null;
    if (cap.isPluginAvailable && !cap.isPluginAvailable('MusicmoryNative')) return null;
    return cap.registerPlugin ? cap.registerPlugin('MusicmoryNative') : (cap.Plugins && cap.Plugins.MusicmoryNative);
  }
  const inNativeApp = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

  async function ocrNative(plugin, canvas) {
    const url = canvas.toDataURL('image/jpeg', 0.92);
    const res = await plugin.readText({ image: url.slice(url.indexOf(',') + 1) });
    const words = [];
    (res.lines || []).forEach((ln) => {
      const ws = ln.words && ln.words.length ? ln.words : [{ text: ln.text, x: ln.x, y: ln.y, w: ln.w, h: ln.h }];
      // iPhone은 한 줄(관찰)씩 돌려준다: 같은 줄의 낱말은 그 줄의 높이를 함께 쓴다
      ws.forEach((w) => words.push({ text: w.text, x: w.x, y: ln.y, w: w.w, h: ln.h }));
    });
    return { width: canvas.width, height: canvas.height, lines: groupLines(words) };
  }

  // 웹: Tesseract (한국어+영어). 처음 쓸 때 약 9MB를 불러온다.
  let tessWorker = null;
  async function tesseract() {
    if (tessWorker) return tessWorker;
    tessWorker = (async () => {
      if (!window.Tesseract) await loadScript(base() + 'vendor/ocr/tesseract.min.js').catch(() => { throw new Error('err.ocrLoad'); });
      const abs = (p) => new URL(base() + p, location.href).href;
      // SIMD를 쓸 수 있으면 빠른 것을, 아니면 보통 것을 (둘 다 vendor/ocr에 있다)
      const simd = simdOk();
      return window.Tesseract.createWorker(['kor', 'eng'], 1, {
        workerPath: abs('vendor/ocr/worker.min.js'), corePath: abs('vendor/ocr/tesseract-core-' + (simd ? 'simd-' : '') + 'lstm.wasm.js'), langPath: abs('vendor/ocr'), gzip: true, workerBlobURL: false,
      });
    })();
    tessWorker.catch(() => { tessWorker = null; });
    return tessWorker;
  }
  // 어두운 화면(다크 모드 스크린샷)은 밝게 뒤집어야 Tesseract가 잘 읽는다
  function lightBackground(canvas) {
    const g = canvas.getContext('2d');
    const d = g.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0;
    for (let i = 0; i < d.data.length; i += 16) sum += d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11;
    if (sum / (d.data.length / 16) > 110) return canvas;
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 255 - d.data[i]; d.data[i + 1] = 255 - d.data[i + 1]; d.data[i + 2] = 255 - d.data[i + 2]; }
    g.putImageData(d, 0, 0);
    return canvas;
  }
  // 코드 줄만 다시 읽는 영어 전용 일꾼 (한국어와 같이 읽으면 C를 '에', D7을 '07'로 읽는 일이 있다)
  let chordWorker = null;
  async function chordReader() {
    if (chordWorker) return chordWorker;
    chordWorker = (async () => {
      await tesseract();
      const abs = (p) => new URL(base() + p, location.href).href;
      const w = await window.Tesseract.createWorker('eng', 1, {
        workerPath: abs('vendor/ocr/worker.min.js'), corePath: abs('vendor/ocr/tesseract-core-' + (simdOk() ? 'simd-' : '') + 'lstm.wasm.js'), langPath: abs('vendor/ocr'), gzip: true, workerBlobURL: false,
      });
      await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: 'ABCDEFGabdegijmnorsuM#0123456789/()+-|°ø.', preserve_interword_spaces: '1' });
      return w;
    })();
    chordWorker.catch(() => { chordWorker = null; });
    return chordWorker;
  }
  function simdOk() {
    try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; }
  }
  const HANGUL = /[\u3131-\uD79D\u3040-\u30FF\u4E00-\u9FFF]/;
  // 코드 줄일 것 같은 줄: 짧은 낱말들이고, 절반 이상이 코드이거나 숫자·이상한 글자
  function maybeChordLine(line) {
    const toks = line.words.map((w) => w.text);
    if (!toks.length || toks.length > 14 || toks.some((t) => t.length > 8)) return false;
    const chordish = toks.filter((t) => isChord(t) || /^[0-9OoC\[(|]/.test(t) || (HANGUL.test(t) && t.length <= 2)).length;
    return toks.filter((t) => isChord(t)).length >= 1 && chordish >= toks.length * 0.6 && toks.filter((t) => HANGUL.test(t)).length <= toks.length / 2;
  }
  async function ocrTesseract(canvas) {
    // 작은 그림은 키워서 읽어야 잘 읽힌다
    if (Math.max(canvas.width, canvas.height) < 1600) {
      const k = Math.min(3, 1600 / Math.max(canvas.width, canvas.height));
      const big = document.createElement('canvas');
      big.width = Math.round(canvas.width * k);
      big.height = Math.round(canvas.height * k);
      const g = big.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(canvas, 0, 0, big.width, big.height);
      canvas = big;
    }
    lightBackground(canvas);
    const w = await tesseract();
    const { data } = await w.recognize(canvas, {}, { blocks: true, text: false });
    const words = [];
    (data.blocks || []).forEach((b) => (b.paragraphs || []).forEach((p) => (p.lines || []).forEach((l) => (l.words || []).forEach((x) => {
      if (x.confidence < 25 || !x.text.trim()) return;
      words.push({ text: x.text, x: x.bbox.x0, y: l.bbox.y0, w: x.bbox.x1 - x.bbox.x0, h: l.bbox.y1 - l.bbox.y0 });
    }))));
    const lines = groupLines(words);
    // 코드 줄은 영어 전용으로 다시 읽어 바로잡는다
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (!maybeChordLine(ln)) continue;
      try {
        const cw = await chordReader();
        const pad = Math.round(ln.h * 0.35);
        const rect = { left: Math.max(0, Math.round(ln.x - pad)), top: Math.max(0, Math.round(ln.y - pad)), width: Math.round(Math.min(canvas.width - ln.x + pad, ln.w + ln.h * 3)), height: Math.round(ln.h + pad * 2) };
        const r2 = (await cw.recognize(canvas, { rectangle: rect }, { blocks: true, text: false })).data;
        const ws = [];
        (r2.blocks || []).forEach((b) => (b.paragraphs || []).forEach((p) => (p.lines || []).forEach((l) => (l.words || []).forEach((x) => {
          if (x.text.trim()) ws.push({ text: x.text, x: x.bbox.x0, y: ln.y, w: x.bbox.x1 - x.bbox.x0, h: ln.h });
        }))));
        const good = (list) => list.filter((x) => isChord(x.text)).length;
        if (ws.length && good(ws) > good(ln.words)) lines[i] = Object.assign({}, ln, { words: ws, text: ws.map((x) => x.text).join(' ') });
      } catch (e) { /* 다시 읽기 실패: 처음 읽은 것 그대로 */ }
    }
    return { width: canvas.width, height: canvas.height, lines };
  }

  async function ocr(canvas) {
    const plugin = nativePlugin();
    if (plugin) return ocrNative(plugin, canvas);
    if (inNativeApp()) throw new Error('err.ocrNeedsUpdate'); // 예전에 만든 앱: Xcode로 다시 설치해야 글자 인식이 붙는다
    return ocrTesseract(canvas);
  }

  // 파일 → 쪽 목록. onProgress(done, total)
  async function readPages(file, onProgress) {
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
    const pages = [];
    if (isPdf) {
      const L = await pdfLib();
      let pdf;
      try { pdf = await L.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise; } catch (e) { throw new Error('err.pdfRead'); }
      const n = Math.min(pdf.numPages, MAX_PAGES);
      for (let p = 1; p <= n; p++) {
        if (onProgress) onProgress(p - 1, n);
        const page = await pdf.getPage(p);
        const tx = await pdfTextPage(page, L);
        pages.push(tx.ok ? tx.page : await ocr(await pdfPageImage(page)));
        pages[pages.length - 1].source = tx.ok ? 'pdf' : 'ocr';
      }
      if (onProgress) onProgress(n, n);
      return { pages, total: pdf.numPages };
    }
    if (onProgress) onProgress(0, 1);
    const pg = await ocr(await imageCanvas(file));
    pg.source = 'ocr';
    if (onProgress) onProgress(1, 1);
    return { pages: [pg], total: 1 };
  }

  /* ---------- 줄 나누기 → 코드 악보 글 ---------- */
  function classify(line) {
    const text = line.text.trim();
    if (!text) return 'junk';
    if (JUNK_RE.test(text)) return 'junk';
    const toks = line.words.map((w) => w.text);
    const real = toks.filter((x) => !NEUTRAL_RE.test(x));
    if (!real.length) return /\d/.test(text) && !/[|%]/.test(text) ? 'junk' : 'chord';
    const chords = real.filter(isChord).length;
    if (chords && chords >= real.length * 0.75) return 'chord';
    if (text.length <= 34 && SECTION_RE.test(text)) return 'section';
    if (META_RES.some(([, re]) => re.test(text))) return 'meta';
    return 'lyric';
  }

  // 오선 악보의 가사는 음절 사이에 '-'가 있다 (Twin - kle): 하이픈을 지우고 음절을 붙인다 (위치는 음절마다 그대로)
  function glueHyphens(line) {
    const ws = line.words;
    if (!ws.some((w, i) => i > 0 && i < ws.length - 1 && /^[-–—_]+$/.test(w.text))) return line;
    const out = [];
    let glue = false;
    ws.forEach((w) => {
      if (/^[-–—_]+$/.test(w.text) && out.length) { glue = true; return; }
      out.push(Object.assign({}, w, { glue }));
      glue = false;
    });
    return Object.assign({}, line, { staff: true, words: out, text: out.map((w, i) => (i && !w.glue ? ' ' : '') + w.text).join('') });
  }

  // 가사 줄의 글자마다 가로 위치
  function charPositions(line) {
    const chars = [], xs = [], starts = [];
    line.words.forEach((w, i) => {
      if (i && !w.glue) { chars.push(' '); xs.push(line.words[i - 1].x + line.words[i - 1].w); }
      starts.push(chars.length);
      const n = Array.from(w.text).length;
      Array.from(w.text).forEach((c, k) => { chars.push(c); xs.push(w.x + (w.w * k) / n); });
    });
    return { chars, xs, starts };
  }

  // 코드 줄 + 가사 줄 → "[G]가사 [D]가사" 한 줄
  function mergeLine(chordLine, lyricLine) {
    const { chars, xs, starts } = charPositions(lyricLine);
    const end = lyricLine.x + lyricLine.w;
    const at = new Map(); // 글자 번호 → 코드들
    chordLine.words.forEach((w) => {
      const tok = clean(w.text);
      if (!isChord(tok)) return;
      let idx;
      if (w.x > end - 2) idx = chars.length;
      else if (lyricLine.staff) {
        // 오선 악보: 가사는 음절마다 음표 밑 가운데, 코드는 음표 왼쪽 끝에서 시작한다 → 가장 가까운 음절의 첫 글자
        let best = 0, bd = Infinity;
        lyricLine.words.forEach((x, k) => { const d = Math.abs(x.x + x.w / 2 - (w.x + chordLine.h * 0.4)); if (d < bd) { bd = d; best = k; } });
        idx = starts[best];
      } else {
        let best = 0, bd = Infinity;
        xs.forEach((x, i) => { if (chars[i] === ' ') return; const d = Math.abs(x - w.x); if (d < bd) { bd = d; best = i; } });
        idx = best;
      }
      if (!at.has(idx)) at.set(idx, []);
      at.get(idx).push(tok);
    });
    let out = '';
    for (let i = 0; i <= chars.length; i++) {
      if (at.has(i)) {
        const list = at.get(i);
        // 가사 끝을 넘어간 코드는 한 칸씩 띄운다
        out += i === chars.length && i > 0 ? ' ' + list.map((c) => '[' + c + ']').join(' ') : list.map((c) => '[' + c + ']').join('');
      }
      if (i < chars.length) out += chars[i];
    }
    return out;
  }

  function chordOnly(line) {
    return line.words.map((w) => {
      const tok = clean(w.text);
      if (isChord(tok)) return (w.text.startsWith('|') ? '| ' : '') + '[' + tok + ']' + (/\|$/.test(w.text) ? ' |' : '');
      return w.text;
    }).join(' ');
  }

  // 가사 줄에 [Am]처럼 코드가 이미 들어 있으면 그대로 둔다
  const hasInline = (text) => /\[[A-G][^\]\s]{0,10}\]/.test(text);

  function toChordPro(pages, fallbackTitle) {
    const meta = { title: '', artist: '', key: '', capo: '' };
    const out = [];
    let chordLines = 0, lyricLines = 0;
    // 제목: 첫 쪽 위쪽에서 가장 큰 글자 줄
    const first = pages[0];
    if (first && first.lines.length) {
      const lyricH = first.lines.filter((l) => classify(l) === 'lyric').map((l) => l.h).sort((a, b) => a - b);
      const med = lyricH.length ? lyricH[Math.floor(lyricH.length / 2)] : 0;
      const top = first.lines.filter((l) => l.y < first.height * 0.3 && classify(l) === 'lyric');
      const big = top.slice().sort((a, b) => b.h - a.h)[0];
      if (big && (big.h >= med * 1.25 || top.indexOf(big) === 0 && first.lines.indexOf(big) <= 1)) {
        meta.title = big.text.trim();
        big.used = true;
        // 제목 바로 아래 작은 줄은 가수·작곡가인 경우가 많다
        const next = first.lines[first.lines.indexOf(big) + 1];
        if (next && classify(next) === 'lyric' && next.y - (big.y + big.h) < big.h * 1.5 && next.h < big.h && next.text.length < 60) { meta.artist = next.text.trim(); next.used = true; }
      }
    }
    pages.forEach((page, pi) => {
      const lines = page.lines.filter((l) => !l.used);
      const kinds = lines.map(classify);
      lines.forEach((l, i) => { if (kinds[i] === 'lyric') lines[i] = glueHyphens(l); });
      if (pi > 0 && out.length && out[out.length - 1] !== '') out.push('');
      // 보통 줄 간격 (오선 악보처럼 줄 사이가 늘 넓은 쪽에서는 빈 줄을 넣지 않게)
      const gaps = [];
      for (let i = 1; i < lines.length; i++) if (kinds[i] !== 'junk' && kinds[i - 1] !== 'junk') gaps.push(lines[i].y - (lines[i - 1].y + lines[i - 1].h));
      gaps.sort((a, b) => a - b);
      const usual = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
      let prevBottom = null;
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i], k = kinds[i];
        // 줄 사이가 크게 벌어지면 빈 줄 (문단·절이 바뀐 곳)
        if (prevBottom !== null && l.y - prevBottom > Math.max(l.h * 1.6, usual * 1.8) && out.length && out[out.length - 1] !== '') out.push('');
        prevBottom = l.y + l.h;
        if (k === 'junk') continue;
        if (k === 'meta') {
          META_RES.forEach(([name, re]) => { const m = re.exec(l.text.trim()); if (m && !meta[name]) meta[name] = m[1].trim(); });
          continue;
        }
        if (k === 'section') {
          if (out.length && out[out.length - 1] !== '') out.push('');
          out.push('# ' + l.text.trim().replace(/^[\[(]\s*|\s*[\])]?\s*:?$/g, ''));
          continue;
        }
        if (k === 'chord') {
          chordLines++;
          // 바로 아래 가사 줄을 찾는다. 오선 악보면 그 사이의 마디 번호·악기 이름(왼쪽 여백)은 건너뛴다
          let j = i + 1;
          while (j < lines.length && (kinds[j] === 'junk' || (kinds[j] === 'lyric' && lines[j].x + lines[j].w < l.x + l.h && lines[j].text.length < 20))) j++;
          const n = lines[j];
          const gap = n ? n.y - (l.y + l.h) : Infinity;
          const overlap = n && n.x < l.x + l.w + l.h * 2 && n.x + n.w > l.x - l.h * 2;
          if (n && kinds[j] === 'lyric' && !hasInline(n.text) && gap < l.h * 9 && overlap) {
            out.push(mergeLine(l, n));
            lyricLines++;
            prevBottom = n.y + n.h;
            i = j;
          } else out.push(chordOnly(l));
          continue;
        }
        lyricLines++;
        out.push(l.text.trim());
      }
    });
    while (out.length && out[out.length - 1] === '') out.pop();
    while (out.length && out[0] === '') out.shift();
    if (!out.length) throw new Error('err.noText');
    if (!meta.key) {
      // 조가 적혀 있지 않으면 첫 코드를 조로 본다 (대부분 으뜸화음으로 시작한다)
      const m = /\[([A-G](?:#|b|♯|♭)?)(m(?!aj))?/.exec(out.join('\n'));
      if (m) meta.guessedKey = m[1] + (m[2] ? 'm' : '');
    }
    const head = ['{title: ' + (meta.title || fallbackTitle || 'Lead sheet') + '}'];
    if (meta.artist) head.push('{artist: ' + meta.artist + '}');
    if (meta.key) head.push('{key: ' + meta.key + '}');
    if (meta.capo) head.push('{capo: ' + meta.capo + '}');
    return { text: head.join('\n') + '\n\n' + out.join('\n') + '\n', title: meta.title || fallbackTitle || '', chordLines, lyricLines };
  }

  // 여러 파일(한 곡을 여러 장 찍은 스크린샷)은 차례로 이어 붙여 한 곡으로 만든다
  async function read(files, onProgress) {
    files = Array.isArray(files) ? files : [files];
    const pages = [];
    let total = 0;
    for (let i = 0; i < files.length; i++) {
      const r = await readPages(files[i], (d, n) => { if (onProgress) onProgress(pages.length + d, pages.length + n + (files.length - i - 1)); });
      pages.push(...r.pages);
      total += r.total;
    }
    const res = toChordPro(pages, (files[0].name || '').replace(/\.[^.]+$/, '').replace(/^(?:IMG|Screenshot|스크린샷|image)[\s_-]*[\d\s_.-]*$/i, ''));
    res.text = autoParts(res.text); // 파트 이름이 없으면 단락을 보고 Verse·Chorus로 나눈다
    res.pages = pages.length;
    res.total = total;
    res.ocr = pages.some((p) => p.source === 'ocr');
    return res;
  }

  /* ---------- 코드 악보 글 읽기 ---------- */
  // → { meta:{title,artist,key,capo}, blocks:[{type:'section',name} | {type:'line', segs:[{chord,text}]} | {type:'blank'}] }
  // → { meta, blocks:[{type:'section',name,src} | {type:'line', src, segs:[{chord,chordAt,chordLen,text,textAt}]} | {type:'blank'}] }
  // src = 원래 글의 몇째 줄, chordAt·textAt = 그 줄에서 몇째 글자 (화면에서 눌러 코드를 넣고 고칠 때 쓴다)
  function parse(text) {
    const meta = { title: '', artist: '', key: '', capo: '' };
    const blocks = [];
    String(text || '').split(/\r?\n/).forEach((raw, li) => {
      const line = raw.replace(/\s+$/, '');
      let m;
      if ((m = /^\{\s*(title|t|artist|subtitle|st|key|capo)\s*:\s*(.*?)\s*\}$/i.exec(line))) {
        const k = { t: 'title', st: 'artist', subtitle: 'artist' }[m[1].toLowerCase()] || m[1].toLowerCase();
        meta[k] = m[2];
        return;
      }
      if ((m = /^\{\s*(?:c|comment|soc|sov|sob|start_of_\w+)\s*:?\s*(.*?)\s*\}$/i.exec(line))) { blocks.push({ type: 'section', name: m[1] || '', src: li }); return; }
      if (/^\{.*\}$/.test(line)) return; // 모르는 지시어
      if ((m = /^#\s*(.+)$/.exec(line))) { blocks.push({ type: 'section', name: m[1].trim(), src: li }); return; }
      if (!line.trim()) { if (blocks.length && blocks[blocks.length - 1].type !== 'blank') blocks.push({ type: 'blank', src: li }); return; }
      const segs = [];
      const re = /\[([^\]]*)\]/g;
      let last = 0, chord = null, chordAt = -1, chordLen = 0, t;
      while ((t = re.exec(line))) {
        if (t.index > last || chord !== null) segs.push({ chord, chordAt, chordLen, text: line.slice(last, t.index), textAt: last });
        chord = t[1].trim();
        chordAt = t.index;
        chordLen = t[0].length;
        last = t.index + t[0].length;
      }
      segs.push({ chord, chordAt, chordLen, text: line.slice(last), textAt: last });
      blocks.push({ type: 'line', src: li, len: line.length, segs: segs.filter((x) => x.chord || x.text) });
    });
    while (blocks.length && blocks[blocks.length - 1].type === 'blank') blocks.pop();
    return { meta, blocks };
  }

  /* ---------- 파트(구간): 이름과 짧은 표시 (V1, PC, C1, BR …) ---------- */
  const PART_KINDS = [
    ['IN', /^(intro|전주|인트로|イントロ|前奏|introducción)/i],
    ['PC', /^(pre[\s-]?chorus|프리\s?코러스|bメロ|導歌|pre[\s-]?coro)/i],
    ['C', /^(chorus|후렴|코러스|サビ|副歌|refrain|estribillo|coro|ch\s?\d*$)/i],
    ['V', /^(verse|벌스|\d+\s?절|aメロ|主歌|estrofa|v\s?\d*$)/i],
    ['BR', /^(bridge|브릿지|브리지|puente|ブリッジ|桥段)/i],
    ['IT', /^(interlude|간주|間奏|间奏|interludio)/i],
    ['INST', /^(instrumental|inst\b)/i],
    ['SOLO', /^(solo|솔로)/i],
    ['OUT', /^(outro|후주|아웃트로|アウトロ|尾奏)/i],
    ['END', /^(ending|엔딩|마무리|coda|코다|final)/i],
    ['TAG', /^(tag|태그)/i],
    ['H', /^(hook|훅)/i],
    ['RAP', /^(rap|랩)/i],
    ['BRK', /^(break|브레이크)/i],
  ];
  function partKind(name) {
    const n = String(name || '').trim();
    const hit = PART_KINDS.find(([, re]) => re.test(n));
    return hit ? hit[0] : null;
  }
  // 곡의 파트 목록: [{ name, short, src, i }]. 같은 종류가 여러 번이면 번호를 붙인다 (V1 V2, C1 C2).
  function shortNames(names) {
    const kinds = names.map((x) => partKind(x));
    const total = {}, seen = {};
    kinds.forEach((k) => { if (k) total[k] = (total[k] || 0) + 1; });
    return names.map((name, i) => {
      const k = kinds[i];
      const num = (/(\d+)/.exec(name) || [])[1];
      if (k) {
        seen[k] = (seen[k] || 0) + 1;
        return k + (num || (total[k] > 1 || k === 'V' ? seen[k] : ''));
      }
      return String(name).replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3).toUpperCase() || String(i + 1);
    });
  }
  function partsOf(text) {
    const secs = parse(text).blocks.filter((x) => x.type === 'section');
    const shorts = shortNames(secs.map((x) => x.name));
    return secs.map((x, i) => ({ name: x.name, short: shorts[i], src: x.src, i }));
  }

  // 파트 이름이 없는 곡: 빈 줄로 나뉜 단락을 보고 나눈다.
  // 가사가 되풀이되는 단락 = 후렴(Chorus), 후렴 바로 앞에 늘 오는 되풀이 단락 = Pre-Chorus,
  // 두 번째 후렴 뒤의 처음 나오는 단락 = Bridge, 나머지 = Verse 1, 2 …, 코드만 있는 단락 = Intro / Interlude / Outro
  function autoParts(text) {
    const lines = String(text || '').split(/\r?\n/);
    if (lines.some((l) => /^#\s*\S|^\{\s*(?:c|comment|soc|sov|start_of_\w+)\b/i.test(l))) return text; // 이미 파트가 있다
    const paras = [];
    let cur = null;
    lines.forEach((l, i) => {
      if (/^\{.*\}$/.test(l.trim())) { cur = null; return; }
      if (!l.trim()) { cur = null; return; }
      if (!cur) { cur = { start: i, lines: [] }; paras.push(cur); }
      cur.lines.push(l);
    });
    if (paras.length < 2) return text;
    const lyricOf = (p) => p.lines.map((l) => l.replace(/\[[^\]]*\]/g, '')).join(' ').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const grams = (str) => { const g = new Map(); for (let i = 0; i < str.length - 1; i++) { const k = str.slice(i, i + 2); g.set(k, (g.get(k) || 0) + 1); } return g; };
    const sim = (a, b) => {
      if (!a.length || !b.length) return 0;
      const ga = grams(a), gb = grams(b);
      let both = 0;
      ga.forEach((v, k) => { both += Math.min(v, gb.get(k) || 0); });
      return (2 * both) / Math.max(1, a.length - 1 + b.length - 1);
    };
    paras.forEach((p) => { p.lyric = lyricOf(p); p.chordOnly = p.lyric.length === 0; });
    // 비슷한 단락끼리 묶기
    let gid = 0;
    paras.forEach((p, i) => {
      if (p.chordOnly) return;
      const same = paras.slice(0, i).find((q) => !q.chordOnly && sim(p.lyric, q.lyric) >= 0.6);
      p.g = same ? same.g : gid++;
    });
    const count = {};
    paras.forEach((p) => { if (p.g !== undefined) count[p.g] = (count[p.g] || 0) + 1; });
    const repeated = Object.keys(count).filter((g) => count[g] > 1).map(Number);
    // 후렴: 가장 많이 되풀이되는 묶음 (같으면 가사가 긴 쪽)
    const chorusG = repeated.sort((a, b) => count[b] - count[a] || paras.find((p) => p.g === b).lyric.length - paras.find((p) => p.g === a).lyric.length)[0];
    const name = new Array(paras.length).fill(null);
    let verse = 0, chorusSeen = 0;
    paras.forEach((p, i) => {
      if (p.chordOnly) { name[i] = i === 0 ? 'Intro' : i === paras.length - 1 ? 'Outro' : 'Interlude'; return; }
      if (p.g === chorusG) { name[i] = 'Chorus'; chorusSeen++; return; }
      const next = paras[i + 1];
      if (count[p.g] > 1 && next && next.g === chorusG) { name[i] = 'Pre-Chorus'; return; }
      if (chorusSeen >= 2 && count[p.g] === 1 && !name.includes('Bridge')) { name[i] = 'Bridge'; return; }
      // 되풀이 없는 곡(후렴을 못 찾음)이면 그냥 Verse 1, 2 …
      name[i] = 'Verse ' + ++verse;
    });
    // 같은 이름 Verse가 하나뿐이면 번호는 그대로 둔다 (V1)
    const out = lines.slice();
    for (let i = paras.length - 1; i >= 0; i--) out.splice(paras[i].start, 0, '# ' + name[i]);
    // 파트 앞에 빈 줄
    return out.join('\n').replace(/([^\n])\n# /g, '$1\n\n# ');
  }

  /* ---------- 코드 넣기·고치기 (화면에서 가사를 눌러) ---------- */
  // line번째 줄의 col 글자 위에 코드를 넣는다. 그 글자에 이미 코드가 붙어 있으면 바꾼다. chord가 빈 글이면 지운다.
  function setChordAt(text, line, col, chord) {
    const lines = String(text).split('\n');
    const l = lines[line] || '';
    const before = l.slice(0, col);
    const m = /\[[^\]]*\]$/.exec(before);
    const ins = chord ? '[' + chord + ']' : '';
    lines[line] = m ? before.slice(0, m.index) + ins + l.slice(col) : before + ins + l.slice(col);
    return lines.join('\n');
  }
  // 이미 있는 코드(대괄호가 at에서 시작, len 글자)를 바꾸거나 지운다
  function replaceChord(text, line, at, len, chord) {
    const lines = String(text).split('\n');
    const l = lines[line] || '';
    lines[line] = l.slice(0, at) + (chord ? '[' + chord + ']' : '') + l.slice(at + len);
    return lines.join('\n');
  }
  // 곡에 쓰인 코드 (자주 쓴 순서)
  function chordsUsed(text) {
    const c = new Map();
    (String(text).match(/\[([^\]]+)\]/g) || []).forEach((x) => { const k = x.slice(1, -1).trim(); if (isChord(k)) c.set(k, (c.get(k) || 0) + 1); });
    return Array.from(c.keys()).sort((a, b) => c.get(b) - c.get(a));
  }

  /* ---------- 조옮김 ---------- */
  const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const PCS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);
  function notePc(root) {
    const m = /^([A-G])(#|b|♯|♭)?$/.exec(root);
    if (!m) return null;
    return (PCS[m[1]] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0) + 12) % 12;
  }
  function spell(pc, flats) { return (flats ? FLATS : SHARPS)[((pc % 12) + 12) % 12]; }
  // 조옮김한 조 이름 (단조 'm' 유지)
  function transposeKey(key, n) {
    const m = /^([A-G](?:#|b|♯|♭)?)(m?)/.exec(key || '');
    if (!m) return key || '';
    const pc = notePc(m[1]);
    if (pc === null) return key;
    const sharp = spell(pc + n, false) + m[2], flat = spell(pc + n, true) + m[2];
    if (sharp === flat) return sharp;
    return FLAT_KEYS.has(flat) ? flat : sharp;
  }
  function transposeChord(ch, n, flats) {
    if (!n) return ch;
    return ch.replace(/^([A-G](?:#|b|♯|♭)?)|\/([A-G](?:#|b|♯|♭)?)/g, (all, root, bass) => {
      const r = root || bass, pc = notePc(r);
      if (pc === null) return all;
      return (bass ? '/' : '') + spell(pc + n, flats);
    });
  }
  // 조옮김할 때 ♭으로 쓸지: 옮긴 조가 ♭ 조이면, 조를 모르면 원래 코드들이 ♭을 쓰면
  function prefersFlats(key, n, text) {
    if (key) return FLAT_KEYS.has(transposeKey(key, n));
    const f = (text.match(/\[[A-G](?:b|♭)/g) || []).length, s = (text.match(/\[[A-G](?:#|♯)/g) || []).length;
    return f > s;
  }

  // 코드가 하나라도 있는지, 첫 코드로 짐작한 조
  function guessKey(text) {
    const m = /\[([A-G](?:#|b|♯|♭)?)(m(?!aj))?/.exec(text || '');
    return m ? m[1] + (m[2] ? 'm' : '') : '';
  }

  /* ---------- 화면에 그리기 ---------- */
  // opts: { transpose, flats, tap } → DocumentFragment
  // tap: 코드 넣기 모드 — 글자마다 눌러서 그 위에 코드를 넣을 수 있게 위치(data-l, data-c)를 단다
  function render(text, opts) {
    const o = opts || {};
    const { blocks, meta } = parse(text);
    const n = o.transpose || 0;
    const flats = o.flats !== undefined ? o.flats : prefersFlats(meta.key || guessKey(text), n, text);
    const parts = partsOf(text);
    const frag = document.createDocumentFragment();
    let sec = null, secNo = -1;
    const newSec = (name) => {
      sec = document.createElement('section');
      sec.className = 'cs-sec';
      if (name !== null) {
        secNo++;
        const p = parts[secNo];
        sec.dataset.part = String(secNo);
        sec.id = 'cs-part-' + secNo;
        const h = document.createElement('h3');
        if (p && p.short) { const sh = document.createElement('span'); sh.className = 'cs-short'; sh.textContent = p.short; h.appendChild(sh); }
        h.appendChild(document.createTextNode(name));
        sec.appendChild(h);
      }
      frag.appendChild(sec);
    };
    blocks.forEach((b) => {
      if (b.type === 'section') { newSec(b.name); return; }
      if (!sec) newSec(null);
      if (b.type === 'blank') {
        const sp = document.createElement('div');
        sp.className = 'cs-gap';
        sec.appendChild(sp);
        return;
      }
      const div = document.createElement('div');
      const hasChord = b.segs.some((x) => x.chord) || o.tap;
      const hasText = b.segs.some((x) => x.text.trim());
      div.className = 'cs-line' + (hasChord ? '' : ' nochord') + (hasText ? '' : ' chordonly');
      // 낱말마다 조각으로 나눠 좁은 화면에서는 낱말 사이에서 줄이 바뀌게 한다 (코드는 첫 조각 위에)
      const pieces = [];
      b.segs.forEach((x) => {
        const re = /\s*\S+\s*|\s+/g;
        let m, k = 0;
        while ((m = re.exec(x.text))) { pieces.push({ chord: k === 0 ? x.chord : null, chordAt: k === 0 ? x.chordAt : -1, chordLen: x.chordLen, text: m[0], textAt: x.textAt + m.index }); k++; }
        if (!k) pieces.push({ chord: x.chord, chordAt: x.chordAt, chordLen: x.chordLen, text: '', textAt: x.textAt });
      });
      pieces.forEach((x) => {
        const seg = document.createElement('span');
        seg.className = 'cs-seg';
        if (hasChord) {
          const c = document.createElement('b');
          c.className = 'cs-ch';
          c.textContent = x.chord ? transposeChord(x.chord, n, flats) : ' ';
          if (o.tap && x.chord) { c.dataset.l = b.src; c.dataset.at = x.chordAt; c.dataset.len = x.chordLen; c.dataset.chord = x.chord; }
          seg.appendChild(c);
        }
        const ly = document.createElement('span');
        ly.className = 'cs-ly';
        if (o.tap) {
          let off = 0;
          Array.from(x.text).forEach((ch) => {
            const i = document.createElement('i');
            i.textContent = ch === ' ' ? '\u00a0' : ch;
            i.dataset.l = b.src;
            i.dataset.c = x.textAt + off;
            off += ch.length;
            ly.appendChild(i);
          });
        } else ly.textContent = x.text.replace(/ /g, ' '); // 띄어쓰기를 살린다
        seg.appendChild(ly);
        div.appendChild(seg);
      });
      if (o.tap) { // 줄 끝에 코드 더하기
        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'cs-add';
        add.textContent = '+';
        add.dataset.l = b.src;
        add.dataset.c = b.len;
        div.appendChild(add);
      }
      sec.appendChild(div);
    });
    return frag;
  }

  // 안경·내보내기용: 코드 위·가사 아래 두 줄 글로
  function toPlainLines(text, n, flats) {
    const { blocks, meta } = parse(text);
    if (flats === undefined) flats = prefersFlats(meta.key || guessKey(text), n || 0, text);
    const out = [];
    blocks.forEach((b) => {
      if (b.type === 'section') { out.push({ kind: 'section', text: b.name }); return; }
      if (b.type === 'blank') { out.push({ kind: 'blank' }); return; }
      let chords = '', lyric = '';
      b.segs.forEach((s) => {
        const c = s.chord ? transposeChord(s.chord, n || 0, flats) : '';
        const w = Math.max(Array.from(s.text).length, c ? c.length + 1 : 0);
        chords += c.padEnd(w, ' ');
        lyric += s.text.padEnd(w, ' ');
      });
      out.push({ kind: 'line', chords: chords.replace(/\s+$/, ''), lyric: lyric.replace(/\s+$/, '') });
    });
    return { meta, lines: out };
  }

  const MARK = '{musicmory-leadsheet}';
  const isLeadSheet = (s) => typeof s === 'string' && s.startsWith(MARK);
  const wrap = (text) => MARK + '\n' + text;
  const unwrap = (s) => (isLeadSheet(s) ? s.slice(MARK.length).replace(/^\n/, '') : s);

  SA.leadsheet = { read, readPages, toChordPro, classify, parse, render, toPlainLines, transposeChord, transposeKey, guessKey, prefersFlats, isChord, isLeadSheet, wrap, unwrap, groupLines, partsOf, partKind, shortNames, autoParts, setChordAt, replaceChord, chordsUsed };
})();
