/* Musicmory audio: 재생 시간표 만들기, 재생 엔진(Web Audio), 튜너(음정 검출) */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});

  /* ---------- 악보 → 재생 시간표 ---------- */
  // 렌더링된 악보를 커서로 한 번 훑어서 박자 위치마다 울릴 음과 화면 좌표를 모은다.
  // 반환: { steps:[{ q, t, x, y, w, h, notes:[{ midi, len, part }] }], measures:[{ q, t, dur, beat, bpm, beats, beatType }],
  //         ticks:[{ t, accent }], total, baseBpm, parts:[{ name, program }] }   (q: 4분음표 단위, t: 원래 템포 기준 초)
  // playParts: 소리 낼 파트 수. 화면용으로 덧붙인 줄(피아노 반주 악보, TAB)은 그보다 뒤에 있어 소리 내지 않는다.
  function buildTimeline(osmd, sheetEl, xmlText, playParts) {
    const sheet = osmd.Sheet;
    const cursor = osmd.cursor;
    const instruments = sheet.Instruments || [];
    const parts = instruments.map((ins) => ({ name: ins.Name || '', program: Math.max(0, (ins.MidiInstrumentId | 0)) }));
    cursor.show();
    cursor.reset();
    const it = cursor.iterator || cursor.Iterator;
    const origin = sheetEl.getBoundingClientRect();
    const steps = [];
    const measures = [];
    const defaultBpm = sheet.DefaultStartTempoInBpm > 0 ? sheet.DefaultStartTempoInBpm : 100;
    let prevMi = -1, prevSrc = -1, lastBpm = defaultBpm, guard = 0;

    while (!it.EndReached && guard++ < 50000) {
      const m = it.CurrentMeasure;
      const mi = it.CurrentMeasureIndex;
      const src = it.currentTimeStamp.RealValue * 4;
      const enrolledTs = it.CurrentEnrolledTimestamp;
      const q = (enrolledTs ? enrolledTs.RealValue : it.currentTimeStamp.RealValue) * 4;
      if (m && (mi !== prevMi || src < prevSrc)) {
        const ts = m.ActiveTimeSignature;
        const beats = ts ? ts.Numerator : 4;
        const beatType = ts ? ts.Denominator : 4;
        const compound = beatType === 8 && beats % 3 === 0 && beats > 3;
        if (m.TempoInBPM > 0) lastBpm = m.TempoInBPM;
        measures.push({
          q: q - (src - m.AbsoluteTimestamp.RealValue * 4),
          dur: m.Duration.RealValue * 4,
          beat: compound ? 1.5 : 4 / beatType,
          bpm: lastBpm, beats, beatType, n: mi,
        });
      }
      prevMi = mi; prevSrc = src;

      const notes = [];
      (it.CurrentVoiceEntries || []).forEach((ve) => {
        if (ve.IsGrace) return;
        const part = instruments.indexOf(ve.ParentVoice && ve.ParentVoice.Parent);
        if (playParts && part >= playParts) return;
        ve.Notes.forEach((n) => {
          if (n.isRest() || !n.Pitch) return;
          let len = n.Length.RealValue * 4;
          const tie = n.NoteTie;
          if (tie) {
            if (tie.StartNote !== n) return;
            len = tie.Duration.RealValue * 4;
          }
          notes.push({ midi: n.halfTone + 12, len, part: Math.max(0, part) });
        });
      });
      const r = cursor.cursorElement.getBoundingClientRect();
      steps.push({ q, mIdx: measures.length - 1, x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height, notes });
      cursor.next();
    }
    cursor.hide();

    // 도돌이표 펼치기: 커서는 악보를 한 번만 훑으므로 실제 연주 순서대로 마디를 다시 늘어놓는다.
    const scoreMeasures = measures.length;
    let order = null;
    try { order = xmlText ? SA.core.playOrder(xmlText) : null; } catch (e) { order = null; }
    if (order && order.length > measures.length && Math.max.apply(null, order) < measures.length) {
      const byMeasure = measures.map(() => []);
      steps.forEach((s) => byMeasure[s.mIdx].push(s));
      const linear = measures.slice();
      measures.length = 0;
      steps.length = 0;
      let q = 0;
      order.forEach((idx) => {
        const m = linear[idx];
        measures.push(Object.assign({}, m, { q }));
        byMeasure[idx].forEach((s) => steps.push(Object.assign({}, s, { q: q + (s.q - m.q), mIdx: measures.length - 1 })));
        q += m.dur;
      });
    }

    let t = 0;
    measures.forEach((m, i) => {
      if (i > 0) {
        const p = measures[i - 1];
        t = p.t + ((m.q - p.q) * 60) / p.bpm;
      }
      m.t = t;
    });
    steps.forEach((s) => {
      const m = measures[s.mIdx];
      s.t = m.t + ((s.q - m.q) * 60) / m.bpm;
      s.spq = 60 / m.bpm;
    });
    const ticks = [];
    measures.forEach((m) => {
      // 6/8·9/8·12/8은 8분음표마다 (6/8이면 한 마디에 6번), 첫 박은 세게, 셋째 8분음표마다 중간 세기
      const unit = m.beat === 1.5 ? 0.5 : m.beat;
      for (let k = 0; k * unit < m.dur - 1e-6; k++) ticks.push({ t: m.t + (k * unit * 60) / m.bpm, level: k === 0 ? 2 : unit === 0.5 && k % 3 === 0 ? 1 : 0 });
    });
    const lastM = measures[measures.length - 1];
    const total = lastM ? lastM.t + (lastM.dur * 60) / lastM.bpm : 0;
    const chords = [];
    try {
      const byMeasure = xmlText ? SA.core.chordsByMeasure(xmlText) : [];
      measures.forEach((m) => (byMeasure[m.n] || []).forEach((c) => chords.push({ q: m.q + c.off, name: c.name, root: c.root, bass: c.bass, tones: c.tones })));
    } catch (e) { /* 코드 기호 없이 진행 */ }
    const acc = buildAccompaniment(measures, chords);
    return { steps, measures, ticks, chords, acc, total, scoreMeasures, baseBpm: measures.length ? measures[0].bpm : defaultBpm, parts };
  }

  // 코드 기호에서 반주를 만든다: 코드(화음), 베이스(근음), 드럼(기본 리듬).
  // 반환: [{ t, q, kind:'chord'|'bass'|'kick'|'snare'|'hat', notes, dur(초), len(4분음표) }] 시간순
  function buildAccompaniment(measures, chords) {
    const acc = [];
    let ci = 0;
    const chordAt = (q) => {
      while (ci + 1 < chords.length && chords[ci + 1].q <= q + 1e-6) ci++;
      return chords.length && chords[ci].q <= q + 1e-6 ? chords[ci] : null;
    };
    measures.forEach((m) => {
      const spq = 60 / m.bpm, end = m.q + m.dur;
      const nBeats = Math.max(1, Math.round(m.dur / m.beat));
      const tOf = (q) => m.t + (q - m.q) * spq;
      // 드럼
      const sub = m.beat === 1.5 ? 3 : 2;
      for (let k = 0; k * m.beat < m.dur - 1e-6; k++) {
        const q = m.q + k * m.beat;
        const kick = nBeats % 2 === 0 ? k % 2 === 0 : k === 0;
        acc.push({ t: tOf(q), q, kind: kick ? 'kick' : nBeats % 2 === 0 ? 'snare' : 'hat', len: 0.25 });
        for (let h = 0; h < sub; h++) {
          const hq = q + (h * m.beat) / sub;
          if (hq < end - 1e-6) acc.push({ t: tOf(hq), q: hq, kind: 'hat', len: 0.25 });
        }
      }
      if (!chords.length) return;
      // 코드: 마디 첫 박과 코드가 바뀌는 자리에서 친다. 베이스: 거기에 더해 4박 이상이면 가운데 박에서도.
      const padQ = [m.q];
      chords.forEach((c) => { if (c.q > m.q + 1e-6 && c.q < end - 1e-6) padQ.push(c.q); });
      padQ.sort((x, y) => x - y);
      const bassQ = padQ.slice();
      const mid = m.q + Math.floor(nBeats / 2) * m.beat;
      if (nBeats >= 4 && !bassQ.some((q) => Math.abs(q - mid) < 1e-6)) bassQ.push(mid);
      bassQ.sort((x, y) => x - y);
      const emit = (list, kind) => list.forEach((q, i) => {
        const c = chordAt(q);
        if (!c) return;
        const len = (i + 1 < list.length ? list[i + 1] : end) - q;
        let notes;
        if (kind === 'chord') {
          let base = 60 + c.root;
          if (base > 66) base -= 12;
          notes = c.tones.map((x) => base + x);
        } else {
          let b = 48 + (q === c.q ? c.bass : c.root); // 폰·노트북 스피커에서도 들리는 음역 (G♯2~G3)
          if (b > 55) b -= 12;
          notes = [b];
        }
        acc.push({ t: tOf(q), q, kind, notes, len, dur: len * spq });
      });
      ci = Math.max(0, ci - 8);
      emit(padQ, 'chord');
      ci = Math.max(0, ci - 8);
      emit(bassQ, 'bass');
    });
    acc.sort((x, y) => x.t - y.t);
    return acc;
  }

  // 시간표 → MIDI 파일용 데이터
  function timelineToSong(tl, opts) {
    const speed = opts.speed || 1;
    const tempos = [], timeSigs = [];
    tl.measures.forEach((m, i) => {
      const p = tl.measures[i - 1];
      if (!p || p.bpm !== m.bpm) tempos.push({ q: m.q, bpm: m.bpm * speed });
      if (!p || p.beats !== m.beats || p.beatType !== m.beatType) timeSigs.push({ q: m.q, beats: m.beats, beatType: m.beatType });
    });
    const tracks = tl.parts.map((p) => ({ name: p.name, program: p.program, notes: [] }));
    if (!tracks.length) tracks.push({ name: '', program: 0, notes: [] });
    tl.steps.forEach((s) => s.notes.forEach((n) => (tracks[n.part] || tracks[0]).notes.push({ q: s.q, len: n.len, midi: n.midi })));
    // 켜 둔 반주도 따로 트랙으로 넣는다
    const on = opts.acc || {};
    const DRUM = { kick: 36, snare: 38, hat: 42 };
    const chordTrack = { name: 'Chords', program: 4, notes: [] }, bassTrack = { name: 'Bass', program: 33, notes: [] }, drumTrack = { name: 'Drums', program: 0, channel: 9, notes: [] };
    (tl.acc || []).forEach((e) => {
      if (e.kind === 'chord') { if (on.chords) e.notes.forEach((midi) => chordTrack.notes.push({ q: e.q, len: e.len, midi })); }
      else if (e.kind === 'bass') { if (on.bass) bassTrack.notes.push({ q: e.q, len: e.len * 0.95, midi: e.notes[0] }); }
      else if (on.drums) drumTrack.notes.push({ q: e.q, len: 0.2, midi: DRUM[e.kind] });
    });
    tracks.push(chordTrack, bassTrack, drumTrack);
    return { title: opts.title, fifths: opts.fifths, minor: opts.minor, tempos, timeSigs, tracks: tracks.filter((t) => t.notes.length) };
  }

  /* ---------- 재생 엔진 ---------- */
  let sharedCtx = null;
  function audioCtx() {
    if (!sharedCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      sharedCtx = new AC({ latencyHint: 'interactive' });
    }
    if (sharedCtx.state === 'suspended') sharedCtx.resume();
    return sharedCtx;
  }

  class Player {
    constructor() {
      this.tl = null;
      this.speed = 1;
      this.metronome = false;
      this.playing = false;
      this.pos = 0;      // 다음에 울릴 step 번호
      this.onStep = null; // (index) => void
      this.onState = null; // (playing) => void
      this.onLoopCleared = null;
      this.clickSound = 'click'; // 메트로놈 소리
      this.noteVol = 0.9;  // 악보 소리 0~1
      this.clickVol = 0.7; // 메트로놈 소리 0~1
      this.loop = null;    // { start, end } step 번호 (end는 포함하지 않음)
      this.mix = { melody: 0.9, click: 0.7, chords: 0.6, bass: 0.7, drums: 0.5 };
      this.acc = { chords: false, bass: false, drums: false };
      this._visual = [];
    }
    // 믹서: 소리 크기 { melody, click, chords, bass, drums } (0~1)와 반주 켜기 { chords, bass, drums }
    setMix(mix, acc) {
      Object.assign(this.mix, mix || {});
      Object.assign(this.acc, acc || {});
      this.noteVol = this.mix.melody;
      this.clickVol = this.mix.click;
      if (this.playing) {
        const now = this.ctx.currentTime;
        this.noteBus.gain.setTargetAtTime(this.mix.melody, now, 0.02);
        this.clickBus.gain.setTargetAtTime(this.mix.click * 2.2, now, 0.02);
        this.chordBus.gain.setTargetAtTime(this.mix.chords, now, 0.02);
        this.bassBus.gain.setTargetAtTime(this.mix.bass * 1.2, now, 0.02);
        this.drumBus.gain.setTargetAtTime(this.mix.drums, now, 0.02);
      }
    }
    // 반복 구간을 정한다. 재생 위치가 구간 밖이면 구간 처음으로 옮긴다.
    setLoop(loop) {
      this.loop = loop && loop.end > loop.start ? loop : null;
      if (this.loop && (this.pos < this.loop.start || this.pos >= this.loop.end)) this.seek(this.loop.start);
      else if (this.playing) this.seek(this.pos);
    }
    load(tl) {
      this.pause();
      this.tl = tl;
      this.pos = 0;
      this.loop = null;
    }
    setSpeed(speed) {
      if (this.playing) this._reanchor();
      this.speed = speed;
    }
    _scoreNow() {
      return this._anchorScore + (this.ctx.currentTime - this._anchorAudio) * this.speed;
    }
    _reanchor() {
      const now = this.ctx.currentTime;
      this._anchorScore = this._scoreNow();
      this._anchorAudio = now;
    }
    play() {
      if (this.playing || !this.tl || !this.tl.steps.length) return;
      this.ctx = audioCtx();
      if (this.pos >= this.tl.steps.length) this.pos = 0;
      this.bus = this.ctx.createGain();
      this.bus.gain.value = 0.9;
      const comp = this.ctx.createDynamicsCompressor();
      this.bus.connect(comp).connect(this.ctx.destination);
      this.noteBus = this.ctx.createGain();
      this.noteBus.gain.value = this.noteVol;
      this.noteBus.connect(this.bus);
      this.clickBus = this.ctx.createGain();
      this.clickBus.gain.value = this.clickVol * 2.2;
      this.clickBus.connect(this.bus);
      const mk = (v) => { const g = this.ctx.createGain(); g.gain.value = v; g.connect(this.bus); return g; };
      this.chordBus = mk(this.mix.chords);
      this.bassBus = mk(this.mix.bass * 1.2);
      this.drumBus = mk(this.mix.drums);
      this._anchorScore = this.tl.steps[this.pos].t;
      this._anchorAudio = this.ctx.currentTime + 0.1;
      this._next = this.pos;
      this._nextTick = this.tl.ticks.findIndex((k) => k.t >= this._anchorScore - 1e-6);
      if (this._nextTick < 0) this._nextTick = this.tl.ticks.length;
      this._nextAcc = this._accIndex(this._anchorScore);
      this._visual = [];
      this.playing = true;
      this._timer = setInterval(() => this._schedule(), 25);
      this._schedule();
      const frame = () => {
        if (!this.playing) return;
        const now = this.ctx.currentTime;
        while (this._visual.length && this._visual[0].at <= now) {
          const v = this._visual.shift();
          this.pos = v.i;
          if (this.onStep) this.onStep(v.i);
        }
        this._raf = requestAnimationFrame(frame);
      };
      this._raf = requestAnimationFrame(frame);
      if (this.onState) this.onState(true);
    }
    _schedule() {
      const tl = this.tl;
      for (let guard = 0; guard < 4; guard++) {
        const horizon = this._scoreNow() + 0.25 * this.speed;
        const at = (t) => this._anchorAudio + (t - this._anchorScore) / this.speed;
        const lp = this.loop;
        const endStep = lp ? Math.min(lp.end, tl.steps.length) : tl.steps.length;
        const endT = endStep < tl.steps.length ? tl.steps[endStep].t : tl.total;
        while (this._next < endStep && tl.steps[this._next].t < horizon) {
          const s = tl.steps[this._next];
          const when = at(s.t);
          s.notes.forEach((n) => this._voice(n.midi, when, (n.len * s.spq) / this.speed));
          this._visual.push({ i: this._next, at: when });
          this._next++;
        }
        const tickLimit = Math.min(horizon, endT - 1e-6);
        while (this._nextTick < tl.ticks.length && tl.ticks[this._nextTick].t < tickLimit) {
          const k = tl.ticks[this._nextTick++];
          if (this.metronome) this._click(at(k.t), k.level);
        }
        while (this._nextAcc < tl.acc.length && tl.acc[this._nextAcc].t < tickLimit) {
          const e = tl.acc[this._nextAcc++];
          this._accompany(e, at(e.t));
        }
        if (!lp || this._next < endStep || endT >= horizon) break;
        // 반복 구간 끝에 닿았다: 끝나는 순간에 맞춰 구간 처음으로 이어 붙인다.
        this._anchorAudio = Math.max(at(endT), this.ctx.currentTime);
        this._anchorScore = tl.steps[lp.start].t;
        this._next = lp.start;
        this._nextTick = tl.ticks.findIndex((k) => k.t >= this._anchorScore - 1e-6);
        if (this._nextTick < 0) this._nextTick = tl.ticks.length;
        this._nextAcc = this._accIndex(this._anchorScore);
      }
      if (!this.loop && this._scoreNow() >= tl.total) {
        this.pause();
        this.pos = 0;
        if (this.onStep) this.onStep(-1);
      }
    }
    _accIndex(t) {
      const i = this.tl.acc.findIndex((e) => e.t >= t - 1e-6);
      return i < 0 ? this.tl.acc.length : i;
    }
    _accompany(e, when) {
      const ctx = this.ctx, start = Math.max(when, ctx.currentTime);
      if (e.kind === 'chord') {
        if (!this.acc.chords) return;
        const end = start + Math.max(0.15, e.dur / this.speed);
        e.notes.forEach((midi) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
          g.gain.setValueAtTime(0.0001, start);
          g.gain.linearRampToValueAtTime(0.075, start + 0.02);
          g.gain.setTargetAtTime(0.045, start + 0.05, 0.4);
          g.gain.setTargetAtTime(0.0001, end - 0.03, 0.05);
          o.connect(g).connect(this.chordBus);
          o.start(start); o.stop(end + 0.3);
        });
      } else if (e.kind === 'bass') {
        if (!this.acc.bass) return;
        const end = start + Math.max(0.12, (e.dur / this.speed) * 0.9);
        const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        o.type = 'sawtooth';
        o.frequency.value = 440 * Math.pow(2, (e.notes[0] - 69) / 12);
        f.type = 'lowpass'; f.frequency.value = 1100;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.5, start + 0.012);
        g.gain.setTargetAtTime(0.3, start + 0.03, 0.25);
        g.gain.setTargetAtTime(0.0001, end, 0.04);
        o.connect(f).connect(g).connect(this.bassBus);
        o.start(start); o.stop(end + 0.3);
      } else {
        if (!this.acc.drums) return;
        if (e.kind === 'kick') {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(260, start);
          o.frequency.exponentialRampToValueAtTime(70, start + 0.1);
          g.gain.setValueAtTime(1.0, start);
          g.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
          o.connect(g).connect(this.drumBus);
          o.start(start); o.stop(start + 0.2);
          return;
        }
        if (!this._noise || this._noise.sampleRate !== ctx.sampleRate) {
          this._noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
          const d = this._noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        const src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        src.buffer = this._noise;
        f.type = 'highpass';
        f.frequency.value = e.kind === 'snare' ? 1400 : 7000;
        const len = e.kind === 'snare' ? 0.13 : 0.04;
        g.gain.setValueAtTime(e.kind === 'snare' ? 0.5 : 0.2, start);
        g.gain.exponentialRampToValueAtTime(0.0001, start + len);
        src.connect(f).connect(g).connect(this.drumBus);
        src.start(start); src.stop(start + len + 0.02);
      }
    }
    _voice(midi, when, dur) {
      const ctx = this.ctx;
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      const g = ctx.createGain();
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      o1.type = 'triangle'; o1.frequency.value = f;
      o2.type = 'sine'; o2.frequency.value = f * 2;
      g2.gain.value = 0.22;
      const peak = 0.2 * Math.min(1.4, Math.max(0.55, 330 / f + 0.4));
      const start = Math.max(when, ctx.currentTime);
      const end = start + Math.max(0.06, dur);
      const decayEnd = Math.min(end, start + 0.45);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(peak, start + 0.008);
      g.gain.exponentialRampToValueAtTime(peak * 0.4, Math.max(decayEnd, start + 0.02));
      g.gain.setTargetAtTime(0.0001, end, 0.04);
      o1.connect(g); o2.connect(g2).connect(g); g.connect(this.noteBus);
      o1.start(start); o2.start(start);
      o1.stop(end + 0.3); o2.stop(end + 0.3);
    }
    _click(when, level) {
      playClick(this.ctx, this.clickBus, when, level, this.clickSound, 0.8);
    }
    pause() {
      if (!this.playing) return;
      this.playing = false;
      clearInterval(this._timer);
      cancelAnimationFrame(this._raf);
      const bus = this.bus;
      try {
        bus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.015);
        setTimeout(() => bus.disconnect(), 200);
      } catch (e) { /* 이미 정리됨 */ }
      if (this.onState) this.onState(false);
    }
    stop() {
      this.pause();
      this.pos = 0;
      if (this.onStep) this.onStep(-1);
    }
    seek(index) {
      const was = this.playing;
      this.pause();
      this.pos = Math.max(0, Math.min(index, this.tl.steps.length - 1));
      if (this.loop && (this.pos < this.loop.start || this.pos >= this.loop.end)) {
        this.loop = null; // 구간 밖을 직접 고르면 반복을 푼다
        if (this.onLoopCleared) this.onLoopCleared();
      }
      if (this.onStep) this.onStep(this.pos);
      if (was) this.play();
    }
  }

  // 고른 음을 짧게 들려준다 (음표를 옮길 때).
  function blip(midi, vol) {
    const ctx = audioCtx();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.2 * (vol === undefined ? 1 : vol), ctx.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + 0.4);
  }

  /* ---------- 메트로놈 소리 ---------- */
  // level: 2 = 마디 첫 박, 1 = 중간 강세(6/8의 넷째 8분음표 등), 0 = 보통
  const CLICK_SOUNDS = ['click', 'wood', 'beep', 'cowbell', 'stick'];
  let noiseBuf = null;
  function noise(ctx) {
    if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  function playClick(ctx, dest, when, level, sound, vol) {
    const start = Math.max(when, ctx.currentTime);
    const amp = (level === 2 ? 1 : level === 1 ? 0.75 : 0.55) * (vol === undefined ? 1 : vol);
    const g = ctx.createGain();
    g.connect(dest);
    const tone = (type, freq, decay, peak) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      og.gain.setValueAtTime(peak, start);
      og.gain.exponentialRampToValueAtTime(0.0001, start + decay);
      o.connect(og).connect(g);
      o.start(start); o.stop(start + decay + 0.02);
    };
    g.gain.value = amp;
    if (sound === 'wood') { // 우드블록: 짧고 둥근 나무 소리
      const f = level === 2 ? 1250 : 950;
      tone('sine', f, 0.06, 0.5); tone('sine', f * 2.4, 0.03, 0.18);
    } else if (sound === 'beep') { // 부드러운 삐
      tone('sine', level === 2 ? 1046 : level === 1 ? 880 : 784, 0.09, 0.32);
    } else if (sound === 'cowbell') { // 카우벨
      const f = level === 2 ? 1.12 : 1;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 800 * f; bp.Q.value = 2;
      bp.connect(g);
      [540, 800].forEach((hz) => {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = 'square'; o.frequency.value = hz * f;
        og.gain.setValueAtTime(0.25, start);
        og.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
        o.connect(og).connect(bp);
        o.start(start); o.stop(start + 0.25);
      });
    } else if (sound === 'stick') { // 스틱(림) 소리: 짧은 잡음
      const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), og = ctx.createGain();
      src.buffer = noise(ctx);
      hp.type = 'bandpass'; hp.frequency.value = level === 2 ? 3200 : 2400; hp.Q.value = 1.4;
      og.gain.setValueAtTime(0.9, start);
      og.gain.exponentialRampToValueAtTime(0.0001, start + 0.035);
      src.connect(hp).connect(og).connect(g);
      src.start(start); src.stop(start + 0.05);
    } else { // 기본 클릭
      tone('square', level === 2 ? 1760 : level === 1 ? 1400 : 1175, 0.04, 0.2);
    }
  }

  /* ---------- 튜너 ---------- */

  // YIN 방식 음정 검출. buf: Float32Array(시간 영역), 반환 { freq, clarity } 또는 null(소리가 약하거나 불분명).
  function detectPitch(buf, sampleRate) {
    const n = buf.length;
    let rms = 0;
    for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / n);
    if (rms < 0.008) return null;
    const minLag = Math.floor(sampleRate / 2100);
    const maxLag = Math.min(Math.floor(sampleRate / 38), (n >> 1) - 1);
    const w = n - maxLag;
    const d = new Float32Array(maxLag + 1);
    for (let lag = 1; lag <= maxLag; lag++) {
      let sum = 0;
      for (let i = 0; i < w; i += 2) {
        const diff = buf[i] - buf[i + lag];
        sum += diff * diff;
      }
      d[lag] = sum;
    }
    let running = 0, best = -1;
    const cm = new Float32Array(maxLag + 1);
    cm[0] = 1;
    for (let lag = 1; lag <= maxLag; lag++) {
      running += d[lag];
      cm[lag] = running > 0 ? (d[lag] * lag) / running : 1;
    }
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (cm[lag] < 0.12) {
        while (lag + 1 <= maxLag && cm[lag + 1] < cm[lag]) lag++;
        best = lag;
        break;
      }
    }
    if (best < 0) return null;
    let lag = best;
    if (best > 1 && best < maxLag) {
      const a = cm[best - 1], b = cm[best], c = cm[best + 1];
      const denom = a - 2 * b + c;
      if (denom !== 0) lag = best + (0.5 * (a - c)) / denom;
    }
    return { freq: sampleRate / lag, clarity: 1 - cm[best] };
  }

  const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  function freqToNote(freq, a4) {
    const midiF = 69 + 12 * Math.log2(freq / a4);
    const midi = Math.round(midiF);
    return { midi, name: NOTE_NAMES[((midi % 12) + 12) % 12], octave: Math.floor(midi / 12) - 1, cents: (midiF - midi) * 100 };
  }
  function midiToFreq(midi, a4) {
    return a4 * Math.pow(2, (midi - 69) / 12);
  }

  class Tuner {
    constructor() {
      this.a4 = 440;
      this.running = false;
      this.onReading = null; // ({ freq, name, octave, cents } | null) => void
      this._recent = [];
    }
    async start() {
      if (this.running) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-mic-api');
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const ctx = audioCtx();
      this.ctx = ctx;
      this.source = ctx.createMediaStreamSource(this.stream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 4096;
      this.source.connect(this.analyser);
      this.buf = new Float32Array(this.analyser.fftSize);
      this.running = true;
      this._lastHit = 0;
      let frame = 0;
      const loop = () => {
        if (!this.running) return;
        if (frame++ % 3 === 0) this._analyse();
        this._raf = requestAnimationFrame(loop);
      };
      this._raf = requestAnimationFrame(loop);
    }
    _analyse() {
      this.analyser.getFloatTimeDomainData(this.buf);
      const hit = detectPitch(this.buf, this.ctx.sampleRate);
      const now = performance.now();
      if (hit && hit.freq > 38 && hit.freq < 2100) {
        this._recent.push(hit.freq);
        if (this._recent.length > 5) this._recent.shift();
        const sorted = this._recent.slice().sort((a, b) => a - b);
        const freq = sorted[sorted.length >> 1];
        this._lastHit = now;
        if (this.onReading) this.onReading(Object.assign({ freq }, freqToNote(freq, this.a4)));
      } else if (now - this._lastHit > 600) {
        this._recent.length = 0;
        if (this.onReading) this.onReading(null);
      }
    }
    stop() {
      if (!this.running) return;
      this.running = false;
      cancelAnimationFrame(this._raf);
      try { this.source.disconnect(); } catch (e) { /* 무시 */ }
      this.stream.getTracks().forEach((t) => t.stop());
      if (this.onReading) this.onReading(null);
    }
  }

  // 내 연주(노래·악기 한 가락)를 듣고 악보를 따라간다. 맞는 음이 들리면 다음 음표로 넘어가고,
  // 음정이 얼마나 벗어났는지와 틀린 음을 알려 준다.
  class Follower {
    constructor() {
      this.running = false;
      this.a4 = 440;
      this.onHit = null;   // (stepIndex, cents) 맞는 음을 냈다
      this.onMiss = null;  // (stepIndex) 다른 음을 길게 냈다
      this.onDone = null;  // 끝까지 갔다
    }
    async start(tl, from) {
      if (this.running) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-mic-api');
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const ctx = audioCtx();
      this.ctx = ctx;
      this.source = ctx.createMediaStreamSource(this.stream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.source.connect(this.analyser);
      this.buf = new Float32Array(this.analyser.fftSize);
      this.tl = tl;
      this.pos = this._next(from - 1);
      this.armed = true; this.stable = 0; this.wrong = 0; this.sum = 0; this.level = 0; this.lastPc = -1; this.missed = false;
      this.running = true;
      this._timer = setInterval(() => this._listen(), 30);
    }
    _next(i) {
      for (let k = i + 1; k < this.tl.steps.length; k++) if (this.tl.steps[k].notes.length) return k;
      return -1;
    }
    get expected() {
      if (this.pos < 0) return null;
      return this.tl.steps[this.pos].notes.reduce((mx, n) => Math.max(mx, n.midi), 0); // 가장 높은 음 = 멜로디
    }
    _listen() {
      if (!this.running || this.pos < 0) return;
      this.analyser.getFloatTimeDomainData(this.buf);
      let rms = 0;
      for (let i = 0; i < this.buf.length; i++) rms += this.buf[i] * this.buf[i];
      rms = Math.sqrt(rms / this.buf.length);
      if (rms > this.level * 1.7 && rms > 0.015) this.armed = true; // 소리가 새로 시작됐다 (같은 음을 다시 낼 때)
      this.level = this.level * 0.7 + rms * 0.3;
      const hit = rms > 0.008 ? detectPitch(this.buf, this.ctx.sampleRate) : null;
      if (!hit || hit.freq < 60 || hit.freq > 2100) { this.armed = true; this.stable = 0; return; }
      const midiF = 69 + 12 * Math.log2(hit.freq / this.a4);
      const near = Math.round(midiF), pc = ((near % 12) + 12) % 12;
      const want = ((this.expected % 12) + 12) % 12;
      if (pc === want) { // 옥타브가 달라도 같은 음이면 맞은 것으로 본다
        if (!this.armed) return;
        this.wrong = 0;
        this.sum += (midiF - near) * 100;
        if (++this.stable < 2) return;
        const at = this.pos, cents = this.sum / this.stable;
        this.pos = this._next(at);
        this.stable = 0; this.sum = 0; this.missed = false; this.lastPc = pc;
        this.armed = this.pos >= 0 && ((this.expected % 12) + 12) % 12 !== pc;
        if (this.onHit) this.onHit(at, cents);
        if (this.pos < 0) { this.stop(); if (this.onDone) this.onDone(); }
      } else {
        this.stable = 0; this.sum = 0;
        if (pc !== this.lastPc && ++this.wrong === 6 && !this.missed) { this.missed = true; if (this.onMiss) this.onMiss(this.pos); }
      }
    }
    stop() {
      if (!this.running) return;
      this.running = false;
      clearInterval(this._timer);
      try { this.source.disconnect(); } catch (e) { /* 무시 */ }
      this.stream.getTracks().forEach((t) => t.stop());
    }
  }

  // 기준음 재생 (마이크 없이도 동작)
  class RefTone {
    constructor() { this.node = null; this.midi = null; }
    toggle(midi, a4) {
      const same = this.midi === midi;
      this.stop();
      if (same) return false;
      const ctx = audioCtx();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = midiToFreq(midi, a4);
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 0.03);
      o.connect(g).connect(ctx.destination);
      o.start();
      this.node = { o, g, ctx };
      this.midi = midi;
      return true;
    }
    stop() {
      if (!this.node) return;
      const { o, g, ctx } = this.node;
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
      o.stop(ctx.currentTime + 0.25);
      this.node = null;
      this.midi = null;
    }
  }

  SA.audio = { audioCtx, blip, Follower, playClick, CLICK_SOUNDS, buildTimeline, buildAccompaniment, timelineToSong, Player, Tuner, RefTone, detectPitch, freqToNote, midiToFreq, NOTE_NAMES };
})();
