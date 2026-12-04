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
          let lyric = '';
          try {
            const le = ve.LyricsEntries;
            const e = le && ((le.getValue && le.getValue('1')) || (typeof le.values === 'function' ? le.values()[0] : null));
            if (e && e.Text) lyric = e.Text;
          } catch (err) { /* 가사 없음 */ }
          notes.push({ midi: n.halfTone + 12, len, part: Math.max(0, part), lyric });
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

  /* ---------- 노래 목소리용: 음절 → 모음·자음 ---------- */
  // 모음별 공명 [주파수, 크기, Q] (여성·소프라노 목소리 기준의 대략값)
  const FORMANTS = {
    a: [[800, 1, 8], [1150, 0.5, 10], [2900, 0.12, 14]],
    e: [[480, 1, 8], [1900, 0.35, 12], [2600, 0.15, 14]],
    i: [[290, 1, 8], [2300, 0.25, 14], [3000, 0.15, 16]],
    o: [[450, 1, 8], [800, 0.45, 10], [2830, 0.06, 14]],
    u: [[325, 1, 8], [700, 0.25, 10], [2530, 0.05, 14]],
    uh: [[600, 1, 8], [1150, 0.4, 10], [2700, 0.08, 14]],
  };
  // 한글 중성(모음) 21개 → 가까운 모음
  const HANGUL_V = ['a', 'e', 'a', 'e', 'uh', 'e', 'uh', 'e', 'o', 'a', 'e', 'e', 'o', 'u', 'uh', 'e', 'i', 'u', 'u', 'i', 'i'];
  // 한글 초성 19개: 소리 없는 ㅇ(11)은 자음 없음. ㅅ·ㅆ·ㅈ·ㅉ·ㅊ(9,10,12,13,14)는 '쉬' 소리
  const HANGUL_C = ['k', 'k', 'n', 't', 't', 'r', 'm', 'p', 'p', 's', 's', '', 's', 's', 's', 'k', 't', 'p', 'h'];
  function lyricSound(text, last) {
    const t = (text || '').trim();
    if (!t) return { vowel: last || 'a', consonant: '' }; // 가사 없는 음(늘이는 음)은 앞 모음으로 이어 부른다
    const ch = t.codePointAt(0);
    if (ch >= 0xac00 && ch <= 0xd7a3) {
      const k = ch - 0xac00;
      return { vowel: HANGUL_V[Math.floor((k % 588) / 28)], consonant: HANGUL_C[Math.floor(k / 588)] };
    }
    const low = t.toLowerCase();
    const m = low.match(/[aeiouy]+/);
    let vowel = 'a';
    if (m) {
      const v = m[0];
      vowel = v === 'ee' || v === 'ea' || v === 'ie' || v[0] === 'i' || v[0] === 'y' ? 'i'
        : v[0] === 'e' ? 'e'
        : v === 'oo' || v === 'ou' ? 'u'
        : v[0] === 'o' ? 'o'
        : v[0] === 'u' ? 'uh' : 'a';
    }
    const c0 = low[0];
    const consonant = /[sxzcfj]/.test(c0) || /^(sh|ch|th)/.test(low) ? 's' : /[bcdgkpqt]/.test(c0) ? 'k' : '';
    return { vowel, consonant };
  }

  /* ---------- 재생 엔진 ---------- */
  let sharedCtx = null;
  // 오디오 세션은 웹뷰(WebKit)에 맡긴다: 마이크를 켜면 WebKit이 알아서 '재생+녹음'으로 바꾼다.
  // (세션 종류를 직접 바꾸면 iOS에서 AudioContext가 'interrupted' 상태로 멈추는 경우가 있었다)
  function micSession() { /* 예전 호환용 */ }
  function audioCtx() {
    if (!sharedCtx || sharedCtx.state === 'closed') {
      const AC = window.AudioContext || window.webkitAudioContext;
      sharedCtx = new AC({ latencyHint: 'interactive' });
    }
    // iOS는 'suspended' 말고 'interrupted'(전화·다른 앱·세션 변경 뒤) 상태도 있다. 둘 다 다시 깨운다.
    if (sharedCtx.state !== 'running') sharedCtx.resume().catch(() => {});
    return sharedCtx;
  }

  /* ---------- <audio> 요소로 내보내기 ----------
   * iOS(아이폰·아이패드)에서는 웹오디오(AudioContext)가 무음 스위치에 막히거나 멈춰 있는 경우가 있다.
   * 그래서 소리를 미리 만들어(OfflineAudioContext) WAV로 바꾼 뒤 <audio>로 튼다.
   * <audio>는 동영상 소리처럼 다뤄져서 무음 스위치와 상관없이 들린다. */
  const IOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  let elementMode = IOS;
  function useElement() { return elementMode; }
  function setElementMode(on) { elementMode = !!on; }
  function wavBlob(chans, sr) {
    const n = chans[0].length, nc = chans.length, bytes = 44 + n * nc * 2;
    const buf = new ArrayBuffer(bytes), v = new DataView(buf);
    const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, bytes - 8, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * nc * 2, true); v.setUint16(32, nc * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * nc * 2, true);
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) { const x = Math.max(-1, Math.min(1, chans[c][i])); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); o += 2; }
    return new Blob([buf], { type: 'audio/wav' });
  }
  function bufferToWav(ab) {
    const chans = [];
    for (let c = 0; c < ab.numberOfChannels; c++) chans.push(ab.getChannelData(c));
    return wavBlob(chans, ab.sampleRate);
  }
  let silentUrl = null;
  class ElementOut {
    constructor() {
      this.el = typeof document !== 'undefined' ? document.createElement('audio') : null;
      if (this.el) { this.el.setAttribute('playsinline', ''); this.el.preload = 'auto'; }
      this.url = null;
    }
    // 사용자가 누른 순간에 한 번 틀어 두어야 (사파리) 나중에 코드로 틀 수 있다
    prime() {
      if (!this.el || this.primed) return;
      try {
        if (!silentUrl) silentUrl = URL.createObjectURL(wavBlob([new Float32Array(800)], 8000));
        this.el.src = silentUrl;
        const p = this.el.play();
        if (p && p.catch) p.catch(() => {});
        this.primed = true;
      } catch (e) { /* 무시 */ }
    }
    async play(audioBuffer, loop) {
      const url = URL.createObjectURL(bufferToWav(audioBuffer));
      const old = this.url;
      this.url = url;
      this.el.loop = !!loop;
      this.el.src = url;
      try { await this.el.play(); } finally { if (old) URL.revokeObjectURL(old); }
    }
    pause() { if (this.el) this.el.pause(); }
    get time() { return this.el ? this.el.currentTime : 0; }
  }
  // build(ctx, dest)로 소리를 만들어 seconds 길이로 렌더링한다
  function renderSound(seconds, sr, build) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const off = new OAC(1, Math.max(1, Math.ceil(seconds * sr)), sr);
    build(off, off.destination);
    return off.startRendering();
  }
  // 짧은 소리 (음표 고를 때, 메트로놈 미리 듣기)
  const pool = [];
  function playShort(seconds, build) {
    if (!useElement()) { const ctx = audioCtx(); build(ctx, ctx.destination, ctx.currentTime); return; }
    let out = pool.find((o) => o.el.paused || o.el.ended);
    if (!out) { out = new ElementOut(); if (pool.length < 4) pool.push(out); }
    out.prime();
    renderSound(seconds, 32000, (ctx, dest) => build(ctx, dest, 0)).then((b) => out.play(b, false)).catch(() => {});
  }

  // 소리가 실제로 흐를 때까지 기다린다 (최대 1.5초)
  async function readyCtx() {
    const ctx = audioCtx();
    if (ctx.state === 'running') return ctx;
    try { await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* 무시 */ }
    return ctx;
  }
  // 첫 터치 때 소리를 깨운다 (iOS는 사용자가 손을 댄 순간에만 소리를 켜 준다).
  let unlocked = false;
  function unlock() {
    const ctx = audioCtx();
    if (!unlocked) {
      try {
        const b = ctx.createBuffer(1, 1, ctx.sampleRate), src = ctx.createBufferSource();
        src.buffer = b; src.connect(ctx.destination); src.start(0);
      } catch (e) { /* 무시 */ }
    }
    if (ctx.state === 'running') unlocked = true;
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    ['pointerdown', 'touchend', 'keydown'].forEach((ev) => window.addEventListener(ev, () => { if (!unlocked || (sharedCtx && sharedCtx.state !== 'running')) unlock(); }, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden && sharedCtx && sharedCtx.state !== 'running') sharedCtx.resume().catch(() => {}); });
  }
  // 마이크 소리를 분석할 준비: 마이크를 켜고, 그 뒤에 만든 전용 AudioContext에 연결한다.
  // (iOS에서는 마이크보다 먼저 만든 AudioContext로 마이크를 들으면 조용한 소리만 들어오는 경우가 있다)
  async function openMic(fftSize, opts) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-mic-api');
    micSession(true);
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: Object.assign({ echoCancellation: false, noiseSuppression: false, autoGainControl: false }, opts || {}) });
    } catch (e) { micSession(false); throw e; }
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC({ latencyHint: 'interactive' });
    try { await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* 무시 */ }
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = fftSize;
    const mute = ctx.createGain();
    mute.gain.value = 0; // 스피커로는 내보내지 않지만, 연결해 두어야 사파리가 계속 처리한다
    source.connect(analyser);
    analyser.connect(mute).connect(ctx.destination);
    const close = () => {
      try { source.disconnect(); analyser.disconnect(); } catch (e) { /* 무시 */ }
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
      micSession(false);
    };
    return { stream, ctx, source, analyser, close };
  }

  class Player {
    constructor() {
      this.tl = null;
      this.speed = 1;
      this._metro = false;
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
      this.sing = false;  // 멜로디를 가사로 불러 준다 (합성 목소리)
      this._visual = [];
    }
    // 믹서: 소리 크기 { melody, click, chords, bass, drums } (0~1)와 반주 켜기 { chords, bass, drums }
    setMix(mix, acc) {
      Object.assign(this.mix, mix || {});
      Object.assign(this.acc, acc || {});
      this.noteVol = this.mix.melody;
      this.clickVol = this.mix.click;
      if (this.playing && this._mode === 'el') { clearTimeout(this._remix); this._remix = setTimeout(() => { if (this.playing) this.seek(this.pos); }, 250); return; }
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
    get metronome() { return this._metro; }
    set metronome(v) {
      v = !!v;
      if (v === this._metro) return;
      this._metro = v;
      if (this.playing && this._mode === 'el') this.seek(this.pos); // 미리 만든 소리를 다시 만든다
    }
    load(tl) {
      this.pause();
      this.tl = tl;
      this.pos = 0;
      this.loop = null;
    }
    setSpeed(speed) {
      if (this.playing && this._mode === 'el') { this.speed = speed; this.seek(this.pos); return; }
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
    _makeBuses(ctx, dest) {
      this.bus = ctx.createGain();
      this.bus.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      this.bus.connect(comp).connect(dest);
      this.noteBus = ctx.createGain();
      this.noteBus.gain.value = this.noteVol;
      this.noteBus.connect(this.bus);
      this.clickBus = ctx.createGain();
      this.clickBus.gain.value = this.clickVol * 2.2;
      this.clickBus.connect(this.bus);
      const mk = (v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(this.bus); return g; };
      this.chordBus = mk(this.mix.chords);
      this.bassBus = mk(this.mix.bass * 1.2);
      this.drumBus = mk(this.mix.drums);
    }
    play() {
      if (this.playing || !this.tl || !this.tl.steps.length) return;
      if (useElement()) return this._playEl();
      this._mode = 'live';
      this.ctx = audioCtx();
      if (this.pos >= this.tl.steps.length) this.pos = 0;
      this._makeBuses(this.ctx, this.ctx.destination);
      // 웹오디오가 깨어나지 않으면(iOS 등) <audio> 방식으로 바꿔서 다시 튼다
      if (this.ctx.state !== 'running' && typeof document !== 'undefined') {
        this._spare = this._spare || new ElementOut();
        this._spare.prime();
        const ctx = this.ctx;
        clearTimeout(this._watch);
        this._watch = setTimeout(() => {
          if (this.playing && this._mode === 'live' && ctx.state !== 'running') { this.pause(); elementMode = true; this.play(); }
        }, 900);
      }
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
    // <audio> 방식: 지금 자리부터 끝(또는 반복 구간 끝)까지 소리를 미리 만들어 튼다
    _playEl() {
      const tl = this.tl;
      if (this.pos >= tl.steps.length) this.pos = 0;
      this._mode = 'el';
      this.out = this.out || this._spare || new ElementOut();
      this.out.prime();
      this.playing = true;
      this._token = (this._token || 0) + 1;
      const token = this._token;
      if (this.onState) this.onState(true);
      const lp = this.loop;
      const endStep = lp ? Math.min(lp.end, tl.steps.length) : tl.steps.length;
      const t1 = endStep < tl.steps.length ? tl.steps[endStep].t : tl.total;
      const startSeg = async (a, loop) => {
        const buf = await this._render(a, t1, loop);
        if (token !== this._token || !this.playing) return;
        this._seg = { a, loop };
        await this.out.play(buf, loop);
        if (token !== this._token) { this.out.pause(); return; }
        this.out.el.onended = () => {
          if (token !== this._token) return;
          if (lp) { startSeg(tl.steps[lp.start].t, true).catch(fail); return; }
          this.playing = false;
          cancelAnimationFrame(this._raf);
          this.pos = 0;
          if (this.onState) this.onState(false);
          if (this.onStep) this.onStep(-1);
        };
      };
      const fail = (e) => {
        console.warn('element playback failed', e);
        if (token !== this._token) return;
        this.playing = false;
        if (this.onState) this.onState(false);
        if (this.onError) this.onError(e);
      };
      startSeg(tl.steps[this.pos].t, false).catch(fail);
      let last = -1;
      const frame = () => {
        if (!this.playing || token !== this._token) return;
        const seg = this._seg;
        if (seg && !this.out.el.paused) {
          const t = seg.a + this.out.time * this.speed;
          let i = this.pos;
          if (i >= tl.steps.length || tl.steps[i].t > t + 1e-6) i = 0; // 반복해서 처음으로 돌아갔다
          while (i + 1 < endStep && tl.steps[i + 1].t <= t + 1e-6) i++;
          if (i !== last) { last = i; this.pos = i; if (this.onStep) this.onStep(i); }
        }
        this._raf = requestAnimationFrame(frame);
      };
      this._raf = requestAnimationFrame(frame);
    }
    // 악보 시간 a~b(초)를 소리로 만든다 (OfflineAudioContext)
    _render(a, b, loop) {
      const tl = this.tl, sr = 32000;
      const dur = Math.max(0.2, (b - a) / this.speed + (loop ? 0 : 0.8));
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const off = new OAC(1, Math.ceil(dur * sr), sr);
      const saved = { ctx: this.ctx, bus: this.bus, noteBus: this.noteBus, clickBus: this.clickBus, chordBus: this.chordBus, bassBus: this.bassBus, drumBus: this.drumBus, noise: this._noise, ls: this._lastSing, lv: this._lastVowel };
      this.ctx = off; this._noise = null; this._lastSing = null;
      try {
        this._makeBuses(off, off.destination);
        const at = (t) => (t - a) / this.speed;
        const eps = 1e-6;
        tl.steps.forEach((s) => {
          if (s.t < a - eps || s.t >= b - eps) return;
          let top = null;
          if (this.sing) s.notes.forEach((n) => { if (n.part === 0 && (!top || n.midi > top.midi)) top = n; });
          s.notes.forEach((n) => {
            const d = Math.min((n.len * s.spq) / this.speed, loop ? Math.max(0.06, at(b) - at(s.t)) : 1e9);
            if (n === top) this._sing(n.midi, at(s.t), d, n.lyric); else this._voice(n.midi, at(s.t), d);
          });
        });
        if (this.metronome) tl.ticks.forEach((k) => { if (k.t >= a - eps && k.t < b - eps) this._click(at(k.t), k.level); });
        tl.acc.forEach((e) => { if (e.t >= a - eps && e.t < b - eps) this._accompany(e, at(e.t)); });
      } finally {
        this.ctx = saved.ctx; this.bus = saved.bus; this.noteBus = saved.noteBus; this.clickBus = saved.clickBus;
        this.chordBus = saved.chordBus; this.bassBus = saved.bassBus; this.drumBus = saved.drumBus;
        this._noise = saved.noise; this._lastSing = saved.ls; this._lastVowel = saved.lv;
      }
      return off.startRendering();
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
          let top = null;
          if (this.sing) s.notes.forEach((n) => { if (n.part === 0 && (!top || n.midi > top.midi)) top = n; });
          s.notes.forEach((n) => {
            const dur = (n.len * s.spq) / this.speed;
            if (n === top) this._sing(n.midi, when, dur, n.lyric);
            else this._voice(n.midi, when, dur);
          });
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
    // 노래하는 목소리: 톱니파 + 비브라토 → 모음 공명(포먼트) 필터 세 개. 가사 음절에서 모음을 골라 그 소리로 부른다.
    _sing(midi, when, dur, lyric) {
      const ctx = this.ctx;
      const start = Math.max(when, ctx.currentTime);
      const end = start + Math.max(0.08, dur);
      const syl = lyricSound(lyric, this._lastVowel);
      this._lastVowel = syl.vowel;
      const F = FORMANTS[syl.vowel] || FORMANTS.a;
      const f0 = 440 * Math.pow(2, (midi - 69) / 12);
      const shift = f0 > 500 ? 1.12 : 1; // 높은 음에서는 공명을 조금 올린다
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f0;
      // 앞 음에서 미끄러지듯 이어 부르기 (레가토)
      if (this._lastSing && Math.abs(this._lastSing.end - start) < 0.06 && !syl.consonant) {
        o.frequency.setValueAtTime(this._lastSing.f, start);
        o.frequency.exponentialRampToValueAtTime(f0, start + 0.07);
      }
      const vib = ctx.createOscillator(), vibAmt = ctx.createGain();
      vib.frequency.value = 5.4;
      vibAmt.gain.setValueAtTime(0, start);
      if (dur > 0.35) vibAmt.gain.linearRampToValueAtTime(f0 * 0.012, Math.min(end, start + 0.45));
      vib.connect(vibAmt).connect(o.frequency);
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, start);
      out.gain.linearRampToValueAtTime(1, start + (syl.consonant ? 0.035 : 0.06));
      out.gain.setTargetAtTime(0.0001, Math.max(start + 0.05, end - 0.05), 0.05);
      F.forEach(([freq, gain, q]) => {
        const bp = ctx.createBiquadFilter(), g = ctx.createGain();
        bp.type = 'bandpass';
        bp.frequency.value = freq * shift;
        bp.Q.value = q;
        g.gain.value = gain * 0.9;
        o.connect(bp).connect(g).connect(out);
      });
      out.connect(this.noteBus);
      o.start(start); vib.start(start);
      o.stop(end + 0.3); vib.stop(end + 0.3);
      // 자음: 짧은 숨소리(잡음)
      if (syl.consonant) {
        if (!this._noise || this._noise.sampleRate !== ctx.sampleRate) {
          this._noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
          const d = this._noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
        src.buffer = this._noise;
        hp.type = 'bandpass'; hp.frequency.value = syl.consonant === 's' ? 6000 : 2500; hp.Q.value = 0.8;
        const len = syl.consonant === 's' ? 0.09 : 0.04;
        g.gain.setValueAtTime(syl.consonant === 's' ? 0.18 : 0.1, start);
        g.gain.exponentialRampToValueAtTime(0.0001, start + len);
        src.connect(hp).connect(g).connect(this.noteBus);
        src.start(start); src.stop(start + len + 0.02);
      }
      this._lastSing = { end, f: f0 };
    }
    _click(when, level) {
      playClick(this.ctx, this.clickBus, when, level, this.clickSound, 0.8);
    }
    pause() {
      if (!this.playing) return;
      this.playing = false;
      clearInterval(this._timer);
      cancelAnimationFrame(this._raf);
      if (this._mode === 'el') {
        this._token++;
        if (this.out) this.out.pause();
        if (this.onState) this.onState(false);
        return;
      }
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
    playShort(0.45, (ctx, dest, t0) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.2 * (vol === undefined ? 1 : vol), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
      o.connect(g).connect(dest);
      o.start(t0); o.stop(t0 + 0.4);
    });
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
  function detectPitch(buf, sampleRate, gate) {
    const n = buf.length;
    let rms = 0;
    for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / n);
    if (rms < (gate || 0.008)) return null;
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
      this.mic = await openMic(4096);
      this.ctx = this.mic.ctx;
      this.analyser = this.mic.analyser;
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
      const hit = detectPitch(this.buf, this.ctx.sampleRate, 0.003);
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
      this.mic.close();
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
      this.mic = await openMic(2048);
      this.ctx = this.mic.ctx;
      this.analyser = this.mic.analyser;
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
      this.mic.close();
    }
  }

  // 기준음 재생 (마이크 없이도 동작)
  class RefTone {
    constructor() { this.node = null; this.midi = null; }
    toggle(midi, a4) {
      const same = this.midi === midi;
      this.stop();
      if (same) return false;
      if (useElement()) {
        // 2초짜리 음을 만들어 되풀이한다 (2초는 정수 주기에 가깝게 맞춘다)
        const f = midiToFreq(midi, a4), secs = Math.round(f * 2) / f;
        const out = this.out || (this.out = new ElementOut());
        out.prime();
        this.midi = midi;
        this.node = { el: true };
        renderSound(secs, 32000, (ctx, dest) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle'; o.frequency.value = f; g.gain.value = 0.22;
          o.connect(g).connect(dest); o.start(0);
        }).then((b) => { if (this.midi === midi) return out.play(b, true); }).catch(() => {});
        return true;
      }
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
      if (this.node.el) { this.out.pause(); this.node = null; this.midi = null; return; }
      const { o, g, ctx } = this.node;
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
      o.stop(ctx.currentTime + 0.25);
      this.node = null;
      this.midi = null;
    }
  }

  // 안내음 (녹음 전에 앞 마디·으뜸음을 들려줄 때): 부드러운 피아노 비슷한 소리
  function cueTone(ctx, dest, midi, when, dur, vol) {
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const g = ctx.createGain(), o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o1.type = 'triangle'; o1.frequency.value = f;
    o2.type = 'sine'; o2.frequency.value = f * 2;
    g2.gain.value = 0.22;
    const peak = (vol || 0.3) * Math.min(1.4, Math.max(0.55, 330 / f + 0.4));
    const start = Math.max(when, ctx.currentTime || 0), end = start + Math.max(0.08, dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.01);
    g.gain.exponentialRampToValueAtTime(peak * 0.45, Math.max(start + 0.03, Math.min(end, start + 0.5)));
    g.gain.setTargetAtTime(0.0001, end, 0.05);
    o1.connect(g); o2.connect(g2).connect(g); g.connect(dest);
    o1.start(start); o2.start(start); o1.stop(end + 0.4); o2.stop(end + 0.4);
  }

  SA.audio = { cueTone, audioCtx, readyCtx, openMic, micSession, useElement, setElementMode, ElementOut, renderSound, playShort, bufferToWav, wavBlob, IOS, blip, Follower, playClick, CLICK_SOUNDS, buildTimeline, buildAccompaniment, timelineToSong, Player, Tuner, RefTone, detectPitch, freqToNote, midiToFreq, NOTE_NAMES };
})();
