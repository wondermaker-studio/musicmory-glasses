/* Musicmory hear: 오디오 파일(피아노 연주, 노래, 밴드 음악)을 악보로 옮긴다.
 * Spotify의 Basic Pitch 모델(Apache-2.0)을 브라우저 안에서 돌려 여러 음을 한꺼번에 듣고,
 * 결과를 세 가지 중 하나로 쓴다:
 *   melody — 한 가락 (노래·독주)
 *   lead   — 멜로디 + 코드 (리드시트, 여러 악기가 섞인 곡)
 *   piano  — 피아노 악보 (오른손·왼손 두 보표 + 코드) */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});
  const mod = (n, m) => ((n % m) + m) % m;
  const SR = 22050;
  const MAX_SECONDS = 360;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('err.modelLoad'));
      document.head.appendChild(s);
    });
  }

  // 모델은 처음 쓸 때 한 번만 불러온다 (약 2.5MB).
  let modelPromise = null;
  function loadModel() {
    if (modelPromise) return modelPromise;
    modelPromise = (async () => {
      if (!window.tf) await loadScript((window.SA_BASE || '') + 'vendor/tf.min.js');
      if (!window.BasicPitchLib) await loadScript((window.SA_BASE || '') + 'vendor/basic-pitch.min.js');
      if (!window.BP_MODEL) await loadScript((window.SA_BASE || '') + 'vendor/bp-model.js');
      const m = window.BP_MODEL;
      const bin = atob(m.weights);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return window.tf.loadGraphModel(window.tf.io.fromMemory({
        modelTopology: m.modelTopology, weightSpecs: m.weightSpecs, weightData: bytes.buffer,
        format: m.format, generatedBy: m.generatedBy, convertedBy: m.convertedBy, signature: m.signature,
      }));
    })();
    modelPromise.catch(() => { modelPromise = null; });
    return modelPromise;
  }

  // 오디오 파일 → 22050Hz 모노
  async function decode(file) {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    let buf;
    try {
      buf = await ctx.decodeAudioData(await file.arrayBuffer());
    } catch (e) {
      throw new Error('err.audioDecode');
    } finally {
      ctx.close().catch(() => {});
    }
    const seconds = Math.min(buf.duration, MAX_SECONDS);
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(seconds * SR)), SR);
    const src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start();
    const out = await off.startRendering();
    return { pcm: out.getChannelData(0), seconds, clipped: buf.duration > MAX_SECONDS };
  }

  // 모델을 2초 창마다 돌린다 (Basic Pitch와 같은 방식). 창마다 메모리를 바로 비우고,
  // 그래픽(WebGL) 계산이 실패하면 느리지만 확실한 CPU 계산으로 바꿔 처음부터 다시 한다.
  const HOP = 256, FPS = Math.floor(SR / HOP), WIN = SR * 2 - HOP, OVER = 30, OVER_LEN = OVER * HOP, STEP = WIN - OVER_LEN;
  async function runModel(pcm, onProgress) {
    const model = await loadModel(), tf = window.tf;
    const total = Math.floor(pcm.length * (FPS / SR));
    const attempt = async () => {
      const framed = tf.tidy(() => tf.expandDims(tf.signal.frame(tf.concat1d([tf.zeros([OVER_LEN / 2], 'float32'), tf.tensor1d(pcm)]), WIN, STEP, true, 0), -1));
      const frames = [], onsets = [], contours = [];
      try {
        for (let i = 0; i < framed.shape[0] && frames.length < total; i++) {
          if (onProgress) onProgress(i / framed.shape[0]);
          const outs = tf.tidy(() => {
            const r = model.execute(tf.slice(framed, i, 1), ['Identity_1', 'Identity_2', 'Identity']);
            return r.map((t) => { const u = t.slice([0, OVER / 2, 0], [-1, t.shape[1] - OVER, -1]); return u.reshape([u.shape[0] * u.shape[1], u.shape[2]]); });
          });
          const data = await Promise.all(outs.map((t) => t.data()));
          const rows = outs[0].shape[0];
          outs.forEach((t) => t.dispose());
          for (let k = 0; k < rows && frames.length < total; k++) {
            frames.push(Array.from(data[0].subarray(k * 88, (k + 1) * 88)));
            onsets.push(Array.from(data[1].subarray(k * 88, (k + 1) * 88)));
            contours.push(data[2].subarray(k * 264, (k + 1) * 264).slice());
          }
          await new Promise((r) => setTimeout(r, 0));
        }
      } finally {
        framed.dispose();
      }
      if (onProgress) onProgress(1);
      return { frames, onsets, contours };
    };
    try {
      return await attempt();
    } catch (e) {
      if (tf.getBackend() === 'cpu') throw e;
      console.warn('WebGL failed, using CPU', e);
      await tf.setBackend('cpu');
      return attempt();
    }
  }

  // 들은 음: [{ t, d, p, a }] (초, 초, MIDI, 세기)
  async function detectNotes(pcm, onProgress) {
    const out = await runModel(pcm, onProgress);
    lastOutput = out;
    const L = window.BasicPitchLib;
    // 기본값(음 시작 0.5, 울림 0.3, 최소 길이 약 0.13초)이 잡음과 배음을 가장 덜 잡는다
    const raw = L.noteFramesToTime(L.outputToNotesPoly(out.frames, out.onsets, 0.5, 0.3, 11));
    const notes = raw.map((n) => ({ t: n.startTimeSeconds, d: n.durationSeconds, p: n.pitchMidi, a: n.amplitude }))
      .filter((n) => n.d > 0.06).sort((a, b) => a.t - b.t || b.p - a.p);
    return mergeRepeats(dropOvertones(notes), out);
  }
  let lastOutput = null;

  // 배음 지우기: 같은 때 시작한 음의 옥타브·12도·2옥타브 위에 생긴 음이 그 음보다 훨씬 약하고 짧으면
  // 실제 음이 아니라 배음으로 본다. (옥타브 위로 겹쳐 친 진짜 음은 세기가 비슷해서 남는다.)
  const OVERTONES = [12, 19, 24, 28, 31];
  function dropOvertones(notes) {
    return notes.filter((n) => !notes.some((f) => f !== n && OVERTONES.includes(n.p - f.p) &&
      Math.abs(f.t - n.t) < 0.08 && f.a >= n.a * 1.4 && n.d <= f.d + 0.05));
  }

  // 같은 음이 끊겨 여러 번 잡히면(떨림·활 바꿈·숨) 하나로 잇는다. 진짜로 다시 부른(친) 음은 그 사이에 소리가 줄었다가 다시 커지므로,
  // 모델의 그 음 울림이 경계에서 얼마나 줄었는지(dip)로 가른다. 모델 출력이 없으면 세기로만 판단한다.
  const WOFF = (HOP / SR) * (172 - (SR * 2 - HOP) / HOP) + 0.0018; // 모델과 같은 창 보정
  const T2F = (t) => ((t + WOFF * Math.floor((t * SR) / HOP / 172)) * SR) / HOP;
  let MERGE_PEAK = 0.8;
  function mergeRepeats(notes, out) {
    const res = [];
    const open = new Map();
    const level = (p, f0, f1) => { // 그 음 칸의 울림 [최솟값, 평균]
      if (!out) return null;
      const k = p - 21;
      if (k < 0 || k >= 88) return null;
      let mn = Infinity, sum = 0, c = 0;
      for (let f = Math.max(0, Math.floor(f0)); f <= Math.min(out.frames.length - 1, Math.ceil(f1)); f++) { const v = out.frames[f][k]; mn = Math.min(mn, v); sum += v; c++; }
      return c ? [mn, sum / c] : null;
    };
    notes.forEach((n) => {
      const prev = open.get(n.p);
      const gap = prev ? n.t - (prev.t + prev.d) : Infinity;
      if (prev && gap < 0.07) {
        let merge;
        if (prev.d < 0.2 && n.a > prev.a * 1.25) merge = 'late'; // 약한 앞 조각은 버리고 센 음의 시작을 쓴다
        else if (out) {
          const edge = level(n.p, T2F(prev.t + prev.d) - 3, T2F(n.t) + 2);
          const body = level(n.p, T2F(prev.t), T2F(n.t + n.d));
          // 경계에서 거의 안 줄었고, 새 음의 '시작 세기'도 약하면 같은 음 (피아노를 다시 친 것은 시작이 세다)
          const k = n.p - 21;
          let peak = 0;
          for (let f = Math.max(0, Math.floor(T2F(n.t)) - 2); f <= Math.min(out.onsets.length - 1, Math.ceil(T2F(n.t)) + 3); f++) peak = Math.max(peak, out.onsets[f][k] || 0);
          merge = edge && body && edge[0] > 0.55 * body[1] && peak < MERGE_PEAK ? 'join' : null;
        } else merge = n.a <= prev.a * 0.8 || prev.d < 0.2 ? 'join' : null;
        if (merge === 'late') { prev.t = n.t; prev.d = n.d; prev.a = Math.max(prev.a, n.a); return; }
        if (merge === 'join') { prev.d = n.t + n.d - prev.t; prev.a = Math.max(prev.a, n.a); return; }
      }
      const c = Object.assign({}, n);
      open.set(n.p, c);
      res.push(c);
    });
    return res;
  }

  /* ---------- 분석 ---------- */
  // 동시에 울리는 음의 평균 개수와 1초당 음 개수
  function texture(notes) {
    const ev = [];
    let sum = 0;
    notes.forEach((n) => { ev.push([n.t, 1], [n.t + n.d, -1]); sum += n.d; });
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let cov = 0, k = 0, last = 0;
    ev.forEach(([time, dk]) => { if (k > 0) cov += time - last; k += dk; last = time; });
    const span = notes.length ? Math.max(1, notes[notes.length - 1].t + notes[notes.length - 1].d - notes[0].t) : 1;
    return { voices: cov > 0 ? sum / cov : 0, rate: notes.length / span };
  }

  // 타악기(드럼·심벌)가 섞인 정도: 고음 쪽 에너지 비율 (피아노 독주는 낮고, 드럼이 있으면 높다)
  function percussive(pcm) {
    let e = 0, d = 0;
    for (let i = 1; i < pcm.length; i += 2) { const x = pcm[i], dx = x - pcm[i - 1]; e += x * x; d += dx * dx; }
    return e > 0 ? d / e : 0;
  }

  function chooseMode(notes, perc) {
    const tx = texture(notes);
    if (tx.voices < 1.35) return 'melody';
    if ((perc || 0) > PERC_LIMIT || tx.rate > 12) return 'lead';
    return 'piano';
  }
  const PERC_LIMIT = 0.045;

  // 한 가락에서 다음 음까지의 짧은 틈(maxGap 이하)은 앞 음을 늘려 메운다 (악보가 쉼표투성이가 되지 않게)
  function fillGaps(events, maxGap) {
    events.sort((a, b) => a.start - b.start);
    for (let i = 0; i + 1 < events.length; i++) {
      const gap = events[i + 1].start - (events[i].start + events[i].dur);
      if (gap > 0 && gap <= maxGap) events[i].dur += gap;
    }
    return events;
  }

  function onsetTimes(notes) {
    const out = [];
    notes.forEach((n) => { if (!out.length || n.t - out[out.length - 1] > 0.045) out.push(n.t); });
    return out;
  }

  const CHORDS = [
    { suffix: '', tones: [0, 4, 7], bias: 0.04 },
    { suffix: 'm', tones: [0, 3, 7], bias: 0.03 },
    { suffix: '7', tones: [0, 4, 7, 10], bias: -0.06 },
  ];
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];

  // 마디(또는 반 마디)마다 들리는 음들로 코드를 정한다. q: 16분음표 단위로 맞춘 음들.
  function detectChords(q, key, measureLen, total) {
    const seg = measureLen % 2 === 0 && measureLen >= 8 ? measureLen / 2 : measureLen;
    const keyTonic = mod(key.fifths * 7, 12);
    const out = [];
    let prev = null;
    for (let s = 0; s < total; s += seg) {
      const chroma = new Array(12).fill(0);
      let bass = null, bassW = 0, energy = 0;
      q.forEach((n) => {
        const ov = Math.min(n.start + n.dur, s + seg) - Math.max(n.start, s);
        if (ov <= 0) return;
        const w = ov * (0.3 + n.a);
        chroma[mod(n.p, 12)] += w;
        energy += w;
        if (n.p < 60 && (bass === null || n.p < bass || (n.p === bass && w > bassW))) { bass = n.p; bassW = w; }
      });
      if (energy < 0.5) { if (prev) out.push({ start: s, name: prev.name, carry: true }); continue; }
      let best = null;
      const scoreOf = (root, c) => {
        let inside = 0;
        c.tones.forEach((tn) => { inside += chroma[mod(root + tn, 12)]; });
        let sc = (inside - 0.6 * (energy - inside)) / energy + c.bias;
        if (bass !== null && mod(bass, 12) === root) sc += 0.15;
        if (c.tones.every((tn) => MAJOR.includes(mod(root + tn - keyTonic, 12)))) sc += 0.08; // 조 안의 코드
        return sc;
      };
      for (let root = 0; root < 12; root++) CHORDS.forEach((c) => {
        const sc = scoreOf(root, c);
        if (!best || sc > best.score) best = { root, c, score: sc };
      });
      // 앞 코드와 거의 같으면 바꾸지 않는다 (코드가 너무 자주 바뀌지 않게)
      if (prev && prev.name !== undefined) {
        const keep = scoreOf(prev.root, prev.c);
        if (best.score - keep < 0.08) best = { root: prev.root, c: prev.c, score: keep };
      }
      const sp = SA.core.spell(best.root, key.fifths);
      const name = sp.step + (sp.alter > 0 ? '#' : sp.alter < 0 ? 'b' : '') + best.c.suffix;
      out.push({ start: s, name, root: best.root, c: best.c });
      prev = out[out.length - 1];
    }
    // 같은 코드가 이어지면 하나로
    const merged = [];
    out.forEach((h) => { if (!merged.length || merged[merged.length - 1].symbol !== h.name) merged.push({ start: h.start, symbol: h.name }); });
    return merged;
  }

  // 같은 자리에서 시작하는 음 중 가장 높은 음을 멜로디로 잡는다. 앞 멜로디 음이 울리는 동안 시작한 훨씬 낮은 음(안쪽 성부)은 건너뛴다.
  function skyline(q) {
    const byStart = new Map();
    q.forEach((n) => { if (n.p >= 48) { const g = byStart.get(n.start); if (!g || n.p > g.p) byStart.set(n.start, n); } });
    const starts = Array.from(byStart.keys()).sort((a, b) => a - b);
    const out = [];
    starts.forEach((s) => {
      const n = byStart.get(s);
      const last = out[out.length - 1];
      if (last && last.start + last.dur > s + 1 && n.p < last.pitches[0] - 4) return; // (16분음표 하나 정도 겹치는 울림 꼬리는 봐준다)
      out.push({ start: s, dur: n.dur, pitches: [n.p] });
    });
    return out;
  }

  // 한 손의 음들을 같은 자리끼리 묶어 화음으로 만든다.
  function handEvents(q, staff, maxNotes) {
    const by = new Map();
    q.forEach((n) => {
      const g = by.get(n.start) || { start: n.start, dur: 0, pitches: [], staff };
      g.dur = Math.max(g.dur, n.dur);
      if (!g.pitches.includes(n.p)) g.pitches.push(n.p);
      by.set(n.start, g);
    });
    return Array.from(by.values()).map((g) => {
      g.pitches.sort((a, b) => a - b);
      if (g.pitches.length > maxNotes) g.pitches = staff === 1 ? g.pitches.slice(-maxNotes) : g.pitches.slice(0, maxNotes);
      return g;
    }).sort((a, b) => a.start - b.start);
  }

  // 들은 음 → 악보(model). opts: { mode: 'auto'|'melody'|'lead'|'piano', bpm, beats, beatType, title }
  function notesToModel(notes, opts) {
    if (!notes.length) throw new Error('err.noNotesHeard');
    if (opts.voice) notes = notes.filter((n) => n.p >= 36 && n.p <= 88); // 사람 목소리 범위 밖은 잡음(클릭 배음 등)
    if (!notes.length) throw new Error('err.noNotesHeard');
    const mode = opts.mode && opts.mode !== 'auto' ? opts.mode : chooseMode(notes, opts.perc);
    // 한 가락(노래·흥얼거림): 옆 음과 정확히 옥타브·12도 떨어진 짧고 약한 음은 유령 음이다 (통화 음질 블루투스 마이크에서 잘 생긴다)
    if (mode === 'melody') {
      const GHOST = [12, 19, 24];
      notes = notes.filter((n) => !notes.some((m) => m !== n && GHOST.includes(Math.abs(n.p - m.p)) && m.a >= n.a * 0.9 && n.d < Math.max(0.35, m.d * 0.6) &&
        n.t < m.t + m.d + 0.15 && m.t < n.t + n.d + 0.15));
    }
    // 박·마디 맞추기 (빠르기가 흔들려도, 못갖춘마디로 시작해도). 박자를 안 고르면 직접 판단한다.
    const al = SA.rhythm.align(notes, { out: opts.out, bpm: opts.bpm, beats: opts.beats, beatType: opts.beatType, grid: opts.grid, snap: opts.grid ? opts.snap : 0, legato: mode === 'melody' });
    const q = al.q, bpm = al.bpm, beats = al.beats, beatType = al.beatType;
    if (!q.length) throw new Error('err.noNotesHeard');
    const measureLen = al.measureLen;
    const unit = al.compound ? 6 : 16 / beatType;
    // 마지막 음이 시작한 마디에서 끝낸다 (길게 울리는 꼬리 때문에 빈 마디가 생기지 않게)
    // (마지막 음의 길이는 한 마디의 ¾까지는 살린다)
    const lastEnd = q.reduce((mx, n) => Math.max(mx, n.start + Math.min(n.dur, Math.round(measureLen * 0.75))), 0);
    const endAt = Math.ceil(lastEnd / measureLen) * measureLen;
    q.forEach((n) => { n.dur = Math.max(1, Math.min(n.dur, endAt - n.start)); });
    const total = q.reduce((mx, n) => Math.max(mx, n.start + n.dur), 0);
    const key = SA.listen.estimateKey(q.map((n) => ({ pitches: [n.p], dur: n.dur })));
    const base = { title: opts.title || 'Transcription', composer: '', tempo: bpm, fifths: key.fifths, beats, beatType };
    let parts;
    if (mode === 'piano') {
      const harmonies = detectChords(q, key, measureLen, total);
      const events = handEvents(q.filter((n) => n.p >= 60), 1, 4).concat(handEvents(q.filter((n) => n.p < 60), 2, 3));
      parts = [{ name: 'Piano', staves: 2, events, harmonies }];
    } else {
      const melody = fillGaps(mode === 'melody' ? handEvents(q, 1, 1).map((e) => Object.assign(e, { pitches: [e.pitches[e.pitches.length - 1]], staff: undefined })) : skyline(q), opts.grid && opts.snap ? 0 : unit / 2); // 박자 칸에 맞춘 노래는 이미 쉼표/음을 정했다
      const avg = melody.reduce((s, e) => s + e.pitches[0], 0) / Math.max(1, melody.length);
      const harmonies = mode === 'lead' ? detectChords(q, key, measureLen, total) : [];
      parts = [{ name: '', clef: avg < 54 ? 'F' : 'G', events: melody, harmonies }];
    }
    return { mode, bpm, beats, beatType, notes: notes.length, model: Object.assign(base, { parts }) };
  }

  // 전체 과정. onStage('model'|'listen'|'write', percent)
  async function transcribe(file, opts, onStage) {
    const stage = (s, p) => { if (onStage) onStage(s, p); };
    stage('model', 0);
    await loadModel();
    const { pcm, clipped } = await decode(file);
    stage('listen', 0);
    const notes = await detectNotes(pcm, (p) => stage('listen', Math.round(p * 100)));
    stage('write', 100);
    return Object.assign(notesToModel(notes, Object.assign({ out: lastOutput, perc: percussive(pcm) }, opts)), { clipped });
  }

  SA.hear = { setMergePeak: (v) => { MERGE_PEAK = v; }, percussive, fillGaps, decode, runModel, get lastOutput() { return lastOutput; }, transcribe, loadModel, detectNotes, dropOvertones, mergeRepeats, notesToModel, detectChords, skyline, chooseMode, texture };
})();
