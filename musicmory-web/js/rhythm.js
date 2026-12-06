/* Musicmory rhythm: 들은 음을 박자와 마디에 맞춘다.
 * 1) 음이 시작하는 힘의 곡선(onset envelope)을 만든다
 * 2) 그 곡선의 자기상관으로 빠르기를 찾는다
 * 3) 동적 계획법으로 박을 따라간다 (연주가 빨라지거나 느려져도 따라간다 — Ellis 2007 방식)
 * 4) 베이스 음과 코드가 바뀌는 자리로 마디 첫 박을 찾는다 (못갖춘마디로 시작해도 마디선이 맞게)
 * 5) 박자(4/4, 3/4, 6/8)를 고르지 않았으면 직접 판단한다
 * 6) 각 음을 박 안의 자리에 맞춘다 (단순한 리듬을 더 좋아한다) */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});
  const mod = (n, m) => ((n % m) + m) % m;

  // Basic Pitch 출력의 프레임 → 초 (모델과 같은 보정)
  const FPS = 22050 / 256;
  const WOFF = (256 / 22050) * (172 - 43844 / 256) + 0.0018;
  const frameTime = (f) => (f * 256) / 22050 - WOFF * Math.floor(f / 172);

  function envelopeFromModel(out) {
    const n = out.onsets.length, O = new Float32Array(n);
    for (let f = 0; f < n; f++) {
      const on = out.onsets[f], fr = out.frames[f], prev = f ? out.frames[f - 1] : null;
      let s = 0;
      for (let p = 0; p < 88; p++) {
        if (on[p] > 0.1) s += on[p];
        if (prev) { const d = fr[p] - prev[p]; if (d > 0) s += 0.5 * d; }
      }
      O[f] = s;
    }
    return { O, fps: FPS, time: frameTime };
  }

  // 모델 출력이 없을 때(예: 단선율 음높이 추적): 음 시작마다 작은 산을 쌓아 만든다
  function envelopeFromNotes(notes) {
    const fps = 100, end = notes.reduce((mx, n) => Math.max(mx, n.t + n.d), 0);
    const O = new Float32Array(Math.ceil((end + 1) * fps));
    const w = [0.25, 0.6, 1, 0.6, 0.25];
    notes.forEach((n) => { const i = Math.round(n.t * fps); w.forEach((v, k) => { const j = i + k - 2; if (j >= 0 && j < O.length) O[j] += (n.a || 0.7) * v; }); });
    return { O, fps, time: (f) => f / fps };
  }

  // 천천히 변하는 바탕을 빼고 크기를 맞춘다
  function normalize(O, fps) {
    const n = O.length, win = Math.max(1, Math.round(fps * 0.4)), out = new Float32Array(n);
    let sum = 0;
    const pre = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + O[i];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - win), b = Math.min(n, i + win + 1);
      out[i] = Math.max(0, O[i] - (pre[b] - pre[a]) / (b - a));
      sum += out[i] * out[i];
    }
    const sd = Math.sqrt(sum / Math.max(1, n)) || 1;
    for (let i = 0; i < n; i++) out[i] /= sd;
    return out;
  }

  // 빠르기: 자기상관 × 사람이 흔히 쓰는 빠르기 쪽 가중치. 반환: 한 박의 길이(프레임)
  function estimatePeriod(O, fps, center) {
    const lo = Math.floor((fps * 60) / 220), hi = Math.ceil((fps * 60) / 38);
    const n = O.length;
    const ac = new Float64Array(hi + 2);
    for (let L = lo - 1; L <= hi + 1; L++) {
      let s = 0;
      for (let t = L; t < n; t++) s += O[t] * O[t - L];
      ac[L] = s / Math.max(1, n - L);
    }
    let best = lo, bestV = -Infinity;
    for (let L = lo; L <= hi; L++) {
      const w = Math.exp(-0.5 * Math.pow(Math.log2(L / (center * fps)) / 0.9, 2));
      // 두 배 길이에서도 맞는 박을 조금 더 믿는다
      const v = w * (ac[L] + 0.35 * (2 * L <= hi + 1 ? ac[2 * L] || 0 : 0));
      if (v > bestV) { bestV = v; best = L; }
    }
    const a = ac[best - 1], b = ac[best], c = ac[best + 1], den = a - 2 * b + c;
    // 꼭짓점 보정 (반 칸 넘게는 움직이지 않는다)
    return den < 0 ? best + Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : best;
  }

  function acAt(O, L) {
    const i = Math.round(L), n = O.length;
    if (i <= 0 || i >= n) return 0;
    let s = 0;
    for (let t = i; t < n; t++) s += O[t] * O[t - i];
    return s / (n - i);
  }

  // 가장 빠른 고른 맥박(보통 8분음표)과, 박이 그것의 셋 묶음(6/8)인지 둘 묶음(4/4·3/4)인지
  function tatumInfo(O, fps) {
    let T = estimatePeriod(O, fps, 0.3);
    while (T / fps > 0.45) T /= 2;
    while (T / fps < 0.14) T *= 2;
    // 박 단위(3T 대 2T)와 마디 단위(6T 대 4T)를 함께 본다
    const s3 = acAt(O, 3 * T), s2 = acAt(O, 2 * T), s6 = acAt(O, 6 * T), s4 = acAt(O, 4 * T);
    return { T, ternary: T / fps < 0.4 && s3 > s2 && (s3 + s6) > 1.0 * (s2 + s4) };
  }

  // 빠르기 후보(찾은 값, 두 배, 절반) 중에서 고른다: 자기상관 × 흔한 빠르기 × 멜로디 음 간격과 맞는 정도.
  // (왼손이 8분음표로 계속 움직이는 곡에서 박을 8분음표로 잘못 잡는 일을 막는다)
  function choosePeriod(O, fps, center, hint, ioi) {
    const base = estimatePeriod(O, fps, center);
    const n = O.length;
    const acAt = (L) => {
      const i = Math.round(L);
      let s = 0;
      for (let t = i; t < n; t++) s += O[t] * O[t - i];
      return s / Math.max(1, n - i);
    };
    let best = base, bestS = -Infinity;
    [base / 2, base, base * 2].forEach((L) => {
      const sec = L / fps;
      if (sec < 0.28 || sec > 1.6) return;
      let sc = acAt(L) * Math.exp(-0.5 * Math.pow(Math.log2(sec / center) / 0.9, 2));
      if (hint) sc *= 1 + 0.8 * Math.exp(-0.5 * Math.pow(Math.log2(sec / hint) / 0.35, 2));
      // 음 사이 간격(중앙값)이 박의 ¼ 남짓이면 (거의 다 16분음표) 그 빠르기는 절반으로 잘못 잡았을 가능성이 크다
      if (ioi && ioi / sec < 0.3) sc *= 0.85;
      if (sc > bestS) { bestS = sc; best = L; }
    });
    return best;
  }

  // 박 따라가기 (동적 계획법). period는 숫자 또는 (프레임 → 그 자리의 박 길이) 함수. 반환: 박의 프레임 번호들
  function trackBeats(O, periodIn, tightness) {
    const n = O.length, C = new Float64Array(n), P = new Int32Array(n).fill(-1);
    const alpha = tightness || 40;
    const periodAt = typeof periodIn === 'function' ? periodIn : () => periodIn;
    for (let t = 0; t < n; t++) {
      let best = -Infinity, arg = -1;
      const period = periodAt(t);
      const lo = Math.max(0, Math.round(t - 2 * period)), hi = Math.round(t - period / 2);
      for (let s = lo; s <= hi; s++) {
        const r = Math.log((t - s) / period);
        const v = C[s] - alpha * r * r;
        if (v > best) { best = v; arg = s; }
      }
      if (arg >= 0 && best > 0) { C[t] = O[t] + best; P[t] = arg; } else C[t] = O[t];
    }
    let end = n - 1, bestV = -Infinity;
    for (let t = Math.max(0, Math.floor(n - periodAt(n - 1))); t < n; t++) if (C[t] > bestV) { bestV = C[t]; end = t; }
    const beats = [];
    for (let t = end; t >= 0; t = P[t]) { beats.push(t); if (P[t] < 0) break; }
    return beats.reverse();
  }

  // 박 시각 목록을 음이 있는 범위 앞뒤로 넓힌다 (같은 간격으로)
  function extend(B, from, to) {
    const out = B.slice();
    if (out.length < 2) return out;
    const head = out[1] - out[0], tail = out[out.length - 1] - out[out.length - 2];
    while (out[0] > from) out.unshift(out[0] - head);
    while (out[out.length - 1] < to) out.push(out[out.length - 1] + tail);
    return out;
  }

  const median = (arr) => { const s = arr.slice().sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

  // 박마다 '마디 첫 박다움': 베이스 음 시작, 코드 바뀜, 긴 음 시작
  function beatFeatures(B, notes, longWeight) {
    const K = B.length, bass = new Float64Array(K), change = new Float64Array(K), long = new Float64Array(K);
    const ibi = median(B.slice(1).map((b, i) => b - B[i])) || 0.5;
    const chroma = (a, b) => {
      const c = new Float64Array(12);
      notes.forEach((n) => { const ov = Math.min(n.t + n.d, b) - Math.max(n.t, a); if (ov > 0) c[n.p % 12] += ov * (0.3 + n.a); });
      return c;
    };
    const chromas = [];
    for (let k = 0; k < K; k++) chromas.push(chroma(B[k], k + 1 < K ? B[k + 1] : B[k] + ibi));
    notes.forEach((n) => {
      let k = 0, bestD = Infinity;
      for (let i = 0; i < K; i++) { const d = Math.abs(B[i] - n.t); if (d < bestD) { bestD = d; k = i; } }
      if (bestD > ibi * 0.22) return;
      if (n.p <= 55) bass[k] += n.a * Math.min(n.d / ibi, 2);
      long[k] += n.a * Math.min(n.d / ibi, 3);
    });
    const cos = (a, b) => {
      let dot = 0, na = 0, nb = 0;
      for (let i = 0; i < 12; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
      return na && nb ? 1 - dot / Math.sqrt(na * nb) : 0;
    };
    for (let k = 1; k < K; k++) change[k] = cos(chromas[k - 1], chromas[k]);
    // 코드는 보통 마디 첫 박에 바뀐다: 반주 음역(멜로디 아래)만 보고, 앞 두 박과 뒤 두 박의 화음을 비교한다
    // (한 박씩 비교하면 멜로디 음이 바뀌는 것에 흔들린다)
    const low = notes.filter((n) => n.p < 64);
    const harm = new Float64Array(K);
    if (low.length >= notes.length * 0.3 && low.length >= 8) {
      const chromaLow = (a, b) => {
        const c = new Float64Array(12);
        low.forEach((n) => { const ov = Math.min(n.t + n.d, b) - Math.max(n.t, a); if (ov > 0) c[n.p % 12] += ov * (0.3 + n.a); });
        return c;
      };
      for (let k = 2; k + 2 < K; k++) harm[k] = cos(chromaLow(B[k - 2], B[k]), chromaLow(B[k], B[k + 2]));
    }
    const norm = (v) => { const m = v.reduce((s, x) => s + x, 0) / Math.max(1, v.length) || 1; return v.map((x) => x / m); };
    const nb = norm(bass), nc = norm(change), nl = norm(long);
    const hasHarm = harm.some((x) => x > 0), nh = hasHarm ? norm(harm) : harm;
    return Array.from({ length: K }, (_, k) => nb[k] + nc[k] + (longWeight || 0.5) * nl[k] + (hasHarm ? 1.5 * nh[k] : 0));
  }

  // 마디 길이 L(박 수)에서 마디 첫 박의 자리(0..L-1)와 그 뚜렷함
  function bestPhase(z, L) {
    let best = { phase: 0, contrast: -Infinity };
    for (let ph = 0; ph < L; ph++) {
      let on = 0, nOn = 0, off = 0, nOff = 0;
      z.forEach((v, k) => { if (mod(k - ph, L) === 0) { on += v; nOn++; } else { off += v; nOff++; } });
      const contrast = on / Math.max(1, nOn) - off / Math.max(1, nOff);
      if (contrast > best.contrast) best = { phase: ph, contrast };
    }
    return best;
  }

  // 박 안에서 음이 얼마나 3등분(셋잇단·8분의 6)으로 나뉘는지
  function ternaryScore(B, notes) {
    let tern = 0, bin = 0;
    notes.forEach((n) => {
      let k = -1;
      for (let i = 0; i + 1 < B.length; i++) if (B[i] <= n.t && n.t < B[i + 1]) { k = i; break; }
      if (k < 0) return;
      const f = (n.t - B[k]) / (B[k + 1] - B[k]);
      if (Math.abs(f - 1 / 3) < 0.07 || Math.abs(f - 2 / 3) < 0.07) tern += n.a;
      else if (Math.abs(f - 0.5) < 0.07) bin += n.a;
      else if (Math.abs(f - 0.25) < 0.05 || Math.abs(f - 0.75) < 0.05) bin += 0.5 * n.a;
    });
    return { tern, bin };
  }

  // 박 안의 자리 고르기: 단순한 자리일수록 조금 더 끌어당긴다
  const SIMPLE_GRID = [[0, 0], [0.5, 0.035], [0.25, 0.07], [0.75, 0.07], [1, 0]];
  const COMPOUND_GRID = [[0, 0], [1 / 3, 0.03], [2 / 3, 0.03], [1 / 6, 0.07], [0.5, 0.07], [5 / 6, 0.07], [1, 0]];
  function quantizeFrac(f, grid) {
    let best = grid[0], bestC = Infinity;
    grid.forEach((g) => { const c = Math.abs(f - g[0]) + g[1]; if (c < bestC) { bestC = c; best = g; } });
    return best[0];
  }

  /* 전체: notes [{ t, d, p, a }] → { q: [{ start, dur, p, a }] (16분음표 단위, 0 = 첫 마디 첫 박), bpm, beats, beatType, measureLen }
   * opts: { out (모델 출력), bpm (알면), beats, beatType (모르면 0 → 자동), legato (한 가락이면 다음 음까지 잇기) } */
  // 음 시작 사이 간격의 중앙값 (초). 같은 때(0.05초 안) 시작한 음은 하나로 본다
  function ioiMedian(notes) {
    const on = notes.map((n) => n.t).sort((a, b) => a - b);
    const m = [];
    on.forEach((t) => { if (!m.length || t - m[m.length - 1] > 0.05) m.push(t); });
    const d = m.slice(1).map((t, i) => t - m[i]).filter((x) => x < 2);
    return d.length >= 8 ? median(d) : 0;
  }
  function align(notes, opts) {
    opts = opts || {};
    const env = opts.out ? envelopeFromModel(opts.out) : envelopeFromNotes(notes);
    if (opts.out) { // 찾은 음의 시작점도 더한다 (바이올린처럼 부드럽게 시작하는 악기에 도움)
      const maxO = env.O.reduce((m, v) => Math.max(m, v), 0) || 1;
      notes.forEach((nt) => {
        const f = Math.round((nt.t + WOFF * Math.floor((nt.t * FPS) / 172)) * FPS);
        for (let k = -1; k <= 1; k++) if (f + k >= 0 && f + k < env.O.length) env.O[f + k] += 0.35 * maxO * (nt.a || 0.7) * (k ? 0.5 : 1);
      });
    }
    const O = normalize(env.O, env.fps);
    const hint = 0; // (멜로디 음 간격 힌트는 반주 음에 속기 쉬워 쓰지 않는다. 두 번째 박 따라가기로 충분하다)
    const fixedMeter = opts.beats && opts.beatType;
    const wantCompound = fixedMeter && opts.beatType === 8 && opts.beats % 3 === 0 && opts.beats > 3;
    const tat = tatumInfo(O, env.fps);
    const track = (compound) => {
      const center = compound ? 0.8 : 0.62;
      let period;
      if (opts.bpm) period = (env.fps * 60 * (compound ? 1.5 : 1)) / opts.bpm;
      else if (compound) { // 6/8: 박 = 8분음표 셋. 너무 짧으면(16분음표를 잡은 경우) 두 배로
        period = 3 * tat.T;
        if (period / env.fps < 0.5) period *= 2;
      } else period = choosePeriod(O, env.fps, center, hint, ioiMedian(notes));
      let frames = trackBeats(O, period);
      // 두 번째 따라가기: 첫 결과에서 빠진 박·겹친 박을 고치고, 자리마다 빠르기를 다르게 해서 다시 따라간다
      if (frames.length >= 6) {
        const fixed = [frames[0]];
        const ib = median(frames.slice(1).map((f, i) => f - frames[i]));
        for (let i = 1; i < frames.length; i++) {
          const gap = frames[i] - fixed[fixed.length - 1];
          const k = Math.round(gap / ib);
          if (k >= 2 && gap > 1.4 * ib) for (let j = 1; j < k; j++) fixed.push(fixed[fixed.length - 1] + gap / k);
          if (gap < 0.6 * ib) continue;
          fixed.push(frames[i]);
        }
        const loc = fixed.map((f, i) => { const w = fixed.slice(Math.max(0, i - 3), Math.min(fixed.length, i + 4)); return { f, p: median(w.slice(1).map((x, j) => x - w[j])) || ib }; });
        const periodAt = (t) => {
          if (t <= loc[0].f) return loc[0].p;
          for (let i = 1; i < loc.length; i++) if (t <= loc[i].f) { const r = (t - loc[i - 1].f) / (loc[i].f - loc[i - 1].f); return loc[i - 1].p * (1 - r) + loc[i].p * r; }
          return loc[loc.length - 1].p;
        };
        frames = trackBeats(O, periodAt, 60);
      }
      return frames.map((f) => env.time(f));
    };
    let compound = !!wantCompound || (!fixedMeter && tat.ternary);
    // 메트로놈에 맞춰 녹음했으면 박의 자리를 이미 안다: grid = { start: 1마디 첫 박(초), spb: 4분음표 길이(초) }
    const gridSpacing = opts.grid ? (compound ? 1.5 : 4 / (opts.beatType || 4)) * opts.grid.spb : 0;
    let B = opts.grid ? [] : track(compound);
    if (opts.grid) {
      // 녹음 지연·늘 조금 늦게(이르게) 부르는 버릇: 음 시작이 박 격자(8분음표, 6/8은 8분음표)에서 늘 같은 만큼 어긋나면 그만큼 옮긴다
      const sub = compound ? gridSpacing / 3 : gridSpacing / 2;
      // 그럴 법한 범위(-0.12초 ~ +0.3초, 사람·녹음은 대개 늦다) 안에서 음 시작들이 8분음표 격자에 가장 잘 맞는 어긋남을 찾는다
      // 격자가 주기적이라 '8분음표 하나만큼 더 늦은' 답도 똑같이 잘 맞는다. 그래서 기대 지연을 함께 본다:
      // 첫 음이 1마디 첫 박 근처(0.4초 안)에 나왔으면 그게 첫 박이다 (예비박을 듣고 첫 박에 들어가는 게 보통). 아니면 보통의 지연(0.15초).
      const firstOn = notes.reduce((mn, n) => Math.min(mn, n.t), Infinity) - opts.grid.start;
      const expect = firstOn > -0.15 && firstOn < Math.min(0.4, gridSpacing * 0.9) ? firstOn : 0.15;
      let delay = 0, bestFit = -Infinity;
      if (notes.length >= 1) for (let d = -0.15; d <= 0.45; d += 0.005) {
        let fit = 0;
        notes.forEach((n) => { const x = (n.t - opts.grid.start - d) / sub; const r = (x - Math.round(x)) * sub; fit += Math.exp(-(r * r) / (2 * 0.035 * 0.035)) * (n.a || 0.7); });
        fit -= 0.12 * notes.length * Math.pow((d - expect) / 0.12, 2) * 0.5;
        if (fit > bestFit) { bestFit = fit; delay = d; }
      }
      const start = opts.grid.start + delay;
      for (let t = start; t < notes.reduce((mx, n) => Math.max(mx, n.t + n.d), 0) + gridSpacing; t += gridSpacing) B.push(t);
      opts = Object.assign({}, opts, { grid: Object.assign({}, opts.grid, { start }) });
    }
    const first = notes.reduce((mn, n) => Math.min(mn, n.t), Infinity), last = notes.reduce((mx, n) => Math.max(mx, n.t + n.d), 0);
    if (!opts.grid && B.length < 4) { // 박을 거의 못 찾았으면 고른 빠르기(또는 100)로 고르게 깐다
      const spb = 60 / (opts.bpm || 100);
      B = []; for (let t = first; t < last + spb; t += spb) B.push(t);
    }
    if (!opts.grid && !fixedMeter && !compound) { // 박자를 직접 판단: 박 안이 셋으로 나뉘면 6/8
      const ts = ternaryScore(B, notes);
      if (ts.tern > 1.4 * ts.bin && ts.tern > 2) {
        compound = true;
        const B2 = track(true);
        if (B2.length >= 4) B = B2;
      }
    }
    // 첫 음 앞에 한 마디 이상, 끝 뒤에 한 박 이상 여유를 둔다
    const ibi0 = median(B.slice(1).map((b, i) => b - B[i])) || 0.6;
    B = extend(B, first - ibi0 * 4.5, last + ibi0);
    // 베이스가 없는 한 가락(노래·독주)은 '긴 음이 마디 첫 박에 온다'는 단서를 더 믿는다
    const lowShare = notes.filter((nt) => nt.p <= 55).length / Math.max(1, notes.length);
    const z = beatFeatures(B, notes, lowShare < 0.1 ? 1.5 : 0.5);
    let L, beats, beatType;
    if (fixedMeter) {
      beats = opts.beats; beatType = opts.beatType;
      L = compound ? beats / 3 : beats;
    } else if (compound) {
      beats = 6; beatType = 8; L = 2;
    } else {
      const c3 = bestPhase(z, 3), c4 = bestPhase(z, 4);
      if (c3.contrast > c4.contrast * 1.15) { beats = 3; beatType = 4; L = 3; } else { beats = 4; beatType = 4; L = 4; }
    }
    let { phase } = bestPhase(z, L);
    SA.rhythm.debug = { z: Array.from(z), phase, L, B: B.slice(), first };
    if (opts.grid) { // 1마디 첫 박을 알고 있다
      let k0 = 0, d0 = Infinity;
      B.forEach((b, k) => { const d = Math.abs(b - opts.grid.start); if (d < d0) { d0 = d; k0 = k; } });
      phase = mod(k0, L);
    }
    // 첫 마디: 첫 음을 담는 마지막 '첫 박'
    const tol = ibi0 * 0.2;
    let barStart = -1;
    for (let k = 0; k < B.length; k++) if (mod(k - phase, L) === 0 && B[k] <= first + tol) barStart = k;
    if (barStart < 0) barStart = mod(phase, L);
    const unit = compound ? 6 : 16 / beatType; // 한 박 = 16분음표 몇 개
    const grid = compound ? COMPOUND_GRID : SIMPLE_GRID;
    // snap: 고른 박자 칸(16분음표 몇 개)에 바로 맞춘다 (메트로놈에 맞춰 부른 노래). 사람은 박보다 조금 늦게 들어가는 일이 많아
    // 칸의 앞쪽 60%까지 늦게 들어간 음은 그 칸의 박으로 본다.
    const snap = opts.snap || 0;
    const toQ = (t, isStart) => {
      let k = B.length - 2;
      for (let i = 0; i + 1 < B.length; i++) if (t < B[i + 1]) { k = i; break; }
      const f = (t - B[k]) / (B[k + 1] - B[k]);
      if (snap) {
        const pos = (k - barStart + Math.max(-0.5, f)) * unit / snap;
        // 끝: 다음 칸에 30% 넘게 들어가 울렸으면 그 칸까지 (숨 쉬느라 일찍 끊긴 음을 짧게 적지 않게)
        return (isStart ? Math.round(pos - 0.1) : Math.ceil(pos - 0.3)) * snap;
      }
      const g = quantizeFrac(Math.max(-0.5, f), grid);
      return Math.round((k - barStart + g) * unit);
    };
    let q = notes.map((n) => {
      const start = toQ(n.t, true);
      const end = toQ(n.t + n.d, false);
      return { start, dur: Math.max(snap || 1, end - start), p: n.p, a: n.a, t: n.t, e: n.t + n.d };
    }).filter((n) => n.start >= 0);
    if (snap) { // 같은 칸에 두 음이 오면 더 긴(센) 음 하나만
      q.sort((a, b) => a.start - b.start || (b.e - b.t) * (b.a || 1) - (a.e - a.t) * (a.a || 1));
      q = q.filter((n, i) => i === 0 || n.start !== q[i - 1].start);
    }
    if (opts.legato) { // 한 가락: 다음 음까지의 짧은 틈은 앞 음을 늘려 메운다
      q.sort((a, b) => a.start - b.start);
      const beatSec = median(B.slice(1).map((b, i) => b - B[i])) || 0.6;
      for (let i = 0; i + 1 < q.length; i++) {
        const gap = q[i + 1].start - (q[i].start + q[i].dur);
        // 박자 칸에 맞춘 노래: 실제로 쉰 시간이 한 박의 ¾보다 짧으면 쉼표가 아니라 음을 늘린 것 (숨, 자음)
        // (칸 = 고른 박자 칸. 칸의 60%보다 짧은 쉼은 음에 넣고, 그보다 길게 쉬면 쉼표)
        const fill = snap ? q[i + 1].t - q[i].e < Math.max(0.12, 0.6 * (snap / unit) * beatSec) : gap <= unit / 2;
        if (q[i + 1].start > q[i].start && gap > 0 && fill) q[i].dur = q[i + 1].start - q[i].start;
        if (q[i].start + q[i].dur > q[i + 1].start) q[i].dur = Math.max(snap || 1, q[i + 1].start - q[i].start);
      }
    }
    q.forEach((n) => { delete n.t; delete n.e; });
    const ibis = B.slice(barStart).slice(1).map((b, i) => b - B[barStart + i]);
    const ibi = median(ibis) || ibi0;
    const bpm = opts.bpm ? Math.round(opts.bpm) : Math.round((60 / ibi) * (compound ? 1.5 : 4 / beatType)); // 직접 넣은 빠르기는 그대로
    return { q, bpm, beats, beatType, measureLen: (beats * 16) / beatType, beatTimes: B, barStart, compound };
  }

  SA.rhythm = { tatumInfo, choosePeriod, normalize, align, envelopeFromModel, envelopeFromNotes, estimatePeriod, trackBeats, frameTime };
})();
