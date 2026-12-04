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

  // 영어 낱말을 음절로 나눈다 (모음 묶음 기준, 대략): twinkle → twin-kle, above → a-bove
  function syllabify(word) {
    const m = word.match(/^([^A-Za-z]*)([A-Za-z']+)([^A-Za-z]*)$/);
    if (!m) return [word];
    const [, pre, w, post] = m;
    const lower = w.toLowerCase();
    // 합성어·접미사: lone+ly, some+thing, hope+ful
    const suf = lower.match(/^(.*[^aeiou]e)(ly|ness|ment|ful|less|thing|one|times|where|body)$/);
    if (suf && /[aeiouy]/.test(suf[1].slice(0, -1))) {
      const head = syllabify(w.slice(0, suf[1].length)), tail = syllabify(w.slice(suf[1].length));
      head[0] = pre + head[0];
      tail[tail.length - 1] += post;
      return head.concat(tail);
    }
    // 접미사: test+ing, end+ed, quick+ly
    const sx = lower.match(/^(.*[aeiouy].*[^aeiou])(ing|ed|est|ness|less|ment|ful|ly)$/);
    if (sx && !(sx[2] === 'ed' && !/[td]$/.test(sx[1])) && !(sx[2] === 'ly' && /l$/.test(sx[1]))) {
      const head = syllabify(w.slice(0, sx[1].length)), tail = [w.slice(sx[1].length)];
      head[0] = pre + head[0];
      tail[0] += post;
      return head.concat(tail);
    }
    const isV = (i) => /[aeiouy]/.test(lower[i]) && !(lower[i] === 'y' && i === 0);
    const groups = [];
    for (let i = 0; i < lower.length;) {
      if (isV(i)) { const a = i; while (i < lower.length && isV(i)) i++; groups.push([a, i]); } else i++;
    }
    // 끝의 묵음 e (make, love) — 단 "-le"(twinkle, little)는 음절
    if (groups.length > 1) {
      const lastG = groups[groups.length - 1];
      if (lastG[0] === lower.length - 1 && lower.endsWith('e') && !/[^aeiou]le$/.test(lower) && !/(ee|ye)$/.test(lower)) groups.pop();
      else if (lastG[0] === lower.length - 2 && /[^aeiou]es$|[^aeiou]ed$/.test(lower) && !/(ted|ded|ses|zes|ches|shes|ges|ces)$/.test(lower)) groups.pop();
    }
    if (groups.length < 2) return [pre + w + post];
    const ONSET = /^(bl|br|cl|cr|dr|fl|fr|gl|gr|pl|pr|sc|sk|sl|sm|sn|sp|st|sw|tr|tw|th|sh|ch|ph|wh|qu|str|spr|scr|thr|shr|squ)$/;
    const cuts = [];
    for (let g = 0; g < groups.length - 1; g++) {
      const a = groups[g][1], b = groups[g + 1][0]; // 모음 사이 자음 [a, b)
      // 자음을 소리 단위로 묶는다 (th, sh, ch, ph, wh, gh, ck, qu는 하나)
      const units = [];
      for (let i = a; i < b;) { const two = lower.slice(i, i + 2); if (i + 1 < b && /^(th|sh|ch|ph|wh|gh|ck|qu)$/.test(two)) { units.push([i, i + 2]); i += 2; } else { units.push([i, i + 1]); i++; } }
      let cut;
      if (units.length <= 1) cut = units.length && lower.slice(units[0][0], units[0][1]) === 'ck' ? b : a; // ro-se, rock-et
      else if (lower[units[0][0]] === lower[units[1][0]] && units[0][1] - units[0][0] === 1) cut = units[1][0]; // hap-py
      else {
        // -le 음절 (twin-kle, lit-tle, ta-ble)
        if (g === groups.length - 2 && /[^aeiou]le$/.test(lower) && b === lower.length - 1) cut = units[units.length - 2][0];
        else {
          // 뒤 음절이 가질 수 있는 가장 긴 첫소리(앞 음절에 자음 하나는 남긴다)
          cut = units[units.length - 1][0];
          for (let k = units.length - 2; k >= 1; k--) { if (ONSET.test(lower.slice(units[k][0], b))) cut = units[k][0]; else break; }
        }
      }
      cuts.push(Math.max(1, Math.min(lower.length - 1, cut)));
    }
    const parts = [];
    let p0 = 0;
    cuts.forEach((c) => { if (c > p0) { parts.push(w.slice(p0, c)); p0 = c; } });
    parts.push(w.slice(p0));
    parts[0] = pre + parts[0];
    parts[parts.length - 1] += post;
    return parts.filter(Boolean);
  }

  // 한 줄 가사의 영어 낱말을 음절로 나눈다 (이미 하이픈이 있는 낱말·한글 등은 그대로)
  function syllabifyText(line) {
    return line.split(/\s+/).filter(Boolean).map((w) => (w.includes('-') || /[^\x00-\x7F]/.test(w) || /^_+$/.test(w) ? w : syllabify(w).join('-'))).join(' ');
  }

  // 가사를 박자에 맞춰 놓는다.
  //  · 한 줄(줄바꿈) = 한 소절(프레이즈). 쉼표나 긴 음에서 멜로디 소절을 나누고, 줄마다 다음 소절 첫 음부터 시작한다.
  //  · 줄의 음절이 소절의 음보다 적으면 마지막 음절을 남은 음에 길게 늘인다(멜리스마).
  //  · 영어 낱말은 음표가 남으면 음절로 나눈다(twinkle → twin-kle).
  function setLyrics(xmlText, text) {
    const doc = core.parseXml(xmlText);
    const all = walkPart(firstPart(doc)).flat();
    const v = (all.find((n) => n.midi !== null) || {}).voice; // 가사는 첫 성부(멜로디, 피아노면 오른손)에만
    const mine = all.filter((n) => !n.chord && !n.grace && n.voice === v);
    const targets = mine.filter((n) => n.midi !== null && !n.tieStop);
    targets.forEach((n) => Array.from(n.el.children).forEach((c) => { if (c.nodeName === 'lyric' && (c.getAttribute('number') || '1') === '1') n.el.removeChild(c); }));

    // 멜로디 소절: 쉼표 뒤, 또는 긴 음 뒤에서 새 소절
    const durs = targets.map((n) => n.dur).sort((a, b) => a - b);
    const med = durs[durs.length >> 1] || 1;
    const phraseStart = new Set([0]);
    let prevTarget = -1;
    mine.forEach((n) => {
      if (n.midi === null) { if (prevTarget >= 0) phraseStart.add(prevTarget + 1); return; }
      if (n.tieStop) return;
      prevTarget = targets.indexOf(n);
    });
    targets.forEach((n, i) => { if (i + 1 < targets.length && n.dur >= Math.max(1.5, med * 1.75)) phraseStart.add(i + 1); });

    const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    // 영어 낱말은 음절로 나눠 음표 하나에 한 음절씩 (Test-ing)
    const lineTokens = lines.map((l) => lyricTokens(syllabifyText(l)));
    const starts = Array.from(phraseStart).filter((i) => i < targets.length).sort((a, b) => a - b);
    const nextStart = (i) => starts.find((s) => s >= i);
    const multiLine = lineTokens.length > 1;
    let pos = 0, used = 0;
    lineTokens.forEach((toks, li) => {
      if (li > 0 && multiLine) { const s = nextStart(pos); if (s !== undefined) pos = s; }
      toks.forEach((tok) => {
        if (pos >= targets.length) return;
        if (!tok) { pos++; return; }
        targets[pos].el.appendChild(lyricEl(doc, tok.text, tok.syl));
        used++;
        pos++;
      });
    });
    return { xml: core.serialize(doc), notes: targets.length, syllables: lineTokens.reduce((a, l) => a + l.filter(Boolean).length, 0), used };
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
      const toks = text ? lyricTokens(syllabifyText(text)) : [];
      if (toks.length > 1) {
        // 여러 낱말·음절을 적었으면 이 음부터 한 음에 한 음절씩 차례로 넣는다
        const flat = walkPart(first.el.parentNode.parentNode).flat().filter((n) => !n.chord && !n.grace && n.voice === first.voice && n.staff === first.staff && n.midi !== null && !n.tieStop);
        let at = flat.findIndex((n) => n.el === first.el);
        if (at < 0) at = 0;
        toks.forEach((tok) => {
          const n = flat[at++];
          if (!n || !tok) return;
          Array.from(n.el.children).forEach((c) => { if (c.nodeName === 'lyric' && (c.getAttribute('number') || '1') === '1') n.el.removeChild(c); });
          n.el.appendChild(lyricEl(doc, tok.text, tok.syl));
        });
      } else if (text) {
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

  /* ---------- 녹음으로 고치기·이어 붙이기 ---------- */
  const measuresOf = (part) => Array.from(part.children).filter((m) => m.nodeName === 'measure');
  // 그 마디에서의 박자·나누기 값 (마디 번호는 1부터)
  function meterAt(xmlText, bar) {
    const doc = core.parseXml(xmlText);
    const part = firstPart(doc);
    let beats = 4, beatType = 4, divisions = 1;
    if (!part) return { beats, beatType, divisions, bars: 0, lastNoteBar: 0 };
    const ms = measuresOf(part);
    ms.forEach((m, i) => {
      if (i >= bar) return;
      const a = child(m, 'attributes');
      if (!a) return;
      const d = textOf(a, 'divisions');
      if (d) divisions = parseFloat(d) || divisions;
      const tm = child(a, 'time');
      if (tm) { beats = parseInt(textOf(tm, 'beats'), 10) || beats; beatType = parseInt(textOf(tm, 'beat-type'), 10) || beatType; }
    });
    return { beats, beatType, divisions, bars: ms.length, lastNoteBar: lastNoteBar(part) };
  }
  // 마지막으로 음(쉼표 아님)이 있는 마디 번호 (없으면 0)
  function lastNoteBar(part) {
    const ms = measuresOf(part);
    for (let i = ms.length - 1; i >= 0; i--) {
      if (Array.from(ms[i].children).some((n) => n.nodeName === 'note' && child(n, 'pitch'))) return i + 1;
    }
    return 0;
  }
  // 마디 안 요소들의 시작 위치 (나누기 값 단위)
  function onsets(m) {
    const out = new Map();
    let pos = 0, last = 0;
    for (let el = m.firstElementChild; el; el = el.nextElementSibling) {
      if (el.nodeName === 'backup') pos -= parseFloat(textOf(el, 'duration') || '0') || 0;
      else if (el.nodeName === 'forward') pos += parseFloat(textOf(el, 'duration') || '0') || 0;
      else if (el.nodeName === 'note') {
        const chord = !!child(el, 'chord'), grace = !!child(el, 'grace');
        out.set(el, chord ? last : pos);
        if (!chord && !grace) { last = pos; pos += parseFloat(textOf(el, 'duration') || '0') || 0; }
      } else out.set(el, pos);
    }
    return out;
  }
  // 새로 녹음한 악보(newXml, 한 파트)를 원래 악보의 fromBar 마디부터 넣는다.
  // mode 'replace': 그 자리의 마디들을 바꾼다 / 'append': 마지막 음이 있는 마디 뒤에 잇는다.
  // 원래 악보의 조표·박자·음자리표·빠르기 표시와 코드(같은 박 자리)는 그대로 둔다.
  // opts.keepRests: 쉼표만 있는 마디도 그대로 넣는다 (부르는 동안 바로 보여 줄 때)
  function spliceMeasures(scoreXml, newXml, fromBar, mode, opts) {
    const doc = core.parseXml(scoreXml), nd = core.parseXml(newXml);
    const part = firstPart(doc), npart = firstPart(nd);
    if (!part || !npart) throw new Error('err.noScore');
    const old = measuresOf(part);
    let add = measuresOf(npart);
    // 새 녹음 끝의 빈 마디는 버린다
    const hasNote = (m) => Array.from(m.children).some((n) => n.nodeName === 'note' && child(n, 'pitch'));
    const keep = !!(opts && opts.keepRests);
    while (!keep && add.length > 1 && !hasNote(add[add.length - 1])) add.pop();
    if (!keep && !add.some(hasNote)) throw new Error('err.noVoice');
    const hadFinal = old.length > 0 && Array.from(old[old.length - 1].children).some((el) => el.nodeName === 'barline' && /light-heavy/.test(textOf(el, 'bar-style') || '') && !el.querySelector('repeat'));
    const start = mode === 'append' ? lastNoteBar(part) : Math.max(0, Math.min(old.length, (fromBar || 1) - 1)); // 0부터
    const meter = meterAt(scoreXml, start + 1);
    const oldDiv = meter.divisions;
    let newDiv = 1;
    const na = child(add[0], 'attributes');
    if (na && textOf(na, 'divisions')) newDiv = parseFloat(textOf(na, 'divisions')) || 1;
    const ratio = oldDiv / newDiv;
    const made = add.map((m, k) => {
      const nm = doc.importNode(m, true);
      // 새 악보의 속성(조표·박자·음자리표)·빠르기 표시는 뺀다
      Array.from(nm.children).forEach((el) => {
        if (el.nodeName === 'attributes' || (el.nodeName === 'direction' && el.querySelector('metronome, sound[tempo]')) || el.nodeName === 'print') el.remove();
        if (el.nodeName === 'barline') el.remove(); // 새 악보의 끝세로줄이 중간에 남지 않게
      });
      const was = old[start + k];
      // 원래 그 마디에 있던 세로줄(도돌이표, 겹세로줄, 끝세로줄)은 그대로 둔다
      if (was) Array.from(was.children).forEach((el) => { if (el.nodeName === 'barline') nm.appendChild(el.cloneNode(true)); });
      let attrs = was ? child(was, 'attributes') : null;
      attrs = attrs ? attrs.cloneNode(true) : doc.createElement('attributes');
      let dv = child(attrs, 'divisions');
      if (!dv) { dv = doc.createElement('divisions'); attrs.insertBefore(dv, attrs.firstChild); }
      dv.textContent = String(newDiv);
      if (k === 0 || attrs.children.length > 1) nm.insertBefore(attrs, nm.firstChild);
      if (was) {
        // 마디 첫머리의 표시(빠르기, 리허설 마크)와 코드는 같은 자리에 다시 둔다
        const at = onsets(was), nAt = onsets(nm);
        const notes = Array.from(nm.children).filter((el) => el.nodeName === 'note' && !child(el, 'chord'));
        Array.from(was.children).forEach((el) => {
          if (el.nodeName !== 'harmony' && !(el.nodeName === 'direction' && (at.get(el) || 0) === 0)) return;
          const pos = (at.get(el) || 0) / ratio;
          const before = notes.find((n) => (nAt.get(n) || 0) >= pos - 1e-6);
          nm.insertBefore(el.cloneNode(true), before || null);
        });
      }
      return nm;
    });
    // 바꿀 마디를 빼고 새 마디를 넣는다
    const count = mode === 'append' ? Math.max(0, old.length - start) : Math.min(add.length, old.length - start);
    const after = old[start + count] || null;
    if (mode === 'append') old.slice(start).forEach((m) => { if (!hasNote(m)) m.remove(); });
    else old.slice(start, start + count).forEach((m) => m.remove());

    const anchor = mode === 'append' ? null : after;
    made.forEach((m) => part.insertBefore(m, anchor && anchor.parentNode ? anchor : null));
    // 뒤에 오는 원래 마디는 원래 나누기 값으로 돌려 둔다
    if (anchor && anchor.parentNode && newDiv !== oldDiv) {
      let a = child(anchor, 'attributes');
      if (!a) { a = doc.createElement('attributes'); anchor.insertBefore(a, anchor.firstChild); }
      let dv = child(a, 'divisions');
      if (!dv) { dv = doc.createElement('divisions'); a.insertBefore(dv, a.firstChild); }
      dv.textContent = String(oldDiv);
    }
    // 다른 파트는 길이를 맞춘다 (새로 늘어난 마디는 쉼표)
    const total = measuresOf(part).length;
    Array.from(doc.querySelectorAll('part')).forEach((p) => {
      if (p === part) return;
      const ms = measuresOf(p);
      let div = 1;
      ms.forEach((m) => { const a = child(m, 'attributes'); if (a && textOf(a, 'divisions')) div = parseFloat(textOf(a, 'divisions')) || div; });
      for (let i = ms.length; i < total; i++) {
        const m = doc.createElement('measure');
        const n = doc.createElement('note');
        const r = doc.createElement('rest'); r.setAttribute('measure', 'yes');
        const d = doc.createElement('duration'); d.textContent = String(Math.round((meter.beats * 4 * div) / meter.beatType));
        n.appendChild(r); n.appendChild(d);
        m.appendChild(n);
        p.appendChild(m);
      }
    });
    // 끝세로줄은 맨 마지막 마디에만 (중간에 갑자기 끝나는 세로줄이 생기지 않게)
    const isFinal = (el) => el.nodeName === 'barline' && !el.querySelector('repeat') && /light-heavy/.test(textOf(el, 'bar-style') || '');
    Array.from(doc.querySelectorAll('part')).forEach((p) => {
      const ms = measuresOf(p);
      ms.forEach((m, i) => { if (i < ms.length - 1) Array.from(m.children).forEach((el) => { if (isFinal(el)) el.remove(); }); });
      const last = ms[ms.length - 1];
      if (hadFinal && last && !Array.from(last.children).some(isFinal)) {
        const b = doc.createElement('barline'); b.setAttribute('location', 'right');
        const st = doc.createElement('bar-style'); st.textContent = 'light-heavy'; b.appendChild(st);
        last.appendChild(b);
      }
    });
    // 마디 번호 다시 매기기
    Array.from(doc.querySelectorAll('part')).forEach((p) => {
      const ms = measuresOf(p);
      const base = ms.length && ms[0].getAttribute('number') === '0' ? 0 : 1;
      ms.forEach((m, i) => m.setAttribute('number', String(i + base)));
    });
    return { xml: core.serialize(doc), from: start + 1, bars: add.length };
  }

  SA.tools = { meterAt, spliceMeasures, matches, walkPart, autoSections, harmonize, lyricTokens, syllabify, syllabifyText, setLyrics, getLyrics, noteInfo, editNote, melodyRange, fitTranspose, VOICES, FIFTHS_OF_PC };
})();
