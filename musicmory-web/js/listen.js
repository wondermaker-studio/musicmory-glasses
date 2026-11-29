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
    async start() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) throw new Error('no-mic-api');
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
      this.chunks = [];
      this.rec = new MediaRecorder(this.stream);
      this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.rec.start();
      this.active = true;
    }
    stop() {
      return new Promise((resolve) => {
        if (!this.active) return resolve(null);
        this.rec.onstop = () => {
          this.stream.getTracks().forEach((t) => t.stop());
          this.active = false;
          resolve(new Blob(this.chunks, { type: this.rec.mimeType || 'audio/webm' }));
        };
        this.rec.stop();
      });
    }
  }

  SA.listen = { transcribe, trackPitch, segment, estimateTempo, estimateKey, decodeFile, Recorder };
})();
