/* Musicmory tools: 구간 자동 나누기, 자동 코드, 가사 넣기, 음표 수정, 음역에 맞춘 조 추천.
 * 모두 MusicXML 문자열을 받아 새 MusicXML 문자열(또는 분석 결과)을 돌려준다. */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});
  const core = SA.core;
  const { child, textOf, STEP_PC } = core;
  const mod = (n, m) => ((n % m) + m) % m;
  const FIFTHS_OF_PC = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5]; // 장조 으뜸음(pc) → 조표

  /* ---------- 공통: 파트의 음표를 마디·위치와 함께 훑기 ---------- */
  // 반환: [[{ el, off, dur, rest, chord, grace, tieStop, midi }]] (마디별 목록, off·dur는 4분음표 단위)
  function walkPart(part) {
    const out = [];
    let divisions = 1, fifths = 0;
    for (let m = part.firstElementChild; m; m = m.nextElementSibling) {
      if (m.nodeName !== 'measure') continue;
      const list = [];
      list.el = m;
      let pos = 0, lastOnset = 0;
      for (let el = m.firstElementChild; el; el = el.nextElementSibling) {
        const name = el.nodeName;
        if (name === 'attributes') {
          const d = textOf(el, 'divisions');
          if (d) divisions = parseFloat(d) || 1;
          const k = el.querySelector('key > fifths');
          if (k) fifths = parseInt(k.textContent, 10) || 0;
        } else if (name === 'backup') {
          pos -= parseFloat(textOf(el, 'duration') || '0') || 0;
        } else if (name === 'forward') {
          pos += parseFloat(textOf(el, 'duration') || '0') || 0;
        } else if (name === 'note') {
          const grace = !!child(el, 'grace');
          const isChord = !!child(el, 'chord');
          const dur = grace ? 0 : parseFloat(textOf(el, 'duration') || '0') || 0;
          const p = child(el, 'pitch');
          let midi = null;
          if (p && textOf(p, 'step') in STEP_PC) {
            midi = (parseInt(textOf(p, 'octave'), 10) + 1) * 12 + STEP_PC[textOf(p, 'step')] + Math.round(parseFloat(textOf(p, 'alter') || '0') || 0);
          }
          const onset = isChord ? lastOnset : pos;
          list.push({
            el, off: onset / divisions, dur: dur / divisions, raw: dur, divisions, voice: textOf(el, 'voice') || '1', staff: textOf(el, 'staff') || '1', rest: !p, chord: isChord, grace, midi, fifths,
            tieStop: Array.from(el.children).some((c) => c.nodeName === 'tie' && c.getAttribute('type') === 'stop'),
          });
          if (!isChord && !grace) { lastOnset = pos; pos += dur; }
        }
      }
      list.fifths = fifths;
      out.push(list);
    }
    return out;
  }

  const firstPart = (doc) => doc.querySelector('part');

  /* ---------- 구간 자동 나누기 ---------- */
  // 1) 악보의 리허설 마크 → 2) 겹세로줄·도돌이표·조/박자 변화 → 3) 4마디(긴 곡은 8마디) 프레이즈.
  // 같은 가락이 다시 나오면 같은 글자(A, B, A …)를 붙인다.
  function autoSections(xmlText) {
    const doc = core.parseXml(xmlText);
    const part = firstPart(doc);
    if (!part) return [];
    const measures = walkPart(part);
    const total = measures.length;
    if (total < 2) return [];
    const mk = (name, from, to, i) => ({ id: 'a' + i + '_' + from, name, from, to });

    const { marks } = core.rehearsalMarks(xmlText);
    if (marks.length) {
      const out = [];
      if (marks[0].m > 0) out.push(mk('Intro', 1, marks[0].m, 'i'));
      marks.forEach((r, i) => out.push(mk(r.name, r.m + 1, i + 1 < marks.length ? marks[i + 1].m : total, i)));
      return out;
    }

    const pickup = measures[0].el.getAttribute('implicit') === 'yes' ? 1 : 0;
    const cuts = new Set(); // 이 마디(0부터)에서 새 구간이 시작
    measures.forEach((list, i) => {
      const m = list.el;
      if (i > 0 && m.querySelector('attributes > key, attributes > time')) cuts.add(i);
      m.querySelectorAll('barline').forEach((b) => {
        const style = textOf(b, 'bar-style');
        const rep = child(b, 'repeat');
        const loc = b.getAttribute('location') || 'right';
        if (rep && rep.getAttribute('direction') === 'forward' && i > 0) cuts.add(i);
        if (rep && rep.getAttribute('direction') === 'backward' && i + 1 < total) cuts.add(i + 1);
        if (style === 'light-light' && loc === 'right' && i + 1 < total) cuts.add(i + 1);
      });
    });
    cuts.delete(pickup);
    let starts;
    const structural = Array.from(cuts).filter((c) => c > pickup).sort((a, b) => a - b);
    if (structural.length && (total - pickup) / (structural.length + 1) >= 2) {
      starts = [0].concat(structural);
    } else {
      const len = total - pickup > 48 ? 8 : 4;
      starts = [0];
      for (let s = pickup + len; s < total; s += len) starts.push(s);
      // 마지막 조각이 너무 짧으면 앞 구간에 붙인다
      if (starts.length > 1 && total - starts[starts.length - 1] < len / 2) starts.pop();
    }

    // 마디 지문: 박 위치·길이·음높이(조 기준)를 문자열로
    const print = measures.map((list) => {
      const tonic = mod(list.fifths * 7, 12);
      return list.filter((n) => !n.chord && !n.grace).map((n) => (n.rest ? 'r' : mod(n.midi - tonic, 12)) + ':' + n.off.toFixed(2) + ':' + n.dur.toFixed(2)).join(' ');
    });
    const segs = starts.map((s, i) => ({ from: s, to: (i + 1 < starts.length ? starts[i + 1] : total) - 1 }));
    const similar = (a, b) => {
      const la = a.to - a.from + 1, lb = b.to - b.from + 1, n = Math.min(la, lb);
      let same = 0;
      for (let k = 0; k < n; k++) if (print[a.from + k] === print[b.from + k] && print[a.from + k] !== '') same++;
      return same / Math.max(la, lb);
    };
    const kinds = [];
    return segs.map((seg, i) => {
      let k = kinds.findIndex((ref) => similar(ref, seg) >= 0.6);
      if (k < 0) { kinds.push(seg); k = kinds.length - 1; }
      const name = k < 26 ? String.fromCharCode(65 + k) : 'S' + (k + 1);
      return mk(name, seg.from + 1, seg.to + 1, i);
    });
  }

  /* ---------- 자동 코드 ---------- */
  // 마디마다 멜로디에 가장 잘 맞는 코드를 고른다 (조 안의 기본 코드 + 흔한 진행을 선호).
  const MAJOR = [
    { deg: 0, kind: '', kind7: 'maj7', tones: [0, 4, 7] }, { deg: 2, kind: 'm', kind7: 'm7', tones: [0, 3, 7] }, { deg: 4, kind: 'm', kind7: 'm7', tones: [0, 3, 7] },
    { deg: 5, kind: '', kind7: 'maj7', tones: [0, 4, 7] }, { deg: 7, kind: '', kind7: '7', tones: [0, 4, 7] }, { deg: 9, kind: 'm', kind7: 'm7', tones: [0, 3, 7] },
  ];
  // 행: 앞 코드, 열: 다음 코드 (I ii iii IV V vi)
  const MAJOR_NEXT = [
    [0.2, 0.1, 0, 0.35, 0.35, 0.3], [-0.2, 0.2, -0.3, -0.2, 0.8, -0.2], [-0.2, -0.1, 0.2, 0.4, -0.2, 0.5],
    [0.5, 0.2, -0.2, 0.2, 0.6, -0.1], [0.9, -0.3, -0.2, -0.4, 0.2, 0.5], [-0.1, 0.5, -0.1, 0.6, 0.3, 0.2],
  ];
  const MINOR = [
    { deg: 0, kind: 'm', kind7: 'm7', tones: [0, 3, 7] }, { deg: 3, kind: '', kind7: 'maj7', tones: [0, 4, 7] }, { deg: 5, kind: 'm', kind7: 'm7', tones: [0, 3, 7] },
    { deg: 7, kind: '', kind7: '7', tones: [0, 4, 7] }, { deg: 8, kind: '', kind7: 'maj7', tones: [0, 4, 7] }, { deg: 10, kind: '', kind7: '7', tones: [0, 4, 7] },
  ];
  // i III iv V VI VII
  const MINOR_NEXT = [
    [0.2, 0.1, 0.3, 0.3, 0.3, 0.2], [-0.1, 0.2, 0.3, -0.1, 0.5, 0], [0.4, -0.1, 0.2, 0.7, -0.1, 0.2],
    [0.9, -0.2, -0.3, 0.2, 0.4, -0.3], [0, 0.3, 0.4, 0.2, 0.2, 0.5], [0.5, 0.6, -0.1, 0, 0, 0.2],
  ];
  const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
  const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10, 11];

  function harmonize(xmlText, style) {
    const doc = core.parseXml(xmlText);
    const part = firstPart(doc);
    const measures = walkPart(part);
    const info = core.getXmlInfo(xmlText);
    const notes = measures.flat().filter((n) => n.midi !== null && !n.grace);
    if (!notes.length) throw new Error('err.noMelody');
    let minor = info.minor;
    const majTonic = mod(info.fifths * 7, 12);
    if (!doc.querySelector('key > mode')) minor = mod(notes[notes.length - 1].midi, 12) === mod(majTonic + 9, 12);
    const tonic = minor ? mod(majTonic + 9, 12) : majTonic;
    const cands = minor ? MINOR : MAJOR, next = minor ? MINOR_NEXT : MAJOR_NEXT, scale = minor ? MINOR_SCALE : MAJOR_SCALE;

    const emit = measures.map((list) => {
      const w = new Array(12).fill(0);
      let total = 0;
      list.forEach((n) => {
        if (n.midi === null || n.grace) return;
        const weight = n.dur * (n.off < 1e-6 ? 1.5 : 1);
        w[mod(n.midi - tonic, 12)] += weight;
        total += weight;
      });
      return cands.map((c, ci) => {
        if (!total) return 0;
        const primary = (minor ? [0, 2, 3] : [0, 3, 4]).includes(ci) ? 0.15 : 0; // 으뜸·버금딸림·딸림화음을 조금 더 선호
        let s = 0;
        for (let pc = 0; pc < 12; pc++) {
          if (!w[pc]) continue;
          const rel = mod(pc - c.deg, 12);
          s += w[pc] * (c.tones.includes(rel) ? 1 : scale.includes(pc) ? -0.25 : -0.8);
        }
        return (s / total) * 2 + primary;
      });
    });
    const n = measures.length, K = cands.length;
    const score = [emit[0].map((e, k) => e + (k === 0 ? 0.5 : 0))], back = [];
    for (let i = 1; i < n; i++) {
      score.push(new Array(K));
      back.push(new Array(K));
      for (let k = 0; k < K; k++) {
        let best = -Infinity, arg = 0;
        for (let j = 0; j < K; j++) {
          const v = score[i - 1][j] + next[j][k];
          if (v > best) { best = v; arg = j; }
        }
        score[i][k] = best + emit[i][k] + (i === n - 1 && k === 0 ? 1.5 : 0);
        back[i - 1][k] = arg;
      }
    }
    let k = score[n - 1].indexOf(Math.max.apply(null, score[n - 1]));
    const pick = new Array(n);
    for (let i = n - 1; i >= 0; i--) { pick[i] = k; if (i > 0) k = back[i - 1][k]; }

    doc.querySelectorAll('harmony').forEach((h) => h.parentNode.removeChild(h));
    let prev = -1;
    measures.forEach((list, i) => {
      if (pick[i] === prev) return;
      prev = pick[i];
      const c = cands[pick[i]];
      const sp = core.spell(tonic + c.deg, info.fifths);
      const symbol = sp.step + (sp.alter > 0 ? '#' : sp.alter < 0 ? 'b' : '') + (style === 'sevenths' ? c.kind7 : c.kind);
      const frag = new DOMParser().parseFromString(core.harmonyXml(symbol), 'application/xml').documentElement;
      const firstNote = child(list.el, 'note');
      list.el.insertBefore(doc.importNode(frag, true), firstNote);
    });
    return core.serialize(doc);
  }

  /* ---------- 가사 넣기 ---------- */
  // 띄어쓰기로 낱말을 나누고, 하이픈(-)으로 음절을 나눈다. 한글·한자·가나는 한 글자가 한 음.
  // 밑줄(_)은 음표 하나를 건너뛴다(한 음절을 여러 음에 걸칠 때).
  const CJK = /[ᄀ-ᇿ぀-ヿ㐀-䶿一-鿿가-힯豈-﫿]/;
  function lyricTokens(text) {
    const out = [];
    text.split(/\s+/).filter(Boolean).forEach((word) => {
      if (/^_+$/.test(word)) { for (let i = 0; i < word.length; i++) out.push(null); return; }
      let syllables;
      if (word.includes('-')) {
        syllables = word.split('-').filter(Boolean);
      } else if (CJK.test(word)) {
        syllables = [];
        Array.from(word).forEach((ch) => {
          if (CJK.test(ch) || !syllables.length) syllables.push(ch);
          else syllables[syllables.length - 1] += ch; // 문장부호는 앞 글자에 붙인다
        });
        syllables.forEach((s) => out.push({ text: s, syl: 'single' }));
        return;
      } else {
        syllables = [word];
      }
      syllables.forEach((s, i) => out.push({ text: s, syl: syllables.length === 1 ? 'single' : i === 0 ? 'begin' : i === syllables.length - 1 ? 'end' : 'middle' }));
    });
    return out;
  }

  function setLyrics(xmlText, text) {
    const doc = core.parseXml(xmlText);
    const all = walkPart(firstPart(doc)).flat();
    const v = (all.find((n) => n.midi !== null) || {}).voice; // 가사는 첫 성부(멜로디, 피아노면 오른손)에만
    const targets = all.filter((n) => n.midi !== null && !n.chord && !n.grace && !n.tieStop && n.voice === v);
    targets.forEach((n) => Array.from(n.el.children).forEach((c) => { if (c.nodeName === 'lyric' && (c.getAttribute('number') || '1') === '1') n.el.removeChild(c); }));
    const tokens = lyricTokens(text);
    let used = 0;
    tokens.forEach((tok, i) => {
      const n = targets[i];
      if (!n || !tok) return;
      n.el.appendChild(lyricEl(doc, tok.text, tok.syl));
      used++;
    });
    return { xml: core.serialize(doc), notes: targets.length, syllables: tokens.filter(Boolean).length, used };
  }

  function lyricEl(doc, text, syl) {
    const ly = doc.createElement('lyric');
    ly.setAttribute('number', '1');
    const sy = doc.createElement('syllabic');
    sy.textContent = syl || 'single';
    const tx = doc.createElement('text');
    tx.textContent = text;
    ly.append(sy, tx);
    return ly;
  }

  // 지금 악보의 1절 가사를 입력창에 넣을 글로 되돌린다.
  function getLyrics(xmlText) {
    const doc = core.parseXml(xmlText);
    let out = '';
    const all = walkPart(firstPart(doc)).flat();
    const v = (all.find((n) => n.midi !== null) || {}).voice;
    all.filter((n) => n.midi !== null && !n.chord && !n.grace && !n.tieStop && n.voice === v).forEach((n) => {
      const ly = Array.from(n.el.children).find((c) => c.nodeName === 'lyric' && (c.getAttribute('number') || '1') === '1');
      if (!ly) { out += '_ '; return; }
      const syl = textOf(ly, 'syllabic') || 'single';
      out += (textOf(ly, 'text') || '') + (syl === 'begin' || syl === 'middle' ? '-' : ' ');
    });
    return out.replace(/(_ )+$/, '').trim();
  }

  /* ---------- 음표 수정 ---------- */
  // 위치(마디 번호 mi, 마디 안 위치 off)에 있는 음을 찾는다. 음이 있는 첫 파트를 고른다.
  // tgt = { part, staff, voice } 를 주면 그 파트·보표·성부의 음만 본다 (피아노 오른손/왼손, 멜로디/피아노 따로 고치기).
  const matches = (n, tgt) => !tgt || ((tgt.staff === undefined || n.staff === String(tgt.staff)) && (tgt.voice === undefined || n.voice === String(tgt.voice)));
  const partsFor = (doc, tgt) => {
    const parts = Array.from(doc.querySelectorAll('part'));
    return tgt && typeof tgt.part === 'number' && parts[tgt.part] ? [parts[tgt.part]] : parts;
  };
  function locate(doc, mi, off, tgt) {
    let fallback = null;
    for (const part of partsFor(doc, tgt)) {
      const list = walkPart(part)[mi];
      if (!list) continue;
      const hits = list.filter((n) => !n.grace && Math.abs(n.off - off) < 1e-3 && matches(n, tgt));
      if (hits.some((n) => n.midi !== null)) return { list, hits };
      if (hits.length && !fallback) fallback = { list, hits };
    }
    return fallback;
  }

  function noteInfo(xmlText, mi, off, tgt) {
    const doc = core.parseXml(xmlText);
    const loc = locate(doc, mi, off, tgt);
    if (!loc) return null;
    const first = loc.hits[0];
    const ly = Array.from(first.el.children).find((c) => c.nodeName === 'lyric');
    const chords = core.chordsByMeasure(xmlText)[mi] || [];
    const ch = chords.find((c) => Math.abs(c.off - off) < 1e-3);
    const syl = ly ? textOf(ly, 'syllabic') || 'single' : '';
    const top = loc.hits.filter((n) => n.midi !== null).reduce((mx, n) => Math.max(mx, n.midi), -1);
    return { midi: top < 0 ? null : top, rest: loc.hits.every((n) => n.midi === null), lyric: ly ? (textOf(ly, 'text') || '') + (syl === 'begin' || syl === 'middle' ? '-' : '') : '', chord: ch ? ch.name.replace(/♯/g, '#').replace(/♭/g, 'b') : '' };
  }

  // op: { type:'shift', semitones } | { type:'rest' } | { type:'lyric', text } | { type:'chord', symbol }
  function editNote(xmlText, mi, off, op, tgt) {
    const doc = core.parseXml(xmlText);
    const loc = locate(doc, mi, off, tgt);
    if (!loc) throw new Error('err.noNote');
    const first = loc.hits[0];
    if (op.type === 'shift') {
      loc.hits.forEach((n) => {
        if (n.midi === null) return;
        const midi = Math.max(12, Math.min(115, n.midi + op.semitones));
        const sp = core.spell(midi, n.fifths);
        const p = child(n.el, 'pitch');
        child(p, 'step').textContent = sp.step;
        child(p, 'octave').textContent = String(sp.octave);
        let a = child(p, 'alter');
        if (sp.alter) {
          if (!a) { a = doc.createElement('alter'); p.insertBefore(a, child(p, 'octave')); }
          a.textContent = String(sp.alter);
        } else if (a) p.removeChild(a);
        // 붙임줄로 이어진 음은 따로 고쳐야 하므로 붙임줄을 푼다
        Array.from(n.el.children).forEach((c) => { if (c.nodeName === 'tie') n.el.removeChild(c); });
        n.el.querySelectorAll('notations > tied').forEach((tEl) => tEl.parentNode.removeChild(tEl));
      });
      core.recalcAccidentals(doc);
    } else if (op.type === 'rest') {
      loc.hits.forEach((n, i) => {
        if (i > 0 && n.chord) { n.el.parentNode.removeChild(n.el); return; }
        const p = child(n.el, 'pitch');
        if (!p) return;
        n.el.replaceChild(doc.createElement('rest'), p);
        Array.from(n.el.children).forEach((c) => { if (['tie', 'accidental', 'stem', 'beam', 'notations', 'lyric', 'notehead'].includes(c.nodeName)) n.el.removeChild(c); });
      });
    } else if (op.type === 'lyric') {
      Array.from(first.el.children).forEach((c) => { if (c.nodeName === 'lyric' && (c.getAttribute('number') || '1') === '1') first.el.removeChild(c); });
      const text = (op.text || '').trim();
      if (text) {
        const flat = loc.list.flat ? walkPart(first.el.parentNode.parentNode).flat().filter((n) => n.midi !== null && !n.chord && !n.grace && !n.tieStop) : [];
        const at = flat.findIndex((n) => n.el === first.el);
        const prevLy = at > 0 ? Array.from(flat[at - 1].el.children).find((c) => c.nodeName === 'lyric') : null;
        const prevOpen = prevLy ? ['begin', 'middle'].includes(textOf(prevLy, 'syllabic')) : false;
        const open = /-$/.test(text);
        first.el.appendChild(lyricEl(doc, text.replace(/-$/, ''), open ? (prevOpen ? 'middle' : 'begin') : prevOpen ? 'end' : 'single'));
      }
    } else if (op.type === 'chord') {
      // 이 음 바로 앞에 붙어 있는 코드 기호를 지우고 새로 넣는다
      let prev = first.el.previousElementSibling;
      while (prev && prev.nodeName === 'harmony') {
        const rm = prev;
        prev = prev.previousElementSibling;
        rm.parentNode.removeChild(rm);
      }
      const symbol = (op.symbol || '').trim();
      if (symbol) {
        const xml = core.harmonyXml(symbol);
        if (!xml) throw new Error('err.badChord');
        const frag = new DOMParser().parseFromString(xml, 'application/xml').documentElement;
        first.el.parentNode.insertBefore(doc.importNode(frag, true), first.el);
      }
    }
    return core.serialize(doc);
  }

  /* ---------- 음역에 맞춘 조 추천 ---------- */
  const VOICES = { soprano: [60, 81], mezzo: [57, 77], alto: [53, 74], tenor: [48, 69], baritone: [45, 65], bass: [40, 62] };

  function melodyRange(xmlText) {
    const doc = core.parseXml(xmlText);
    const midis = walkPart(firstPart(doc)).flat().filter((n) => n.midi !== null).map((n) => n.midi);
    return midis.length ? { low: Math.min.apply(null, midis), high: Math.max.apply(null, midis) } : null;
  }

  // 음역 [low, high]에 멜로디가 들어가는 조를 고른다. 옮기는 폭은 반음 -6~+6 안에서 가장 작은 쪽.
  // 옥타브는 부르는 사람이 맞추는 것으로 본다(악보는 그대로 두고 한 옥타브 아래로 부르는 경우 포함).
  // 반환: { semitones, fits, octave } — octave는 악보보다 몇 옥타브 위/아래로 부르게 되는지.
  function fitTranspose(range, low, high) {
    let best = null;
    const order = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6];
    for (const n of order) {
      for (const k of [0, -1, 1, -2, 2]) {
        const lo = range.low + n + 12 * k, hi = range.high + n + 12 * k;
        const over = Math.max(0, low - lo) + Math.max(0, hi - high);
        if (!best || over < best.over) best = { semitones: n, octave: k, over };
        if (over === 0) return { semitones: n, octave: k, fits: true };
      }
    }
    return { semitones: best.semitones, octave: best.octave, fits: false };
  }

  SA.tools = { matches, walkPart, autoSections, harmonize, lyricTokens, setLyrics, getLyrics, noteInfo, editNote, melodyRange, fitTranspose, VOICES, FIFTHS_OF_PC };
})();
