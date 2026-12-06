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

  // 휴대폰 앱이면 iPhone이 직접 소리를 푼다 (웹 화면이 못 여는 형식·동영상도)
  function nativePlugin() {
    const cap = window.Capacitor;
    if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return null;
    if (cap.isPluginAvailable && !cap.isPluginAvailable('MusicmoryNative')) return null;
    return cap.registerPlugin ? cap.registerPlugin('MusicmoryNative') : (cap.Plugins && cap.Plugins.MusicmoryNative);
  }
  async function decodeNative(plugin, file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const ext = ((file.name || '').split('.').pop() || '').toLowerCase() || (/mp4|m4a|aac/.test(file.type) ? 'm4a' : /mpeg|mp3/.test(file.type) ? 'mp3' : /wav/.test(file.type) ? 'wav' : 'm4a');
    const res = await plugin.decodeAudio({ data: btoa(bin), ext, maxSeconds: MAX_SECONDS });
    bin = atob(res.pcm16);
    const n = bin.length >> 1, pcm = new Float32Array(n);
    for (let i = 0; i < n; i++) { let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); if (v >= 32768) v -= 65536; pcm[i] = v / 32768; }
    if (res.sampleRate !== SR) throw new Error('native rate ' + res.sampleRate);
    return { pcm, seconds: n / SR, clipped: res.seconds > MAX_SECONDS + 0.5 };
  }

  // 오디오 파일 → 22050Hz 모노
  async function decode(file) {
    const AC = window.AudioContext || window.webkitAudioContext;
    let buf = null, webErr = null;
    const ctx = new AC();
    try {
      buf = await ctx.decodeAudioData(await file.arrayBuffer());
    } catch (e) {
      webErr = e;
    } finally {
      ctx.close().catch(() => {});
    }
    if (!buf) {
      const plugin = nativePlugin();
      if (!plugin) { console.warn('decodeAudioData failed', webErr); throw new Error('err.audioDecode'); }
      try { return await decodeNative(plugin, file); } catch (e) { console.warn('native decode failed', e); throw new Error('err.audioDecodeNative'); }
    }
    const seconds = Math.min(buf.duration, MAX_SECONDS);
    try {
      const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(seconds * SR)), SR);
      const src = off.createBufferSource();
      src.buffer = buf;
      src.connect(off.destination);
      src.start();
      const out = await off.startRendering();
      return { pcm: out.getChannelData(0), seconds, clipped: buf.duration > MAX_SECONDS };
    } catch (e) {
      // 표본율 바꾸기를 못 하는 기기: 직접 바꾼다 (모노로 섞고 선형 보간)
      console.warn('OfflineAudioContext failed, resampling by hand', e);
      const ch = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
      const ratio = buf.sampleRate / SR, n = Math.floor(seconds * SR), pcm = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = i * ratio, k = Math.floor(x), f = x - k;
        let v = 0;
        ch.forEach((c) => { v += (c[k] || 0) * (1 - f) + (c[k + 1] || 0) * f; });
        pcm[i] = v / ch.length;
      }
      return { pcm, seconds, clipped: buf.duration > MAX_SECONDS };
    }
  }

  // 모델을 2초 창마다 돌린다 (Basic Pitch와 같은 방식). 창마다 메모리를 바로 비우고,
  // 그래픽(WebGL) 계산이 실패하면 느리지만 확실한 CPU 계산으로 바꿔 처음부터 다시 한다.
  const HOP = 256, FPS = Math.floor(SR / HOP), WIN = SR * 2 - HOP, OVER = 30, OVER_LEN = OVER * HOP, STEP = WIN - OVER_LEN;
  async function runModel(pcm, onProgress) {
    const model = await loadModel(), tf = window.tf;
    const total = Math.floor(pcm.length * (FPS / SR));
    // 2초 창을 하나씩 잘라 넣는다 (곡 전체를 한 번에 그래픽 메모리에 올리지 않아 휴대폰에서도 긴 곡이 된다)
    const nWin = Math.max(1, Math.ceil((pcm.length + OVER_LEN / 2) / STEP));
    const windowAt = (i) => {
      const w = new Float32Array(WIN), start = i * STEP - OVER_LEN / 2;
      const a = Math.max(0, start), b = Math.min(pcm.length, start + WIN);
      if (b > a) w.set(pcm.subarray(a, b), a - start);
      return w;
    };
    const attempt = async () => {
      const frames = [], onsets = [], contours = [];
      {
        for (let i = 0; i < nWin && frames.length < total; i++) {
          if (onProgress) onProgress(i / nWin);
          const outs = tf.tidy(() => {
            const r = model.execute(tf.tensor(windowAt(i), [1, WIN, 1]), ['Identity_1', 'Identity_2', 'Identity']);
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
      for (let f = Math.max(0, Math.floor(f0)); f <= Math.min(out.frames.length - 1, Math.ceil(f1)); f++) { if (!out.frames[f]) continue; const v = out.frames[f][k]; mn = Math.min(mn, v); sum += v; c++; }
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
          for (let f = Math.max(0, Math.floor(T2F(n.t)) - 2); f <= Math.min(out.onsets.length - 1, Math.ceil(T2F(n.t)) + 3); f++) peak = Math.max(peak, (out.onsets[f] && out.onsets[f][k]) || 0);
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
    const byStart = new Map(), count = new Map();
    q.forEach((n) => { count.set(n.start, (count.get(n.start) || 0) + 1); if (n.p >= 48) { const g = byStart.get(n.start); if (!g || n.p > g.p) byStart.set(n.start, n); } });
    // 여러 음이 함께 시작한 자리(반주 화음)의 맨 윗음이면서 약하다
    const accomp = (n, ref) => (count.get(n.start) || 0) >= 3 && (n.a || 0) < (ref.a || 0) * 0.75;
    const starts = Array.from(byStart.keys()).sort((a, b) => a - b);
    const out = [];
    starts.forEach((s) => {
      const n = byStart.get(s);
      const last = out[out.length - 1];
      if (last && last.start + last.dur > s + 1 && n.p < last.pitches[0] - 4) return; // (16분음표 하나 정도 겹치는 울림 꼬리는 봐준다)
      out.push({ start: s, dur: n.dur, pitches: [n.p], n });
    });
    // 바로 다음 칸(16분음표 하나 안)에 더 높고 센 음이 시작하면, 이 음은 가락이 아니라 반주 화음 맨 윗음이다
    // (노래가 박보다 조금 늦게 들어올 때 그 박의 반주 화음이 먼저 잡힌다). 그 뒤로도 길게 울리는 음도 반주다
    return out.filter((e, i) => {
      const nx = out[i + 1];
      if (!nx || nx.start - e.start > 1 || nx.pitches[0] < e.pitches[0] + 3) return true;
      return !(e.start + e.dur >= nx.start + 3 || accomp(e.n, nx.n));
    }).map((e) => ({ start: e.start, dur: e.dur, pitches: e.pitches }));
  }

  // 가락에서 한 음만 옥타브 위로 튀었다가 돌아오면 (잔향·폰 마이크에서 목소리의 둘째 배음을 잡은 것) 한 옥타브 내린다.
  // 진짜 옥타브 도약은 보통 그 근처에 머물거나 차례로 내려오므로, 앞뒤 음이 모두 멀리 아래이고 옥타브 아래가 앞뒤와 잘 맞을 때만.
  function despike(ev, gapMax) {
    const sung = ev.filter((e) => e.pitches && e.pitches.length);
    const P = (e) => e.pitches[0];
    // 한 음 또는 이어진 두 음이 앞뒤보다 한꺼번에 높이 튀었는지 본다
    for (let len = 1; len <= 2; len++) {
      for (let i = 1; i + len < sung.length; i++) {
        const a = sung[i - 1], first = sung[i], last = sung[i + len - 1], b = sung[i + len];
        if (first.start - (a.start + a.dur) > gapMax || b.start - (last.start + last.dur) > gapMax) continue;
        const run = sung.slice(i, i + len);
        if (P(first) - P(a) < 7 || P(last) - P(b) < 7 || run.some((e) => P(e) - Math.max(P(a), P(b)) < 3)) continue;
        const pa = P(a), pb = P(b), lf = P(first) - 12, ll = P(last) - 12;
        if (Math.abs(lf - pa) <= 5 && Math.abs(ll - pb) <= 5 && Math.abs(lf - pa) + Math.abs(ll - pb) <= P(first) - pa + P(last) - pb - 10) run.forEach((e) => { e.pitches = [P(e) - 12]; });
      }
    }
    return ev;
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
    notesToModel.lastQ = q;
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
      const melody = despike(fillGaps(mode === 'melody' ? handEvents(q, 1, 1).map((e) => Object.assign(e, { pitches: [e.pitches[e.pitches.length - 1]], staff: undefined })) : skyline(q), opts.grid && opts.snap ? 0 : unit / 2), measureLen / 2); // 박자 칸에 맞춘 노래는 이미 쉼표/음을 정했다
      const avg = melody.reduce((s, e) => s + e.pitches[0], 0) / Math.max(1, melody.length);
      const harmonies = mode === 'lead' ? detectChords(q, key, measureLen, total) : [];
      parts = [{ name: '', clef: avg < 54 ? 'F' : 'G', events: melody, harmonies }];
    }
    return { mode, bpm, beats, beatType, notes: notes.length, model: Object.assign(base, { parts }) };
  }

  // 전체 과정. onStage('model'|'listen'|'write', percent)
  // 어느 단계에서 멈췄는지 알 수 있게 오류에 단계를 붙인다 (err.* 이 아닌 뜻밖의 오류만)
  const atStage = (st) => (e) => {
    if (e && /^err\./.test(e.message)) throw e;
    const x = new Error((e && (e.message || e.name)) || String(e));
    x.stage = st;
    throw x;
  };
  async function transcribe(file, opts, onStage) {
    const stage = (s, p) => { if (onStage) onStage(s, p); };
    stage('model', 0);
    const { pcm, clipped } = await decode(file).catch(atStage('decode'));
    await loadModel().catch(atStage('model'));
    stage('listen', 0);
    const notes = await detectNotes(pcm, (p) => stage('listen', Math.round(p * 100))).catch(atStage('listen'));
    stage('write', 100);
    let res;
    try { res = notesToModel(notes, Object.assign({ out: lastOutput, perc: percussive(pcm) }, opts)); } catch (e) { atStage('write')(e); }
    return Object.assign(res, { clipped });
  }

  /* ---------- 실시간 듣기: 들어오는 소리를 2초 창마다 모델에 넣어 여러 음(화음)을 바로 찾는다 ----------
   * push(pcm22050) 로 소리를 넣고 pump() 를 부르면, 다 찬 창을 차례로 돌려 notes 를 갱신한다.
   * 창이 다 차기 전에도(기기가 빠르면) 마지막 2초를 미리 돌려 방금 친 음까지 보여 준다(임시).
   * notes: [{ t, d, p, a, open }]  (t·d 초, open = 아직 울리는 중) */
  const ROWS = 172 - OVER; // 창 하나에서 쓰는 칸 수
  const f2t = (f) => (f * HOP) / SR - WOFF * Math.floor(f / 172);
  class Stream {
    constructor() {
      this.pcm = new Float32Array(SR * 60);
      this.n = OVER_LEN / 2; // 모델과 같게 앞에 빈 소리를 둔다
      this.next = 0;         // 다음 창의 시작 (샘플)
      this.frames = []; this.onsets = [];
      this.frozen = []; this.frozenUntil = 0; // 확정된 음과 그 끝 칸
      this.notes = [];
      this.busy = false; this.stopped = false;
      this.ms = 0;           // 창 하나 계산에 걸린 시간 (느린 기기면 임시 계산을 건너뛴다)
      this.dataEnd = 0;      // 계산이 끝난 소리의 끝 (초)
      this.skipped = 0;
      this.lastProv = 0;
    }
    get seconds() { return (this.n - OVER_LEN / 2) / SR; }
    // 마이크 표본율(44100·48000 등)의 소리를 22050으로 바꿔 넣는다 (조각 사이도 끊기지 않게)
    pushAt(x, sr) {
      if (sr === SR) return this.push(x);
      const ratio = sr / SR, span = Math.max(1, Math.round(ratio));
      const prev = this.tail || new Float32Array(0);
      const buf = new Float32Array(prev.length + x.length);
      buf.set(prev); buf.set(x, prev.length);
      let pos = this.phase || 0;
      const out = [];
      while (pos + span + 1 < buf.length) {
        const i = Math.floor(pos), fr = pos - i;
        let a = 0, b = 0;
        for (let k = 0; k < span; k++) { a += buf[i + k]; b += buf[i + k + 1]; }
        out.push((a * (1 - fr) + b * fr) / span);
        pos += ratio;
      }
      const keep = Math.floor(pos);
      this.tail = buf.slice(keep);
      this.phase = pos - keep;
      this.push(Float32Array.from(out));
    }
    push(x) {
      if (this.n + x.length > this.pcm.length) {
        const big = new Float32Array(Math.max(this.pcm.length * 2, this.n + x.length));
        big.set(this.pcm.subarray(0, this.n));
        this.pcm = big;
      }
      this.pcm.set(x, this.n);
      this.n += x.length;
    }
    async run(start) {
      const model = await loadModel(), tf = window.tf;
      const slice = this.pcm.slice(start, start + WIN);
      const t0 = performance.now();
      const outs = tf.tidy(() => model.execute(tf.tensor(slice, [1, WIN, 1]), ['Identity_1', 'Identity_2']).map((t) => {
        const u = t.slice([0, OVER / 2, 0], [-1, t.shape[1] - OVER, -1]);
        return u.reshape([u.shape[0] * u.shape[1], u.shape[2]]);
      }));
      const data = await Promise.all(outs.map((t) => t.data()));
      const rows = outs[0].shape[0];
      outs.forEach((t) => t.dispose());
      this.ms = this.ms ? this.ms * 0.7 + (performance.now() - t0) * 0.3 : performance.now() - t0;
      const fr = [], on = [];
      for (let k = 0; k < rows; k++) { fr.push(Array.from(data[0].subarray(k * 88, (k + 1) * 88))); on.push(Array.from(data[1].subarray(k * 88, (k + 1) * 88))); }
      return { fr, on };
    }
    async pump() {
      if (this.busy || this.stopped) return false;
      this.busy = true;
      let changed = false;
      try {
        while (!this.stopped && this.next + WIN <= this.n) {
          // 기기가 느려 많이 밀리면 지나간 창은 건너뛴다 (빈 칸으로 채워 시간은 맞춘다)
          const behind = Math.floor((this.n - WIN - this.next) / STEP);
          if (behind >= 3) {
            const skip = behind - 1;
            for (let k = 0; k < skip * ROWS; k++) { this.frames.push(new Array(88).fill(0)); this.onsets.push(new Array(88).fill(0)); }
            this.next += skip * STEP;
            this.skipped += skip;
            continue;
          }
          const { fr, on } = await this.run(this.next);
          for (let k = 0; k < fr.length; k++) { this.frames.push(fr[k]); this.onsets.push(on[k]); }
          this.next += STEP;
          changed = false;
          this.decode(null); // 창마다 바로 보이게
          await new Promise((r) => setTimeout(r, 0));
        }
        let prov = null;
        // 창이 다 차지 않았어도 빠른 기기면 마지막 2초를 미리 돌린다 (방금 친 음을 바로 보이려고)
        if (!this.stopped && this.n >= WIN && this.ms && this.ms < 400 && performance.now() - this.lastProv > 250) {
          const start = this.n - WIN;
          const first = Math.round((start / STEP) * ROWS);
          if (first + ROWS > this.frames.length) {
            const { fr, on } = await this.run(start);
            const from = Math.max(0, this.frames.length - first);
            prov = { fr: fr.slice(from), on: on.slice(from) };
            this.lastProv = performance.now();
            changed = true;
          }
        }
        if (changed) this.decode(prov);
      } finally { this.busy = false; }
      return changed;
    }
    decode(prov) {
      const L = window.BasicPitchLib;
      const r0 = this.frozenUntil;
      const fr = this.frames.slice(r0), on = this.onsets.slice(r0);
      if (prov) { prov.fr.forEach((x) => fr.push(x)); prov.on.forEach((x) => on.push(x)); }
      const end = r0 + fr.length;
      this.dataEnd = f2t(end);
      if (fr.length < 8) return;
      const raw = L.outputToNotesPoly(fr, on, 0.5, 0.3, 11);
      let notes = raw.map((n) => {
        const a = r0 + n.startFrame, b = a + n.durationFrames;
        return { t: f2t(a), d: f2t(b) - f2t(a), p: n.pitchMidi, a: n.amplitude, open: b >= end - 3, fa: a, fb: b };
      }).filter((n) => n.d > 0.06 || n.open);
      notes = mergeRepeats(dropOvertones(notes.sort((a, b) => a.t - b.t || b.p - a.p)), { frames: this.frames, onsets: this.onsets });
      notes.forEach((n) => { n.fb = Math.max(n.fb, Math.round(T2F(n.t + n.d))); });
      // 8초보다 오래된 부분은 확정한다 (다시 계산하지 않아 길게 들어도 빠르다)
      let cut = end - FPS * 8;
      if (cut - r0 > FPS * 4) {
        let moved = true;
        while (moved) { moved = false; notes.forEach((n) => { if (n.fa < cut && n.fb > cut) { cut = n.fa; moved = true; } }); }
        if (cut > r0) {
          notes.filter((n) => n.fb <= cut).forEach((n) => { n.open = false; this.frozen.push(n); });
          notes = notes.filter((n) => n.fb > cut);
          for (let f = r0; f < cut; f++) { this.frames[f] = null; this.onsets[f] = null; } // 메모리 비우기
          this.frozenUntil = cut;
        }
      }
      this.notes = this.frozen.concat(notes).sort((a, b) => a.t - b.t || a.p - b.p);
    }
  }

  SA.hear = { Stream, setMergePeak: (v) => { MERGE_PEAK = v; }, percussive, fillGaps, decode, runModel, get lastOutput() { return lastOutput; }, transcribe, loadModel, detectNotes, dropOvertones, mergeRepeats, notesToModel, detectChords, skyline, despike, chooseMode, texture };
})();
