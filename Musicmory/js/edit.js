/* Musicmory edit: 악보 위에서 바로 고치기 — 음표 나누기·합치기, 쉼표↔음표, 이음줄, 작곡가,
 * 그리고 박자 바꾸기(4/4 ↔ 6/8 등)를 위한 악보 ↔ 음표 목록 변환. */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});
  const { core, tools } = SA;
  const { child, textOf } = core;
  const near = (a, b) => Math.abs(a - b) < 1e-3;

  const TYPES = [[4, 'whole', 0], [3, 'half', 1], [2, 'half', 0], [1.5, 'quarter', 1], [1, 'quarter', 0], [0.75, 'eighth', 1], [0.5, 'eighth', 0], [0.375, '16th', 1], [0.25, '16th', 0], [0.125, '32nd', 0]];
  const typeFor = (q) => TYPES.find((t) => near(t[0], q)) || null;
  const AFTER_TYPE = ['dot', 'accidental', 'time-modification', 'stem', 'notehead', 'notehead-text', 'staff', 'beam', 'notations', 'lyric', 'play', 'listen'];

  function insertBeforeAny(el, node, names) {
    let before = null;
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) if (names.includes(c.nodeName)) { before = c; break; }
    el.insertBefore(node, before);
  }

  function setDur(doc, el, q, divisions) {
    const ty = typeFor(q);
    child(el, 'duration').textContent = String(Math.round(q * divisions));
    let t = child(el, 'type');
    if (!t) { t = doc.createElement('type'); insertBeforeAny(el, t, AFTER_TYPE); }
    t.textContent = ty[1];
    Array.from(el.children).forEach((c) => { if (c.nodeName === 'dot') el.removeChild(c); });
    for (let i = 0; i < ty[2]; i++) el.insertBefore(doc.createElement('dot'), t.nextSibling);
    const r = child(el, 'rest');
    if (r) r.removeAttribute('measure');
  }

  // 나눗셈이 딱 떨어지게 악보 전체의 길이 단위를 두 배로 늘린다.
  function rescale(doc) {
    doc.querySelectorAll('divisions, duration').forEach((e) => { e.textContent = String(Math.round(parseFloat(e.textContent) * 2)); });
  }

  const stripTies = (el) => {
    Array.from(el.children).forEach((c) => { if (c.nodeName === 'tie') el.removeChild(c); });
    el.querySelectorAll('notations > tied').forEach((t) => t.parentNode.removeChild(t));
    const n = child(el, 'notations');
    if (n && !n.firstElementChild) el.removeChild(n);
  };
  const stripBeams = (measure) => measure.querySelectorAll('beam').forEach((b) => b.parentNode.removeChild(b));

  // 고칠 음(머리 음 + 같은 자리의 화음 음들)을 찾는다.
  function find(doc, mi, off, tgt) {
    let fallback = null;
    const parts = Array.from(doc.querySelectorAll('part'));
    const pool = tgt && typeof tgt.part === 'number' && parts[tgt.part] ? [parts[tgt.part]] : parts;
    for (const part of pool) {
      const all = tools.walkPart(part);
      const list = all[mi];
      if (!list) continue;
      const idx = list.findIndex((n) => !n.grace && !n.chord && near(n.off, off) && tools.matches(n, tgt));
      if (idx < 0) continue;
      let end = idx + 1;
      while (end < list.length && list[end].chord) end++;
      const head = list[idx];
      // 다음 음은 같은 성부에서 찾는다 (피아노는 오른손 다음에 왼손이 적혀 있다)
      const next = list.slice(end).find((n) => !n.chord && !n.grace && n.voice === head.voice && n.off > head.off + 1e-6) || null;
      const hit = { all, list, idx, head, group: list.slice(idx, end), next };
      if (hit.head.midi !== null) return hit;
      if (!fallback) fallback = hit;
    }
    return fallback;
  }

  // op: 'split' | 'join' | 'note' (쉼표 → 음표) | 'slur'
  function editRhythm(xmlText, mi, off, op, tgt) {
    let doc = core.parseXml(xmlText);
    let hit = find(doc, mi, off, tgt);
    if (!hit) throw new Error('err.noNote');
    const tuplet = (n) => !!child(n.el, 'time-modification');
    if (op === 'split') {
      if (tuplet(hit.head)) throw new Error('err.tuplet');
      const q = hit.head.dur / 2;
      if (!typeFor(q)) throw new Error('err.tooShort');
      if (hit.head.raw % 2) { rescale(doc); hit = find(doc, mi, off, tgt); }
      const last = hit.group[hit.group.length - 1].el;
      const clones = hit.group.map((n) => {
        stripTies(n.el);
        setDur(doc, n.el, q, hit.head.divisions);
        const c = n.el.cloneNode(true);
        Array.from(c.children).forEach((x) => { if (x.nodeName === 'lyric' || x.nodeName === 'notations') c.removeChild(x); });
        return c;
      });
      clones.reverse().forEach((c) => last.parentNode.insertBefore(c, last.nextSibling));
      stripBeams(hit.list.el);
    } else if (op === 'join') {
      const nx = hit.next;
      if (!nx || nx.voice !== hit.head.voice || !near(nx.off, hit.head.off + hit.head.dur)) throw new Error('err.noNext');
      if (tuplet(hit.head) || tuplet(nx)) throw new Error('err.tuplet');
      const total = hit.head.dur + nx.dur;
      if (!typeFor(total)) throw new Error('err.cantJoin');
      const nxStart = hit.list.indexOf(nx);
      let nxEnd = nxStart + 1;
      while (nxEnd < hit.list.length && hit.list[nxEnd].chord) nxEnd++;
      const nextGroup = hit.list.slice(nxStart, nxEnd);
      const keep = hit.head.rest && !nx.rest ? nextGroup : hit.group; // 쉼표 + 음표면 음표가 앞으로 당겨진다
      const drop = keep === hit.group ? nextGroup : hit.group;
      drop.forEach((n) => n.el.parentNode.removeChild(n.el));
      keep.forEach((n) => { stripTies(n.el); setDur(doc, n.el, total, hit.head.divisions); });
      stripBeams(hit.list.el);
    } else if (op === 'note') {
      if (!hit.head.rest) throw new Error('err.noNote');
      if (!typeFor(hit.head.dur)) {
        // 한 음표로 쓸 수 없는 긴 쉼표(예: 12/8 한 마디)는 박 단위 쉼표로 쪼갠 뒤 첫 박을 음표로 바꾼다
        const unit = near(hit.head.dur % 1.5, 0) ? 1.5 : 1;
        const count = Math.round(hit.head.dur / unit);
        if (count < 2 || !near(count * unit, hit.head.dur)) throw new Error('err.cantJoin');
        if (!Number.isInteger(unit * hit.head.divisions)) { rescale(doc); hit = find(doc, mi, off, tgt); }
        for (let k = 1; k < count; k++) {
          const c = hit.head.el.cloneNode(true);
          setDur(doc, c, unit, hit.head.divisions);
          hit.head.el.parentNode.insertBefore(c, hit.head.el.nextSibling);
        }
        setDur(doc, hit.head.el, unit, hit.head.divisions);
        hit = find(doc, mi, off, tgt);
      }
      const flat = hit.all.flat().filter((n) => n.voice === hit.head.voice);
      let midi = 71;
      for (let i = flat.indexOf(hit.head) - 1; i >= 0; i--) if (flat[i].midi !== null) { midi = flat[i].midi; break; }
      const sp = core.spell(midi, hit.head.fifths);
      const p = doc.createElement('pitch');
      const mk = (name, text) => { const e = doc.createElement(name); e.textContent = String(text); p.appendChild(e); };
      mk('step', sp.step);
      if (sp.alter) mk('alter', sp.alter);
      mk('octave', sp.octave);
      hit.head.el.replaceChild(p, child(hit.head.el, 'rest'));
      setDur(doc, hit.head.el, hit.head.dur, hit.head.divisions);
      core.recalcAccidentals(doc);
    } else if (op === 'slur') {
      if (hit.head.midi === null) throw new Error('err.noNote');
      const flat = hit.all.flat().filter((n) => !n.chord && !n.grace && n.voice === hit.head.voice);
      const at = flat.indexOf(hit.head);
      const existing = hit.head.el.querySelector('notations > slur[type="start"]');
      if (existing) {
        existing.parentNode.removeChild(existing);
        for (let i = at + 1; i < flat.length; i++) {
          const stop = flat[i].el.querySelector('notations > slur[type="stop"]');
          if (stop) { stop.parentNode.removeChild(stop); break; }
        }
      } else {
        const target = flat.slice(at + 1).find((n) => n.midi !== null);
        if (!target) throw new Error('err.noNext');
        const add = (el, type) => {
          let n = child(el, 'notations');
          if (!n) { n = doc.createElement('notations'); insertBeforeAny(el, n, ['lyric', 'play', 'listen']); }
          const sl = doc.createElement('slur');
          sl.setAttribute('type', type);
          sl.setAttribute('number', '1');
          n.appendChild(sl);
        };
        add(hit.head.el, 'start');
        add(target.el, 'stop');
      }
      doc.querySelectorAll('notations').forEach((n) => { if (!n.firstElementChild) n.parentNode.removeChild(n); });
    }
    return core.serialize(doc);
  }

  // 악보 끝에 빈 마디를 하나 붙인다 (모든 파트에). 끝세로줄은 새 마디로 옮긴다.
  // 빈 마디를 하나 넣는다. after(0부터 센 마디 번호)를 주면 그 마디 바로 다음에, 없으면 맨 끝에. 모든 파트에 같이 넣는다.
  function addBar(xmlText, after) {
    const doc = core.parseXml(xmlText);
    doc.querySelectorAll('part').forEach((part) => {
      const all = tools.walkPart(part);
      if (!all.length) return;
      const at = typeof after === 'number' && after >= 0 && after < all.length - 1 ? after : all.length - 1;
      const ref = all[at].el;
      // 넣을 자리의 박자와 길이 단위
      let beats = 4, beatType = 4, divisions = 1;
      for (let k = 0; k <= at; k++) {
        all[k].el.querySelectorAll('attributes').forEach((a) => {
          const d = textOf(a, 'divisions'); if (d) divisions = parseFloat(d) || 1;
          const t = child(a, 'time'); if (t) { beats = parseInt(textOf(t, 'beats'), 10) || 4; beatType = parseInt(textOf(t, 'beat-type'), 10) || 4; }
        });
      }
      const m = doc.createElement('measure');
      const staves = parseInt((part.querySelector('attributes > staves') || {}).textContent || '1', 10) || 1;
      const len = Math.round(((beats * 4) / beatType) * divisions);
      for (let st = 1; st <= staves; st++) {
        if (st > 1) { const b = doc.createElement('backup'); const bd = doc.createElement('duration'); bd.textContent = String(len); b.appendChild(bd); m.appendChild(b); }
        const n = doc.createElement('note');
        const r = doc.createElement('rest'); r.setAttribute('measure', 'yes');
        const du = doc.createElement('duration'); du.textContent = String(len);
        const v = doc.createElement('voice'); v.textContent = String(st);
        n.append(r, du, v);
        if (staves > 1) { const sf = doc.createElement('staff'); sf.textContent = String(st); n.appendChild(sf); }
        m.appendChild(n);
      }
      if (at === all.length - 1) { // 맨 끝에 붙이면 끝세로줄을 새 마디로 옮긴다
        const bar = Array.from(ref.children).find((c) => c.nodeName === 'barline' && (c.getAttribute('location') || 'right') === 'right' && !child(c, 'repeat'));
        if (bar) m.appendChild(bar);
      }
      ref.parentNode.insertBefore(m, ref.nextSibling);
      // 마디 번호를 다시 매긴다 (못갖춘마디로 시작하면 0부터)
      const start = all[0].el.getAttribute('implicit') === 'yes' ? 0 : 1;
      let k = 0;
      for (let e = part.firstElementChild; e; e = e.nextElementSibling) if (e.nodeName === 'measure') e.setAttribute('number', String(start + k++));
    });
    return core.serialize(doc);
  }

  // 작곡가 이름을 악보에 적는다.
  function setComposer(xmlText, name) {
    const doc = core.parseXml(xmlText);
    const root = doc.documentElement;
    let id = child(root, 'identification');
    if (!id) { id = doc.createElement('identification'); insertBeforeAny(root, id, ['defaults', 'credit', 'part-list']); }
    Array.from(id.children).forEach((c) => { if (c.nodeName === 'creator' && c.getAttribute('type') === 'composer') id.removeChild(c); });
    if (name && name.trim()) {
      const c = doc.createElement('creator');
      c.setAttribute('type', 'composer');
      c.textContent = name.trim();
      id.insertBefore(c, id.firstChild);
    }
    return core.serialize(doc);
  }

  /* ---------- 악보 → 음표 목록 (첫 파트의 한 성부) ---------- */
  // 반환: { model, exact(16분음표 격자에 딱 맞는지), multi(파트·보표가 여럿인지), mixed(박자가 중간에 바뀌는지) }
  function xmlToModel(xmlText) {
    const doc = core.parseXml(xmlText);
    const info = core.getXmlInfo(xmlText);
    const part = doc.querySelector('part');
    const measures = tools.walkPart(part);
    const times = Array.from(part.querySelectorAll('attributes > time')).map((t) => textOf(t, 'beats') + '/' + textOf(t, 'beat-type'));
    const [beats, beatType] = (times[0] || '4/4').split('/').map((v) => parseInt(v, 10) || 4);
    const measureLen = (beats * 4) / beatType;
    const snd = doc.querySelector('sound[tempo]');
    const pm = doc.querySelector('metronome > per-minute');
    const tempo = (snd && parseFloat(snd.getAttribute('tempo'))) || (pm && parseFloat(pm.textContent)) || 100;
    const chords = core.chordsByMeasure(xmlText);
    const firstNote = measures.flat().find((n) => n.midi !== null);
    const voice = firstNote ? firstNote.voice : '1';
    const pickup = measures.length && measures[0].el.getAttribute('implicit') === 'yes' ? measures[0].reduce((mx, n) => Math.max(mx, n.off + n.dur), 0) : measureLen;
    const events = [];
    let exact = true;
    measures.forEach((list, mi) => {
      const base = mi * measureLen + (mi === 0 && pickup < measureLen - 1e-6 ? measureLen - pickup : 0);
      list.forEach((n) => {
        if (n.grace || n.voice !== voice || n.midi === null) return;
        const s16 = (base + n.off) * 4, d16 = n.dur * 4;
        if (!near(s16, Math.round(s16)) || !near(d16, Math.round(d16))) exact = false;
        const start = Math.round(s16), dur = Math.max(1, Math.round(d16));
        const last = events[events.length - 1];
        if (n.chord && last && last.start === start) { if (!last.pitches.includes(n.midi)) last.pitches.push(n.midi); return; }
        const slurStop = !!n.el.querySelector('notations > slur[type="stop"]');
        if (n.tieStop && last && last.start + last.dur === start && last.pitches.includes(n.midi)) {
          last.dur += dur;
          if (slurStop) last.slurStop = true;
          return;
        }
        if (last && last.start + last.dur > start) last.dur = Math.max(1, start - last.start);
        const ly = Array.from(n.el.children).find((c) => c.nodeName === 'lyric' && (c.getAttribute('number') || '1') === '1');
        const syl = ly ? textOf(ly, 'syllabic') || 'single' : '';
        const ch = (chords[mi] || []).find((c) => near(c.off, n.off));
        events.push({
          start, dur, pitches: [n.midi],
          lyric: ly ? (textOf(ly, 'text') || '') + (syl === 'begin' || syl === 'middle' ? '-' : '') : '',
          chord: ch ? ch.name.replace(/♯/g, '#').replace(/♭/g, 'b') : null,
          slurStart: !!n.el.querySelector('notations > slur[type="start"]'), slurStop,
        });
      });
    });
    events.forEach((e) => e.pitches.sort((a, b) => a - b));
    const clef = part.querySelector('attributes > clef > sign');
    return {
      model: { title: info.title, composer: info.composer, tempo, fifths: info.fifths, beats, beatType, parts: [{ name: info.parts[0] || '', clef: clef && clef.textContent.trim() === 'F' ? 'F' : 'G', events }] },
      exact, mixed: new Set(times).size > 1,
      multi: doc.querySelectorAll('part').length > 1 || !!part.querySelector('attributes > staves'),
    };
  }

  // 음표 목록 → 스캔과 같은 글 형식 (Claude에게 편곡을 맡길 때 쓴다)
  function modelToText(model) {
    const M = (model.beats * 16) / model.beatType;
    const lines = [];
    const name = (midi) => { const sp = core.spell(midi, model.fifths); return sp.step + (sp.alter > 0 ? '#' : sp.alter < 0 ? 'b' : '') + sp.octave; };
    const put = (start, len, ev) => {
      let first = true;
      while (len > 0) {
        const mi = Math.floor(start / M), seg = Math.min(len, (mi + 1) * M - start);
        let tok = (ev ? ev.pitches.map(name).join('+') : 'r') + '/' + seg + (ev && len > seg ? '~' : '');
        if (ev && first) tok = (ev.chord ? '[' + ev.chord + '] ' : '') + (ev.slurStart ? '(' : '') + tok + (ev.lyric ? '"' + ev.lyric + '"' : '');
        if (ev && len === seg && ev.slurStop) tok += ')';
        (lines[mi] = lines[mi] || []).push(tok);
        start += seg; len -= seg; first = false;
      }
    };
    let pos = 0;
    model.parts[0].events.forEach((e) => {
      if (e.start > pos) put(pos, e.start - pos, null);
      put(e.start, e.dur, e);
      pos = e.start + e.dur;
    });
    if (pos % M) put(pos, M - (pos % M), null);
    return 'TITLE: ' + (model.title || '') + '\nKEY: ' + model.fifths + '\nTIME: ' + model.beats + '/' + model.beatType + '\nTEMPO: ' + Math.round(model.tempo) + '\n' +
      lines.map((l, i) => (i + 1) + '| ' + (l || []).join(' ')).join('\n');
  }

  /* ---------- 박자 바꾸기 (규칙) ---------- */
  // 음은 하나도 빼지 않고 길이와 마디만 새 박자에 맞춘다.
  const meter = (beats, beatType) => {
    const compound = beatType === 8 && beats % 3 === 0 && beats > 3;
    return { compound, beat: compound ? 6 : 16 / beatType, len: (beats * 16) / beatType };
  };
  function positionMap(src, dst) {
    const same = (p) => p;
    if (src.len === dst.len) return { map: same, tempo: 1 };            // 3/4 ↔ 6/8: 묶음만 바뀜
    if (!src.compound && dst.compound) {                                 // 4분음표 박 → 점4분음표 박
      const T = [0, 2, 4, 5];
      return { map: (p) => Math.floor(p / 4) * 6 + T[p % 4], tempo: 1.5 };
    }
    if (src.compound && !dst.compound) {                                 // 점4분음표 박 → 2분음표 박
      const T = [0, 2, 4, 5, 6, 7];
      return { map: (p) => Math.floor(p / 6) * 8 + T[p % 6], tempo: 8 / 6 };
    }
    if (src.compound || dst.len % src.len === 0 || src.len % dst.len === 0) return { map: same, tempo: 1 }; // 마디만 다시 묶음
    if (dst.len > src.len) {                                             // 마디의 마지막 박을 늘린다 (3/4 → 4/4)
      const scale = (src.beat + dst.len - src.len) / src.beat, lastStart = src.len - src.beat;
      if (Number.isInteger(scale)) return { map: (p) => { const r = p % src.len; return Math.floor(p / src.len) * dst.len + (r < lastStart ? r : lastStart + (r - lastStart) * scale); }, tempo: 1 };
      return { map: same, tempo: 1 };
    }
    const merge = (src.len - dst.len) / src.beat + 1, start = src.len - merge * src.beat;                    // 마지막 박들을 한 박으로 (4/4 → 3/4)
    if (Number.isInteger(merge) && start >= 0) return { map: (p) => { const r = p % src.len; return Math.floor(p / src.len) * dst.len + (r < start ? r : start + (r - start) / merge); }, tempo: 1 };
    return { map: same, tempo: 1 };
  }

  function convertMeter(model, beats, beatType) {
    const src = meter(model.beats, model.beatType), dst = meter(beats, beatType);
    let { map, tempo } = positionMap(src, dst);
    const ev = model.parts[0].events;
    let starts = ev.map((e) => map(e.start));
    const bad = starts.some((s, i) => !Number.isInteger(s) || (i > 0 && s <= starts[i - 1]));
    if (bad) { map = (p) => p; tempo = 1; starts = ev.map((e) => e.start); } // 음이 겹치면 길이는 두고 마디만 다시 묶는다
    const events = ev.map((e, i) => {
      const end = Math.floor(map(e.start + e.dur));
      const limit = i + 1 < ev.length ? starts[i + 1] : Infinity;
      return Object.assign({}, e, { start: starts[i], dur: Math.max(1, Math.min(end, limit) - starts[i]) });
    });
    return Object.assign({}, model, { beats, beatType, tempo: model.tempo * tempo, parts: [Object.assign({}, model.parts[0], { events })] });
  }

  SA.edit = { editRhythm, addBar, setComposer, xmlToModel, modelToText, convertMeter, typeFor };
})();
