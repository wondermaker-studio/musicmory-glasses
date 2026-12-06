/* Musicmory 안경 화면 (Meta Ray-Ban Display 웹앱, 600×600)
   Neural Band 동작은 키보드 이벤트로 들어온다: 스와이프 = ← → ↑ ↓, 집기 = Enter.
   ◀ ▶ 파트(구간) 이동 · 집기 재생/멈춤 · ▲ 메뉴 · ▼ 공연 모드(악보만)
   넘기기: 스크롤(지금 줄을 위에 두고 줄마다 올라감) / 페이지(한 화면씩 넘김) — 메뉴에서 고른다.
   악보는 휴대폰 Musicmory의 "안경으로 보내기" 링크(#s=…)로 받아 이 기기에 저장해 둔다. */
(function () {
  'use strict';
  const SA = window.SA;
  const core = SA.core, tools = SA.tools, audio = SA.audio;
  const $ = (id) => document.getElementById(id);
  const VERSION = 'glasses v5';

  /* ---------- 글자 (영어 기본, 한국어) ---------- */
  const TXT = {
    en: {
      play: 'Play', pause: 'Pause', menu: 'Menu', bar: 'Bar', page: 'Page',
      turn: 'Turn pages', scroll: 'Scroll', pageMode: 'Page by page', perf: 'Performance mode',
      song: 'Song', tempo: 'Tempo', metro: 'Metronome', clickVol: 'Click volume', acc: 'Chords + bass', key: 'Key', size: 'Score size',
      viewMode: 'Show', viewScore: 'Score', viewLyrics: 'Chords + lyrics', input: 'Input test', del: 'Remove this song', close: 'Close',
      on: 'On', off: 'Off', small: 'Small', medium: 'Medium', large: 'Large',
      menuKeys: '▲▼ choose · ◀▶ change · pinch = OK',
      hint: '◀ ▶ parts · pinch play\n▲ menu · ▼ performance mode',
      perfOn: 'Performance mode\n▼ to show chords', perfOff: 'Chords shown',
      added: 'Added: {t}', removed: 'Removed', noSong: 'No song yet. In Musicmory on your phone, tap 👓 Glasses above a score.',
      lastKey: 'last: {k}', partPick: 'Parts: ← → choose · ○ go', demo: 'Demo', end: 'Last part', start: 'First part',
      hum: 'Create: hum → score', music: 'Create: music → score',
      humTitle: 'Hum or sing', musicTitle: 'Listening to the music', recHint: 'Pinch to finish\nSwipe ▲ to cancel',
      writing: 'Writing the score…', loadingModel: 'Getting ready…', myMelody: 'My melody', heard: 'Heard music',
      done: 'Done: {n} notes · ♩{bpm}', noMic: 'The glasses did not allow the microphone.\nRecord on your phone (Create), then Send to glasses.',
      noNotes: 'No notes heard. Try again closer or louder.', failed: 'Could not write a score from that.', tooShort: 'Too short. Record at least 2 seconds.',
      pinchBack: 'Pinch to go back',
      openSong: 'Open another song', songsTitle: 'Songs', songsKeys: '▲▼ choose · pinch = open · ◀ back',
      onlyOne: 'Only this song is on the glasses.\nOn your phone, tap 👓 Glasses above a score.',
      create: 'Create a score', onPhone: 'on phone',
      createInfo: 'The glasses have no microphone for apps.\nCreate on your phone (Create → record),\nthen tap 👓 Glasses above the score.',
    },
    ko: {
      play: '재생', pause: '멈춤', menu: '메뉴', bar: '마디', page: '페이지',
      turn: '넘기기', scroll: '스크롤', pageMode: '페이지 넘김', perf: '공연 모드',
      song: '곡', tempo: '템포', metro: '메트로놈', clickVol: '메트로놈 소리', acc: '코드·베이스 반주', key: '조', size: '악보 크기',
      viewMode: '보기', viewScore: '악보', viewLyrics: '코드·가사', input: '입력 테스트', del: '이 곡 지우기', close: '닫기',
      on: '켜짐', off: '꺼짐', small: '작게', medium: '보통', large: '크게',
      menuKeys: '▲▼ 고르기 · ◀▶ 바꾸기 · 집기 = 확인',
      hint: '◀ ▶ 파트 이동 · 집기 재생\n▲ 메뉴 · ▼ 공연 모드',
      perfOn: '공연 모드\n▼ 하면 코드가 다시 보여요', perfOff: '코드 보이기',
      added: '추가됨: {t}', removed: '지웠어요', noSong: '아직 곡이 없어요. 휴대폰 Musicmory 악보 위 👓 안경 버튼을 누르세요.',
      lastKey: '마지막: {k}', partPick: '파트: ← → 고르기 · ○ 이동', demo: '예시', end: '마지막 파트', start: '첫 파트',
      hum: '만들기: 흥얼거림 → 악보', music: '만들기: 들리는 음악 → 악보',
      humTitle: '흥얼거리거나 노래하세요', musicTitle: '음악을 듣고 있어요', recHint: '집기 = 끝내기\n▲ 스와이프 = 취소',
      writing: '악보를 쓰는 중…', loadingModel: '준비하는 중…', myMelody: '내 멜로디', heard: '들은 음악',
      done: '완성: 음표 {n}개 · ♩{bpm}', noMic: '안경이 마이크 사용을 허락하지 않았어요.\n휴대폰 만들기에서 녹음한 뒤 안경으로 보내 주세요.',
      noNotes: '들린 음이 없어요. 더 가까이, 더 크게 해 보세요.', failed: '악보로 만들지 못했어요.', tooShort: '너무 짧아요. 2초 이상 녹음해 주세요.',
      pinchBack: '집기 = 돌아가기',
      openSong: '다른 곡 열기', songsTitle: '곡 목록', songsKeys: '▲▼ 고르기 · 집기 = 열기 · ◀ 뒤로',
      onlyOne: '안경에 이 곡만 있어요.\n휴대폰 악보 위 👓 안경 버튼으로 더 보내 주세요.',
      create: '악보 만들기', onPhone: '휴대폰에서',
      createInfo: '안경은 앱이 마이크를 쓸 수 없어요.\n휴대폰 만들기에서 녹음한 뒤\n악보 위 👓 안경 버튼으로 보내 주세요.',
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
  const prefs = Object.assign({ metro: false, clickVol: 0.7, acc: false, size: 1, view: 'score', turn: 'page', perf: false, hinted: false }, store.get('prefs', {}));
  if (!prefs.v4) { prefs.turn = 'page'; prefs.v4 = true; store.set('prefs', prefs); } // 기본은 페이지 넘김 (한 화면씩, 잘린 줄 없이)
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
    let json;
    try { json = JSON.parse(await inflate(b64urlToBytes(m[1]))); } catch (e) { throw new Error(/browser/.test(e.message) ? e.message : 'Song link is damaged.'); }
    if (json && typeof json.c === 'string' && json.c.trim()) { // 가사·코드 악보
      const cp = json.c.slice(0, 60000);
      return addSong({ id: hashId(cp), title: String(json.t || '').slice(0, 80) || 'Untitled', cp, xml: '', bpm: null, transpose: Math.max(-11, Math.min(11, json.k | 0)), sections: null });
    }
    if (!json || typeof json.x !== 'string' || !/<score-partwise/.test(json.x)) throw new Error('Song link is damaged.');
    return addSong({
      id: hashId(json.x),
      title: String(json.t || '').slice(0, 80) || 'Untitled',
      xml: json.x,
      bpm: Number(json.b) > 0 ? Number(json.b) : null,
      transpose: Math.max(-12, Math.min(12, json.k | 0)),
      sections: Array.isArray(json.s) ? json.s.filter((s) => s && s.from > 0 && s.to >= s.from).map((s) => ({ name: String(s.name || '').slice(0, 24), from: s.from | 0, to: s.to | 0 })) : null,
    });
  }
  function addSong(song) {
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
  let systems = [], pages = [], shownTop = null, sheetH = 0;
  let menuOpen = false, menuSel = 0, lastKey = '', secPick = 0, menuMode = 'main', hasMic = false;
  let csPages = [], csPage = 0; // 가사·코드 악보의 페이지
  let csParts = [], partPick = -1; // 파트(V1, C1…)와 그 페이지, 파트 고르는 중이면 고른 번호

  function toast(msg, ms) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, ms || 1800);
  }

  /* ---------- 악보 그리기 ---------- */
  const ZOOM = [0.75, 0.95, 1.18];

  async function openSong(s) {
    song = s;
    current = s.id;
    store.set('cur', current);
    const saved = store.get('song-' + s.id, {});
    transpose = saved.transpose !== undefined ? saved.transpose : s.transpose || 0;
    bpm = saved.bpm || s.bpm || null;
    await render(0);
  }

  /* ---------- 가사·코드 악보: 줄이 잘리지 않게 페이지로 나눠 보여 준다 ---------- */
  const CS_SIZE = [22, 27, 33];
  function renderChordSheet(page) {
    tl = null;
    step = -1;
    $('playhead').hidden = true;
    $('paper').hidden = true;
    $('lyricview').hidden = true;
    $('cs').hidden = false;
    const inner = $('cs-in');
    inner.style.setProperty('--cs-size', CS_SIZE[prefs.size] + 'px');
    inner.textContent = '';
    inner.appendChild(SA.leadsheet.render(song.cp, { transpose }));
    $('loading').hidden = true;
    const shorts = SA.leadsheet.partsOf(song.cp);
    csParts = shorts.map((p) => ({ short: p.short, name: p.name, page: 0, el: null }));
    $('parts').hidden = csParts.length < 2;
    // 아래쪽 파트 줄만큼 뺀 높이
    const H = ($('stage').clientHeight || 500) - ($('parts').hidden ? 0 : $('parts').offsetHeight + 4);
    const items = [];
    inner.querySelectorAll('h3, .cs-line, .cs-gap').forEach((el) => {
      const it = { top: el.offsetTop, bottom: el.offsetTop + el.offsetHeight, part: -1 };
      if (el.tagName === 'H3' && el.parentNode.dataset.part !== undefined) { it.part = +el.parentNode.dataset.part; if (csParts[it.part]) csParts[it.part].el = el; }
      items.push(it);
    });
    // 파트가 이 페이지에 다 안 들어가고 새 페이지에는 다 들어가면, 새 페이지에서 시작한다
    const partEnd = (k) => { let e = k; while (e + 1 < items.length && items[e + 1].part < 0) e++; return e; };
    csPages = [];
    let i = 0;
    while (i < items.length) {
      const top = items[i].top;
      let j = i;
      while (j + 1 < items.length) {
        const nx = items[j + 1];
        if (nx.bottom - top > H) break;
        if (nx.part >= 0) {
          const e = partEnd(j + 1);
          if (items[e].bottom - top > H && items[e].bottom - nx.top <= H) break;
        }
        j++;
      }
      if (j > i && items[j].part >= 0) j--; // 파트 이름만 페이지 끝에 남기지 않는다
      csPages.push({ top, bottom: items[j].bottom });
      for (let k = i; k <= j; k++) if (items[k].part >= 0 && csParts[items[k].part]) csParts[items[k].part].page = csPages.length - 1;
      i = j + 1;
    }
    if (!csPages.length) csPages.push({ top: 0, bottom: H });
    showChordPage(Math.max(0, Math.min(page || 0, csPages.length - 1)));
    const key = SA.leadsheet.parse(song.cp).meta.key || SA.leadsheet.guessKey(song.cp);
    $('sec').textContent = key ? SA.leadsheet.transposeKey(key, transpose) : '♪';
    $('chord-now').textContent = '';
    $('chord-next').textContent = song.title;
  }
  function showChordPage(p) {
    csPage = p;
    const pg = csPages[p], inner = $('cs-in');
    inner.style.transform = 'translateY(' + -pg.top + 'px)';
    inner.style.clipPath = 'inset(' + pg.top + 'px 0 ' + Math.max(0, inner.offsetHeight - pg.bottom) + 'px 0)';
    $('pageno').textContent = csPages.length > 1 ? p + 1 + '/' + csPages.length : '';
    renderParts();
  }
  // 지금 페이지의 파트: 페이지 맨 위가 속한 파트
  function partNow() {
    const pg = csPages[csPage];
    let cur = -1;
    csParts.forEach((x, k) => { if (x.el && x.el.offsetTop <= (pg ? pg.top + 2 : 0)) cur = k; });
    if (cur < 0) cur = csParts.findIndex((x) => x.page === csPage);
    return cur;
  }
  function renderParts() {
    const bar = $('parts');
    bar.textContent = '';
    if (csParts.length < 2) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.classList.toggle('picking', partPick >= 0);
    const now = partNow();
    csParts.forEach((x, k) => {
      const s = document.createElement('span');
      s.textContent = x.short;
      s.dataset.part = String(k);
      if (k === now) s.className = 'on';
      else if (x.page === csPage) s.className = 'vis';
      if (k === partPick) s.classList.add('sel');
      bar.appendChild(s);
    });
    const sel = bar.querySelector('.sel') || bar.querySelector('.on');
    if (sel && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, sel.offsetLeft - bar.clientWidth / 2);
  }
  function goPart(k) {
    const x = csParts[k];
    if (!x) return;
    showChordPage(x.page);
    if (x.el) { x.el.classList.add('flash'); setTimeout(() => x.el && x.el.classList.remove('flash'), 1200); }
    toast(x.short + ' · ' + x.name, 1000);
  }
  function openPartPick() {
    if (csParts.length < 2) return false;
    partPick = Math.max(0, partNow());
    renderParts();
    toast(t('partPick'), 1800);
    return true;
  }
  function partPickAction(a) {
    if (a === 'left') partPick = (partPick - 1 + csParts.length) % csParts.length;
    else if (a === 'right') partPick = (partPick + 1) % csParts.length;
    else if (a === 'ok') { const k = partPick; partPick = -1; goPart(k); return; }
    else partPick = -1; // 위·아래·뒤로: 닫기
    renderParts();
  }
  function turnChordPage(dir) {
    const p = csPage + dir;
    if (p < 0 || p >= csPages.length) { toast(dir > 0 ? t('end') : t('start'), 900); return; }
    showChordPage(p);
  }

  async function render(atStep) {
    player.pause();
    partPick = -1;
    if (song && song.cp) return renderChordSheet(atStep === 0 ? 0 : csPage);
    $('cs').hidden = true;
    $('parts').hidden = true;
    csParts = [];
    $('paper').hidden = false;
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
    // 줄 사이를 조금 좁게 (안경 화면에 한 줄이라도 더)
    const R = osmd.EngravingRules || (osmd.rules);
    if (R) { R.MinimumDistanceBetweenSystems = 4.5; R.MinSkyBottomDistBetweenSystems = 3.5; R.PageTopMargin = 2; }
    await osmd.load(xml);
    osmd.zoom = ZOOM[prefs.size] || ZOOM[1];
    osmd.render();
    recolor();
    tl = audio.buildTimeline(osmd, $('paper'), xml, info.partCount || 1);
    player.load(tl);
    if (!bpm) bpm = Math.round(tl.baseBpm);
    applyAudio();
    sections = (song.sections && song.sections.length ? song.sections : tools.autoSections(xml)).map((x, i) => Object.assign({}, x, { i }));
    if (SA.leadsheet) { const sh = SA.leadsheet.shortNames(sections.map((x) => x.name || '')); sections.forEach((x, i) => { if (SA.leadsheet.partKind(x.name || '')) x.short = sh[i]; }); }
    lyricsByMeasure = measureLyrics(xml);
    buildStarts();
    buildSystems();
    $('loading').hidden = true;
    shownTop = null;
    setStep(Math.max(0, Math.min(atStep || 0, tl.steps.length - 1)));
    player.pos = Math.max(0, step);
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

  /* ---------- 줄(시스템)과 페이지 ---------- */
  // 커서 위치로 악보의 줄을 찾는다. 줄의 영역은 위 줄과의 가운데부터 아래 줄과의 가운데까지 (코드 기호와 가사가 같이 들어간다).
  function buildSystems() {
    const list = [];
    tl.steps.forEach((s) => {
      let sys = list.find((x) => Math.abs(x.y - s.y) < 6);
      if (!sys) { sys = { y: s.y, h: s.h }; list.push(sys); }
      else sys.h = Math.max(sys.h, s.h);
    });
    list.sort((a, b) => a.y - b.y);
    const svg = $('sheet').querySelector('svg');
    sheetH = svg ? svg.getBoundingClientRect().height : list.length ? list[list.length - 1].y + 200 : 0;
    list.forEach((sys, i) => {
      const prev = list[i - 1], next = list[i + 1];
      sys.top = prev ? (prev.y + prev.h + sys.y) / 2 : 0;
      sys.bottom = next ? (sys.y + sys.h + next.y) / 2 : sheetH;
    });
    systems = list;
    buildPages();
  }
  function buildPages() {
    const H = $('stage').clientHeight || 500;
    pages = [];
    let i = 0;
    while (i < systems.length) {
      const top = systems[i].top;
      let j = i;
      while (j + 1 < systems.length && systems[j + 1].bottom - top <= H) j++;
      pages.push({ top, first: i, last: j });
      i = j + 1;
    }
  }
  const systemOf = (s) => {
    let best = 0, d = Infinity;
    systems.forEach((x, i) => { const dd = Math.abs(x.y - s.y); if (dd < d) { d = dd; best = i; } });
    return best;
  };
  const pageOf = (si) => Math.max(0, pages.findIndex((p) => si >= p.first && si <= p.last));

  /* ---------- 파트(구간) ---------- */
  const measureNo = (s) => (s && tl.measures[s.mIdx] ? tl.measures[s.mIdx].n + 1 : 1);
  const sectionOf = (n) => sections.find((x) => n >= x.from && n <= x.to) || null;
  // 실제 연주 순서(도돌이표 펼침)에서 파트가 시작되는 step 목록
  function buildStarts() {
    starts = [];
    let prev = null;
    tl.steps.forEach((s, i) => {
      const sec = sectionOf(measureNo(s));
      const key = sec ? sec.i : -1;
      if (key !== prev) { starts.push({ i, sec }); prev = key; }
    });
  }
  const secLabel = (sec) => (sec ? (sec.short ? sec.short + ' · ' : (sec.i + 1) + ' · ') + sec.name : '');
  function goTo(i) {
    player.seek(i);
    if (!player.playing) setStep(i);
  }
  function jumpSection(dir) {
    if (!tl || !tl.steps.length) return;
    const cur = Math.max(0, step);
    let k = -1;
    starts.forEach((s, j) => { if (s.i <= cur) k = j; });
    let target;
    if (dir > 0) target = starts[k + 1];
    else {
      // 파트를 시작하고 조금 지났으면 그 파트 처음으로, 막 시작했으면 앞 파트로
      const here = starts[k];
      const near = here && tl.steps[cur].t - tl.steps[here.i].t < 1.5;
      target = near ? starts[k - 1] : here;
    }
    if (!target) { toast(dir > 0 ? t('end') : t('start'), 900); return; }
    goTo(target.i);
    if (target.sec) toast(secLabel(target.sec), 1100);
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
    $('sec').textContent = sec ? secLabel(sec) : String(n);
    const c = chordAround(s.q);
    $('chord-now').textContent = c.now ? c.now.name : '';
    $('chord-next').textContent = c.next ? c.next.name : '';

    // 재생 위치 표시: 가는 세로줄 하나만
    const ph = $('playhead');
    ph.hidden = false;
    ph.style.left = s.x + s.w / 2 - 1 + 'px';
    ph.style.top = s.y - 6 + 'px';
    ph.style.height = s.h + 12 + 'px';

    // 넘기기: 스크롤이면 지금 줄을 맨 위로, 페이지면 지금 줄이 들어 있는 페이지로
    const si = systemOf(s);
    let top, label = '';
    if (prefs.turn === 'page' && pages.length) {
      const pi = pageOf(si);
      top = pages[pi].top;
      label = pages.length > 1 ? pi + 1 + '/' + pages.length : '';
    } else {
      top = systems[si] ? systems[si].top : 0;
    }
    // 페이지 넘김: 이 페이지에 다 들어가는 줄까지만 보이고, 잘린 다음 줄은 가린다 (다음 페이지 맨 위에 나온다)
    const paperEl = $('paper');
    if (prefs.turn === 'page' && pages.length) {
      const pg = pages[pageOf(si)], last = systems[pg.last];
      const cut = Math.max(0, sheetH - (last ? last.bottom : sheetH));
      paperEl.style.clipPath = 'inset(' + Math.max(0, top) + 'px 0 ' + cut + 'px 0)';
    } else paperEl.style.clipPath = '';
    if (shownTop === null || Math.abs(top - shownTop) > 1) {
      const paper = $('paper');
      paper.classList.toggle('smooth', prefs.turn !== 'page' && shownTop !== null);
      paper.style.transform = 'translateY(' + -top + 'px)';
      shownTop = top;
    }
    $('pageno').textContent = label;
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
    $('lv-chords').textContent = chordsInMeasure(s.mIdx);
    $('lv-words').textContent = lyricsByMeasure[n - 1] || '';
    const nm = tl.measures[s.mIdx + 1];
    $('lv-chords2').textContent = nm ? chordsInMeasure(s.mIdx + 1) : '';
    $('lv-words2').textContent = nm ? lyricsByMeasure[nm.n] || '' : '';
  }

  function applyLayout() {
    $('app').classList.toggle('perf', !!prefs.perf);
    if (song && song.cp) { $('lyricview').hidden = true; $('pageno').hidden = false; renderChordSheet(csPage); return; }
    const lyr = prefs.view === 'lyrics';
    $('lyricview').hidden = !lyr;
    $('paper').style.visibility = lyr ? 'hidden' : '';
    $('pageno').hidden = lyr;
    if (tl) {
      buildPages(); // 화면 높이가 바뀌면 페이지도 다시 나눈다
      shownTop = null;
      if (step >= 0) setStep(step);
    }
  }

  /* ---------- 소리 ---------- */
  function applyAudio() {
    if (!tl) return;
    player.metronome = !!prefs.metro;
    player.setMix({ melody: 0.9, click: prefs.clickVol, chords: 0.55, bass: 0.7 }, { chords: !!prefs.acc, bass: !!prefs.acc, drums: false });
    player.setSpeed(bpm / (tl.baseBpm || 100));
  }
  function saveSongState() {
    if (song) store.set('song-' + song.id, { transpose, bpm });
  }
  player.onStep = (i) => { if (i >= 0) setStep(i); };
  player.onState = (playing) => { $('state').classList.toggle('on', playing); };
  function togglePlay() {
    if (!tl) return;
    if (player.playing) player.pause();
    else {
      player.pos = step >= tl.steps.length - 1 ? 0 : Math.max(0, step);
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
    const items = [{ id: 'songs', label: t('openSong'), value: idx + 1 + ' / ' + list.length }];
    if (song && song.cp) { // 가사·코드 악보: 조옮김과 글자 크기만
      const k = SA.leadsheet.parse(song.cp).meta.key || SA.leadsheet.guessKey(song.cp);
      items.push(
        { id: 'key', label: t('key'), value: (k ? SA.leadsheet.transposeKey(k, transpose) : '') + (transpose ? ' (' + (transpose > 0 ? '+' : '') + transpose + ')' : k ? '' : '0'), adj: true },
        { id: 'size', label: t('size'), value: [t('small'), t('medium'), t('large')][prefs.size], adj: true },
        { id: 'perf', label: t('perf'), value: prefs.perf ? t('on') : t('off') },
        { id: 'song', label: t('song'), value: song.title, adj: list.length > 1 },
        { id: 'del', label: t('del'), value: '' },
        { id: 'close', label: t('close'), value: '' },
      );
      return items;
    }
    // 안경 웹앱은 마이크를 쓸 수 없다 (Meta 정책). 마이크가 있는 기기에서만 바로 만들기를 보인다.
    if (hasMic) items.push({ id: 'hum', label: t('hum'), value: '' }, { id: 'music', label: t('music'), value: '' });
    else items.push({ id: 'create', label: t('create'), value: t('onPhone') });
    items.push(
      { id: 'turn', label: t('turn'), value: prefs.turn === 'page' ? t('pageMode') : t('scroll'), adj: true },
      { id: 'perf', label: t('perf'), value: prefs.perf ? t('on') : t('off') },
      { id: 'tempo', label: t('tempo'), value: '♩ ' + bpm, adj: true },
      { id: 'metro', label: t('metro'), value: prefs.metro ? t('on') : t('off') },
      { id: 'clickVol', label: t('clickVol'), value: Math.round(prefs.clickVol * 100) + '%', adj: true },
      { id: 'song', label: t('song'), value: (list[idx] && (list[idx].demo ? t('demo') + ' · ' : '') + list[idx].title) || '', adj: list.length > 1 },
      { id: 'size', label: t('size'), value: [t('small'), t('medium'), t('large')][prefs.size], adj: true },
      { id: 'key', label: t('key'), value: keyLabel(), adj: true },
      { id: 'acc', label: t('acc'), value: prefs.acc ? t('on') : t('off') },
      { id: 'view', label: t('viewMode'), value: prefs.view === 'lyrics' ? t('viewLyrics') : t('viewScore') },
      { id: 'input', label: t('input'), value: lastKey ? t('lastKey', { k: lastKey }) : '—' },
    );
    if (song && !song.demo) items.push({ id: 'del', label: t('del'), value: '' });
    items.push({ id: 'close', label: t('close'), value: '' });
    return items;
  }
  function renderMenu() {
    const el = $('menu');
    el.textContent = '';
    const h = document.createElement('h2');
    h.textContent = 'Musicmory · ' + t('menu') + ' · ' + VERSION;
    el.appendChild(h);
    if (menuMode === 'songs') h.textContent = t('songsTitle') + ' · ' + songs().length;
    const items = menuMode === 'songs' ? songItems() : menuItems();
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
    keys.textContent = t(menuMode === 'songs' ? 'songsKeys' : 'menuKeys');
    el.appendChild(keys);
  }
  // 곡 목록: 안경에 저장된 곡들 (휴대폰에서 보낸 순서, 최근 것이 위)
  function songItems() {
    return songs().map((x) => ({ id: 'open', song: x, label: (x.demo ? t('demo') + ' · ' : '') + x.title, value: song && x.id === song.id ? '▶' : '' }))
      .concat([{ id: 'back', label: '◀ ' + t('menu'), value: '' }]);
  }
  function openSongList() {
    menuMode = 'songs';
    const list = songs();
    menuSel = Math.max(0, list.findIndex((x) => song && x.id === song.id));
    renderMenu();
    if (list.length < 2) toast(t('onlyOne'), 3200);
  }
  async function songListAction(a) {
    const items = songItems(), n = items.length;
    if (a === 'up') { menuSel = (menuSel - 1 + n) % n; renderMenu(); }
    else if (a === 'down') { menuSel = (menuSel + 1) % n; renderMenu(); }
    else if (a === 'left' || a === 'back' || (a === 'ok' && items[menuSel].id === 'back')) { menuMode = 'main'; menuSel = 0; renderMenu(); }
    else if (a === 'ok') {
      const it = items[menuSel];
      closeMenu();
      if (it.song && (!song || it.song.id !== song.id)) { await openSong(it.song); toast(it.song.title, 1400); }
    }
  }
  function openMenu() {
    menuOpen = true;
    menuMode = 'main';
    menuSel = 0;
    $('menu').hidden = false;
    renderMenu();
  }
  function closeMenu() {
    menuOpen = false;
    menuMode = 'main';
    $('menu').hidden = true;
  }
  async function menuChange(dir, press) {
    const it = menuItems()[menuSel];
    if (!it) return;
    switch (it.id) {
      case 'turn': prefs.turn = prefs.turn === 'page' ? 'scroll' : 'page'; savePrefs(); applyLayout(); break;
      case 'perf': prefs.perf = !prefs.perf; savePrefs(); applyLayout(); break;
      case 'song': {
        const list = songs();
        if (list.length < 2) break;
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
      case 'clickVol': {
        if (!dir) break;
        prefs.clickVol = Math.max(0, Math.min(1, Math.round((prefs.clickVol + dir * 0.1) * 10) / 10));
        applyAudio(); savePrefs();
        const ctx = audio.audioCtx();
        if (!player.playing) audio.playClick(ctx, ctx.destination, ctx.currentTime + 0.02, 2, player.clickSound, prefs.clickVol * 0.8);
        break;
      }
      case 'acc': prefs.acc = !prefs.acc; applyAudio(); savePrefs(); break;
      case 'key':
        if (!dir) break;
        transpose = Math.max(-11, Math.min(11, transpose + dir));
        saveSongState();
        await render(step);
        break;
      case 'view': prefs.view = prefs.view === 'lyrics' ? 'score' : 'lyrics'; savePrefs(); applyLayout(); break;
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
      case 'songs': if (press || dir > 0) openSongList(); return;
      case 'create': if (press) toast(t('createInfo'), 5000); return;
      case 'hum': case 'music': if (press) { closeMenu(); startCreate(it.id).catch((e) => recMessage(t('failed') + ' (' + (e && e.message) + ')')); } return;
      case 'close': if (press) closeMenu(); return;
      default: break;
    }
    if (menuOpen) renderMenu();
  }


  /* ---------- 만들기: 흥얼거림 / 들리는 음악 → 악보 (안경 마이크) ---------- */
  let rec = null; // { kind, recorder, t0, timer, state: 'rec'|'busy'|'msg' }
  function recScreen(state, title, time, hint) {
    $('rec').hidden = false;
    $('rec-dot').className = 'rec-dot ' + (state === 'rec' ? 'live' : state === 'busy' ? 'busy' : 'idle');
    $('rec-title').textContent = title || '';
    $('rec-time').textContent = time || '';
    $('rec-hint').textContent = hint || '';
  }
  function closeRec() {
    if (rec && rec.timer) clearInterval(rec.timer);
    rec = null;
    $('rec').hidden = true;
  }
  function recMessage(text) {
    if (rec && rec.timer) clearInterval(rec.timer);
    rec = { state: 'msg' };
    recScreen('msg', '', '', text + '\n\n' + t('pinchBack'));
  }
  async function startCreate(kind) {
    player.pause();
    const recorder = new SA.listen.Recorder();
    rec = { kind, recorder, state: 'starting', t0: 0 };
    recScreen('busy', t(kind === 'hum' ? 'humTitle' : 'musicTitle'), '', '');
    try {
      await recorder.start();
    } catch (e) {
      recMessage(t('noMic'));
      return;
    }
    if (!rec || rec.recorder !== recorder) { recorder.stop(); return; } // 기다리는 사이 취소됨
    rec.state = 'rec';
    rec.t0 = Date.now();
    const tick = () => {
      const sec = Math.floor((Date.now() - rec.t0) / 1000);
      recScreen('rec', t(kind === 'hum' ? 'humTitle' : 'musicTitle'), Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'), t('recHint'));
      if (sec >= 180) finishCreate(); // 3분이면 자동으로 끝낸다
    };
    tick();
    rec.timer = setInterval(tick, 250);
  }
  async function cancelCreate() {
    const r = rec;
    closeRec();
    if (r && r.recorder) { try { await r.recorder.stop(); } catch (e) { /* 이미 멈춤 */ } }
  }
  async function finishCreate() {
    const r = rec;
    if (!r || r.state !== 'rec') return;
    clearInterval(r.timer);
    r.state = 'busy';
    const secs = (Date.now() - r.t0) / 1000;
    const blob = await r.recorder.stop();
    if (!blob || secs < 2) { recMessage(t('tooShort')); return; }
    recScreen('busy', t('writing'), '', '');
    try {
      const stamp = new Date().toLocaleString(lang === 'ko' ? 'ko-KR' : 'en-US', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      let res, xml;
      if (r.kind === 'hum') {
        // 노래·흥얼거림은 가벼운 음높이 추적으로 (안경에서 빠르게)
        const { pcm, sampleRate } = await SA.listen.decodeFile(blob);
        res = await SA.listen.transcribe(pcm, sampleRate, { beats: 4, beatType: 4, title: t('myMelody') + ' ' + stamp },
          (p) => recScreen('busy', t('writing'), Math.round(p * 100) + '%', ''));
        xml = core.modelToMusicXml(res.model);
      } else {
        res = await SA.hear.transcribe(blob, { mode: 'auto', bpm: 0, beats: 0, beatType: 0, title: t('heard') + ' ' + stamp },
          (st, p) => recScreen('busy', st === 'model' ? t('loadingModel') : t('writing'), p ? Math.round(p * 100) + '%' : '', ''));
        xml = core.modelToMusicXml(res.model);
      }
      try { if (!r.kind || r.kind === 'hum' || res.mode === 'melody') xml = tools.harmonize(xml, 'triads'); } catch (e) { /* 코드 없이 */ }
      const s = { id: hashId(xml), title: res.model.title || t('myMelody'), xml, bpm: res.bpm || null, transpose: 0, sections: null };
      library.unshift(s);
      library = library.slice(0, 30);
      store.set('lib', library);
      closeRec();
      await openSong(s);
      toast(t('done', { n: res.notes, bpm: res.bpm }), 2600);
    } catch (e) {
      const m = e && e.message;
      recMessage(m === 'err.noVoice' || m === 'err.noNotesHeard' ? t('noNotes') : t('failed') + (m && !/^err\./.test(m) ? '\n(' + m + ')' : ''));
    }
  }

  /* ---------- 입력: Neural Band / 안경 터치 / 키보드 ---------- */
  const KEYMAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok', ' ': 'ok', Escape: 'back', Backspace: 'back', GoBack: 'back', BrowserBack: 'back' };
  async function onAction(a) {
    if (rec) {
      if (rec.state === 'rec') { if (a === 'ok') await finishCreate(); else if (a === 'up' || a === 'back') await cancelCreate(); }
      else if (rec.state === 'starting' && (a === 'up' || a === 'back')) closeRec();
      else if (rec.state === 'msg' && (a === 'ok' || a === 'back' || a === 'up')) closeRec();
      return;
    }
    if (menuOpen && menuMode === 'songs') { await songListAction(a); return; }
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
    if (song && song.cp && partPick >= 0) { partPickAction(a); return; }
    if (song && song.cp && (a === 'ok' || a === 'left' || a === 'right')) { turnChordPage(a === 'left' ? -1 : 1); return; }
    if (song && song.cp && a === 'down' && openPartPick()) return;
    if (a === 'ok') togglePlay();
    else if (a === 'left') jumpSection(-1);
    else if (a === 'right') jumpSection(1);
    else if (a === 'up') openMenu();
    else if (a === 'down') {
      prefs.perf = !prefs.perf;
      savePrefs();
      applyLayout();
      toast(prefs.perf ? t('perfOn') : t('perfOff'), 1300);
    }
  }
  let busy = false;
  window.addEventListener('keydown', (e) => {
    lastKey = e.key + (e.code && e.code !== e.key ? ' / ' + e.code : '');
    const a = KEYMAP[e.key];
    if (!a) { if (menuOpen) renderMenu(); return; }
    if (a === 'back' && !menuOpen && !rec) return; // 밖으로 나가는 동작은 안경에 맡긴다
    e.preventDefault();
    if (busy || e.repeat) return;
    busy = true;
    Promise.resolve(onAction(a)).catch((err) => showErr('⚠ ' + (err && err.message))).finally(() => { busy = false; });
  });
  $('parts').addEventListener('click', (e) => { const sp = e.target.closest('span[data-part]'); if (sp) { partPick = -1; goPart(+sp.dataset.part); } });
  // 혹시 무엇이 포커스를 가져가도 키가 이 화면으로 오게
  document.addEventListener('focusin', (e) => { if (e.target && e.target.blur && e.target !== document.body) e.target.blur(); });

  /* ---------- 시작 ---------- */
  async function probeMic() {
    try {
      const md = navigator.mediaDevices;
      if (!md || !md.getUserMedia || !md.enumerateDevices) return false;
      return (await md.enumerateDevices()).some((d) => d.kind === 'audioinput');
    } catch (e) { return false; }
  }
  async function start() {
    hasMic = await probeMic();
    let added = null;
    try { added = await readLink(); } catch (e) { showErr('⚠ ' + e.message); }
    $('app').classList.toggle('perf', !!prefs.perf);
    const list = songs();
    const first = (added && added.song) || list.find((x) => x.id === current) || list[0];
    await openSong(first);
    applyLayout();
    if (added && added.isNew) toast(t('added', { t: added.song.title }), 2400);
    else if (!library.length) toast(t('noSong'), 4200);
    else if (!prefs.hinted) toast(t('hint'), 3500);
    if (!prefs.hinted && (library.length || added)) { prefs.hinted = true; savePrefs(); }
    if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
  }

  window.SA.glasses = {
    get timeline() { return tl; }, get step() { return step; }, get song() { return song; }, get bpm() { return bpm; }, get transpose() { return transpose; },
    get sections() { return sections; }, get pages() { return pages; }, get systems() { return systems; }, get shownTop() { return shownTop; },
    player, prefs, onAction, get csParts() { return csParts; }, get csPages() { return csPages; }, get csPage() { return csPage; }, get partPick() { return partPick; }, goPart, get menuOpen() { return menuOpen; }, get menuMode() { return menuMode; }, get hasMic() { return hasMic; }, get rec() { return rec; }, get library() { return library; },
  };
  start().catch((e) => { showErr('⚠ ' + (e && e.message)); $('loading').textContent = String(e && e.message); });
})();
