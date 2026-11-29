/* Musicmory 안경 화면 (Meta Ray-Ban Display 웹앱, 600×600)
   Neural Band 동작은 키보드 이벤트로 들어온다: 스와이프 = ← → ↑ ↓, 집기 = Enter.
   악보는 휴대폰 Musicmory의 "안경으로 보내기" 링크(#s=…)로 받아 이 기기에 저장해 둔다. */
(function () {
  'use strict';
  const SA = window.SA;
  const core = SA.core, tools = SA.tools, audio = SA.audio;
  const $ = (id) => document.getElementById(id);

  /* ---------- 글자 (영어 기본, 한국어) ---------- */
  const TXT = {
    en: {
      section: 'Section', play: 'Play', pause: 'Pause', menu: 'Menu', view: 'View', bar: 'Bar',
      song: 'Song', tempo: 'Tempo', metro: 'Metronome', clickVol: 'Click volume', acc: 'Chords + bass', key: 'Key', size: 'Score size',
      viewMode: 'View', viewScore: 'Score', viewLyrics: 'Chords + lyrics', input: 'Input test', del: 'Remove this song', close: 'Close',
      on: 'On', off: 'Off', small: 'Small', medium: 'Medium', large: 'Large',
      menuKeys: '▲▼ choose · ◀▶ change · pinch = OK',
      added: 'Added: {t}', removed: 'Removed', noSong: 'No song yet. In Musicmory on your phone: Tools → Send to glasses.',
      lastKey: 'last: {k}', demo: 'Demo',
    },
    ko: {
      section: '구간', play: '재생', pause: '멈춤', menu: '메뉴', view: '보기', bar: '마디',
      song: '곡', tempo: '템포', metro: '메트로놈', clickVol: '메트로놈 소리', acc: '코드·베이스 반주', key: '조', size: '악보 크기',
      viewMode: '보기', viewScore: '악보', viewLyrics: '코드·가사', input: '입력 테스트', del: '이 곡 지우기', close: '닫기',
      on: '켜짐', off: '꺼짐', small: '작게', medium: '보통', large: '크게',
      menuKeys: '▲▼ 고르기 · ◀▶ 바꾸기 · 집기 = 확인',
      added: '추가됨: {t}', removed: '지웠어요', noSong: '아직 곡이 없어요. 휴대폰 Musicmory에서 도구 → 안경으로 보내기.',
      lastKey: '마지막: {k}', demo: '예시',
    },
  };
  const lang = /^ko/i.test(navigator.language || '') ? 'ko' : 'en';
  const t = (k, vars) => {
    let s = (TXT[lang][k] !== undefined ? TXT[lang][k] : TXT.en[k]) || k;
    if (vars) Object.keys(vars).forEach((v) => { s = s.replace('{' + v + '}', vars[v]); });
    return s;
  };

  /* ---------- 화면에 오류 보이기 (안경에는 개발자 도구가 없다) ---------- */
  function showErr(msg) {
    const el = $('err');
    el.hidden = false;
    el.textContent = (el.textContent + '\n' + msg).trim().split('\n').slice(-4).join('\n');
  }
  window.addEventListener('error', (e) => showErr('⚠ ' + (e.message || e.error)));
  window.addEventListener('unhandledrejection', (e) => showErr('⚠ ' + ((e.reason && e.reason.message) || e.reason)));

  /* ---------- 저장 ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('mmg-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mmg-' + k, JSON.stringify(v)); } catch (e) { /* 저장 공간이 없으면 이번만 */ } },
  };
  const prefs = Object.assign({ metro: false, clickVol: 0.7, acc: false, size: 1, view: 'score' }, store.get('prefs', {}));
  const savePrefs = () => store.set('prefs', prefs);
  let library = store.get('lib', []); // [{ id, title, xml, bpm, transpose, sections }]
  let current = store.get('cur', null);

  /* ---------- 링크로 받은 악보 풀기 ---------- */
  function b64urlToBytes(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function inflate(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack the song link.');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  }
  function hashId(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return 's' + (h >>> 0).toString(36);
  }
  async function readLink() {
    const m = /[#&]s=([A-Za-z0-9_-]+)/.exec(location.hash || '');
    if (!m) return null;
    const json = JSON.parse(await inflate(b64urlToBytes(m[1])));
    if (!json || typeof json.x !== 'string' || !/<score-partwise/.test(json.x)) throw new Error('Song link is damaged.');
    const song = {
      id: hashId(json.x),
      title: String(json.t || '').slice(0, 80) || 'Untitled',
      xml: json.x,
      bpm: Number(json.b) > 0 ? Number(json.b) : null,
      transpose: Math.max(-12, Math.min(12, json.k | 0)),
      sections: Array.isArray(json.s) ? json.s.filter((s) => s && s.from > 0 && s.to >= s.from).map((s) => ({ name: String(s.name || '').slice(0, 24), from: s.from | 0, to: s.to | 0 })) : null,
    };
    const old = library.findIndex((x) => x.id === song.id);
    const isNew = old < 0;
    if (old >= 0) library.splice(old, 1);
    library.unshift(song);
    library = library.slice(0, 30);
    store.set('lib', library);
    return { song, isNew };
  }

  function demoSong() {
    const model = core.sampleModel();
    return { id: 'demo', title: model.title, xml: core.modelToMusicXml(model), bpm: null, transpose: 0, sections: null, demo: true };
  }
  const songs = () => (library.length ? library : [demoSong()]);

  /* ---------- 상태 ---------- */
  const player = new audio.Player();
  let osmd = null, tl = null, song = null, sections = [], starts = [], lyricsByMeasure = [], step = -1, bpm = 100, transpose = 0, fifths = 0, minor = false;
  let menuOpen = false, menuSel = 0, lastKey = '';

  function toast(msg, ms) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, ms || 2200);
  }

  /* ---------- 악보 그리기 ---------- */
  const ZOOM = [0.72, 0.9, 1.12];

  async function openSong(s, keepPos) {
    song = s;
    current = s.id;
    store.set('cur', current);
    const saved = store.get('song-' + s.id, {});
    transpose = saved.transpose !== undefined ? saved.transpose : s.transpose || 0;
    bpm = saved.bpm || s.bpm || null;
    await render(keepPos ? step : 0);
  }

  async function render(atStep) {
    player.pause();
    $('loading').hidden = false;
    $('loading').textContent = song.title;
    const xml = transpose ? core.transposeXml(song.xml, transpose) : song.xml;
    const info = core.getXmlInfo(xml);
    fifths = info.fifths; minor = info.minor;
    if (!osmd) {
      osmd = new window.opensheetmusicdisplay.OpenSheetMusicDisplay($('sheet'), {
        autoResize: false, backend: 'svg', drawTitle: false, drawSubtitle: false, drawComposer: false, drawLyricist: false,
        drawCredits: false, drawPartNames: false, drawMeasureNumbers: true, followCursor: false, drawMetronomeMarks: false,
        defaultColorMusic: '#F2F2F2', defaultColorNotehead: '#F2F2F2', defaultColorStem: '#F2F2F2', defaultColorRest: '#F2F2F2',
        defaultColorLabel: '#F2F2F2', defaultColorTitle: '#F2F2F2',
      });
    }
    osmd.setOptions({ drawPartNames: info.partCount > 1 });
    await osmd.load(xml);
    osmd.zoom = ZOOM[prefs.size] || ZOOM[1];
    osmd.render();
    recolor();
    tl = audio.buildTimeline(osmd, $('paper'), xml, info.partCount || 1);
    player.load(tl);
    if (!bpm) bpm = Math.round(tl.baseBpm);
    applyAudio();
    sections = (song.sections && song.sections.length ? song.sections : tools.autoSections(xml)).map((x, i) => Object.assign({}, x, { i }));
    lyricsByMeasure = measureLyrics(xml);
    buildStarts();
    $('title').textContent = song.title;
    $('loading').hidden = true;
    setStep(Math.max(0, Math.min(atStep || 0, tl.steps.length - 1)));
    player.pos = Math.max(0, step);
    renderHints();
  }

  // OSMD가 기본 색을 다 바꾸지 못한 줄(오선, 세로줄 등)도 밝게 칠한다.
  function recolor() {
    const svg = $('sheet').querySelector('svg');
    if (!svg) return;
    svg.querySelectorAll('[stroke="#000000"],[stroke="#000"],[stroke="black"]').forEach((e) => e.setAttribute('stroke', '#BFC4C1'));
    svg.querySelectorAll('[fill="#000000"],[fill="#000"],[fill="black"]').forEach((e) => e.setAttribute('fill', '#F2F2F2'));
    svg.querySelectorAll('rect[fill="#FFFFFF"],rect[fill="#ffffff"],rect[fill="white"]').forEach((e) => e.setAttribute('fill', 'none'));
  }

  // 마디마다 가사(첫 파트, 첫 절)를 모은다.
  function measureLyrics(xml) {
    const doc = core.parseXml(xml);
    const part = doc.querySelector('part');
    const out = [];
    if (!part) return out;
    Array.from(part.children).filter((m) => m.nodeName === 'measure').forEach((m) => {
      let text = '';
      m.querySelectorAll('note').forEach((n) => {
        const ly = Array.from(n.children).find((c) => c.nodeName === 'lyric' && (c.getAttribute('number') || '1') === '1') || Array.from(n.children).find((c) => c.nodeName === 'lyric');
        if (!ly) return;
        const w = core.textOf(ly, 'text');
        if (!w) return;
        const syl = core.textOf(ly, 'syllabic') || 'single';
        text += w + (syl === 'begin' || syl === 'middle' ? '' : ' ');
      });
      out.push(text.trim());
    });
    return out;
  }

  /* ---------- 구간 ---------- */
  const measureNo = (s) => (s && tl.measures[s.mIdx] ? tl.measures[s.mIdx].n + 1 : 1);
  const sectionOf = (n) => sections.find((x) => n >= x.from && n <= x.to) || null;
  // 실제 연주 순서(도돌이표 펼침)에서 구간이 시작되는 step 목록
  function buildStarts() {
    starts = [];
    let prev = null;
    tl.steps.forEach((s, i) => {
      const sec = sectionOf(measureNo(s));
      const key = sec ? sec.i : -1;
      if (key !== prev) { starts.push({ i, sec }); prev = key; }
    });
  }
  function jumpSection(dir) {
    if (!tl || !tl.steps.length) return;
    const cur = Math.max(0, step);
    let k = -1;
    starts.forEach((s, j) => { if (s.i <= cur) k = j; });
    let target;
    if (dir > 0) target = starts[k + 1];
    else {
      // 구간을 시작하고 조금 지났으면 그 구간 처음으로, 막 시작했으면 앞 구간으로
      const here = starts[k];
      const near = here && tl.steps[cur].t - tl.steps[here.i].t < 1.5;
      target = near ? starts[Math.max(0, k - 1)] : here;
    }
    if (!target) { toast('■', 600); return; }
    player.seek(target.i);
    if (!player.playing) setStep(target.i);
  }

  /* ---------- 위치 표시 ---------- */
  function chordAround(q) {
    const list = tl.chords;
    let now = null, next = null;
    for (let i = 0; i < list.length; i++) {
      if (list[i].q <= q + 1e-6) now = list[i];
      else { if (!now || list[i].name !== now.name) { next = list[i]; break; } }
    }
    return { now, next };
  }

  function setStep(i) {
    step = i;
    const s = tl && i >= 0 ? tl.steps[i] : null;
    if (!s) return;
    const n = measureNo(s);
    const sec = sectionOf(n);
    $('sec-letter').textContent = sec ? String(sec.i + 1) : '–';
    $('sec-name').textContent = sec ? sec.name : '';
    $('bar').textContent = t('bar') + ' ' + n + '/' + (tl.scoreMeasures || tl.measures.length);
    const c = chordAround(s.q);
    $('chord-now').textContent = c.now ? c.now.name : '';
    $('chord-next').textContent = c.next ? c.next.name : '';

    // 지금 줄이 화면 위쪽에 오도록 악보를 올린다 (다음 줄이 아래에 보인다)
    const ph = $('playhead'), band = $('band');
    ph.hidden = false; band.hidden = false;
    ph.style.left = s.x + s.w / 2 - 1 + 'px';
    ph.style.top = s.y - 6 + 'px';
    ph.style.height = s.h + 12 + 'px';
    band.style.top = s.y - 8 + 'px';
    band.style.height = s.h + 16 + 'px';
    const target = Math.max(0, s.y - 18);
    if (Math.abs((setStep._y || 0) - target) > 2) {
      setStep._y = target;
      $('paper').style.transform = 'translateY(' + -target + 'px)';
    }
    if (prefs.view === 'lyrics') renderLyricView(s, n);
  }

  function chordsInMeasure(mIdx) {
    const m = tl.measures[mIdx];
    if (!m) return '';
    const names = [];
    tl.chords.forEach((c) => { if (c.q >= m.q - 1e-6 && c.q < m.q + m.dur - 1e-6 && names[names.length - 1] !== c.name) names.push(c.name); });
    if (!names.length) { const c = chordAround(m.q).now; if (c) names.push(c.name); }
    return names.join('  ');
  }
  function renderLyricView(s, n) {
    $('lv-bar').textContent = t('bar') + ' ' + n;
    $('lv-chords').textContent = chordsInMeasure(s.mIdx);
    $('lv-words').textContent = lyricsByMeasure[n - 1] || '';
    const nm = tl.measures[s.mIdx + 1];
    $('lv-chords2').textContent = nm ? chordsInMeasure(s.mIdx + 1) : '';
    $('lv-words2').textContent = nm ? lyricsByMeasure[nm.n] || '' : '';
  }

  function applyView() {
    const lyr = prefs.view === 'lyrics';
    $('lyricview').hidden = !lyr;
    $('paper').style.visibility = lyr ? 'hidden' : '';
    if (tl && step >= 0) setStep(step);
  }

  /* ---------- 소리 ---------- */
  function applyAudio() {
    if (!tl) return;
    player.metronome = !!prefs.metro;
    player.setMix({ melody: 0.9, click: prefs.clickVol, chords: 0.55, bass: 0.7 }, { chords: !!prefs.acc, bass: !!prefs.acc, drums: false });
    player.setSpeed(bpm / (tl.baseBpm || 100));
    $('tempo').textContent = '♩' + bpm;
    $('tempo').classList.toggle('click', !!prefs.metro);
  }
  function saveSongState() {
    if (song) store.set('song-' + song.id, { transpose, bpm });
  }
  player.onStep = (i) => { if (i >= 0) setStep(i); };
  player.onState = (playing) => {
    $('state-icon').setAttribute('d', playing ? 'M6.5 5h4v14h-4zM13.5 5h4v14h-4z' : 'M7 4.5v15l13-7.5z');
    renderHints();
    if (!playing && tl && player.pos >= tl.steps.length - 1) { /* 끝까지 갔으면 다음 재생은 처음부터 */ }
  };
  function togglePlay() {
    if (!tl) return;
    if (player.playing) player.pause();
    else {
      if (step >= tl.steps.length - 1) player.pos = 0;
      else player.pos = Math.max(0, step);
      player.play();
    }
  }

  /* ---------- 메뉴 ---------- */
  const keyLabel = () => {
    const name = core.keyName(fifths, minor);
    return (minor ? name.replace(/m$/, '') + ' minor' : name) + (transpose ? ' (' + (transpose > 0 ? '+' : '') + transpose + ')' : '');
  };
  function menuItems() {
    const list = songs();
    const idx = Math.max(0, list.findIndex((x) => x.id === (song && song.id)));
    const items = [
      { id: 'song', label: t('song'), value: (list[idx] && (list[idx].demo ? t('demo') + ' · ' : '') + list[idx].title) || '', adj: list.length > 1 },
      { id: 'tempo', label: t('tempo'), value: '♩ ' + bpm, adj: true },
      { id: 'metro', label: t('metro'), value: prefs.metro ? t('on') : t('off') },
      { id: 'clickVol', label: t('clickVol'), value: Math.round(prefs.clickVol * 100) + '%', adj: true },
      { id: 'acc', label: t('acc'), value: prefs.acc ? t('on') : t('off') },
      { id: 'key', label: t('key'), value: keyLabel(), adj: true },
      { id: 'view', label: t('viewMode'), value: prefs.view === 'lyrics' ? t('viewLyrics') : t('viewScore') },
      { id: 'size', label: t('size'), value: [t('small'), t('medium'), t('large')][prefs.size], adj: true },
      { id: 'input', label: t('input'), value: lastKey ? t('lastKey', { k: lastKey }) : '—' },
    ];
    if (song && !song.demo) items.push({ id: 'del', label: t('del'), value: '' });
    items.push({ id: 'close', label: t('close'), value: '' });
    return items;
  }
  function renderMenu() {
    const el = $('menu');
    el.textContent = '';
    const h = document.createElement('h2');
    h.textContent = 'Musicmory · ' + t('menu');
    el.appendChild(h);
    const items = menuItems();
    menuSel = Math.max(0, Math.min(menuSel, items.length - 1));
    // 한 화면에 9줄까지: 고른 줄이 보이도록 잘라서 보인다
    const per = 9;
    const first = Math.max(0, Math.min(menuSel - Math.floor(per / 2), items.length - per));
    items.slice(first, first + per).forEach((it, k) => {
      const row = document.createElement('div');
      row.className = 'mi' + (first + k === menuSel ? ' sel' : '');
      const a = document.createElement('span');
      a.textContent = it.label;
      const b = document.createElement('span');
      b.className = 'v' + (it.adj ? ' adj' : '');
      b.textContent = it.value;
      row.append(a, b);
      el.appendChild(row);
    });
    const keys = document.createElement('div');
    keys.className = 'keys';
    keys.textContent = t('menuKeys');
    el.appendChild(keys);
  }
  function openMenu() {
    menuOpen = true;
    menuSel = 0;
    $('menu').hidden = false;
    renderMenu();
  }
  function closeMenu() {
    menuOpen = false;
    $('menu').hidden = true;
    renderHints();
  }
  async function menuChange(dir, press) {
    const it = menuItems()[menuSel];
    if (!it) return;
    switch (it.id) {
      case 'song': {
        const list = songs();
        if (list.length < 2 && !press) break;
        const idx = Math.max(0, list.findIndex((x) => x.id === song.id));
        const next = list[(idx + (dir || 1) + list.length) % list.length];
        if (next && next.id !== song.id) await openSong(next);
        break;
      }
      case 'tempo':
        if (!dir) break;
        bpm = Math.max(30, Math.min(300, bpm + dir * 2));
        applyAudio(); saveSongState();
        break;
      case 'metro': prefs.metro = !prefs.metro; applyAudio(); savePrefs(); break;
      case 'clickVol':
        if (!dir) break;
        prefs.clickVol = Math.max(0, Math.min(1, Math.round((prefs.clickVol + dir * 0.1) * 10) / 10));
        applyAudio(); savePrefs();
        if (!player.playing) audio.playClick(audio.audioCtx(), audio.audioCtx().destination, audio.audioCtx().currentTime + 0.02, 2, player.clickSound, prefs.clickVol * 0.8);
        break;
      case 'acc': prefs.acc = !prefs.acc; applyAudio(); savePrefs(); break;
      case 'key':
        if (!dir) break;
        transpose = Math.max(-11, Math.min(11, transpose + dir));
        saveSongState();
        await render(step);
        break;
      case 'view': prefs.view = prefs.view === 'lyrics' ? 'score' : 'lyrics'; savePrefs(); applyView(); break;
      case 'size':
        if (!dir) break;
        prefs.size = Math.max(0, Math.min(2, prefs.size + dir));
        savePrefs();
        await render(step);
        break;
      case 'del':
        if (!press) break;
        library = library.filter((x) => x.id !== song.id);
        store.set('lib', library);
        toast(t('removed'));
        await openSong(songs()[0]);
        break;
      case 'close': if (press) closeMenu(); return;
      default: break;
    }
    if (menuOpen) renderMenu();
  }

  function renderHints() {
    const el = $('hints');
    el.textContent = '';
    const parts = [['◀ ▶', t('section')], ['●', player.playing ? t('pause') : t('play')], ['▲', t('menu')], ['▼', t('view')]];
    parts.forEach(([k, v]) => {
      const span = document.createElement('span');
      const b = document.createElement('b');
      b.textContent = k + ' ';
      span.append(b, document.createTextNode(v));
      el.appendChild(span);
    });
  }

  /* ---------- 입력: Neural Band / 안경 터치 / 키보드 ---------- */
  const KEYMAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok', ' ': 'ok', Escape: 'back', Backspace: 'back', GoBack: 'back', BrowserBack: 'back' };
  async function onAction(a) {
    if (menuOpen) {
      const n = menuItems().length;
      if (a === 'up') { menuSel = (menuSel - 1 + n) % n; renderMenu(); }
      else if (a === 'down') { menuSel = (menuSel + 1) % n; renderMenu(); }
      else if (a === 'left') await menuChange(-1, false);
      else if (a === 'right') await menuChange(1, false);
      else if (a === 'ok') await menuChange(0, true);
      else if (a === 'back') closeMenu();
      return;
    }
    if (a === 'ok') togglePlay();
    else if (a === 'left') jumpSection(-1);
    else if (a === 'right') jumpSection(1);
    else if (a === 'up') openMenu();
    else if (a === 'down') { prefs.view = prefs.view === 'lyrics' ? 'score' : 'lyrics'; savePrefs(); applyView(); }
  }
  let busy = false;
  window.addEventListener('keydown', (e) => {
    lastKey = e.key + (e.code && e.code !== e.key ? ' / ' + e.code : '');
    const a = KEYMAP[e.key];
    if (!a) { if (menuOpen) renderMenu(); return; }
    if (a === 'back' && !menuOpen) return; // 밖으로 나가는 동작은 안경에 맡긴다
    e.preventDefault();
    if (busy) return;
    busy = true;
    Promise.resolve(onAction(a)).catch((err) => showErr('⚠ ' + (err && err.message))).finally(() => { busy = false; });
  });

  /* ---------- 시작 ---------- */
  async function start() {
    renderHints();
    let added = null;
    try { added = await readLink(); } catch (e) { showErr('⚠ ' + e.message); }
    const list = songs();
    const first = (added && added.song) || list.find((x) => x.id === current) || list[0];
    await openSong(first);
    applyView();
    if (added && added.isNew) toast(t('added', { t: added.song.title }), 2600);
    else if (!library.length) toast(t('noSong'), 4200);
    if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
  }

  window.SA.glasses = { get timeline() { return tl; }, get step() { return step; }, get song() { return song; }, get bpm() { return bpm; }, get transpose() { return transpose; }, get sections() { return sections; }, player, prefs, onAction, get menuOpen() { return menuOpen; } };
  start().catch((e) => { showErr('⚠ ' + (e && e.message)); $('loading').textContent = String(e && e.message); });
})();
