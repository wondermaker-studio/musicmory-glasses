/* Musicmory arrange: 리드시트에 피아노 반주 악보나 기타 TAB 줄을 덧붙여 보여 준다.
 * 저장된 악보는 그대로 두고, 화면과 내보내기용 MusicXML만 새로 만든다. */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});
  const { core, tools } = SA;
  const { child, textOf } = core;
  const mod = (n, m) => ((n % m) + m) % m;

  function pitchXml(midi, fifths) {
    const sp = core.spell(midi, fifths);
    return '<pitch><step>' + sp.step + '</step>' + (sp.alter ? '<alter>' + sp.alter + '</alter>' : '') + '<octave>' + sp.octave + '</octave></pitch>';
  }

  // 마디마다: 길이(16분음표 단위), 조표, 박자, 그 마디에서 바뀐 조표·박자 표기
  function measureFrames(part) {
    const measures = tools.walkPart(part);
    let beats = 4, beatType = 4, fifths = 0;
    return measures.map((list) => {
      const m = list.el;
      let attrs = '';
      const k = m.querySelector('attributes > key > fifths'), t = m.querySelector('attributes > time');
      if (k) { fifths = parseInt(k.textContent, 10) || 0; attrs += '<key><fifths>' + fifths + '</fifths></key>'; }
      if (t) {
        beats = parseInt(textOf(t, 'beats'), 10) || 4;
        beatType = parseInt(textOf(t, 'beat-type'), 10) || 4;
        attrs += '<time><beats>' + beats + '</beats><beat-type>' + beatType + '</beat-type></time>';
      }
      const used = list.reduce((mx, n) => Math.max(mx, n.off + n.dur), 0);
      const len = Math.max(1, Math.round((used > 0 ? used : (beats * 4) / beatType) * 4));
      return { list, el: m, len, fifths, attrs, beatType, compound: beatType === 8 && beats % 3 === 0 && beats > 3 };
    });
  }

  function addPart(doc, id, name, partXml) {
    const list = doc.querySelector('part-list');
    const sp = doc.createElement('score-part');
    sp.setAttribute('id', id);
    const pn = doc.createElement('part-name');
    pn.textContent = name;
    sp.appendChild(pn);
    list.appendChild(sp);
    const frag = new DOMParser().parseFromString(partXml, 'application/xml').documentElement;
    doc.documentElement.appendChild(doc.importNode(frag, true));
    // 줄이 여럿이 되므로 원래 파트에도 이름을 붙인다
    const first = list.querySelector('score-part > part-name');
    if (first && !first.textContent.trim()) first.textContent = 'Melody';
  }

  /* ---------- 피아노 반주 악보 (자동 편곡) ---------- */
  // 코드 기호와 박자·빠르기를 보고 반주 모양(스타일)을 골라 양손 악보를 만든다.
  //  ballad: 왼손 8분음표 펼침화음(1-5-8-10), 오른손 화음을 길게
  //  pop:    왼손 근음·5음, 오른손 화음을 3+3+2 리듬(당김음)으로
  //  waltz:  3/4 — 왼손 첫 박 근음, 오른손 둘째·셋째 박 화음
  //  block:  마디(코드)마다 양손 화음을 길게
  // 오른손 화음은 앞 화음과 가장 가까운 자리바꿈을 골라 매끄럽게 잇고(성부 진행), 멜로디보다 낮게 둔다.
  const STYLES = ['auto', 'ballad', 'pop', 'waltz', 'block'];

  function pickStyle(style, frame, bpm) {
    if (STYLES.includes(style) && style !== 'auto') return style;
    const beats = frame.len; // 16분음표 단위 마디 길이
    if (frame.compound) return 'ballad';
    if (beats === 12) return 'waltz';
    return bpm && bpm < 96 ? 'ballad' : 'pop';
  }

  // 한 마디 안에서 손이 칠 자리: [{ at, kind }] kind: 'R','5','8','10'(왼손 펼침) / 'B'(왼손 근음) / 'C'(오른손 화음) / '-'(쉼)
  function pattern(style, len, compound, hand) {
    const out = [];
    const every = (step, kinds) => { for (let at = 0, i = 0; at < len; at += step, i++) out.push({ at, kind: kinds[i % kinds.length] }); };
    if (style === 'block') { out.push({ at: 0, kind: hand === 'L' ? 'B' : 'C' }); return out; }
    if (style === 'waltz') {
      if (hand === 'L') { out.push({ at: 0, kind: 'B' }); return out; }
      out.push({ at: 0, kind: '-' });
      for (let at = 4; at < len; at += 4) out.push({ at, kind: 'C' });
      return out;
    }
    if (style === 'ballad') {
      if (hand === 'L') { every(2, compound ? ['R', '5', '8', '10', '8', '5'] : ['R', '5', '8', '10', '8', '5', '8', '5']); return out; }
      // 오른손: 반 마디마다(겹박자는 점4분음표마다) 화음
      every(compound ? 6 : len >= 16 ? 8 : len, ['C']);
      return out;
    }
    // pop
    if (hand === 'L') {
      if (len >= 16) { out.push({ at: 0, kind: 'B' }, { at: 8, kind: '5' }); } else out.push({ at: 0, kind: 'B' });
      return out;
    }
    if (len === 16) { out.push({ at: 0, kind: 'C' }, { at: 6, kind: 'C' }, { at: 12, kind: 'C' }); return out; }
    every(4, ['C']);
    return out;
  }

  function lowRoot(pc) { let m = 36 + pc; if (m < 40) m += 12; return m; } // E2~D#3
  function lhNote(kind, c) {
    const r = lowRoot(c.root);
    const has = (x) => c.tones.includes(x);
    const third = has(3) && !has(4) ? 3 : has(4) ? 4 : has(5) ? 5 : 2;
    const fifth = has(7) ? 7 : has(6) ? 6 : has(8) ? 8 : 7;
    switch (kind) {
      case 'B': return [lowRoot(c.bass)];
      case 'R': return [lowRoot(c.bass)];
      case '5': return [r + fifth];
      case '8': return [r + 12];
      case '10': return [r + 12 + third];
      default: return [r];
    }
  }
  // 오른손 화음: 앞 화음과 가장 가까운 자리바꿈. 꼭대기 음은 ceil 이하.
  function voiceChord(c, prev, ceil) {
    const pcs = Array.from(new Set(c.tones.map((t) => mod(c.root + t, 12))));
    // 음이 넷 이상이면 5음을 빼서 손에 맞게
    let use = pcs;
    if (use.length > 4) use = use.filter((pc) => pc !== mod(c.root + 7, 12)).slice(0, 4);
    const options = [];
    for (let low = ceil - 14; low <= ceil - 4; low++) {
      // low 이상에서 각 음을 가장 낮게 쌓는다
      const notes = use.map((pc) => { let m = low + mod(pc - low, 12); return m; }).sort((a, b) => a - b);
      if (notes[notes.length - 1] > ceil || notes[notes.length - 1] - notes[0] > 12) continue;
      options.push(notes);
    }
    if (!options.length) { let base = 60 + c.root; if (base > 66) base -= 12; return c.tones.map((t) => base + t); }
    const center = prev ? prev.reduce((a, b) => a + b, 0) / prev.length : ceil - 4;
    const cost = (ns) => {
      const mid = ns.reduce((a, b) => a + b, 0) / ns.length;
      let d = Math.abs(mid - center);
      if (prev) d += ns.reduce((sum, n) => sum + Math.min(...prev.map((p) => Math.abs(p - n))), 0) * 0.3;
      return d;
    };
    return options.reduce((best, ns) => (cost(ns) < cost(best) ? ns : best));
  }

  function withPiano(xmlText, style, bpm) {
    const doc = core.parseXml(xmlText);
    const frames = measureFrames(doc.querySelector('part'));
    const chords = core.chordsByMeasure(xmlText);
    if (!chords.some((c) => c && c.length)) throw new Error('err.needChords');
    if (!bpm) {
      const snd = doc.querySelector('sound[tempo]'), pm = doc.querySelector('metronome per-minute');
      bpm = parseFloat((snd && snd.getAttribute('tempo')) || (pm && pm.textContent)) || 100;
    }
    let cur = null, prevVoicing = null;
    let x = '<part id="P-PIANO">';
    frames.forEach((f, mi) => {
      const st = mi === frames.length - 1 ? 'block' : pickStyle(style, f, bpm);
      x += '<measure number="' + (f.el.getAttribute('number') || mi + 1) + '"' + (f.el.getAttribute('implicit') === 'yes' ? ' implicit="yes"' : '') + '>';
      if (mi === 0) {
        x += '<attributes><divisions>4</divisions>' + (f.attrs.includes('<key>') ? '' : '<key><fifths>' + f.fifths + '</fifths></key>') + f.attrs +
          '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>';
      } else if (f.attrs) x += '<attributes>' + f.attrs + '</attributes>';
      // 이 마디의 코드가 바뀌는 자리
      const marks = (chords[mi] || []).map((c) => ({ at: Math.min(f.len - 1, Math.max(0, Math.round(c.off * 4))), c })).sort((a, b) => a.at - b.at);
      const startChord = cur;
      const chordAt = (pos) => { let c = startChord; marks.forEach((mk) => { if (mk.at <= pos) c = mk.c; }); return c; };
      if (marks.length) cur = marks[marks.length - 1].c;
      // 멜로디 가장 낮은 음 → 오른손 화음 꼭대기 한계
      const mel = f.list.filter((n) => n.midi !== null && n.midi !== undefined).map((n) => n.midi);
      const ceil = Math.max(67, Math.min(74, (mel.length ? Math.min(...mel) : 67) + 7));

      const hand = (staff) => {
        const H = staff === 1 ? 'R' : 'L';
        const hits = pattern(st, f.len, f.compound, H).filter((h) => h.at < f.len);
        // 코드가 바뀌는 자리에는 반드시 새로 친다
        marks.forEach((mk) => { if (!hits.some((h) => h.at === mk.at)) hits.push({ at: mk.at, kind: H === 'L' ? 'B' : 'C', change: true }); });
        hits.sort((a, b) => a.at - b.at);
        if (H === 'L') {
          // 코드가 바뀌면 왼손은 그 코드의 베이스부터 다시 시작한다 (펼침화음은 처음 모양부터)
          const seq = st === 'ballad' ? (f.compound ? ['R', '5', '8', '10', '8', '5'] : ['R', '5', '8', '10', '8', '5', '8', '5']) : null;
          let idx = 0;
          hits.forEach((h) => {
            if (marks.some((mk) => mk.at === h.at)) idx = 0;
            if (seq) h.kind = seq[idx % seq.length];
            else if (idx === 0) h.kind = 'B';
            idx++;
          });
        }
        if (hits[0].at > 0) hits.unshift({ at: 0, kind: '-' });
        let out = '';
        hits.forEach((h, i) => {
          const end = i + 1 < hits.length ? hits[i + 1].at : f.len;
          const len = end - h.at;
          if (len <= 0) return;
          const c = chordAt(h.at);
          let notes = null;
          if (c && h.kind !== '-') {
            if (H === 'R') { notes = voiceChord(c, prevVoicing, ceil); prevVoicing = notes; }
            else notes = lhNote(h.kind, c);
          }
          if (H === 'R' && marks.some((mk) => mk.at === h.at) || (H === 'R' && mi === 0 && h.at === 0 && c)) {
            const mk = marks.find((m) => m.at === h.at);
            const cc = mk ? mk.c : c;
            if (cc) out += core.harmonyXml(cc.name.replace(/♯/g, '#').replace(/♭/g, 'b'));
          }
          const pieces = core.splitDuration(h.at, len, f.compound, f.len, f.beatType);
          pieces.forEach(([units, type, dots], pi) => {
            const tail = '<voice>' + staff + '</voice><type>' + type + '</type>' + (dots ? '<dot/>' : '') + '<staff>' + staff + '</staff>';
            if (!notes) { out += '<note><rest/><duration>' + units + '</duration>' + tail + '</note>'; return; }
            const stop = pi > 0, start = pi < pieces.length - 1;
            notes.forEach((midi, ni) => {
              out += '<note>' + (ni ? '<chord/>' : '') + pitchXml(midi, f.fifths) + '<duration>' + units + '</duration>' +
                (stop ? '<tie type="stop"/>' : '') + (start ? '<tie type="start"/>' : '') + tail +
                (stop || start ? '<notations>' + (stop ? '<tied type="stop"/>' : '') + (start ? '<tied type="start"/>' : '') + '</notations>' : '') + '</note>';
            });
          });
        });
        return out;
      };
      x += hand(1) + '<backup><duration>' + f.len + '</duration></backup>' + hand(2) + '</measure>';
    });
    x += '</part>';
    addPart(doc, 'P-PIANO', 'Piano', x);
    core.recalcAccidentals(doc);
    return core.serialize(doc);
  }

  /* ---------- 기타 TAB ---------- */
  const OPEN = [64, 59, 55, 50, 45, 40]; // 1번 줄(높은 E) ~ 6번 줄(낮은 E)
  const TUNING = [['E', 2], ['A', 2], ['D', 3], ['G', 3], ['B', 3], ['E', 4]];

  // 같은 자리의 음들에 줄과 프렛을 정한다. 낮은 프렛을 먼저 고르고, 한 줄에 한 음만.
  function fingering(midis) {
    const used = new Set();
    return midis.slice().sort((a, b) => b - a).map((written) => {
      let m = written - 12; // 기타는 적힌 음보다 한 옥타브 낮게 울린다
      while (m < 40) m += 12;
      while (m > 76) m -= 12;
      let best = null;
      OPEN.forEach((open, si) => {
        const fret = m - open;
        if (fret < 0 || fret > 19 || used.has(si)) return;
        if (!best || fret < best.fret) best = { string: si + 1, fret };
      });
      if (!best) best = { string: 1, fret: Math.max(0, m - 64) };
      used.add(best.string - 1);
      return { midi: written, string: best.string, fret: best.fret };
    });
  }

  function withTab(xmlText) {
    const doc = core.parseXml(xmlText);
    const part = doc.querySelector('part');
    const frames = measureFrames(part);
    const firstNote = frames.flatMap((f) => Array.from(f.list)).find((n) => n.midi !== null);
    if (!firstNote) throw new Error('err.noMelody');
    const voice = firstNote.voice;
    const ser = new XMLSerializer();
    let divisions = null;
    let x = '<part id="P-TAB">';
    frames.forEach((f, mi) => {
      x += '<measure number="' + (f.el.getAttribute('number') || mi + 1) + '"' + (f.el.getAttribute('implicit') === 'yes' ? ' implicit="yes"' : '') + '>';
      const d = f.list.length ? f.list[0].divisions : divisions || 1;
      let attrs = '';
      if (mi === 0) {
        const time = /<time>.*?<\/time>/.exec(f.attrs);
        attrs = '<divisions>' + d + '</divisions><key><fifths>' + f.fifths + '</fifths></key>' + (time ? time[0] : '') +
          '<clef><sign>TAB</sign><line>5</line></clef><staff-details><staff-lines>6</staff-lines>' +
          TUNING.map(([st, o], k) => '<staff-tuning line="' + (k + 1) + '"><tuning-step>' + st + '</tuning-step><tuning-octave>' + o + '</tuning-octave></staff-tuning>').join('') + '</staff-details>';
      } else {
        attrs = (d !== divisions ? '<divisions>' + d + '</divisions>' : '') + f.attrs;
      }
      divisions = d;
      if (attrs) x += '<attributes>' + attrs + '</attributes>';
      const mine = f.list.filter((n) => !n.grace && n.voice === voice);
      for (let i = 0; i < mine.length; i++) {
        if (mine[i].chord) continue;
        let end = i + 1;
        while (end < mine.length && mine[end].chord) end++;
        const group = mine.slice(i, end);
        const fing = fingering(group.filter((n) => n.midi !== null).map((n) => n.midi));
        group.forEach((n) => {
          const c = n.el.cloneNode(true);
          Array.from(c.children).forEach((ch) => { if (['lyric', 'notations', 'accidental', 'staff'].includes(ch.nodeName)) c.removeChild(ch); });
          if (n.midi !== null) {
            const fg = fing.find((q) => q.midi === n.midi) || fing[0];
            const nt = new DOMParser().parseFromString('<notations><technical><string>' + fg.string + '</string><fret>' + fg.fret + '</fret></technical></notations>', 'application/xml').documentElement;
            c.appendChild(doc.importNode(nt, true));
          }
          x += ser.serializeToString(c);
        });
      }
      if (!mine.length) x += '<note><rest measure="yes"/><duration>' + Math.round((f.len / 4) * d) + '</duration><voice>1</voice></note>';
      x += '</measure>';
    });
    x += '</part>';
    addPart(doc, 'P-TAB', 'Guitar', x);
    return core.serialize(doc);
  }

  SA.arrange = { withPiano, withTab, fingering, PIANO_STYLES: STYLES };
})();
