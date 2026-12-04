/* Musicmory core: 악보 데이터 변환 (MusicXML 조옮김, 음표 목록 → MusicXML, MIDI 읽기/쓰기, zip)
 * 화면이나 오디오에 의존하지 않는 순수 함수 모음. 2단계(흥얼거림 → 악보)도 modelToMusicXml을 그대로 쓴다. */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});

  const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const STEP_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  const MAJOR_KEYS = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'];
  const MINOR_KEYS = ['A♭m', 'E♭m', 'B♭m', 'Fm', 'Cm', 'Gm', 'Dm', 'Am', 'Em', 'Bm', 'F♯m', 'C♯m', 'G♯m', 'D♯m', 'A♯m'];
  const mod = (n, m) => ((n % m) + m) % m;

  /* ---------- 조옮김 ---------- */

  // 반음 수와 원래 조표로 옮길 음정(5도권 이동량, 음이름 이동량)을 정한다.
  // 조표가 가장 단순해지는 이명동음 쪽을 고른다 (예: G♭장조 대신 F♯장조가 아니라 샤프/플랫 6개 이내).
  function intervalFor(semitones, baseFifths) {
    const table = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
    const f0 = table[mod(semitones, 12)];
    const cands = [f0, f0 - 12, f0 + 12];
    cands.sort((a, b) => Math.abs(baseFifths + a) - Math.abs(baseFifths + b) || Math.abs(a) - Math.abs(b));
    const f = cands[0];
    return { fifths: f, steps: mod(f * 4, 7), semitones };
  }

  function transposePitch(step, alter, octave, iv) {
    const midi = (octave + 1) * 12 + STEP_PC[step] + alter + iv.semitones;
    const nstep = STEPS[mod(STEPS.indexOf(step) + iv.steps, 7)];
    let nalter = mod(midi - STEP_PC[nstep], 12);
    if (nalter > 6) nalter -= 12;
    const noct = (midi - nalter - STEP_PC[nstep]) / 12 - 1;
    return { step: nstep, alter: nalter, octave: noct };
  }

  function keyAlter(step, fifths) {
    if (fifths > 0 && SHARP_ORDER.indexOf(step) < fifths) return 1;
    if (fifths < 0 && FLAT_ORDER.indexOf(step) < -fifths) return -1;
    return 0;
  }

  function wrapFifths(f) {
    while (f > 7) f -= 12;
    while (f < -7) f += 12;
    return f;
  }

  function keyName(fifths, minor) {
    const i = wrapFifths(fifths) + 7;
    return (minor ? MINOR_KEYS : MAJOR_KEYS)[i] || '?';
  }

  function parseXml(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('err.xmlParse');
    const root = doc.documentElement.nodeName;
    if (root === 'score-timewise') throw new Error('err.timewise');
    if (root !== 'score-partwise') throw new Error('err.notMusicXml');
    return doc;
  }

  const child = (el, name) => {
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) if (c.nodeName === name) return c;
    return null;
  };
  const textOf = (el, name) => {
    const c = el && child(el, name);
    return c ? c.textContent.trim() : null;
  };

  function getXmlInfo(text) {
    const doc = parseXml(text);
    const q = (sel) => {
      const e = doc.querySelector(sel);
      return e ? e.textContent.trim() : '';
    };
    const fEl = doc.querySelector('key > fifths');
    const parts = Array.from(doc.querySelectorAll('part-list > score-part > part-name')).map((e) => e.textContent.trim());
    return {
      title: q('work > work-title') || q('movement-title') || q('credit > credit-words') || '',
      composer: q('identification > creator[type="composer"]'),
      fifths: fEl ? parseInt(fEl.textContent, 10) || 0 : 0,
      minor: q('key > mode') === 'minor',
      parts, partCount: doc.querySelectorAll('part').length,
    };
  }

  const ACC_NAME = { '-2': 'flat-flat', '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' };
  const AFTER_ACCIDENTAL = ['time-modification', 'stem', 'notehead', 'notehead-text', 'staff', 'beam', 'notations', 'lyric', 'play', 'listen'];

  function setAlter(doc, parent, stepName, alterName, alter) {
    let a = child(parent, alterName);
    if (alter === 0) {
      if (a) parent.removeChild(a);
      return;
    }
    if (!a) {
      a = doc.createElement(alterName);
      const s = child(parent, stepName);
      parent.insertBefore(a, s.nextSibling);
    }
    a.textContent = String(alter);
  }

  // 임시표 다시 계산: 마디 안에서 조표와 다른 음에만 붙인다.
  function recalcAccidentals(doc) {
    doc.querySelectorAll('part').forEach((part) => {
      let fifths = 0;
      for (let m = part.firstElementChild; m; m = m.nextElementSibling) {
        if (m.nodeName !== 'measure') continue;
        const state = {};
        for (let el = m.firstElementChild; el; el = el.nextElementSibling) {
          if (el.nodeName === 'attributes') {
            const k = el.querySelector('key > fifths');
            if (k) fifths = parseInt(k.textContent, 10) || 0;
            continue;
          }
          if (el.nodeName !== 'note') continue;
          const old = child(el, 'accidental');
          if (old) el.removeChild(old);
          const p = child(el, 'pitch');
          if (!p) continue;
          const step = textOf(p, 'step');
          const alter = Math.round(parseFloat(textOf(p, 'alter') || '0') || 0);
          const key = (textOf(el, 'staff') || '1') + step + textOf(p, 'octave');
          const tiedIn = Array.from(el.children).some((c) => c.nodeName === 'tie' && c.getAttribute('type') === 'stop');
          const expected = key in state ? state[key] : keyAlter(step, fifths);
          if (alter !== expected && !tiedIn && ACC_NAME[alter] !== undefined) {
            const acc = doc.createElement('accidental');
            acc.textContent = ACC_NAME[alter];
            let before = null;
            for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
              if (AFTER_ACCIDENTAL.includes(c.nodeName)) { before = c; break; }
            }
            el.insertBefore(acc, before);
          }
          if (!tiedIn) state[key] = alter;
        }
      }
    });
  }

  // 조옮김한 MusicXML 문자열을 돌려준다. 음표·조표·코드 기호를 옮기고 임시표를 다시 계산한다.
  // fifthsDelta를 주면 그 조표로 적는다 (예: D♭ 대신 C♯으로). 반음 수와 맞아야 한다.
  function transposeXml(text, semitones, fifthsDelta) {
    if (!semitones && !fifthsDelta) return text;
    const doc = parseXml(text);
    const fEl = doc.querySelector('key > fifths');
    const base = fEl ? parseInt(fEl.textContent, 10) || 0 : 0;
    const forced = typeof fifthsDelta === 'number' && mod(fifthsDelta * 7, 12) === mod(semitones, 12);
    const iv = forced ? { fifths: fifthsDelta, steps: mod(fifthsDelta * 4, 7), semitones } : intervalFor(semitones, base);

    doc.querySelectorAll('pitch').forEach((p) => {
      const step = textOf(p, 'step');
      if (!(step in STEP_PC)) return;
      const alterRaw = parseFloat(textOf(p, 'alter') || '0') || 0;
      const alter = Math.round(alterRaw);
      const oct = parseInt(textOf(p, 'octave'), 10);
      const t = transposePitch(step, alter, oct, iv);
      child(p, 'step').textContent = t.step;
      child(p, 'octave').textContent = String(t.octave);
      setAlter(doc, p, 'step', 'alter', t.alter + (alterRaw - alter));
    });

    doc.querySelectorAll('key > fifths').forEach((f) => {
      f.textContent = String(wrapFifths((parseInt(f.textContent, 10) || 0) + iv.fifths));
    });

    doc.querySelectorAll('harmony').forEach((h) => {
      [['root', 'root-step', 'root-alter'], ['bass', 'bass-step', 'bass-alter']].forEach(([wrap, sName, aName]) => {
        const w = child(h, wrap);
        if (!w) return;
        const step = textOf(w, sName);
        if (!(step in STEP_PC)) return;
        const alter = Math.round(parseFloat(textOf(w, aName) || '0') || 0);
        const t = transposePitch(step, alter, 4, iv);
        child(w, sName).textContent = t.step;
        child(w, sName).removeAttribute('text');
        setAlter(doc, w, sName, aName, t.alter);
      });
    });

    recalcAccidentals(doc);

    return serialize(doc);
  }

  function serialize(doc) {
    let out = new XMLSerializer().serializeToString(doc);
    if (!out.startsWith('<?xml')) out = '<?xml version="1.0" encoding="UTF-8"?>\n' + out;
    return out;
  }

  /* ---------- 음표 목록(model) → MusicXML ---------- */
  // model = { title, composer, tempo, fifths, beats, beatType,
  //           parts: [{ name, clef: 'G'|'F', events: [{ start, dur, pitches:[midi], lyric, chord }] }] }
  // start/dur 단위는 16분음표. 한 파트는 한 성부(화음 가능)이고, 쉼표와 붙임줄은 여기서 채운다.

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const SHARP_NAMES = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
  const FLAT_NAMES = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];

  function spell(midi, fifths) {
    const [step, alter] = (fifths < 0 ? FLAT_NAMES : SHARP_NAMES)[mod(midi, 12)];
    return { step, alter, octave: Math.floor(midi / 12) - 1 };
  }

  const NOTE_VALUES = [[16, 'whole', 0], [12, 'half', 1], [8, 'half', 0], [6, 'quarter', 1], [4, 'quarter', 0], [3, 'eighth', 1], [2, 'eighth', 0], [1, '16th', 0]];

  // 마디 안 위치 p에서 길이 len을 실제 음표 길이들로 나눈다 (박 경계에 맞춰 읽기 쉽게).
  // measureLen·beatType를 주면 박자 규칙(음악 이론)을 지킨다:
  //  · 박 안에서 16분음표 자리에 시작한 음은 다음 박을 넘지 않는다 (붙임줄로 나눈다)
  //  · 8분음표 엇박에 시작한 음은 4/4·2/4·2/2에서 마디 가운데(셋째 박)를 넘지 않는다
  //    예) 4/4: 점4분 + 4분(엇박) → 점4분 + 8분~8분(붙임줄)
  //  · 6/8 같은 겹박자에서 박(점4분) 위가 아닌 데서 시작한 음은 다음 박을 넘지 않는다
  //  · 박 위에서 시작한 음은 그대로 길게 (4분-2분-4분처럼 흔히 쓰는 모양은 허용)
  function splitDuration(p, len, compound, measureLen, beatType) {
    if (!measureLen) return splitLegacy(p, len, compound);
    const beat = compound ? 6 : Math.max(2, 16 / (beatType || 4));
    const beats = Math.round(measureLen / beat);
    const half = !compound && beats % 2 === 0 && beats >= 2 ? measureLen / 2 : 0;
    const ALIGN = { 16: 16, 12: beat, 8: beat, 6: 2, 4: 2, 3: 1, 2: 1, 1: 1 };
    const out = [];
    let guard = 0;
    while (len > 0 && guard++ < 64) {
      let limit = p + len;
      if (p % beat !== 0) {
        const nextBeat = (Math.floor(p / beat) + 1) * beat;
        if (compound || p % 2 !== 0) limit = Math.min(limit, nextBeat);
        else if (half) limit = Math.min(limit, (Math.floor(p / half) + 1) * half);
      }
      let pick = NOTE_VALUES[NOTE_VALUES.length - 1];
      for (const v of NOTE_VALUES) {
        const [units] = v;
        if (units > limit - p) continue;
        if (compound && (units === 16 || units === 8)) continue;
        if (units === 16 && (p !== 0 || measureLen < 16)) continue;
        if (p % (compound && (units === 12 || units === 6) ? 6 : ALIGN[units]) !== 0) continue;
        pick = v;
        break;
      }
      out.push(pick);
      p += pick[0];
      len -= pick[0];
    }
    return out;
  }
  function splitLegacy(p, len, compound) {
    const out = [];
    while (len > 0) {
      let pick = NOTE_VALUES[NOTE_VALUES.length - 1];
      for (const v of NOTE_VALUES) {
        const [units] = v;
        if (units > len) continue;
        let align;
        if (compound) {
          if (units === 16 || units === 8) continue;
          align = units === 12 || units === 6 ? 6 : units === 4 ? 2 : 1;
        } else {
          align = { 16: 16, 12: 4, 8: 4, 6: 4, 4: 2, 3: 1, 2: 1, 1: 1 }[units];
        }
        if (p % align === 0) { pick = v; break; }
      }
      out.push(pick);
      p += pick[0];
      len -= pick[0];
    }
    return out;
  }

  const CHORD_KINDS = [
    ['maj7', 'major-seventh'], ['M7', 'major-seventh'], ['m7b5', 'half-diminished'], ['dim7', 'diminished-seventh'],
    ['dim', 'diminished'], ['aug', 'augmented'], ['sus4', 'suspended-fourth'], ['sus2', 'suspended-second'],
    ['m7', 'minor-seventh'], ['m6', 'minor-sixth'], ['m9', 'minor-ninth'], ['m', 'minor'],
    ['7', 'dominant'], ['6', 'major-sixth'], ['9', 'dominant-ninth'], ['', 'major'],
  ];

  function harmonyXml(symbol) {
    const m = /^([A-G])([#b♯♭]?)([^/]*)(?:\/([A-G])([#b♯♭]?))?$/.exec(symbol.trim());
    if (!m) return '';
    const alt = (a) => (a === '#' || a === '♯' ? 1 : a === 'b' || a === '♭' ? -1 : 0);
    const found = CHORD_KINDS.find(([suffix]) => suffix === m[3]);
    const kind = found ? found[1] : 'other';
    let x = '<harmony><root><root-step>' + m[1] + '</root-step>' + (alt(m[2]) ? '<root-alter>' + alt(m[2]) + '</root-alter>' : '') + '</root>';
    x += '<kind text="' + esc(m[3]) + '">' + kind + '</kind>';
    if (m[4]) x += '<bass><bass-step>' + m[4] + '</bass-step>' + (alt(m[5]) ? '<bass-alter>' + alt(m[5]) + '</bass-alter>' : '') + '</bass>';
    return x + '</harmony>';
  }

  function modelToMusicXml(model) {
    const beats = model.beats || 4;
    const beatType = [2, 4, 8, 16].includes(model.beatType) ? model.beatType : 4;
    const measureLen = (beats * 16) / beatType;
    const compound = beatType === 8 && beats % 3 === 0 && beats > 3;
    const fifths = model.fifths || 0;
    const tempo = Math.round(model.tempo || 100);

    let x = '<?xml version="1.0" encoding="UTF-8"?>\n';
    x += '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n';
    x += '<score-partwise version="4.0">';
    x += '<work><work-title>' + esc(model.title || 'Untitled') + '</work-title></work>';
    x += '<identification>' + (model.composer ? '<creator type="composer">' + esc(model.composer) + '</creator>' : '') + '<encoding><software>Musicmory</software></encoding></identification>';
    x += '<part-list>';
    model.parts.forEach((p, i) => {
      x += '<score-part id="P' + (i + 1) + '"><part-name>' + esc(p.name || 'Part ' + (i + 1)) + '</part-name></score-part>';
    });
    x += '</part-list>';

    const total = Math.max(1, ...model.parts.map((p) => p.events.reduce((mx, e) => Math.max(mx, e.start + e.dur), 0)));
    const nMeasures = Math.max(model.bars || 0, Math.ceil(total / measureLen));

    // 한 성부(목소리)의 음표 목록을 정리한다: 겹치는 음은 다음 음 시작에서 끊는다.
    const tidy = (list) => {
      const events = list.slice().sort((a, b) => a.start - b.start);
      for (let i = 0; i < events.length - 1; i++) {
        if (events[i].start + events[i].dur > events[i + 1].start) {
          events[i] = Object.assign({}, events[i], { dur: events[i + 1].start - events[i].start });
        }
      }
      return events;
    };

    model.parts.forEach((part, pi) => {
      // 피아노처럼 보표가 둘인 파트(staves: 2)는 위(오른손)·아래(왼손) 두 성부로 나눈다.
      const grand = part.staves === 2;
      const voices = grand
        ? [{ staff: 1, events: tidy(part.events.filter((e) => e.staff !== 2)) }, { staff: 2, events: tidy(part.events.filter((e) => e.staff === 2)) }]
        : [{ staff: 0, events: tidy(part.events) }];
      voices.forEach((v, vi) => { v.voice = vi + 1; v.ei = 0; v.carry = null; v.prevSyllableOpen = false; v.H = []; v.hi = 0; });
      // 코드 기호를 따로 받은 경우(part.harmonies = [{ start, symbol }]): 위 성부에 적고, 코드가 바뀌는 자리에서 음을 붙임줄로 나눈다.
      if (Array.isArray(part.harmonies) && part.harmonies.length) {
        const v = voices[0];
        v.H = part.harmonies.filter((h) => h.symbol).slice().sort((a, b) => a.start - b.start);
        const cuts = v.H.map((h) => h.start);
        const out = [];
        v.events.forEach((e) => {
          let cur = Object.assign({}, e);
          cuts.forEach((c) => {
            if (c > cur.start && c < cur.start + cur.dur) {
              const tail = Object.assign({}, cur, { start: c, dur: cur.start + cur.dur - c, tieFromPrev: true, lyric: '', slurStart: false });
              out.push(Object.assign(cur, { dur: c - cur.start, tieToNext: true, slurStop: false }));
              cur = tail;
            }
          });
          out.push(cur);
        });
        v.events = out;
      }
      x += '<part id="P' + (pi + 1) + '">';
      for (let m = 0; m < nMeasures; m++) {
        const mStart = m * measureLen;
        x += '<measure number="' + (m + 1) + '">';
        if (m === 0) {
          x += '<attributes><divisions>4</divisions><key><fifths>' + fifths + '</fifths></key>';
          x += '<time><beats>' + beats + '</beats><beat-type>' + beatType + '</beat-type></time>';
          if (grand) x += '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>';
          else x += part.clef === 'F' ? '<clef><sign>F</sign><line>4</line></clef>' : '<clef><sign>G</sign><line>2</line></clef>';
          x += '</attributes>';
          if (pi === 0) {
            x += '<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>' + tempo + '</per-minute></metronome></direction-type><sound tempo="' + tempo + '"/></direction>';
          }
        }
        voices.forEach((v, vi) => {
          if (vi > 0) x += '<backup><duration>' + measureLen + '</duration></backup>';
          const staffTag = v.staff ? '<staff>' + v.staff + '</staff>' : '';
          const voiceTag = '<voice>' + v.voice + '</voice>';
          let pos = 0;
          const flush = () => { // 지금 자리까지 온 코드 기호를 적는다
            while (v.hi < v.H.length && v.H[v.hi].start <= mStart + pos) x += harmonyXml(v.H[v.hi++].symbol);
          };
          const restChunk = (len) => {
            if (pos === 0 && len === measureLen) {
              x += '<note><rest measure="yes"/><duration>' + len + '</duration>' + voiceTag + staffTag + '</note>';
              pos += len;
              return;
            }
            splitDuration(pos, len, compound, measureLen, beatType).forEach(([units, type, dots]) => {
              x += '<note><rest/><duration>' + units + '</duration>' + voiceTag + '<type>' + type + '</type>' + (dots ? '<dot/>' : '') + staffTag + '</note>';
              pos += units;
            });
          };
          const emitRest = (len) => { // 쉼표 중간에 코드가 바뀌면 거기서 쉼표를 나눈다
            while (len > 0) {
              flush();
              const next = v.hi < v.H.length ? v.H[v.hi].start - (mStart + pos) : Infinity;
              const seg = next > 0 && next < len ? next : len;
              restChunk(seg);
              len -= seg;
            }
          };
          const emitNote = (ev, len, tiedIn, tiedOut, first) => {
            const segs = splitDuration(pos, len, compound, measureLen, beatType);
            segs.forEach(([units, type, dots], si) => {
              const stop = tiedIn || si > 0 || (first && si === 0 && !!ev.tieFromPrev);
              const start = tiedOut || si < segs.length - 1 || (!tiedOut && si === segs.length - 1 && !!ev.tieToNext);
              flush();
              if (first && si === 0 && ev.chord) x += harmonyXml(ev.chord);
              ev.pitches.forEach((midi, ci) => {
                const sp = spell(midi, fifths);
                x += '<note>' + (ci ? '<chord/>' : '');
                x += '<pitch><step>' + sp.step + '</step>' + (sp.alter ? '<alter>' + sp.alter + '</alter>' : '') + '<octave>' + sp.octave + '</octave></pitch>';
                x += '<duration>' + units + '</duration>';
                if (stop) x += '<tie type="stop"/>';
                if (start) x += '<tie type="start"/>';
                x += voiceTag + '<type>' + type + '</type>' + (dots ? '<dot/>' : '') + staffTag;
                const slur = ci !== 0 ? '' : (first && si === 0 && ev.slurStart ? '<slur type="start" number="1"/>' : '') + (!tiedOut && si === segs.length - 1 && ev.slurStop ? '<slur type="stop" number="1"/>' : '');
                if (stop || start || slur) x += '<notations>' + (stop ? '<tied type="stop"/>' : '') + (start ? '<tied type="start"/>' : '') + slur + '</notations>';
                if (first && si === 0 && ci === 0 && ev.lyric) {
                  const open = /-$/.test(ev.lyric);
                  const syl = open ? (v.prevSyllableOpen ? 'middle' : 'begin') : v.prevSyllableOpen ? 'end' : 'single';
                  v.prevSyllableOpen = open;
                  x += '<lyric number="1"><syllabic>' + syl + '</syllabic><text>' + esc(ev.lyric.replace(/-$/, '')) + '</text></lyric>';
                }
                x += '</note>';
              });
              pos += units;
            });
          };

          if (v.carry) {
            const len = Math.min(v.carry.remain, measureLen);
            const more = v.carry.remain > len;
            emitNote(v.carry.ev, len, true, more, false);
            v.carry = more ? { ev: v.carry.ev, remain: v.carry.remain - len } : null;
          }
          const events = v.events;
          while (!v.carry && v.ei < events.length && events[v.ei].start < mStart + measureLen) {
            const ev = events[v.ei++];
            if (!ev.pitches || !ev.pitches.length || ev.dur <= 0) continue;
            const rel = ev.start - mStart;
            if (rel < pos) continue;
            emitRest(rel - pos);
            const len = Math.min(ev.dur, measureLen - pos);
            const more = ev.dur > len;
            emitNote(ev, len, false, more, true);
            if (more) v.carry = { ev, remain: ev.dur - len };
          }
          if (!v.carry || pos < measureLen) emitRest(measureLen - pos);
        });
        if (m === nMeasures - 1) x += '<barline location="right"><bar-style>light-heavy</bar-style></barline>';
        x += '</measure>';
      }
      x += '</part>';
    });
    return x + '</score-partwise>';
  }

  /* ---------- MIDI 읽기 ---------- */

  function parseMidi(buffer) {
    const d = new DataView(buffer);
    let p = 0;
    const str = (n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint8(p++)); return s; };
    const varlen = () => { let v = 0, b; do { b = d.getUint8(p++); v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
    if (str(4) !== 'MThd') throw new Error('err.notMidi');
    const hlen = d.getUint32(p); p += 4;
    const format = d.getUint16(p);
    const ntrks = d.getUint16(p + 2);
    let ppq = d.getUint16(p + 4);
    p += hlen;
    if (ppq & 0x8000) ppq = 480;
    const out = { ppq, format, tempo: null, beats: null, beatType: null, fifths: null, tracks: [] };
    for (let t = 0; t < ntrks && p < d.byteLength - 8; t++) {
      const id = str(4);
      const len = d.getUint32(p); p += 4;
      const end = p + len;
      if (id !== 'MTrk') { p = end; continue; }
      const track = { name: '', notes: [] };
      const open = {};
      let tick = 0, status = 0;
      while (p < end) {
        tick += varlen();
        let b = d.getUint8(p);
        if (b & 0x80) { status = b; p++; } else b = status;
        if (status === 0xff) {
          const type = d.getUint8(p++);
          const l = varlen();
          if (type === 0x03 && !track.name) track.name = new TextDecoder().decode(new Uint8Array(buffer, p, l)).trim();
          else if (type === 0x51 && out.tempo === null && l === 3) out.tempo = 60000000 / ((d.getUint8(p) << 16) | (d.getUint8(p + 1) << 8) | d.getUint8(p + 2));
          else if (type === 0x58 && out.beats === null && l >= 2) { out.beats = d.getUint8(p); out.beatType = 1 << d.getUint8(p + 1); }
          else if (type === 0x59 && out.fifths === null && l >= 1) out.fifths = d.getInt8(p);
          p += l;
        } else if (status === 0xf0 || status === 0xf7) {
          p += varlen();
        } else {
          const hi = status & 0xf0, ch = status & 0x0f;
          const a = d.getUint8(p++);
          const v = hi === 0xc0 || hi === 0xd0 ? 0 : d.getUint8(p++);
          const key = ch * 128 + a;
          if (hi === 0x90 && v > 0) {
            (open[key] = open[key] || []).push(tick);
          } else if (hi === 0x80 || (hi === 0x90 && v === 0)) {
            const st = open[key] && open[key].shift();
            if (st !== undefined) track.notes.push({ tick: st, dur: Math.max(1, tick - st), pitch: a, ch });
          }
        }
      }
      p = end;
      out.tracks.push(track);
    }
    return out;
  }

  // MIDI → model. 16분음표 격자에 맞추고 트랙(또는 채널)마다 한 파트로 만든다. 드럼 채널은 제외.
  function midiToModel(midi, title) {
    const groups = [];
    midi.tracks.forEach((tr, ti) => {
      const byCh = {};
      tr.notes.forEach((n) => { if (n.ch !== 9) (byCh[n.ch] = byCh[n.ch] || []).push(n); });
      const chans = Object.keys(byCh);
      chans.forEach((ch) => groups.push({ name: tr.name || (chans.length > 1 ? 'Channel ' + (+ch + 1) : 'Track ' + (ti + 1)), notes: byCh[ch] }));
    });
    if (!groups.length) throw new Error('err.midiEmpty');
    const fifths = midi.fifths === null ? 0 : Math.max(-7, Math.min(7, midi.fifths));
    const parts = groups.map((g) => {
      const byStart = new Map();
      g.notes.forEach((n) => {
        const start = Math.round((n.tick * 4) / midi.ppq);
        const dur = Math.max(1, Math.round((n.dur * 4) / midi.ppq));
        const e = byStart.get(start) || { start, dur: 0, pitches: [] };
        e.dur = Math.max(e.dur, dur);
        if (!e.pitches.includes(n.pitch)) e.pitches.push(n.pitch);
        byStart.set(start, e);
      });
      const events = Array.from(byStart.values()).sort((a, b) => a.start - b.start);
      events.forEach((e) => e.pitches.sort((a, b) => a - b));
      const avg = g.notes.reduce((s, n) => s + n.pitch, 0) / g.notes.length;
      return { name: g.name, clef: avg < 55 ? 'F' : 'G', events };
    });
    return { title, tempo: midi.tempo || 120, fifths, beats: midi.beats || 4, beatType: midi.beatType || 4, parts };
  }

  /* ---------- MIDI 쓰기 ---------- */
  // song = { title, tempos:[{q,bpm}], timeSigs:[{q,beats,beatType}], fifths, minor,
  //          tracks:[{ name, program, notes:[{ q, len, midi }] }] }  (q, len 단위는 4분음표)
  function writeMidi(song) {
    const PPQ = 480;
    const bytes = [];
    const u32 = (a, v) => a.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
    const vlq = (a, v) => {
      const stack = [v & 0x7f];
      while ((v >>= 7)) stack.push((v & 0x7f) | 0x80);
      for (let i = stack.length - 1; i >= 0; i--) a.push(stack[i]);
    };
    const utf8 = (s) => Array.from(new TextEncoder().encode(s));
    const trackChunk = (events) => {
      events.sort((a, b) => a.tick - b.tick || a.order - b.order);
      const body = [];
      let last = 0;
      events.forEach((e) => { vlq(body, e.tick - last); last = e.tick; body.push(...e.data); });
      body.push(0, 0xff, 0x2f, 0);
      bytes.push(0x4d, 0x54, 0x72, 0x6b);
      u32(bytes, body.length);
      for (let i = 0; i < body.length; i++) bytes.push(body[i]);
    };
    const meta = (type, data) => { const a = [0xff, type]; vlq(a, data.length); return a.concat(data); };

    bytes.push(0x4d, 0x54, 0x68, 0x64);
    u32(bytes, 6);
    bytes.push(0, 1, (song.tracks.length + 1) >> 8, (song.tracks.length + 1) & 255, PPQ >> 8, PPQ & 255);

    const conductor = [{ tick: 0, order: 0, data: meta(0x03, utf8(song.title || 'Sori Score')) }];
    song.tempos.forEach((t) => {
      const us = Math.round(60000000 / t.bpm);
      conductor.push({ tick: Math.round(t.q * PPQ), order: 1, data: meta(0x51, [(us >> 16) & 255, (us >> 8) & 255, us & 255]) });
    });
    song.timeSigs.forEach((t) => {
      conductor.push({ tick: Math.round(t.q * PPQ), order: 1, data: meta(0x58, [t.beats, Math.round(Math.log2(t.beatType)), 24, 8]) });
    });
    conductor.push({ tick: 0, order: 1, data: meta(0x59, [wrapFifths(song.fifths || 0) & 255, song.minor ? 1 : 0]) });
    trackChunk(conductor);

    song.tracks.forEach((tr, i) => {
      let ch = i % 15;
      if (ch >= 9) ch++; // 드럼 채널(10번) 건너뛰기
      if (tr.channel !== undefined) ch = tr.channel;
      const ev = [
        { tick: 0, order: 0, data: meta(0x03, utf8(tr.name || 'Part ' + (i + 1))) },
        { tick: 0, order: 1, data: [0xc0 | ch, tr.program || 0] },
      ];
      tr.notes.forEach((n) => {
        const on = Math.round(n.q * PPQ);
        const off = Math.max(on + 1, Math.round((n.q + n.len) * PPQ));
        ev.push({ tick: on, order: 3, data: [0x90 | ch, n.midi, 84] });
        ev.push({ tick: off, order: 2, data: [0x80 | ch, n.midi, 0] });
      });
      trackChunk(ev);
    });
    return new Uint8Array(bytes);
  }

  /* ---------- zip (압축 MusicXML 읽기, 내보내기 묶음 쓰기) ---------- */

  let crcTable = null;
  function crc32(u8) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = 0; i < u8.length; i++) crc = crcTable[(crc ^ u8[i]) & 255] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  // files: [{ name, data: Uint8Array }] → 압축 없는 zip
  function zipStore(files) {
    const enc = new TextEncoder();
    const chunks = [];
    const central = [];
    let offset = 0;
    files.forEach((f) => {
      const name = enc.encode(f.name);
      const crc = crc32(f.data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
      local.setUint16(8, 0, true); local.setUint32(14, crc, true);
      local.setUint32(18, f.data.length, true); local.setUint32(22, f.data.length, true); local.setUint16(26, name.length, true);
      chunks.push(new Uint8Array(local.buffer), name, f.data);
      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true);
      cd.setUint32(16, crc, true); cd.setUint32(20, f.data.length, true); cd.setUint32(24, f.data.length, true);
      cd.setUint16(28, name.length, true); cd.setUint32(42, offset, true);
      central.push(new Uint8Array(cd.buffer), name);
      offset += 30 + name.length + f.data.length;
    });
    const cdSize = central.reduce((s, c) => s + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob(chunks.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/zip' });
  }

  async function inflateRaw(u8) {
    const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function unzip(buffer) {
    const d = new DataView(buffer);
    const u8 = new Uint8Array(buffer);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
      if (d.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('err.zip');
    const count = d.getUint16(eocd + 10, true);
    let p = d.getUint32(eocd + 16, true);
    const dec = new TextDecoder();
    const files = {};
    for (let i = 0; i < count; i++) {
      const method = d.getUint16(p + 10, true);
      const csize = d.getUint32(p + 20, true);
      const nlen = d.getUint16(p + 28, true), xlen = d.getUint16(p + 30, true), clen = d.getUint16(p + 32, true);
      const lho = d.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      const dataStart = lho + 30 + d.getUint16(lho + 26, true) + d.getUint16(lho + 28, true);
      const raw = u8.subarray(dataStart, dataStart + csize);
      files[name] = { method, raw };
      p += 46 + nlen + xlen + clen;
    }
    return {
      names: Object.keys(files),
      async text(name) {
        const f = files[name];
        const data = f.method === 0 ? f.raw : await inflateRaw(f.raw);
        return new TextDecoder().decode(data);
      },
    };
  }

  // 압축 MusicXML(.mxl)에서 악보 XML을 꺼낸다.
  async function readMxl(buffer) {
    const z = await unzip(buffer);
    let path = null;
    if (z.names.includes('META-INF/container.xml')) {
      const c = new DOMParser().parseFromString(await z.text('META-INF/container.xml'), 'application/xml');
      const rf = c.querySelector('rootfile');
      if (rf) path = rf.getAttribute('full-path');
    }
    if (!path || !z.names.includes(path)) path = z.names.find((n) => !n.startsWith('META-INF') && /\.(musicxml|xml)$/i.test(n));
    if (!path) throw new Error('err.mxlEmpty');
    return z.text(path);
  }


  /* ---------- 도돌이표 ---------- */
  // 첫 파트의 마디를 훑어 실제 연주 순서(마디 번호 배열)를 만든다. 도돌이표와 1·2번 괄호를 따른다.
  // D.S., D.C., 코다는 아직 따르지 않는다.
  function playOrder(xmlText) {
    const doc = parseXml(xmlText);
    const part = doc.querySelector('part');
    if (!part) return [];
    const ms = [];
    let cur = null;
    for (let m = part.firstElementChild; m; m = m.nextElementSibling) {
      if (m.nodeName !== 'measure') continue;
      const info = { forward: false, backward: false, times: 2, endings: null, endStop: false };
      m.querySelectorAll('barline').forEach((b) => {
        const rep = child(b, 'repeat');
        if (rep) {
          if (rep.getAttribute('direction') === 'forward') info.forward = true;
          else { info.backward = true; info.times = parseInt(rep.getAttribute('times'), 10) || 2; }
        }
        const end = child(b, 'ending');
        if (end) {
          const type = end.getAttribute('type');
          if (type === 'start') cur = (end.getAttribute('number') || '1').split(/[,\s]+/).map((n) => parseInt(n, 10)).filter((n) => n > 0);
          else info.endStop = true;
        }
      });
      if (cur && cur.length) info.endings = cur;
      if (info.endStop) cur = null;
      ms.push(info);
    }
    const order = [];
    let i = 0, start = 0, pass = 1;
    while (i < ms.length && order.length < ms.length * 24) {
      const m = ms[i];
      if (m.forward && start !== i) { start = i; pass = 1; }
      if (m.endings && !m.endings.includes(pass)) { i++; continue; }
      order.push(i);
      if (m.backward && (m.endings ? true : pass < m.times) && pass < 24) {
        pass++;
        i = start;
        continue;
      }
      if (m.backward || (m.endings && m.endStop)) { pass = 1; start = i + 1; }
      i++;
    }
    return order;
  }


  /* ---------- 코드 기호, 리허설 마크 ---------- */
  const KIND_SUFFIX = {
    major: '', minor: 'm', dominant: '7', 'major-seventh': 'maj7', 'minor-seventh': 'm7', diminished: 'dim', augmented: 'aug',
    'half-diminished': 'm7♭5', 'diminished-seventh': 'dim7', 'suspended-fourth': 'sus4', 'suspended-second': 'sus2',
    'major-sixth': '6', 'minor-sixth': 'm6', 'dominant-ninth': '9', 'major-ninth': 'maj9', 'minor-ninth': 'm9', power: '5', 'major-minor': 'm(maj7)',
  };
  const KIND_TONES = {
    major: [0, 4, 7], minor: [0, 3, 7], dominant: [0, 4, 7, 10], 'major-seventh': [0, 4, 7, 11], 'minor-seventh': [0, 3, 7, 10],
    diminished: [0, 3, 6], augmented: [0, 4, 8], 'half-diminished': [0, 3, 6, 10], 'diminished-seventh': [0, 3, 6, 9],
    'suspended-fourth': [0, 5, 7], 'suspended-second': [0, 2, 7], 'major-sixth': [0, 4, 7, 9], 'minor-sixth': [0, 3, 7, 9],
    'dominant-ninth': [0, 4, 7, 10, 14], 'major-ninth': [0, 4, 7, 11, 14], 'minor-ninth': [0, 3, 7, 10, 14], power: [0, 7], 'major-minor': [0, 3, 7, 11],
  };
  const accSym = (a) => (a > 0 ? '♯'.repeat(a) : a < 0 ? '♭'.repeat(-a) : '');

  // 마디마다 코드 기호 목록을 돌려준다: [[{ off(4분음표), name }], ...]. 모든 파트에서 모은다.
  function chordsByMeasure(xmlText) {
    const doc = parseXml(xmlText);
    const out = [];
    doc.querySelectorAll('part').forEach((part) => {
      let divisions = 1, mi = 0;
      for (let m = part.firstElementChild; m; m = m.nextElementSibling) {
        if (m.nodeName !== 'measure') continue;
        const list = (out[mi] = out[mi] || []);
        let pos = 0;
        for (let el = m.firstElementChild; el; el = el.nextElementSibling) {
          const name = el.nodeName;
          if (name === 'attributes') {
            const d = textOf(el, 'divisions');
            if (d) divisions = parseFloat(d) || 1;
          } else if (name === 'note') {
            if (!child(el, 'chord') && !child(el, 'grace')) pos += parseFloat(textOf(el, 'duration') || '0') || 0;
          } else if (name === 'backup') {
            pos -= parseFloat(textOf(el, 'duration') || '0') || 0;
          } else if (name === 'forward') {
            pos += parseFloat(textOf(el, 'duration') || '0') || 0;
          } else if (name === 'harmony') {
            const root = child(el, 'root');
            const step = root && textOf(root, 'root-step');
            if (!step) continue;
            const kind = child(el, 'kind');
            const rootAlter = Math.round(parseFloat(textOf(root, 'root-alter') || '0') || 0);
            let label = step + accSym(rootAlter);
            if (kind) label += kind.hasAttribute('text') ? kind.getAttribute('text') : KIND_SUFFIX[kind.textContent.trim()] || '';
            const bass = child(el, 'bass');
            const rootPc = mod(STEP_PC[step] + rootAlter, 12);
            let bassPc = rootPc;
            if (bass && textOf(bass, 'bass-step')) {
              const bAlter = Math.round(parseFloat(textOf(bass, 'bass-alter') || '0') || 0);
              label += '/' + textOf(bass, 'bass-step') + accSym(bAlter);
              bassPc = mod(STEP_PC[textOf(bass, 'bass-step')] + bAlter, 12);
            }
            const offset = parseFloat(textOf(el, 'offset') || '0') || 0;
            list.push({ off: Math.max(0, pos + offset) / divisions, name: label, root: rootPc, bass: bassPc, tones: KIND_TONES[kind ? kind.textContent.trim() : 'major'] || KIND_TONES.major });
          }
        }
        list.sort((a, b) => a.off - b.off);
        mi++;
      }
    });
    return out;
  }

  // 악보에 적힌 리허설 마크(A, B, Verse…)를 구간 후보로 돌려준다: { total, marks:[{ m(마디 번호, 0부터), name }] }
  function rehearsalMarks(xmlText) {
    const doc = parseXml(xmlText);
    const part = doc.querySelector('part');
    const marks = [];
    let mi = 0;
    if (part) {
      for (let m = part.firstElementChild; m; m = m.nextElementSibling) {
        if (m.nodeName !== 'measure') continue;
        const r = m.querySelector('direction-type > rehearsal');
        if (r && r.textContent.trim()) marks.push({ m: mi, name: r.textContent.trim().slice(0, 24) });
        mi++;
      }
    }
    return { total: mi, marks };
  }

  /* ---------- 예시 악보 ---------- */
  function sampleModel() {
    const Q = 4, H = 8;
    const lines = [
      [[60, Q, 'Twin-', 'C'], [60, Q, 'kle'], [67, Q, 'twin-'], [67, Q, 'kle'], [69, Q, 'lit-', 'F'], [69, Q, 'tle'], [67, H, 'star,', 'C']],
      [[65, Q, 'How', 'F'], [65, Q, 'I'], [64, Q, 'won-', 'C'], [64, Q, 'der'], [62, Q, 'what', 'G7'], [62, Q, 'you'], [60, H, 'are.', 'C']],
      [[67, Q, 'Up', 'C'], [67, Q, 'a-'], [65, Q, 'bove', 'F'], [65, Q, 'the'], [64, Q, 'world', 'C'], [64, Q, 'so'], [62, H, 'high,', 'G']],
      [[67, Q, 'Like', 'C'], [67, Q, 'a'], [65, Q, 'dia-', 'F'], [65, Q, 'mond'], [64, Q, 'in', 'C'], [64, Q, 'the'], [62, H, 'sky.', 'G']],
    ];
    const order = [0, 1, 2, 3, 0, 1];
    const events = [];
    let t = 0;
    order.forEach((li) => lines[li].forEach(([pitch, dur, lyric, chord]) => {
      events.push({ start: t, dur, pitches: [pitch], lyric, chord });
      t += dur;
    }));
    return { title: 'Twinkle, Twinkle, Little Star', composer: 'Traditional', tempo: 100, fifths: 0, beats: 4, beatType: 4, parts: [{ name: 'Melody', clef: 'G', events }] };
  }

  SA.core = {
    transposeXml, getXmlInfo, keyName, wrapFifths, intervalFor, transposePitch, parseXml, serialize, recalcAccidentals, harmonyXml, spell, keyAlter, child, textOf, STEP_PC,
    modelToMusicXml, splitDuration, parseMidi, midiToModel, writeMidi,
    zipStore, unzip, readMxl, crc32, sampleModel, playOrder, chordsByMeasure, rehearsalMarks,
  };
})();
