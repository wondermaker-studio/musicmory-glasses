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
      return { list, el: m, len, fifths, attrs, compound: beatType === 8 && beats % 3 === 0 && beats > 3 };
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

  /* ---------- 피아노 반주 악보 ---------- */
  // 코드 기호를 따라 오른손은 화음, 왼손은 근음을 친다. 코드 기호도 피아노 줄 위에 다시 적는다.
  function withPiano(xmlText) {
    const doc = core.parseXml(xmlText);
    const frames = measureFrames(doc.querySelector('part'));
    const chords = core.chordsByMeasure(xmlText);
    if (!chords.some((c) => c && c.length)) throw new Error('err.needChords');
    let cur = null;
    let x = '<part id="P-PIANO">';
    frames.forEach((f, mi) => {
      x += '<measure number="' + (f.el.getAttribute('number') || mi + 1) + '"' + (f.el.getAttribute('implicit') === 'yes' ? ' implicit="yes"' : '') + '>';
      if (mi === 0) {
        x += '<attributes><divisions>4</divisions>' + (f.attrs.includes('<key>') ? '' : '<key><fifths>' + f.fifths + '</fifths></key>') + f.attrs +
          '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>';
      } else if (f.attrs) x += '<attributes>' + f.attrs + '</attributes>';
      // 이 마디의 코드 구간들
      const marks = (chords[mi] || []).map((c) => ({ at: Math.min(f.len - 1, Math.max(0, Math.round(c.off * 4))), c })).sort((a, b) => a.at - b.at);
      const segs = [];
      let pos = 0, active = cur, fresh = false; // fresh: 이 구간이 코드가 바뀌는 자리에서 시작하는지
      marks.forEach((mk) => {
        if (mk.at > pos) { segs.push({ start: pos, len: mk.at - pos, c: active, fresh }); pos = mk.at; }
        active = mk.c;
        fresh = true;
      });
      segs.push({ start: pos, len: f.len - pos, c: active, fresh });
      cur = active;
      const hand = (staff) => {
        let out = '';
        segs.filter((s) => s.len > 0).forEach((s) => {
          const pieces = core.splitDuration(s.start, s.len, f.compound);
          let notes = null;
          if (s.c) {
            if (staff === 1) {
              let base = 60 + s.c.root;
              if (base > 66) base -= 12;
              notes = s.c.tones.map((tn) => base + tn);
              if (s.fresh) out += core.harmonyXml(s.c.name.replace(/♯/g, '#').replace(/♭/g, 'b'));
            } else notes = [36 + s.c.bass];
          }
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

  SA.arrange = { withPiano, withTab, fingering };
})();
