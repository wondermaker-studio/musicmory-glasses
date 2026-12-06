/* Musicmory listen: 노래(한 가락)를 악보로 옮긴다.
 * 마이크 녹음이나 오디오 파일 → 음높이 추적 → 음표로 자르기 → 박자 격자에 맞추기 → 조 추정 → model */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});
  const mod = (n, m) => ((n % m) + m) % m;
  const SR = 16000, HOP = 160, WIN = 640; // 10ms 간격, 40ms 창
  const MIN_LAG = Math.floor(SR / 1000), MAX_LAG = Math.ceil(SR / 65);

  function resample(pcm, sr) {
    if (sr === SR) return pcm;
    const ratio = sr / SR, n = Math.floor(pcm.length / ratio);
    const out = new Float32Array(n);
    const span = Math.max(1, Math.floor(ratio));
    for (let i = 0; i < n; i++) {
      const start = Math.floor(i * ratio);
      let sum = 0;
      for (let k = 0; k < span; k++) sum += pcm[start + k] || 0;
      out[i] = sum / span;
    }
    return out;
  }

  // 프레임마다 음높이(MIDI 번호, 소수)를 구한다. 소리가 없거나 불분명하면 NaN.
  async function trackPitch(x, onProgress) {
    const frames = Math.max(0, Math.floor((x.length - WIN - MAX_LAG) / HOP));
    const pitch = new Float32Array(frames).fill(NaN);
    const rms = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      let s = 0;
      const base = f * HOP;
      for (let i = 0; i < WIN; i++) s += x[base + i] * x[base + i];
      rms[f] = Math.sqrt(s / WIN);
    }
    const sorted = Array.from(rms).sort((a, b) => a - b);
    const gate = Math.max(0.004, 0.12 * (sorted[Math.floor(sorted.length * 0.9)] || 0));
    const d = new Float32Array(MAX_LAG + 1), cm = new Float32Array(MAX_LAG + 1);
    for (let f = 0; f < frames; f++) {
      if (f % 400 === 0) {
        if (onProgress) onProgress(f / frames);
        await new Promise((r) => setTimeout(r, 0));
      }
      if (rms[f] < gate) continue;
      const base = f * HOP;
      let running = 0;
      cm[0] = 1;
      for (let lag = 1; lag <= MAX_LAG; lag++) {
        let sum = 0;
        for (let i = 0; i < WIN; i++) {
          const diff = x[base + i] - x[base + i + lag];
          sum += diff * diff;
        }
        d[lag] = sum;
        running += sum;
        cm[lag] = running > 0 ? (sum * lag) / running : 1;
      }
      let best = -1;
      for (let lag = MIN_LAG; lag <= MAX_LAG; lag++) {
        if (cm[lag] < 0.15) {
          while (lag + 1 <= MAX_LAG && cm[lag + 1] < cm[lag]) lag++;
          best = lag;
          break;
        }
      }
      if (best < 0) continue;
      let lag = best;
      if (best > 1 && best < MAX_LAG) {
        const a = cm[best - 1], b = cm[best], c = cm[best + 1], den = a - 2 * b + c;
        if (den !== 0) lag = best + (0.5 * (a - c)) / den;
      }
      pitch[f] = 69 + 12 * Math.log2(SR / lag / 440);
    }
    return pitch;
  }

  // 음높이 곡선을 음표로 자른다: [{ t0, t1, pitch }] (초, MIDI 정수)
  function segment(pitch) {
    const n = pitch.length, sm = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const w = [];
      for (let k = -2; k <= 2; k++) { const v = pitch[i + k]; if (v === v) w.push(v); }
      sm[i] = isNaN(pitch[i]) || w.length < 3 ? NaN : w.sort((a, b) => a - b)[w.length >> 1];
    }
    const raw = [];
    let cur = null, off = 0, gap = 0;
    const close = (end) => { if (cur) { cur.end = end; raw.push(cur); cur = null; } };
    for (let i = 0; i < n; i++) {
      const v = sm[i];
      if (isNaN(v)) {
        if (cur && ++gap > 4) close(i - gap + 1);
        continue;
      }
      if (!cur) { cur = { start: i, vals: [v], ref: v }; off = 0; gap = 0; continue; }
      gap = 0;
      if (Math.abs(v - cur.ref) >= 0.75) {
        if (++off >= 3) { // 세 프레임 연속으로 벗어나면 새 음
          close(i - 2);
          cur = { start: i - 2, vals: [sm[i - 2], sm[i - 1], v].filter((y) => y === y), ref: v };
          off = 0;
        }
      } else {
        off = 0;
        cur.vals.push(v);
        if (cur.vals.length <= 12) cur.ref = cur.vals.reduce((a, b) => a + b, 0) / cur.vals.length;
      }
    }
    close(n);
    const notes = raw.filter((r) => r.end - r.start >= 7).map((r) => {
      const s = r.vals.slice().sort((a, b) => a - b);
      return { t0: (r.start * HOP) / SR, t1: (r.end * HOP) / SR, p: s[s.length >> 1] };
    });
    // 전체적으로 음이 조금 높거나 낮게 불렸으면 그만큼 보정한다
    const devs = notes.map((nt) => nt.p - Math.round(nt.p)).sort((a, b) => a - b);
    const dev = devs.length ? devs[devs.length >> 1] : 0;
    const out = [];
    notes.forEach((nt) => {
      const pitchInt = Math.round(nt.p - dev);
      const last = out[out.length - 1];
      if (last && last.pitch === pitchInt && nt.t0 - last.t1 < 0.015) last.t1 = nt.t1; // 흔들림으로 잘린 같은 음은 잇는다
      else out.push({ t0: nt.t0, t1: nt.t1, pitch: pitchInt });
    });
    return out;
  }

  // 음 시작점이 8분음표 격자에 가장 잘 맞는 템포를 찾는다.
  function estimateTempo(notes) {
    if (notes.length < 4) return 100;
    const t0 = notes[0].t0;
    let best = 100, bestErr = Infinity;
    for (let bpm = 56; bpm <= 184; bpm++) {
      const grid = 30 / bpm;
      let err = 0;
      notes.forEach((nt) => {
        const x = (nt.t0 - t0) / grid;
        err += Math.abs(x - Math.round(x));
      });
      err = err / notes.length + Math.abs(bpm - 105) * 0.0006; // 비슷하면 보통 빠르기 쪽
      if (err < bestErr) { bestErr = err; best = bpm; }
    }
    return best;
  }

  const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  function estimateKey(events) {
    const w = new Array(12).fill(0);
    events.forEach((e) => { w[mod(e.pitches[0], 12)] += e.dur; });
    const corr = (profile, tonic) => {
      let sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0;
      for (let i = 0; i < 12; i++) {
        const x = w[mod(i + tonic, 12)], y = profile[i];
        sx += x; sy += y; sxy += x * y; sxx += x * x; syy += y * y;
      }
      const den = Math.sqrt((12 * sxx - sx * sx) * (12 * syy - sy * sy));
      return den ? (12 * sxy - sx * sy) / den : 0;
    };
    let best = { score: -Infinity, tonic: 0, minor: false };
    for (let tonic = 0; tonic < 12; tonic++) {
      const a = corr(KS_MAJOR, tonic), b = corr(KS_MINOR, tonic);
      if (a > best.score) best = { score: a, tonic, minor: false };
      if (b > best.score) best = { score: b, tonic, minor: true };
    }
    const majorTonic = best.minor ? mod(best.tonic + 3, 12) : best.tonic;
    return { fifths: SA.tools.FIFTHS_OF_PC[majorTonic], minor: best.minor };
  }

  // pcm: Float32Array(모노), opts: { bpm(없으면 추정), beats, beatType, offset(초: 첫 박 위치, 없으면 첫 음), title }
  async function transcribe(pcm, sampleRate, opts, onProgress) {
    const pitch = await trackPitch(resample(pcm, sampleRate), onProgress);
    const notes = segment(pitch);
    if (!notes.length) throw new Error('err.noVoice');
    const bpm = opts.bpm || estimateTempo(notes);
    const grid = 15 / bpm; // 16분음표 길이(초)
    const origin = opts.offset !== undefined ? opts.offset : notes[0].t0;
    const events = [];
    notes.forEach((nt) => {
      if (nt.t1 <= origin) return; // 예비박 동안 낸 소리는 버린다
      const from = Math.max(nt.t0, origin); // 첫 박보다 조금 일찍 시작한 음은 첫 박에 맞춘다
      const start = Math.max(0, Math.round((from - origin) / grid));
      const dur = Math.max(1, Math.round((nt.t1 - from) / grid));
      const last = events[events.length - 1];
      if (last && start <= last.start) return; // 같은 칸에 겹친 짧은 음은 버린다
      if (last && last.start + last.dur > start) last.dur = start - last.start;
      events.push({ start, dur, pitches: [nt.pitch] });
    });
    // 숨 쉬는 짧은 틈(16분음표 하나)은 앞 음을 늘려 메운다
    for (let i = 0; i < events.length - 1; i++) {
      if (events[i + 1].start - (events[i].start + events[i].dur) === 1) events[i].dur += 1;
    }
    if (!events.length) throw new Error('err.noVoice');
    const key = estimateKey(events);
    const avg = events.reduce((s, e) => s + e.pitches[0], 0) / events.length;
    return {
      bpm, notes: events.length,
      model: {
        title: opts.title || 'My melody', tempo: bpm, fifths: key.fifths, beats: opts.beats || 4, beatType: opts.beatType || 4,
        parts: [{ name: 'Voice', clef: avg < 54 ? 'F' : 'G', events }],
      },
    };
  }

  async function decodeFile(file) {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    try {
      const buf = await ctx.decodeAudioData(await file.arrayBuffer());
      const a = buf.getChannelData(0);
      if (buf.numberOfChannels < 2) return { pcm: a, sampleRate: buf.sampleRate };
      const b = buf.getChannelData(1), mono = new Float32Array(a.length);
      for (let i = 0; i < a.length; i++) mono[i] = (a[i] + b[i]) / 2;
      return { pcm: mono, sampleRate: buf.sampleRate };
    } catch (e) {
      throw new Error('err.audioDecode');
    } finally {
      ctx.close().catch(() => {});
    }
  }

  // 마이크 녹음. start() 뒤 stop()이 녹음한 소리(Blob)를 돌려준다.
  class Recorder {
    constructor() { this.active = false; }
    // opts.music: 주변에서 트는 음악 → 소리 다듬기(에코 제거)를 끈다. 켜 두면 폰 스피커에서 나는 음악을 지워 버린다.
    async start(opts) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) throw new Error('no-mic-api');
      const music = !!(opts && opts.music);
      const A = SA.audio;
      if (A && A.micSession) A.micSession(true);
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: !music, noiseSuppression: false, autoGainControl: false } });
      } catch (e) { if (A && A.micSession) A.micSession(false); throw e; }
      // 녹음하는 동안 실시간으로 음높이를 듣는 통로 (화면에 바로 음표를 그리려고)
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.ctx.resume().catch(() => {});
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 2048;
        const mute = this.ctx.createGain();
        mute.gain.value = 0;
        this.src = this.ctx.createMediaStreamSource(this.stream);
        this.src.connect(this.analyser);
        this.analyser.connect(mute).connect(this.ctx.destination);
        this.mute = mute;
      } catch (e) { this.analyser = null; }
      this.chunks = [];
      this.rec = new MediaRecorder(this.stream);
      this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.rec.start();
      this.startedAt = performance.now(); // 녹음이 시작된 시각 (메트로놈·실시간 악보와 맞추려고)
      this.active = true;
    }
    // 마이크 소리를 그대로 받아 본다: fn(Float32Array, sampleRate). 실시간으로 여러 음을 들으려고.
    tap(fn) {
      if (!this.ctx || !this.src || !this.ctx.createScriptProcessor) return false;
      this.untap();
      const node = this.ctx.createScriptProcessor(4096, 1, 1);
      node.onaudioprocess = (e) => { if (this.active) fn(e.inputBuffer.getChannelData(0).slice(), this.ctx.sampleRate); };
      this.src.connect(node);
      node.connect(this.mute);
      this.tapNode = node;
      return true;
    }
    untap() {
      if (!this.tapNode) return;
      try { this.src.disconnect(this.tapNode); this.tapNode.disconnect(); } catch (e) { /* 이미 끊김 */ }
      this.tapNode.onaudioprocess = null;
      this.tapNode = null;
    }
    stop() {
      this.untap();
      return new Promise((resolve) => {
        if (!this.active) return resolve(null);
        this.rec.onstop = () => {
          this.stream.getTracks().forEach((t) => t.stop());
          if (this.ctx) { this.ctx.close().catch(() => {}); this.ctx = null; this.analyser = null; }
          if (SA.audio && SA.audio.micSession) SA.audio.micSession(false);
          this.active = false;
          resolve(new Blob(this.chunks, { type: this.rec.mimeType || 'audio/webm' }));
        };
        this.rec.stop();
      });
    }
  }

  /* ---------- 실시간 악보: 녹음하는 동안 들리는 음을 박자 칸(8분음표)에 바로 채운다 ---------- */
  // push(t, midi, rms): t = 첫 마디 첫 박부터 지난 시간(초), midi = 음높이(소수) 또는 null
  // events(): [{ start, dur, pitches:[midi] }] (16분음표 단위, 박자 칸에 맞춘 값)
  class Live {
    constructor(bpm, slotUnits) {
      this.slotUnits = slotUnits || 2;            // 칸 하나 = 8분음표(16분음표 2개)
      this.slotSec = (this.slotUnits / 4) * 60 / bpm;
      this.slots = [];                             // [{ n, voiced:[midi], rmsMax, rmsFirst }]
      this.level = 0;
      this.tx = 0; this.ty = 0;                    // 지금까지 부른 음이 반음 칸에서 벗어난 정도 (원형 평균)
      this.scale = null;
    }
    // 악보 조성 {tonic, minor}: 그 조성 안 음으로 넉넉히 받아준다
    setKey(key) {
      if (!key) { this.scale = null; return; }
      this.scale = new Set((key.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((d) => (((key.tonic + d) % 12) + 12) % 12));
    }
    get tuning() { return this.tx || this.ty ? Math.atan2(this.ty, this.tx) / (2 * Math.PI) : 0; }
    push(t, midi, rms) {
      if (t < -this.slotSec * 0.25) return;
      const k = Math.max(0, Math.floor((t + this.slotSec * 0.25) / this.slotSec)); // 박보다 살짝 먼저 낸 음도 그 박으로
      while (this.slots.length <= k) this.slots.push({ n: 0, voiced: [], rmsMax: 0, onset: false });
      const s = this.slots[k];
      s.n++;
      if (midi !== null && midi !== undefined && !isNaN(midi)) {
        s.voiced.push(midi);
        const r = midi - Math.round(midi);
        this.tx = this.tx * 0.995 + Math.cos(2 * Math.PI * r); this.ty = this.ty * 0.995 + Math.sin(2 * Math.PI * r);
        s.tun = this.tuning; // 그 칸을 부를 때의 기준 (나중 기준으로 다시 고르면 앞 음이 바뀐다)
      }
      // 소리가 갑자기 커지면 새 음의 시작
      if (rms > 0.02 && rms > this.level * 1.8) s.onset = true;
      this.level = this.level * 0.8 + rms * 0.2;
      s.rmsMax = Math.max(s.rmsMax, rms);
    }
    get current() { return this.slots.length - 1; }
    slotPitch(s) {
      // 칸의 ¼만 소리가 나도 그 칸의 음 (박보다 조금 늦게 들어간 음이 쉼표로 보이지 않게)
      if (!s || !s.n || s.voiced.length < Math.max(2, s.n * 0.25)) return null;
      const tun = s.tun || 0;
      const r = s.voiced.map((m) => Math.round(m - tun)).sort((a, b) => a - b);
      const mid = r[r.length >> 1];
      // 같은 높이 근처(±1.5반음)만 모아 가운데 값 (미끄러짐·옥타브 실수 빼고)
      const near = s.voiced.map((m) => m - tun).filter((g) => Math.abs(g - mid) <= 1.5).sort((a, b) => a - b);
      const g = near.length ? near[near.length >> 1] : mid;
      if (!this.scale) return Math.round(g);
      const lo = Math.floor(g), cost = (c) => (g - c) * (g - c) / 0.18 + (this.scale.has(((c % 12) + 12) % 12) ? 0 : 1.8);
      return cost(lo) <= cost(lo + 1) ? lo : lo + 1;
    }
    events(upTo) {
      const out = [];
      const last = upTo === undefined ? this.slots.length : Math.min(upTo, this.slots.length);
      let cur = null;
      for (let k = 0; k < last; k++) {
        const s = this.slots[k], p = this.slotPitch(s);
        if (p === null) { cur = null; continue; }
        if (cur && cur.pitches[0] === p && !s.onset) { cur.dur += this.slotUnits; continue; }
        cur = { start: k * this.slotUnits, dur: this.slotUnits, pitches: [p] };
        out.push(cur);
      }
      return out;
    }
  }

  // 악보(model)의 음표를 박자 칸(unit: 16분음표 단위, 2 = 8분음표)에 맞춘다. 같은 자리에 겹치면 긴 음을 남긴다.
  function quantizeModel(model, unit) {
    if (!unit || unit < 1) return model;
    model.parts.forEach((part) => {
      const byStaff = new Map();
      part.events.forEach((e) => {
        const a = Math.round(e.start / unit) * unit;
        let b = Math.round((e.start + e.dur) / unit) * unit;
        if (b <= a) b = a + unit;
        const q = Object.assign({}, e, { start: a, dur: b - a });
        const key = (e.staff || 1) + ':' + a;
        const old = byStaff.get(key);
        if (!old || q.dur > old.dur) byStaff.set(key, q);
      });
      part.events = Array.from(byStaff.values()).sort((x, y) => x.start - y.start);
    });
    return model;
  }

  /* ---------- 들은 음 다듬기: 가장 가까운 음 + 음정 변화 + 조성(음악적으로 말이 되는 음) ----------
   * notes: [{ t, d, p, a }] (AI 모델이 찾은 음), pcm/sr: 녹음 소리
   * 1) 음마다 음높이 곡선(YIN)의 중앙값으로 정확한 높이(소수)를 잰다. 옥타브를 잘못 잡았으면 고친다.
   * 2) 한 음 안에서 높이가 분명히 바뀌면(이어 부른 음정 변화) 두 음으로 나눈다.
   * 3) 노래 전체가 조금 높게/낮게 불렸으면(조율 차이) 그만큼 보정한다.
   * 4) 조성을 추정하고, 두 반음 사이 애매한 음은 조에 맞는 음·자연스러운 음정 쪽으로 고른다(비터비 탐색). */
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
  const KS_MAJOR_R = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const KS_MINOR_R = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  async function refineNotes(notes, pcm, sr, onProgress, opts) {
    if (!notes.length) return { notes, tuning: 0, key: null };
    const x = resample(pcm, sr);
    const curve = await trackPitch(x, onProgress);
    const FPS = SR / HOP; // 100
    const out = [];
    notes.forEach((n) => {
      const f0 = Math.max(0, Math.ceil((n.t + 0.03) * FPS)), f1 = Math.min(curve.length - 1, Math.floor((n.t + n.d - 0.03) * FPS));
      const frames = [];
      for (let f = f0; f <= f1; f++) if (isFinite(curve[f])) frames.push([f, curve[f]]);
      if (frames.length < 3) { out.push(Object.assign({}, n, { f: n.p, p0: n.p, sure: false })); return; }
      // 옥타브 맞추기: 모델이 잡은 음에서 ±6반음 안으로 접는다 (YIN이 옥타브를 틀리는 경우)
      frames.forEach((fr) => { fr[1] -= 12 * Math.round((fr[1] - n.p) / 12); });
      const vals = frames.map(([, v]) => v);
      // 음정 변화 찾기: 앞뒤 6칸(60ms)의 중앙값이 0.75반음 넘게 다르고 양쪽이 안정적이면 나눈다
      const cuts = [];
      const W = 6;
      const spread = (arr, m) => median(arr.map((v) => Math.abs(v - m)));
      for (let i = W; i + W <= vals.length; i++) {
        const a = vals.slice(i - W, i), b = vals.slice(i, i + W);
        const ma = median(a), mb = median(b);
        if (Math.abs(ma - mb) >= 0.75 && spread(a, ma) < 0.35 && spread(b, mb) < 0.35 && (!cuts.length || i - cuts[cuts.length - 1] >= W)) cuts.push(i);
      }
      const bounds = [0].concat(cuts, [vals.length]);
      let segs = [];
      for (let k = 0; k + 1 < bounds.length; k++) segs.push({ a: bounds[k], b: bounds[k + 1] });
      // 너무 짧은 조각, 모델 음에서 먼데 짧은 조각(잡음)은 옆 조각에 붙인다
      const medOf = (sg) => median(vals.slice(sg.a, sg.b));
      let changed = true;
      while (changed && segs.length > 1) {
        changed = false;
        for (let k = 0; k < segs.length; k++) {
          const len = segs[k].b - segs[k].a, far = Math.abs(medOf(segs[k]) - n.p) > 2.6;
          if (len < 6 || (far && len < 12)) {
            if (k > 0) segs[k - 1].b = segs[k].b; else segs[1].a = segs[0].a;
            segs.splice(k, 1);
            changed = true;
            break;
          }
        }
      }
      // 바로 옆 조각과 같은 음이면 하나로
      segs = segs.reduce((acc, sg) => { const last = acc[acc.length - 1]; if (last && Math.round(medOf(last)) === Math.round(medOf(sg))) last.b = sg.b; else acc.push(sg); return acc; }, []);
      segs.forEach((sg, k) => {
        const tA = k === 0 ? n.t : frames[sg.a][0] / FPS;
        const tB = k === segs.length - 1 ? n.t + n.d : frames[segs[k + 1].a][0] / FPS;
        if (tB - tA < 0.05) return;
        out.push(Object.assign({}, n, { t: tA, d: tB - tA, f: medOf(sg), p0: n.p, piece: segs.length > 1, sure: sg.b - sg.a >= 6 }));
      });
    });
    // AI가 놓친 음 채우기: 음높이 곡선에서 80ms 넘게 한 높이로 머문 구간인데 잡힌 음이 없으면 음으로 넣는다 (빠른 8분음표 등)
    {
      // 5칸 중앙값으로 고른 음높이 곡선에서, 높이가 0.5반음 넘게 바뀌는 곳·소리 없는 곳으로 나눈 구간들
      const sm = new Float32Array(curve.length).fill(NaN);
      for (let f = 0; f < curve.length; f++) {
        const w = [];
        for (let k = -2; k <= 2; k++) if (isFinite(curve[f + k])) w.push(curve[f + k]);
        if (isFinite(curve[f]) && w.length >= 3) sm[f] = median(w);
      }
      const runs = [];
      let st = -1, vals = [];
      const flush = (end) => { if (st >= 0 && end - st >= 5) runs.push({ a: st, b: end, m: median(vals) }); st = -1; vals = []; };
      for (let f = 0; f < sm.length; f++) {
        const v = sm[f];
        if (!isFinite(v)) { flush(f); continue; }
        if (st >= 0 && Math.abs(v - median(vals.slice(-6))) > 0.5) flush(f);
        if (st < 0) st = f;
        vals.push(v);
      }
      flush(sm.length);
      runs.forEach((r) => {
        const t0 = r.a / FPS, t1 = r.b / FPS;
        let covered = 0;
        out.forEach((n) => { covered += Math.max(0, Math.min(t1, n.t + n.d) - Math.max(t0, n.t)); });
        if (covered / (t1 - t0) > 0.3) return;
        // 옥타브: 옆 음에 가까운 쪽으로
        const near = out.reduce((best, n) => (!best || Math.abs(n.t - t0) < Math.abs(best.t - t0) ? n : best), null);
        let m = r.m;
        if (near && Math.abs(m - near.p) > 9) m -= 12 * Math.round((m - near.p) / 12);
        if (m < 36 || m > 88) return;
        out.push({ t: t0, d: t1 - t0, p: Math.round(m), p0: null, added: true, f: m, a: 0.5, sure: r.b - r.a >= 10 });
      });
      out.sort((a, b) => a.t - b.t);
    }
    // 조율·조성 함께 찾기: 보통 사람은 기준음에서 조금 벗어나 부르고, 부르는 동안 점점 낮아지거나 높아진다.
    // "처음 기준(T) + 시간에 따라 바뀌는 양(D)"과 조성을 함께 바꿔 가며, 모든 음이 조성 안 음에 가장 잘 맞는 조합을 고른다.
    const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
    const sureN = out.filter((n) => n.sure);
    const fitN = sureN.length >= 4 ? sureN : out;
    const tA = Math.min(...out.map((n) => n.t)), tB = Math.max(...out.map((n) => n.t + n.d)), span = Math.max(1, tB - tA), tMid = (tA + tB) / 2;
    const keys = [];
    if (opts && opts.key) keys.push({ tonic: mod(opts.key.tonic, 12), minor: !!opts.key.minor, given: true });
    else for (let tonic = 0; tonic < 12; tonic++) { keys.push({ tonic, minor: false }); keys.push({ tonic, minor: true }); }
    keys.forEach((k) => { k.set = new Array(12).fill(false); (k.minor ? SCALES.minor : SCALES.major).forEach((d) => { k.set[mod(k.tonic + d, 12)] = true; }); });
    const fitCost = (k, T, D) => {
      let c = 0;
      fitN.forEach((n) => {
        const g = n.f - T - (D * (n.t + n.d / 2 - tMid)) / span, lo = Math.floor(g);
        let best = Infinity;
        for (const cc of [lo, lo + 1]) best = Math.min(best, (g - cc) * (g - cc) / (2 * 0.09) + (k.set[mod(cc, 12)] ? 0 : 1.6));
        c += Math.min(4, best) * Math.min(1.5, Math.max(0.15, n.d));
      });
      // (악보에 넣을 때는 예비박에 기준음을 들었으니 기준에서 크게 벗어나지 않았다고 본다)
      return c + 0.5 * (T / (k.given ? 0.2 : 0.35)) ** 2 + 0.5 * (D / 0.7) ** 2 + (k.minor ? 0.3 : 0);
    };
    let fit = { c: Infinity };
    keys.forEach((k) => {
      for (let T = -0.5; T < 0.5; T += 0.025) for (let D = -1.2; D <= 1.2001; D += 0.1) {
        const c = fitCost(k, T, D);
        if (c < fit.c) fit = { c, k, T, D };
      }
    });
    out.forEach((n) => { n.tun = fit.T + (fit.D * (n.t + n.d / 2 - tMid)) / span; n.g = n.f - n.tun; });
    const tuning = fit.T;
    const key = { tonic: fit.k.tonic, minor: fit.k.minor, given: !!fit.k.given };
    const scale = new Set((key.minor ? SCALES.minor : SCALES.major).map((d) => mod(key.tonic + d, 12)));
    // 조성 밖 음은 정확히(약 ±30센트 안) 불렀을 때만 그 음으로 쓴다. 조성 안 음은 그만큼 넉넉히 받아준다.
    const outPenalty = key.given ? 2.4 : 1.8;
    const lead = mod(key.tonic + (key.minor ? 11 : 8), 12); // (장조면 나란한조 단조의 이끎음)
    // 비터비: 음마다 두 이웃 반음 중 하나를 고른다
    const viterbi = () => {
      const cands = out.map((n) => { const lo = Math.floor(n.g); return [lo, lo + 1]; });
      const cost = (n, c) => {
        const sigma = n.sure ? 0.3 : 0.4;
        // 단조의 이끎음(으뜸음 반음 아래)은 자주 쓰니 덜 막는다
        return ((n.g - c) * (n.g - c)) / (2 * sigma * sigma) + (scale.has(mod(c, 12)) ? 0 : mod(c, 12) === lead ? outPenalty * 0.5 : outPenalty);
      };
      const jump = (a, b) => { const iv = Math.abs(b - a); return iv === 6 ? 0.6 : iv > 12 ? 0.8 : iv > 7 ? 0.25 : 0; };
      let prev = cands[0].map((c) => ({ c: cost(out[0], c), from: -1 }));
      const back = [prev];
      for (let i = 1; i < out.length; i++) {
        const cur = cands[i].map((c) => {
          let best = { c: Infinity, from: 0 };
          cands[i - 1].forEach((pc, j) => { const v = prev[j].c + jump(pc, c); if (v < best.c) best = { c: v, from: j }; });
          return { c: best.c + cost(out[i], c), from: best.from };
        });
        back.push(cur);
        prev = cur;
      }
      let j = prev[0].c <= prev[1].c ? 0 : 1;
      for (let i = out.length - 1; i >= 0; i--) { out[i].p = cands[i][j]; j = back[i][j].from; }
    };
    viterbi();
    // 음 시작 다듬기: AI가 잡은 시작점 근처(-0.12 ~ +0.15초)에서 음높이가 그 음에 처음 자리 잡은 때로 맞춘다
    out.forEach((n, i) => {
      const target = n.p + n.tun, prevEnd = i > 0 ? out[i - 1].t + out[i - 1].d - 0.02 : 0;
      const a = Math.max(0, Math.round((Math.max(prevEnd, n.t - 0.12)) * FPS)), b = Math.min(curve.length - 3, Math.round((n.t + 0.15) * FPS));
      for (let f = a; f <= b; f++) {
        if ([0, 1, 2].every((k) => isFinite(curve[f + k]) && Math.abs(curve[f + k] - 12 * Math.round((curve[f + k] - target) / 12) - target) < 0.5)) {
          const nt = f / FPS;
          if (Math.abs(nt - n.t) > 0.02) { n.d = Math.max(0.05, n.t + n.d - nt); n.t = nt; }
          break;
        }
      }
    });
    // 같은 높이로 이어지는 두 음: 사이에 소리가 실제로 줄었다가 다시 커지지 않았으면(다시 부른 게 아니면) 한 음이다.
    // (비브라토·숨소리 때문에 AI가 한 음을 둘로 자르는 일이 잦다)
    const rmsAt = (() => {
      const n = Math.floor(x.length / HOP), r = new Float32Array(n);
      for (let f = 0; f < n; f++) { let sum = 0; for (let i = 0; i < HOP; i++) { const v = x[f * HOP + i] || 0; sum += v * v; } r[f] = Math.sqrt(sum / HOP); }
      return r;
    })();
    const level = (t0, t1, fn) => { const a = Math.max(0, Math.floor(t0 * FPS)), b = Math.min(rmsAt.length - 1, Math.ceil(t1 * FPS)); const v = []; for (let f = a; f <= b; f++) v.push(rmsAt[f]); return v.length ? fn(v) : 0; };
    const merged = [];
    out.sort((a, b) => a.t - b.t).forEach((n) => {
      const prev = merged[merged.length - 1];
      // (AI가 처음부터 같은 높이로 따로 잡은 음은 다시 부른 음이라 그대로 둔다. AI가 다른 높이로 잡았다가 같은 음이 된 경우만 합친다)
      // AI가 처음부터 같은 높이로 따로 잡았으면 다시 부른 음일 수 있어, 소리가 조금만 줄거나 커져도(자음) 따로 둔다.
      // AI가 다른 높이로 잡았다가 같은 음이 된 경우(비브라토)는 소리가 뚜렷이 끊겼다 다시 날 때만 따로 둔다.
      if (prev && prev.p === n.p) {
        const gap = n.t - (prev.t + prev.d);
        if (gap < 0.14) {
          const before = level(prev.t + prev.d - 0.2, prev.t + prev.d, median), dip = level(prev.t + prev.d - 0.03, n.t + 0.04, (v) => Math.min(...v)), after = level(n.t + 0.02, n.t + 0.15, (v) => Math.max(...v));
          const sameGuess = prev.p0 === n.p0 && !prev.added && !n.added && !prev.piece && !n.piece;
          const reattack = sameGuess ? dip < before * 0.7 || after > before * 1.25 : dip < before * 0.45 && after > dip * 2.2;
          if (!reattack) { prev.d = Math.max(prev.d, n.t + n.d - prev.t); return; }
        }
      }
      merged.push(n);
    });
    SA.listen.lastRefine = { tuning, key, notes: out.map((n) => ({ t: +n.t.toFixed(2), g: +n.g.toFixed(2), p: n.p, sure: n.sure })) };
    return { notes: merged.map((n) => ({ t: n.t, d: n.d, p: n.p, a: n.a })), tuning, key: { tonic: key.tonic, minor: key.minor } };
  }

  SA.listen = { transcribe, trackPitch, segment, estimateTempo, estimateKey, decodeFile, Recorder, Live, quantizeModel, refineNotes, resample };
})();
