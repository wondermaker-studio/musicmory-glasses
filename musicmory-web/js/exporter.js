/* Musicmory exporter: 화면에 그려진 악보를 그림(PNG)과 PDF로 만든다.
 * 제목은 맨 위에, 작곡가는 악보 끝에 작게 넣는다. 메모(펜·형광펜·글자)도 함께 그린다. */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});
  const FONT = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", "PingFang SC", "Hiragino Sans", sans-serif';

  // 화면의 악보(SVG)를 캔버스로 옮긴다. k배 해상도.
  async function rasterize(svgEl, k) {
    const rect = svgEl.getBoundingClientRect();
    const clone = svgEl.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', rect.width);
    clone.setAttribute('height', rect.height);
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('err.exportImage'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(rect.width * k);
    canvas.height = Math.round(rect.height * k);
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { canvas, width: rect.width, height: rect.height };
  }

  // 악보를 줄(system) 단위 조각으로 나눈다. steps의 y·h는 종이 기준이므로 oy(악보 그림의 종이 안 위치)를 뺀다.
  function slices(steps, oy, height) {
    const bands = [];
    steps.forEach((s) => {
      const top = s.y - oy, bottom = top + s.h;
      const last = bands[bands.length - 1];
      if (last && top < last.bottom - 2) { last.top = Math.min(last.top, top); last.bottom = Math.max(last.bottom, bottom); }
      else bands.push({ top, bottom });
    });
    bands.sort((a, b) => a.top - b.top);
    const cuts = [0];
    for (let i = 0; i + 1 < bands.length; i++) cuts.push((bands[i].bottom + bands[i + 1].top) / 2);
    cuts.push(height);
    const out = [];
    for (let i = 0; i + 1 < cuts.length; i++) if (cuts[i + 1] - cuts[i] > 1) out.push({ y: cuts[i], h: cuts[i + 1] - cuts[i] });
    return out.length ? out : [{ y: 0, h: height }];
  }

  const toBlob = (canvas, type, q) => new Promise((resolve) => canvas.toBlob(resolve, type, q));

  // opts: { svg, paper, steps, title, composer, ink }
  async function prepare(opts, k) {
    const ras = await rasterize(opts.svg, k);
    const pr = opts.paper.getBoundingClientRect(), sr = opts.svg.getBoundingClientRect();
    const ox = sr.left - pr.left, oy = sr.top - pr.top;
    if (opts.ink && opts.ink.marks.length) opts.ink.paint(ras.canvas.getContext('2d'), ox, oy, k);
    return Object.assign(ras, { ox, oy });
  }

  async function toPng(opts) {
    const k = Math.min(2, 5200 / Math.max(1, opts.svg.getBoundingClientRect().height));
    const ras = await prepare(opts, Math.max(1, k));
    const kk = ras.canvas.width / ras.width;
    const pad = 28 * kk, head = (opts.title ? 54 : 0) * kk, foot = (opts.composer ? 34 : 0) * kk;
    const canvas = document.createElement('canvas');
    canvas.width = ras.canvas.width + pad * 2;
    canvas.height = ras.canvas.height + pad * 2 + head + foot;
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#111';
    if (opts.title) {
      g.font = '700 ' + 24 * kk + 'px ' + FONT;
      g.textAlign = 'center';
      g.fillText(opts.title, canvas.width / 2, pad + 30 * kk, canvas.width - pad * 2);
    }
    g.drawImage(ras.canvas, pad, pad + head);
    if (opts.composer) {
      g.font = '400 ' + 12 * kk + 'px ' + FONT;
      g.textAlign = 'right';
      g.fillStyle = '#444';
      g.fillText(opts.composer, canvas.width - pad, pad + head + ras.canvas.height + 20 * kk, canvas.width - pad * 2);
    }
    return toBlob(canvas, 'image/png');
  }

  // A4 세로 PDF. 줄이 쪽 사이에서 잘리지 않게 나눈다.
  async function toPdf(opts) {
    const PW = 1240, PH = 1754, M = 84; // 150dpi A4
    const cw = PW - M * 2;
    const ras = await prepare(opts, Math.min(3, cw / Math.max(1, opts.svg.getBoundingClientRect().width)) || 1);
    const kk = ras.canvas.width / ras.width, fit = cw / ras.canvas.width;
    const parts = slices(opts.steps, ras.oy, ras.height);
    const pages = [];
    let canvas, g, y;
    const newPage = () => {
      canvas = document.createElement('canvas');
      canvas.width = PW; canvas.height = PH;
      g = canvas.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, PW, PH);
      pages.push(canvas);
      y = M;
    };
    newPage();
    if (opts.title) {
      g.fillStyle = '#111';
      g.font = '700 40px ' + FONT;
      g.textAlign = 'center';
      g.fillText(opts.title, PW / 2, y + 40, cw);
      y += 84;
    }
    parts.forEach((p) => {
      let h = p.h * kk * fit, scale = 1;
      if (h > PH - M * 2) { scale = (PH - M * 2) / h; h = PH - M * 2; }
      if (y + h > PH - M) newPage();
      g.drawImage(ras.canvas, 0, p.y * kk, ras.canvas.width, p.h * kk, M + (cw * (1 - scale)) / 2, y, cw * scale, h);
      y += h;
    });
    if (opts.composer) {
      if (y + 44 > PH - M) newPage();
      g.fillStyle = '#444';
      g.font = '400 20px ' + FONT;
      g.textAlign = 'right';
      g.fillText(opts.composer, PW - M, y + 28, cw);
    }
    if (pages.length > 1) pages.forEach((c, i) => {
      const gg = c.getContext('2d');
      gg.fillStyle = '#777';
      gg.font = '400 18px ' + FONT;
      gg.textAlign = 'center';
      gg.fillText(String(i + 1), PW / 2, PH - 40);
    });
    const jpegs = [];
    for (const c of pages) jpegs.push(new Uint8Array(await (await toBlob(c, 'image/jpeg', 0.92)).arrayBuffer()));
    return buildPdf(jpegs, PW, PH);
  }

  // JPEG 그림 한 장을 한 쪽으로 하는 PDF를 직접 만든다.
  function buildPdf(jpegs, pw, ph) {
    const enc = new TextEncoder();
    const chunks = [], offsets = [];
    let size = 0;
    const push = (data) => { const u8 = typeof data === 'string' ? enc.encode(data) : data; chunks.push(u8); size += u8.length; };
    const obj = (n, body) => { offsets[n] = size; push(n + ' 0 obj\n'); body(); push('\nendobj\n'); };
    push('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
    const n = jpegs.length, W = 595.28, H = 841.89;
    const kids = jpegs.map((_, i) => 3 + i * 3 + ' 0 R').join(' ');
    obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => push('<< /Type /Pages /Count ' + n + ' /Kids [' + kids + '] >>'));
    jpegs.forEach((jpg, i) => {
      const page = 3 + i * 3, content = page + 1, image = page + 2;
      const stream = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
      obj(page, () => push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + image + ' 0 R >> >> /Contents ' + content + ' 0 R >>'));
      obj(content, () => push('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream'));
      obj(image, () => {
        push('<< /Type /XObject /Subtype /Image /Width ' + pw + ' /Height ' + ph + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n');
        push(jpg);
        push('\nendstream');
      });
    });
    const xref = size, count = 3 + n * 3;
    let table = 'xref\n0 ' + count + '\n0000000000 65535 f \n';
    for (let i = 1; i < count; i++) table += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    push(table + 'trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(chunks, { type: 'application/pdf' });
  }

  SA.exporter = { toPng, toPdf, slices, buildPdf };
})();
