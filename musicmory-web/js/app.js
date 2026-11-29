/* Musicmory app: 화면과 기능 연결 */
(function () {
  'use strict';
  const { core, audio, store, i18n, tools, listen, scan, edit, exporter, arrange, hear, Ink } = window.SA;
  const t = i18n.t;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const inArtifact = !!(window.claude && window.claude.use);
  const mod = (n, m) => ((n % m) + m) % m;

  const SKINS = [
    ['mint', '#12201A', '#B4F2D3'], ['ivory', '#E9E4D6', '#345A50'], ['blue', '#0E253E', '#75C5FF'], ['white', '#F4F7F9', '#176F9B'],
    ['cobalt', '#F3F1ED', '#1D3DF5'], ['violet', '#211E2E', '#CFB8FF'], ['coral', '#2B2221', '#FFA98C'], ['amber', '#141211', '#F2A54A'],
  ];
  const METERS = ['2/4', '3/4', '4/4', '6/8', '9/8', '12/8'];
  const INK_COLORS = ['#D92D20', '#1D4ED8', '#111827', '#15803D', '#FACC15'];

  /* ---------- 기기별 설정 (이 브라우저에만 저장) ---------- */
  const prefs = {
    noteVol: 0.9, clickVol: 0.7, chordVol: 0.6, bassVol: 0.75, drumVol: 0.6, accChords: false, accBass: false, accDrums: false,
    follow: true, clickSound: 'click', zoom: window.innerWidth < 600 ? 0.7 : 1, myName: '', voices: [], voice: 'soprano', autoFit: false,
  };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem('sf-prefs') || '{}')); } catch (e) { /* 기본값 사용 */ }
  const savePrefs = () => { try { localStorage.setItem('sf-prefs', JSON.stringify(prefs)); } catch (e) { /* 무시 */ } };
  const saveKey = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 무시 */ } };

  const state = {
    xml: null,          // 원본 MusicXML
    currentXml: null,   // 조옮김이 적용된 MusicXML (화면·내보내기용)
    title: '',
    info: null,
    transpose: 0,       // 반음 수
    spell: null,        // 조표를 직접 고른 경우의 5도권 이동량 (예: D♭ 대신 C♯)
    bpm: 100,
    id: null,           // 보관함 id (예시 악보는 null)
    token: 0,           // 악보를 열 때마다 바뀌는 번호 (늦게 끝난 저장이 다른 악보에 섞이지 않게)
    generated: false,   // 우리가 만들었거나 리듬을 고친 악보 (자동 묶음표 사용)
    sample: false,
    sections: [],       // [{ id, name, from, to }] 마디 번호는 1부터, to 포함
    activeSection: null,
    loop: false,
    undo: [],           // 앞 상태의 MusicXML들
    editing: false,     // 악보 위 수정 모드
    sel: null,          // 고른 음표 위치 { mi, off }
    view: 'lead',       // 보기: 'lead'(리드시트) | 'piano'(+피아노 반주) | 'tab'(+기타 TAB)
    displayXml: null,   // 화면에 그린 MusicXML (보기에 따라 줄이 덧붙는다)
  };
  let osmd = null;
  let tl = null;
  let backend = null;
  let backendPromise = null;
  let downloads = null;
  let libList = [];
  let sharedList = [];
  let libStatus = 'starting';
  let step = -1; // 지금 표시 중인 위치
  const player = new audio.Player();
  const tuner = new audio.Tuner();
  const refTone = new audio.RefTone();
  const ink = new Ink($('ink'), $('paper'));
  const applyMix = () => player.setMix(
    { melody: prefs.noteVol, click: prefs.clickVol, chords: prefs.chordVol, bass: prefs.bassVol, drums: prefs.drumVol },
    { chords: prefs.accChords, bass: prefs.accBass, drums: prefs.accDrums },
  );
  applyMix();
  player.clickSound = prefs.clickSound;

  /* ---------- 알림 ---------- */
  let toastTimer = 0;
  function toast(msg, ms) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = !msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ms || 3200);
  }
  const errText = (e, fallback) => (e && e.message && /^err\./.test(e.message) ? t(e.message) : t(fallback));

  /* ---------- 머리글, 정보 줄 ---------- */
  const fmtTime = (sec) => { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
  const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);

  function keyNow() {
    const info = state.info || { fifths: 0, minor: false };
    const fd = typeof state.spell === 'number' ? state.spell : core.intervalFor(state.transpose, info.fifths).fifths;
    const name = core.keyName(info.fifths + fd, info.minor);
    return { fifths: core.wrapFifths(info.fifths + fd), minor: info.minor, name, label: i18n.keyLabel(name, info.minor) };
  }
  const composerLine = () => (state.info && state.info.composer ? t('by', { name: state.info.composer }) : '');

  function updateHead() {
    $('score-title').textContent = state.title || t('untitled');
    const meta = $('score-meta');
    meta.textContent = '';
    if (state.sample) {
      const pill = document.createElement('span');
      pill.className = 'pill';
      pill.textContent = t('sample');
      meta.appendChild(pill);
    }
    const bits = [];
    if (tl && tl.measures.length) {
      bits.push(t('meta.bars', { n: tl.scoreMeasures }));
      if (tl.parts.length > 1) bits.push(t('meta.parts', { n: tl.parts.length }));
    }
    meta.appendChild(document.createTextNode(bits.join(' · ')));
    $('zoom-val').textContent = Math.round(prefs.zoom * 100) + '%';
    $('bpm-val').textContent = '♩ = ' + state.bpm;
    const out = $('tr-val');
    out.textContent = keyNow().label;
    if (state.transpose) {
      const small = document.createElement('small');
      small.textContent = signed(state.transpose);
      out.appendChild(small);
    }
    const comp = $('composer');
    comp.textContent = composerLine() || (state.editing ? t('composer.add') : '');
    if (tl && tl.measures.length) {
      const sel = $('hud-time');
      const cur = tl.measures[0].beats + '/' + tl.measures[0].beatType;
      sel.textContent = '';
      METERS.concat(METERS.includes(cur) ? [] : [cur]).forEach((m) => {
        const o = document.createElement('option');
        o.value = m; o.textContent = m;
        sel.appendChild(o);
      });
      sel.value = cur;
    }
    updateHud();
  }

  function updateHud() {
    if (!tl || !tl.steps.length) return;
    const s = tl.steps[step >= 0 ? step : Math.min(player.pos, tl.steps.length - 1)];
    const m = tl.measures[s.mIdx];
    $('hud-bar').textContent = m.n + 1;
    $('hud-total').textContent = '/ ' + tl.scoreMeasures;
    $('hud-chords').hidden = !tl.chords.length;
    if (tl.chords.length) {
      let cur = null, next = null;
      for (const c of tl.chords) {
        if (c.q <= s.q + 1e-6) cur = c;
        else { next = c; break; }
      }
      $('hud-chord').textContent = cur ? cur.name : '–';
      $('hud-next').textContent = next ? next.name : '–';
    }
    const speed = state.bpm / tl.baseBpm;
    $('seek').max = tl.total;
    $('seek').value = s.t;
    $('t-now').textContent = fmtTime(s.t / speed);
    $('t-total').textContent = fmtTime(tl.total / speed);
  }

  function setStatus(key) {
    const el = $('sheet-status');
    el.textContent = key ? t(key) : '';
    el.dataset.key = key || '';
    el.hidden = !key;
  }

  /* ---------- 악보 그리기 ---------- */
  // 화면에 다시 그리고 재생 시간표를 새로 만든다. reload=false면 크기만 바뀐 경우.
  let drawnHidden = false; // 악보 화면이 가려진 채로 그려졌으면 보일 때 다시 그린다
  async function draw(reload) {
    drawnHidden = $('view-score').hidden;
    const wasPlaying = player.playing;
    const pos = player.pos;
    player.pause();
    $('playhead').hidden = true;
    $('band').hidden = true;
    closeInline();
    try {
      if (reload) {
        state.currentXml = core.transposeXml(state.xml, state.transpose, typeof state.spell === 'number' ? state.spell : undefined);
        let display = state.currentXml;
        if (state.view !== 'lead') {
          try {
            display = state.view === 'piano' ? arrange.withPiano(display) : arrange.withTab(display);
          } catch (e) {
            toast(errText(e, 'toast.openFail'), 4500);
            state.view = 'lead';
          }
        }
        $('view-mode').value = state.view;
        $('view-mode').querySelector('option[value="piano"]').disabled = (state.info.parts || []).includes('Piano');
        state.displayXml = display;
        // 파트가 하나면 파트 이름을 적지 않는다 (피아노+멜로디처럼 여럿일 때만 적는다)
        osmd.setOptions({ autoBeam: state.generated, drawPartNames: state.info.partCount > 1 || state.view !== 'lead' });
        await osmd.load(display);
      }
      $('marks').textContent = '';
      osmd.zoom = prefs.zoom;
      osmd.render();
      tl = audio.buildTimeline(osmd, $('paper'), state.currentXml, state.info.partCount || 1);
      player.load(tl);
      player.setSpeed(state.bpm / tl.baseBpm);
      player.pos = Math.min(pos, Math.max(0, tl.steps.length - 1));
      step = -1;
      setStatus('');
      applyLoop(true);
      updateHead();
      renderSections();
      const anchors = [], seen = new Set();
      tl.steps.forEach((s) => {
        const m = tl.measures[s.mIdx], off = s.q - m.q, key = m.n + ':' + off.toFixed(3);
        if (seen.has(key)) return;
        seen.add(key);
        anchors.push({ mi: m.n, off, x: s.x + s.w / 2, y: s.y });
      });
      ink.layout(anchors, prefs.zoom);
      buildNoteMap();
      showSel();
      if (wasPlaying) player.play();
    } catch (e) {
      console.error(e);
      setStatus('status.fail');
    }
  }

  async function openScore(rec) {
    flushSync();
    player.stop();
    state.token++;
    state.xml = rec.xml;
    state.info = core.getXmlInfo(rec.xml);
    state.title = rec.title || state.info.title || '';
    state.transpose = rec.transpose || 0;
    state.spell = typeof rec.spell === 'number' ? rec.spell : null;
    state.id = rec.id || null;
    state.generated = !!rec.generated;
    state.sample = !!rec.sample;
    state.sections = Array.isArray(rec.sections) ? rec.sections.slice() : autoSections(rec.xml);
    state.activeSection = null;
    state.loop = false;
    state.undo = [];
    state.view = 'lead';
    stopListen();
    $('panel-listen').hidden = true;
    ink.reset(Array.isArray(rec.marks) ? rec.marks.slice() : []);
    setEditing(false);
    setInk(false);
    $('panel-lyrics').hidden = true;
    $('panel-voice').hidden = true;
    $('btn-loop').setAttribute('aria-pressed', 'false');
    toggleSecPanel(false);
    setStatus('status.drawing');
    await new Promise((r) => requestAnimationFrame(r));
    state.bpm = 100;
    await draw(true);
    state.bpm = rec.bpm || Math.round(tl ? tl.baseBpm : 100);
    if (tl) player.setSpeed(state.bpm / tl.baseBpm);
    updateHead();
    renderLibrary();
  }

  function openSample() {
    const model = core.sampleModel();
    return openScore({ xml: core.modelToMusicXml(model), title: model.title, generated: true, sample: true });
  }

  /* ---------- 저장 (보관함과 맞추기) ---------- */
  const snapshot = () => ({
    id: state.id || undefined, title: state.title, xml: state.xml, transpose: state.transpose, spell: state.spell, bpm: state.bpm,
    sections: state.sections.slice(), marks: ink.marks.slice(),
  });
  let syncTimer = 0, pending = null;
  // full=true면 악보 내용까지, 아니면 조·템포·구간·메모만 저장한다. 잠깐 모았다가 한 번에 보낸다.
  function scheduleSync(full) {
    if (state.sample && !full) return;
    pending = { full: !!full || !state.id || !!(pending && pending.full) };
    clearTimeout(syncTimer);
    syncTimer = setTimeout(flushSync, 1500);
  }
  async function flushSync() {
    clearTimeout(syncTimer);
    const p = pending;
    pending = null;
    if (!p) return;
    const rec = snapshot(), token = state.token; // 기다리는 사이 다른 악보가 열릴 수 있으니 지금 상태를 잡아 둔다
    if (!backend && backendPromise) await backendPromise;
    if (!backend) return;
    try {
      if (p.full || !rec.id) {
        const id = await backend.save(rec);
        if (state.token === token) state.id = id;
        renderLibrary();
      } else {
        await backend.patch(rec.id, { transpose: rec.transpose, spell: rec.spell, bpm: rec.bpm, sections: rec.sections, marks: rec.marks });
      }
    } catch (e) {
      console.error(e);
      toast(t(e && e.code === 'quota_exceeded' ? 'toast.quota' : 'toast.saveFail'), 5000);
    }
  }

  // 악보 내용을 바꾼다 (자동 코드, 가사, 음표 수정, 박자 바꾸기). 되돌리기에 앞 상태를 쌓는다.
  async function applyXml(xml, opts) {
    opts = opts || {};
    if (!opts.keepUndo) { state.undo.push(opts.undoEntry || undoEntry()); if (state.undo.length > 30) state.undo.shift(); }
    state.xml = xml;
    state.info = core.getXmlInfo(xml);
    state.sample = false; // 고친 예시 악보는 내 악보가 된다
    if (opts.generated) state.generated = true;
    await draw(true);
    scheduleSync(true);
  }

  // 새로 만든 악보(파일, 노래, 스캔)를 열고 보관함에 넣는다.
  async function openNew(rec) {
    if (prefs.autoFit) {
      try { rec.transpose = fitFor(rec.xml).semitones; } catch (e) { /* 음이 없으면 그대로 */ }
    }
    showScore();
    await openScore(rec);
    scheduleSync(true);
    await flushSync();
  }

  /* ---------- 구간 (벌스, 코러스 …) ---------- */
  function autoSections(xml) {
    try { return tools.autoSections(xml); } catch (e) { return []; }
  }
  const sortedSections = () => state.sections.slice().sort((a, b) => a.from - b.from || a.to - b.to);

  function sectionRange(sec) {
    if (!tl) return null;
    const first = sec.from - 1, last = sec.to - 1;
    const start = tl.steps.findIndex((s) => tl.measures[s.mIdx].n >= first && tl.measures[s.mIdx].n <= last);
    if (start < 0) return null;
    let end = tl.steps.length;
    for (let i = start + 1; i < tl.steps.length; i++) {
      const n = tl.measures[tl.steps[i].mIdx].n;
      if (n > last || n < first) { end = i; break; }
    }
    return { start, end };
  }

  const activeSec = () => state.sections.find((s) => s.id === state.activeSection) || null;

  // 반복 설정을 재생 엔진에 반영한다. keepPos=true면 재생 위치를 옮기지 않는다(다시 그릴 때).
  function applyLoop(keepPos) {
    if (!tl) return;
    let range = null;
    if (state.loop) {
      const sec = activeSec();
      range = (sec && sectionRange(sec)) || { start: 0, end: tl.steps.length };
    }
    if (keepPos) player.loop = range && range.end > range.start ? range : null;
    else player.setLoop(range);
  }

  // 구간으로 바로 간다. 이미 고른 구간을 다시 누르면 선택을 푼다.
  function jumpSection(sec, toggle) {
    if (!sec) return;
    if (toggle && state.activeSection === sec.id) {
      state.activeSection = null;
    } else {
      state.activeSection = sec.id;
      const r = sectionRange(sec);
      player.loop = null; // 다른 구간으로 옮길 때 반복이 풀리지 않게 잠시 비운다
      if (r) player.seek(r.start);
    }
    applyLoop(false);
    renderSections();
  }

  function jumpByLetter(key) {
    const k = key.toLowerCase();
    const list = sortedSections().filter((x) => (x.name || '').trim().toLowerCase().startsWith(k));
    if (!list.length) return false;
    const cur = state.activeSection ? list.findIndex((x) => x.id === state.activeSection) : -1;
    jumpSection(list[(cur + 1) % list.length], false);
    return true;
  }

  function renderSections() {
    const box = $('sections');
    box.textContent = '';
    sortedSections().forEach((sec, i) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.type = 'button';
      b.setAttribute('aria-pressed', String(sec.id === state.activeSection));
      if (i < 9) {
        const key = document.createElement('b');
        key.textContent = i + 1;
        b.appendChild(key);
        const letter = /^[a-z]/i.test(sec.name || '') ? sec.name[0].toUpperCase() : '';
        b.title = t('sec.jump', { n: letter ? i + 1 + ' / ' + letter : i + 1 });
      }
      b.appendChild(document.createTextNode(sec.name));
      const small = document.createElement('small');
      small.textContent = sec.from === sec.to ? String(sec.from) : sec.from + '–' + sec.to;
      b.appendChild(small);
      b.addEventListener('click', () => jumpSection(sec, true));
      box.appendChild(b);
    });
    $('btn-edit-section').hidden = !activeSec();
  }

  function toggleSecPanel(open) {
    const el = $('secpanel');
    el.hidden = !open;
    if (open) el.style.bottom = $('transport').getBoundingClientRect().height + 'px';
  }

  // 구간 넣기·고치기 창. edit=true면 지금 고른 구간을 고친다.
  let editingSection = null;
  function openSectionForm(isEdit) {
    const sel = $('sec-preset');
    const sec = isEdit ? activeSec() : null;
    editingSection = sec ? sec.id : null;
    sel.textContent = '';
    const presets = t('sec.presets').split('|');
    presets.forEach((name) => {
      const o = document.createElement('option');
      o.value = name; o.textContent = name;
      sel.appendChild(o);
    });
    const custom = document.createElement('option');
    custom.value = ''; custom.textContent = t('sec.custom');
    sel.appendChild(custom);
    const total = tl ? tl.scoreMeasures : 1;
    const cur = tl && tl.steps.length ? tl.measures[tl.steps[Math.min(player.pos, tl.steps.length - 1)].mIdx].n + 1 : 1;
    const isPreset = sec ? presets.includes(sec.name) : true;
    sel.value = sec ? (isPreset ? sec.name : '') : presets[0];
    $('sec-custom-wrap').hidden = isPreset;
    $('sec-custom').value = sec && !isPreset ? sec.name : '';
    $('sec-from').max = total; $('sec-to').max = total;
    $('sec-from').value = sec ? sec.from : cur;
    $('sec-to').value = sec ? sec.to : total;
    $('sec-submit').textContent = t(sec ? 'save' : 'add');
    $('sec-delete').hidden = !sec;
    toggleMixer(false);
    toggleSecPanel(true);
  }

  function submitSection(e) {
    e.preventDefault();
    const total = tl ? tl.scoreMeasures : 1;
    const from = parseInt($('sec-from').value, 10), to = parseInt($('sec-to').value, 10);
    const name = ($('sec-preset').value || $('sec-custom').value.trim() || t('sec.presets').split('|')[0]).slice(0, 24);
    if (!(from >= 1 && to >= from && to <= total)) { toast(t('toast.sectionRange', { n: total }), 4500); return; }
    const existing = state.sections.find((x) => x.id === editingSection);
    if (existing) {
      Object.assign(existing, { name, from, to });
    } else {
      const sec = { id: 'u' + Date.now().toString(36), name, from, to };
      state.sections.push(sec);
      state.activeSection = sec.id;
    }
    toggleSecPanel(false);
    applyLoop(true);
    renderSections();
    scheduleSync(false);
  }

  function deleteSection() {
    state.sections = state.sections.filter((x) => x.id !== (editingSection || state.activeSection));
    state.activeSection = null;
    toggleSecPanel(false);
    applyLoop(true);
    renderSections();
    scheduleSync(false);
  }

  /* ---------- 도구: 자동 코드, 가사, 음역, 구간 ---------- */
  function closeMenus() {
    ['export-menu', 'tools-menu'].forEach((id) => { $(id).hidden = true; });
    $('btn-export').setAttribute('aria-expanded', 'false');
    $('btn-tools').setAttribute('aria-expanded', 'false');
  }

  // 되돌리기 한 칸 = 악보 + 구간 + 메모 위치 + 템포 (박자 바꾸기·마디 넣기는 구간과 메모도 함께 바꾸므로)
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const undoEntry = () => ({ xml: state.xml, sections: clone(state.sections), marks: clone(ink.marks), bpm: state.bpm });
  async function undoLast() {
    if (!state.undo.length) { toast(t('toast.nothingUndo')); return; }
    const u = state.undo.pop();
    state.sections = u.sections;
    if (!state.sections.some((x) => x.id === state.activeSection)) state.activeSection = null;
    ink.marks = u.marks;
    state.bpm = u.bpm;
    await applyXml(u.xml, { keepUndo: true });
    if (tl) player.setSpeed(state.bpm / tl.baseBpm);
    updateHead();
    renderSections();
    toast(t('toast.undone'));
  }

  async function runTool(name) {
    closeMenus();
    if (!state.xml) return;
    try {
      if (name === 'chords' || name === 'chords7') {
        await applyXml(tools.harmonize(state.xml, name === 'chords7' ? 'sevenths' : 'triads'));
        toast(t('toast.chordsDone'), 4500);
      } else if (name === 'lyrics') {
        $('ly-text').value = tools.getLyrics(state.xml);
        $('panel-voice').hidden = true;
        $('panel-lyrics').hidden = false;
        $('ly-text').focus();
      } else if (name === 'voice') {
        $('vo-result').textContent = '';
        renderVoices();
        $('panel-lyrics').hidden = true;
        $('panel-voice').hidden = false;
      } else if (name === 'sections') {
        state.sections = autoSections(state.xml);
        state.activeSection = null;
        applyLoop(true);
        renderSections();
        scheduleSync(false);
        toast(t('toast.sectionsDone', { n: state.sections.length }), 4500);
      } else if (name === 'undo') {
        await undoLast();
      } else if (name === 'listen') {
        $('panel-listen').hidden = false;
        status('li-status', '');
      } else if (name === 'glasses') {
        await showGlassesLink();
      }
    } catch (e) {
      console.error(e);
      toast(errText(e, 'toast.openFail'), 4500);
    }
  }

  async function applyLyrics() {
    try {
      const res = tools.setLyrics(state.xml, $('ly-text').value);
      await applyXml(res.xml);
      toast(t('ly.result', { used: res.used, notes: res.notes }), 4000);
    } catch (e) {
      console.error(e);
      toast(errText(e, 'toast.openFail'), 4500);
    }
  }

  /* ----- 내 연주 따라가기 + 연습 피드백 ----- */
  const follower = new audio.Follower();
  let listenStats = null;
  function showStep(i) {
    step = tl && tl.steps[i] ? i : -1;
    if (step >= 0) player.pos = step;
    showPosition();
    updateHud();
    if (step < 0 || !prefs.follow) return;
    const s = tl.steps[step];
    const paper = $('paper').getBoundingClientRect();
    const top = paper.top + s.y, bottom = top + s.h;
    const headH = document.querySelector('.top').getBoundingClientRect().bottom;
    const barTop = $('transport').getBoundingClientRect().top;
    if (top < headH + 8 || bottom > barTop - 8) window.scrollTo({ top: window.scrollY + top - headH - 24, behavior: 'smooth' });
  }
  function markStep(i, kind) {
    const s = tl.steps[i];
    const dot = document.createElement('i');
    dot.className = kind;
    dot.style.left = s.x + s.w / 2 + 'px';
    dot.style.top = s.y + s.h + 4 + 'px';
    $('marks').appendChild(dot);
  }
  function listenSummary() {
    const st = listenStats;
    if (!st) return;
    status('li-status', 'li.done', { ok: st.ok, off: st.off, miss: st.miss, n: st.total });
  }
  function stopListen() {
    if (!follower.running) return;
    follower.stop();
    $('li-toggle').textContent = t('li.start');
    listenSummary();
  }
  async function toggleListen() {
    if (follower.running) return stopListen();
    if (!tl || !tl.steps.length) return;
    player.pause();
    $('marks').textContent = '';
    const from = Math.min(player.pos, tl.steps.length - 1);
    listenStats = { ok: 0, off: 0, miss: 0, total: tl.steps.slice(from).filter((s) => s.notes.length).length, missed: new Set() };
    follower.a4 = tuner.a4;
    follower.onHit = (i, cents) => {
      if (listenStats.missed.has(i)) markStep(i, 'miss');
      else if (Math.abs(cents) < 20) { listenStats.ok++; markStep(i, 'ok'); }
      else { listenStats.off++; markStep(i, 'off'); }
      if (follower.pos >= 0) showStep(follower.pos);
    };
    follower.onMiss = (i) => { listenStats.missed.add(i); listenStats.miss++; };
    follower.onDone = () => { $('li-toggle').textContent = t('li.start'); listenSummary(); };
    try {
      await follower.start(tl, from);
    } catch (e) {
      status('li-status', inArtifact ? 'li.noMicPreview' : 'cr.noMic');
      return;
    }
    $('li-toggle').textContent = t('li.stop');
    status('li-status', 'li.listening');
    showStep(follower.pos);
  }

  /* ----- 말로 가사 넣기 (Claude 안 페이지의 받아쓰기) ----- */
  let dictation = null;
  function setupDictation() {
    if (!inArtifact) return;
    window.claude.use('dictation').then((d) => {
      if (!d) return;
      dictation = d;
      $('ly-dictate').hidden = false;
      d.onFinal((e) => { const ta = $('ly-text'); ta.value += e.text; ta.scrollTop = ta.scrollHeight; });
      d.onState((e) => { $('ly-dictate').textContent = t(e.state === 'idle' ? 'ly.dictate' : 'ly.dictateStop'); });
    }).catch(() => {});
  }
  function toggleDictation() {
    if (!dictation) return;
    if (dictation.active()) { dictation.stop().catch(() => {}); return; }
    // 누른 그 순간에 바로 시작해야 한다 (앞에 기다리는 일이 있으면 안 된다)
    dictation.start().catch((e) => {
      const code = e && e.code;
      if (code === 'stopped' || code === 'dismissed') return;
      toast(t(code === 'not_granted' ? 'ly.dictateDenied' : code === 'rate_limited' ? 'cr.scanBusy' : 'ly.dictateFail'), 4500);
      if (code === 'unavailable') $('ly-dictate').hidden = true;
    });
  }

  // 빈 악보를 만들어 바로 수정 모드로 연다.
  async function createBlank() {
    const [beats, beatType] = $('new-time').value.split('/').map(Number);
    const model = { title: t('untitled'), composer: prefs.myName || '', tempo: 100, fifths: 0, beats, beatType, bars: parseInt($('new-bars').value, 10) || 16, parts: [{ name: '', clef: 'G', events: [] }] };
    const keepAuto = prefs.autoFit;
    prefs.autoFit = false; // 빈 악보에는 맞출 음이 없다
    await openNew({ xml: core.modelToMusicXml(model), title: model.title, generated: true, sections: [] });
    prefs.autoFit = keepAuto;
    setEditing(true);
    selectStep(0);
  }

  /* ----- 내 음역 ----- */
  const noteLabel = (midi) => audio.NOTE_NAMES[mod(midi, 12)] + (Math.floor(midi / 12) - 1);
  function voiceRange(id) {
    const own = prefs.voices.find((v) => v.id === id);
    return own ? [own.low, own.high] : tools.VOICES[id] || tools.VOICES.soprano;
  }
  const fitFor = (xml) => {
    const range = tools.melodyRange(xml);
    if (!range) throw new Error('err.noMelody');
    const [low, high] = voiceRange(prefs.voice);
    return tools.fitTranspose(range, low, high);
  };

  function renderVoices() {
    const sel = $('vo-type');
    sel.textContent = '';
    const add = (value, label) => { const o = document.createElement('option'); o.value = value; o.textContent = label; sel.appendChild(o); };
    prefs.voices.forEach((v) => add(v.id, v.name + ' (' + noteLabel(v.low) + '–' + noteLabel(v.high) + ')'));
    Object.keys(tools.VOICES).forEach((k) => add(k, t('vo.' + k) + ' (' + noteLabel(tools.VOICES[k][0]) + '–' + noteLabel(tools.VOICES[k][1]) + ')'));
    add('__custom', t('vo.custom'));
    sel.value = prefs.voices.some((v) => v.id === prefs.voice) || tools.VOICES[prefs.voice] ? prefs.voice : 'soprano';
    ['vo-low', 'vo-high'].forEach((id, i) => {
      const s = $(id);
      if (s.options.length) return;
      for (let m = 36; m <= 84; m++) { const o = document.createElement('option'); o.value = m; o.textContent = noteLabel(m); s.appendChild(o); }
      s.value = i ? 72 : 55;
    });
    $('vo-custom').hidden = sel.value !== '__custom';
    $('vo-auto').checked = prefs.autoFit;
  }

  function saveVoice() {
    const name = $('vo-name').value.trim(), low = parseInt($('vo-low').value, 10), high = parseInt($('vo-high').value, 10);
    if (!name || !(high > low)) { $('vo-name').focus(); return; } // 이름이 비었거나 높은 음이 낮은 음보다 낮으면 다시 입력
    const v = { id: 'v' + Date.now().toString(36), name: name.slice(0, 24), low, high };
    prefs.voices.push(v);
    prefs.voice = v.id;
    savePrefs();
    renderVoices();
    applyVoice();
  }

  function applyVoice() {
    const choice = $('vo-type').value;
    if (choice === '__custom') return saveVoice();
    prefs.voice = choice;
    savePrefs();
    let fit;
    try { fit = fitFor(state.xml); } catch (e) { toast(errText(e, 'toast.openFail')); return; }
    const octave = fit.octave < 0 ? t('vo.octDown') : fit.octave > 0 ? t('vo.octUp') : '';
    if (fit.semitones === state.transpose && fit.fits) { $('vo-result').textContent = t('vo.none') + octave; return; }
    state.transpose = fit.semitones;
    state.spell = null;
    $('vo-result').textContent = t(fit.fits ? 'vo.fit' : 'vo.wide', { v: signed(fit.semitones) }) + octave;
    updateHead();
    draw(true);
    scheduleSync(false);
  }

  /* ---------- 악보 위에서 바로 고치기 ---------- */
  function setEditing(on) {
    state.editing = on;
    if (!on) state.sel = null;
    $('panel-edit').hidden = !on;
    $('btn-edit').setAttribute('aria-pressed', String(on));
    $('sheet').classList.toggle('editing', on);
    if (on) setInk(false);
    closeInline();
    showSel();
    if (state.info) $('composer').textContent = composerLine() || (on ? t('composer.add') : '');
  }

  /* ----- 음표 지도: 화면의 음표 머리 하나하나가 악보의 어느 파트·보표·성부·자리인지 ----- */
  let noteMap = [];
  function buildNoteMap() {
    noteMap = [];
    try {
      const svg = $('sheet').querySelector('svg');
      if (!svg || !osmd.GraphicSheet) return;
      const pr = $('paper').getBoundingClientRect(), sr = svg.getBoundingClientRect();
      const ox = sr.left - pr.left, oy = sr.top - pr.top, k = 10 * osmd.zoom;
      const insts = osmd.Sheet.Instruments;
      osmd.GraphicSheet.MeasureList.forEach((row, mi) => (row || []).forEach((gm) => {
        if (!gm) return;
        gm.staffEntries.forEach((se) => se.graphicalVoiceEntries.forEach((gve) => gve.notes.forEach((gn) => {
          const n = gn.sourceNote;
          if (!n || !n.ParentStaffEntry) return;
          const inst = n.ParentStaff.ParentInstrument;
          const pos = gn.PositionAndShape.AbsolutePosition;
          noteMap.push({
            x: ox + pos.x * k, y: oy + pos.y * k, mi, off: n.ParentStaffEntry.Timestamp.RealValue * 4,
            part: insts.indexOf(inst), staff: inst.Staves.indexOf(n.ParentStaff) + 1,
            voice: n.ParentVoiceEntry.ParentVoice.VoiceId, rest: n.isRest(),
          });
        })));
      }));
    } catch (e) { noteMap = []; }
  }
  const sameVoice = (a, b) => a.part === b.part && a.staff === b.staff && String(a.voice) === String(b.voice);
  const samePlace = (a, b) => sameVoice(a, b) && a.mi === b.mi && Math.abs(a.off - b.off) < 1e-3;
  const tgtOf = (sel) => (sel && typeof sel.part === 'number' ? { part: sel.part, staff: sel.staff, voice: sel.voice } : undefined);

  // 눌린 자리에서 가장 가까운 음표 머리 (악보 크기에 맞춰 범위를 잡는다)
  function noteAt(x, y) {
    let best = null, bestD = Infinity;
    const rx = 16 * prefs.zoom + 6, ry = 22 * prefs.zoom + 6;
    noteMap.forEach((e) => {
      const dx = Math.abs(e.x - x), dy = Math.abs(e.y - y);
      if (dx > rx || dy > ry) return;
      const d = dx * dx + dy * dy * 0.6;
      if (d < bestD) { bestD = d; best = e; }
    });
    return best;
  }

  // 고른 자리(mi, off)에 해당하는 step 번호
  function selStep() {
    if (!tl || !state.sel) return -1;
    let best = -1, bestD = Infinity;
    tl.steps.forEach((s, i) => {
      const m = tl.measures[s.mIdx];
      if (m.n !== state.sel.mi) return;
      const d = Math.abs(s.q - m.q - state.sel.off);
      if (d < bestD - 1e-9) { bestD = d; best = i; }
    });
    return best;
  }

  // 음표 하나를 고른다. 덧붙인 줄(+피아노, +TAB)의 음을 누르면: TAB은 멜로디의 그 음, 피아노는 악보에 넣고 나서 고른다.
  async function selectEntry(e) {
    if (!e) return;
    const own = state.info.partCount || 1;
    if (e.part >= own) {
      if (state.view === 'tab') {
        const mel = noteMap.find((x) => x.part === 0 && x.mi === e.mi && Math.abs(x.off - e.off) < 1e-3) || null;
        if (!mel) return;
        e = mel;
      } else if (state.view === 'piano') {
        const at = { mi: e.mi, off: e.off, staff: e.staff, voice: e.voice };
        state.view = 'lead';
        await applyXml(arrange.withPiano(state.xml));
        toast(t('ed.baked'), 4500);
        e = noteMap.find((x) => x.part === own && x.staff === at.staff && x.mi === at.mi && Math.abs(x.off - at.off) < 1e-3) || null;
        if (!e) return;
      }
    }
    state.sel = { mi: e.mi, off: e.off, part: e.part, staff: e.staff, voice: e.voice };
    showSel();
  }

  // 같은 성부 안에서 앞·뒤 음표로 옮긴다
  function moveSel(dir) {
    if (!state.sel) return;
    const list = [];
    noteMap.forEach((e) => { if (sameVoice(e, state.sel) && !list.some((x) => samePlace(x, e))) list.push(e); });
    list.sort((a, b) => a.mi - b.mi || a.off - b.off);
    const at = list.findIndex((e) => samePlace(e, state.sel));
    const nx = list[Math.max(0, Math.min(list.length - 1, at + dir))];
    if (nx) { selectEntry(nx); const i = selStep(); if (i >= 0) player.seek(i); }
  }

  // 옛 방식 (재생 위치로 고르기): 그 자리의 첫 파트 음
  function selectStep(i) {
    if (!tl || !tl.steps[i]) return;
    const s = tl.steps[i], m = tl.measures[s.mIdx];
    const e = noteMap.find((x) => x.part === 0 && x.mi === m.n && Math.abs(x.off - (s.q - m.q)) < 1e-3);
    state.sel = e ? { mi: e.mi, off: e.off, part: e.part, staff: e.staff, voice: e.voice } : { mi: m.n, off: s.q - m.q };
    showSel();
  }

  function selEntry() {
    if (!state.sel) return null;
    const hits = noteMap.filter((e) => (typeof state.sel.part === 'number' ? samePlace(e, state.sel) : e.mi === state.sel.mi && Math.abs(e.off - state.sel.off) < 1e-3));
    if (!hits.length) return null;
    const ys = hits.map((e) => e.y);
    return { x: hits[0].x, top: Math.min.apply(null, ys), bottom: Math.max.apply(null, ys) };
  }

  function showSel() {
    const box = $('selbox');
    const e = state.editing ? selEntry() : null;
    box.hidden = !e;
    $('panel-edit').classList.toggle('has-sel', !!e);
    if (!e) return;
    const w = 18 * prefs.zoom + 12;
    box.style.left = e.x - w / 2 + 'px';
    box.style.top = e.top - 12 * prefs.zoom - 6 + 'px';
    box.style.width = w + 'px';
    box.style.height = e.bottom - e.top + 24 * prefs.zoom + 12 + 'px';
    box.textContent = '';
  }

  // op: { type:'shift', semitones } | 'split' | 'join' | 'toggle' | 'slur' | { type:'lyric', text } | { type:'chord', symbol }
  async function editOp(op) {
    if (!state.sel || !state.xml) return false;
    const { mi, off } = state.sel;
    const tgt = tgtOf(state.sel);
    const type = typeof op === 'string' ? op : op.type;
    try {
      let xml;
      if (type === 'split' || type === 'join' || type === 'slur') xml = edit.editRhythm(state.xml, mi, off, type, tgt);
      else if (type === 'toggle') {
        const info = tools.noteInfo(state.xml, mi, off, tgt);
        xml = info && info.rest ? edit.editRhythm(state.xml, mi, off, 'note', tgt) : tools.editNote(state.xml, mi, off, { type: 'rest' }, tgt);
      } else xml = tools.editNote(state.xml, mi, off, op, tgt);
      await applyXml(xml, { generated: ['split', 'join', 'toggle'].includes(type) });
      const i = selStep();
      if (i >= 0) {
        player.pos = i;
        step = i;
        showPosition();
        updateHud();
      }
      if (type === 'shift' || type === 'toggle') {
        const info = tools.noteInfo(state.xml, mi, off, tgt);
        if (info && info.midi !== undefined && info.midi !== null) audio.blip(info.midi + state.transpose, prefs.noteVol);
      }
      return true;
    } catch (e) {
      console.error(e);
      toast(errText(e, 'toast.openFail'), 4500);
      return false;
    }
  }

  // 고른 음표가 있는 마디 다음에 빈 마디를 넣는다 (고른 게 없으면 맨 끝). 구간과 메모의 마디 번호도 함께 민다.
  async function addBarAfter() {
    const after = state.sel ? state.sel.mi : (tl ? tl.scoreMeasures - 1 : 0);
    try {
      const xml = edit.addBar(state.xml, after);
      const before = undoEntry();
      const bar = after + 1; // 새 마디 (0부터)
      state.sections.forEach((sec) => { if (sec.from > bar) sec.from++; if (sec.to >= bar) sec.to++; });
      ink.marks.forEach((m) => { if (m.mi >= bar) m.mi++; });
      await applyXml(xml, { generated: true, undoEntry: before });
      const e = noteMap.find((n) => n.mi === bar && (!state.sel || n.part === state.sel.part) && n.staff === ((state.sel && state.sel.staff) || 1));
      if (e) await selectEntry(e);
      renderSections();
      scheduleSync(false);
    } catch (err) {
      toast(errText(err, 'toast.openFail'));
    }
  }

  /* ----- 악보 위 입력창 (가사, 코드, 작곡가, 글자 메모) ----- */
  let inlineCommit = null;
  function openInline(x, y, value, commit, width) {
    closeInline();
    const el = $('inline-edit'), paper = $('paper');
    const w = width || 120;
    el.style.width = w + 'px';
    el.style.left = Math.max(4, Math.min(x, paper.clientWidth - w - 4)) + 'px';
    el.style.top = Math.max(4, y) + 'px';
    el.value = value || '';
    el.hidden = false;
    inlineCommit = commit;
    el.focus();
    el.select();
  }
  function closeInline(save, advance) {
    const el = $('inline-edit');
    const commit = inlineCommit;
    inlineCommit = null;
    if (el.hidden) return;
    el.hidden = true;
    if (save && commit) commit(el.value, !!advance);
  }

  function editLyric() {
    const e = selEntry();
    if (!e) return;
    let info = null;
    try { info = tools.noteInfo(state.xml, state.sel.mi, state.sel.off, tgtOf(state.sel)); } catch (err) { info = null; }
    if (!info || info.rest) return;
    openInline(e.x - 55, e.bottom + 30 * prefs.zoom, info.lyric, async (text, advance) => {
      if (text !== info.lyric) await editOp({ type: 'lyric', text });
      if (!advance) return;
      // Tab을 누르면 같은 성부의 다음 음표로 넘어가 계속 적는다 (악보 프로그램처럼)
      const before = state.sel && Object.assign({}, state.sel);
      moveSel(1);
      if (state.sel && before && !samePlace(state.sel, before)) editLyric();
    }, 110);
  }

  function editChord() {
    const e = selEntry();
    if (!e) return;
    let info = null;
    try { info = tools.noteInfo(state.xml, state.sel.mi, state.sel.off, tgtOf(state.sel)); } catch (err) { info = null; }
    if (!info || info.rest) return;
    openInline(e.x - 45, e.top - 58 * prefs.zoom, info.chord, (text) => { if (text !== info.chord) editOp({ type: 'chord', symbol: text }); }, 90);
  }

  function editComposer() {
    const r = $('composer').getBoundingClientRect(), p = $('paper').getBoundingClientRect();
    openInline(r.right - p.left - 200, r.top - p.top - 4, state.info.composer || prefs.myName, async (text) => {
      if (text.trim() === (state.info.composer || '')) return;
      try { await applyXml(edit.setComposer(state.xml, text)); } catch (e) { toast(errText(e, 'toast.openFail')); }
    }, 200);
  }

  /* ----- 박자 바꾸기 ----- */
  // Claude에게 새 박자로 다시 써 달라고 한다. 음이 하나라도 달라지면 쓰지 않는다.
  async function aiMeter(model, beats, beatType) {
    if (!inArtifact) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45000);
    try {
      const sample = await window.claude.use('sample');
      if (!sample) return null;
      const len = (beats * 16) / beatType;
      const prompt = 'Below is a melody in ' + model.beats + '/' + model.beatType + ', written in this text format:\n' + scan.FORMAT_HELP +
        '\n\nRewrite it in ' + beats + '/' + beatType + ' so that it feels natural in the new meter. Keep every note, in the same order, with the same pitches, lyrics, chord symbols and slurs. Change only note lengths, rests and bar lines. Every bar must add up to exactly ' + len +
        ' sixteenths. Reply with only the lines in the same format, starting with TITLE.\n\n' + edit.modelToText(model);
      const res = await sample(prompt, { cache: false, signal: ctrl.signal });
      const parsed = scan.parseText(res && res.text ? res.text : '');
      if (parsed.beats !== beats || parsed.beatType !== beatType || !parsed.measures.length) return null;
      const exactBars = parsed.measures.filter((items) => items.reduce((s, it) => s + it.dur, 0) === len).length;
      if (exactBars < parsed.measures.length - 1) return null;
      const cand = scan.toModel([parsed], model.title);
      const sig = (m) => m.parts[0].events.map((e) => e.pitches.join('+')).join(',');
      if (sig(cand) !== sig(model)) return null;
      return Object.assign(cand, { title: model.title, composer: model.composer, fifths: model.fifths, tempo: parsed.tempo || model.tempo,
        parts: [Object.assign({}, cand.parts[0], { name: model.parts[0].name, clef: model.parts[0].clef })] });
    } catch (e) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function changeMeter(value) {
    const [beats, beatType] = value.split('/').map(Number);
    const cur = tl.measures[0].beats + '/' + tl.measures[0].beatType;
    if (value === cur) return;
    try {
      const res = edit.xmlToModel(state.xml);
      if (res.multi || res.mixed) { toast(t('err.meterMulti'), 4500); $('hud-time').value = cur; return; }
      toast(t('meter.working', { m: value }), 60000);
      const model = (await aiMeter(res.model, beats, beatType)) || edit.convertMeter(res.model, beats, beatType);
      const xml = core.modelToMusicXml(model);
      const before = undoEntry();
      state.sections = autoSections(xml);
      state.activeSection = null;
      state.bpm = Math.max(30, Math.min(260, Math.round(model.tempo)));
      await applyXml(xml, { generated: true, undoEntry: before });
      state.bpm = Math.max(30, Math.min(260, Math.round(model.tempo)));
      player.setSpeed(state.bpm / tl.baseBpm);
      updateHead();
      toast(t('meter.done', { m: value }) + (res.exact ? '' : ' ' + t('meter.inexact')), 5000);
    } catch (e) {
      console.error(e);
      $('hud-time').value = cur;
      toast(errText(e, 'toast.openFail'), 4500);
    }
  }

  /* ----- 조: + − 또는 직접 입력 (Bb = B♭, A# = A♯) ----- */
  function setTranspose(v) {
    state.transpose = Math.max(-12, Math.min(12, v));
    state.spell = null;
    updateHead();
    clearTimeout(setTranspose.timer);
    setTranspose.timer = setTimeout(() => draw(true), 180);
    scheduleSync(false);
  }

  function applyKey(text) {
    const m = /^\s*([A-Ga-g])\s*([#b♯♭]?)\s*(m|min|minor|maj|major)?\s*$/i.exec(text || '');
    if (!m) { toast(t('err.badKey'), 4000); return; }
    const info = state.info;
    const alt = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
    const typedMinor = m[3] ? /^m(in|inor)?$/i.test(m[3]) && !/^maj/i.test(m[3]) : info.minor;
    let target = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 }[m[1].toUpperCase()] + 7 * alt - (typedMinor ? 3 : 0);
    if (Math.abs(target) > 7) {
      const typed = m[1].toUpperCase() + (alt > 0 ? '♯' : '♭') + (typedMinor ? 'm' : '');
      target += target > 0 ? -12 : 12;
      toast(t('key.enharmonic', { a: typed, b: core.keyName(target, typedMinor) }), 5000);
    }
    const fd = target - info.fifths;
    let semis = mod(fd * 7, 12);
    if (semis > 6) semis -= 12;
    state.transpose = semis;
    state.spell = fd;
    updateHead();
    draw(true);
    scheduleSync(false);
  }

  function setBpm(v) {
    state.bpm = Math.max(30, Math.min(260, Math.round(v) || state.bpm));
    if (tl) player.setSpeed(state.bpm / tl.baseBpm);
    updateHead();
    scheduleSync(false);
  }

  // 숫자·글자를 직접 넣는 칸으로 바꿨다가, 엔터나 바깥을 누르면 적용한다.
  function typeInto(outId, inputId, value, apply) {
    const out = $(outId), input = $(inputId);
    out.hidden = true;
    input.hidden = false;
    input.value = value;
    input.focus();
    input.select();
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      input.hidden = true;
      out.hidden = false;
      input.removeEventListener('keydown', onKey);
      input.removeEventListener('blur', onBlur);
      if (save && input.value.trim() !== '') apply(input.value.trim());
    };
    const onKey = (e) => { if (e.key === 'Enter') finish(true); else if (e.key === 'Escape') finish(false); };
    const onBlur = () => finish(true);
    input.addEventListener('keydown', onKey);
    input.addEventListener('blur', onBlur);
  }

  /* ---------- 메모 (펜, 형광펜, 글자, 지우개) ---------- */
  const inkState = { tool: 'pen', pen: INK_COLORS[0], hi: INK_COLORS[4] };
  function setInk(on) {
    $('panel-ink').hidden = !on;
    $('btn-ink').setAttribute('aria-pressed', String(on));
    if (on) setEditing(false);
    ink.setTool(on ? inkState.tool : null);
    if (on) renderInkBar();
  }
  function renderInkBar() {
    document.querySelectorAll('[data-ink]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ink === inkState.tool)));
    const active = inkState.tool === 'hi' ? inkState.hi : inkState.pen;
    ink.color = active;
    const box = $('ink-colors');
    box.textContent = '';
    INK_COLORS.forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.background = c;
      b.setAttribute('aria-pressed', String(c === active));
      b.setAttribute('aria-label', c);
      b.addEventListener('click', () => { inkState[inkState.tool === 'hi' ? 'hi' : 'pen'] = c; renderInkBar(); });
      box.appendChild(b);
    });
  }
  ink.onChange = () => scheduleSync(false);
  ink.onText = (x, y, done) => openInline(x, y - 16, '', (text) => done(text), 180);

  /* ---------- 만들기: 노래 → 악보, 스캔 ---------- */
  const recorder = new listen.Recorder();
  let recBpm = 90, recClock = null, recTimer = 0;
  const status = (id, key, vars) => { const el = $(id); el.hidden = !key; el.textContent = key ? t(key, vars) : ''; el.dataset.key = key || ''; };

  // 녹음 메트로놈: 6/8·9/8·12/8은 8분음표마다 (6/8이면 한 마디 6번)
  function recMeter() {
    const [beats, beatType] = $('rec-time').value.split('/').map(Number);
    const compound = beatType === 8 && beats % 3 === 0 && beats > 3;
    const unitQ = compound ? 0.5 : 4 / beatType;
    return { beats, beatType, compound, beatSec: (unitQ * 60) / recBpm, perBar: Math.round((beats * 4) / beatType / unitQ) };
  }

  function clickAt(ctx, when, level) {
    audio.playClick(ctx, ctx.destination, when, level, prefs.clickSound, 1.4 * Math.max(0.15, prefs.clickVol));
  }

  async function toggleRecord() {
    if (recorder.active) return finishRecording();
    player.pause();
    try {
      await recorder.start();
    } catch (e) {
      status('sing-status', inArtifact ? 'cr.noMicPreview' : 'cr.noMic');
      return;
    }
    const ctx = audio.audioCtx();
    const meter = recMeter();
    const started = ctx.currentTime;
    recClock = { started, first: started + 0.3, meter, next: 0 };
    $('rec-toggle').textContent = t('cr.stop');
    status('sing-status', 'cr.counting');
    recTimer = setInterval(() => {
      const c = recClock;
      while (c.first + c.next * meter.beatSec < ctx.currentTime + 0.3) {
        const k = c.next % meter.perBar;
        clickAt(ctx, Math.max(ctx.currentTime, c.first + c.next * meter.beatSec), k === 0 ? 2 : meter.compound && k % 3 === 0 ? 1 : 0);
        c.next++;
      }
      if (ctx.currentTime > c.first + meter.perBar * meter.beatSec && $('sing-status').dataset.key === 'cr.counting') status('sing-status', 'cr.recording');
    }, 50);
  }

  async function finishRecording() {
    clearInterval(recTimer);
    const c = recClock;
    $('rec-toggle').textContent = t('cr.record');
    const blob = await recorder.stop();
    if (!blob) return;
    // 예비박 한 마디가 끝난 자리가 악보의 첫 박
    await singToScore(blob, { bpm: recBpm, beats: c.meter.beats, beatType: c.meter.beatType, offset: c.first - c.started + c.meter.perBar * c.meter.beatSec,
      clickStart: c.first - c.started, clickSec: c.meter.beatSec });
  }

  // 클릭 시각 근처에서 시작하는 아주 짧은 음은 메트로놈 소리다. 그 어긋난 정도(중앙값)가 녹음 지연이다.
  function removeClicks(notes, clickStart, clickSec) {
    const near = (t) => { const k = Math.round((t - clickStart) / clickSec); return t - (clickStart + k * clickSec); };
    const clicks = notes.filter((n) => n.d < 0.16 && Math.abs(near(n.t)) < 0.15);
    if (clicks.length < 3) return { notes, delay: 0 };
    const ds = clicks.map((n) => near(n.t)).sort((a, b) => a - b);
    const delay = ds[ds.length >> 1];
    const keep = notes.filter((n) => !(n.d < 0.16 && Math.abs(near(n.t) - delay) < 0.05));
    return { notes: keep, delay };
  }

  // 노래 → 악보. opts가 있으면 메트로놈에 맞춰 녹음한 것 (박 자리를 안다).
  // AI 모델(여러 음·사람 목소리에 강함)로 듣고, 모델을 못 쓰면 단선율 음높이 추적으로 대신한다.
  async function singToScore(file, opts) {
    try {
      status('sing-status', 'cr.working', { p: 0 });
      const meter = recMeter();
      const title = (file.name || '').replace(/\.[^.]+$/, '') || undefined;
      let res;
      try {
        await hear.loadModel();
        const { pcm } = await hear.decode(file);
        let notes = await hear.detectNotes(pcm, (p) => status('sing-status', 'cr.working', { p: Math.round(p * 100) }));
        let offset = opts && opts.offset;
        if (opts && opts.clickStart !== undefined) { // 메트로놈 소리가 녹음에 섞였으면: 녹음 지연을 재고 클릭 소리는 지운다
          const fixed = removeClicks(notes, opts.clickStart, opts.clickSec);
          notes = fixed.notes;
          offset += fixed.delay;
        }
        const grid = offset !== undefined ? { start: offset, spb: 60 / opts.bpm } : undefined;
        res = hear.notesToModel(notes, { mode: 'melody', voice: true, out: hear.lastOutput, bpm: opts && opts.bpm, beats: opts ? meter.beats : 0, beatType: opts ? meter.beatType : 0, grid, title: title || 'My melody' });
      } catch (e) {
        if (e && e.message === 'err.noNotesHeard') throw new Error('err.noVoice');
        console.warn('model path failed, using pitch tracker', e);
        const { pcm, sampleRate } = await listen.decodeFile(file);
        res = await listen.transcribe(pcm, sampleRate, Object.assign({ beats: meter.beats, beatType: meter.beatType, title }, opts || {}),
          (p) => status('sing-status', 'cr.working', { p: Math.round(p * 100) }));
      }
      res.model.composer = prefs.myName || ''; // 내가 부른 곡은 내 이름을 작곡가로
      await openNew({ xml: core.modelToMusicXml(res.model), title: res.model.title, generated: true });
      status('sing-status', '');
      toast(t('cr.done', { n: res.notes, bpm: res.bpm }), 5000);
    } catch (e) {
      console.error(e);
      status('sing-status', e && /^err\./.test(e.message) ? e.message : 'toast.openFail');
    }
  }

  // 오디오 파일(피아노, 노래, 밴드 곡) → 악보. mode: 'auto' | 'lead' | 'piano' | 'melody'
  let hearing = false;
  async function hearFile(file, mode) {
    if (hearing) return;
    hearing = true;
    location.hash = '#create';
    try {
      const [beats, beatType] = $('hear-time').value === 'auto' ? [0, 0] : $('hear-time').value.split('/').map(Number); // 자동이면 박자를 직접 판단
      const bpm = parseInt($('hear-bpm').value, 10);
      const res = await hear.transcribe(file, {
        mode: mode || $('hear-mode').value, bpm: bpm >= 40 && bpm <= 220 ? bpm : 0, beats, beatType,
        title: (file.name || '').replace(/\.[^.]+$/, '') || undefined,
      }, (st, p) => status('hear-status', st === 'model' ? 'hr.loading' : st === 'listen' ? 'hr.listening' : 'hr.writing', { p }));
      let xml = core.modelToMusicXml(res.model);
      if (res.mode === 'melody') { try { xml = tools.harmonize(xml, 'triads'); } catch (e) { /* 코드 없이 */ } }
      await openNew({ xml, title: res.model.title, generated: true });
      status('hear-status', '');
      toast(t('hr.done', { what: t('hr.' + res.mode), n: res.notes, bpm: res.bpm }) + (res.clipped ? ' ' + t('hr.clipped') : ''), 6000);
    } catch (e) {
      console.error(e);
      status('hear-status', e && /^err\./.test(e.message) ? e.message : 'hr.fail');
    } finally {
      hearing = false;
    }
  }

  async function scanFile(file) {
    location.hash = '#create';
    status('scan-status', 'cr.scanPrep');
    try {
      const sample = inArtifact ? await window.claude.use('sample') : null;
      const caps = sample ? await sample.limits().catch(() => null) : null;
      if (!sample || !caps || !caps.images) { status('scan-status', 'cr.scanUnavailable'); return; }
      const res = await scan.scan(sample, file, (d, n, m) => status('scan-status', 'cr.scanPage', { d, n, m }));
      await openNew({ xml: core.modelToMusicXml(res.model), title: res.model.title, generated: true });
      status('scan-status', '');
      toast(t('cr.scanDone', { m: res.measures, p: res.read }), 5000);
    } catch (e) {
      console.error(e);
      const code = e && e.code;
      status('scan-status', code === 'not_granted' ? 'cr.scanDeclined' : code === 'rate_limited' ? 'cr.scanBusy' : e && /^err\./.test(e.message) ? e.message : 'cr.scanFail');
    }
  }

  /* ---------- 파일 열기 ---------- */
  // 파일에 적힌 글자 인코딩(UTF-16, Shift_JIS, EUC-KR, GBK 등)을 따라 읽는다. 여러 나라 말 가사가 깨지지 않게.
  function decodeText(buffer) {
    const u8 = new Uint8Array(buffer);
    if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8);
    if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder('utf-16be').decode(u8);
    const head = new TextDecoder('latin1').decode(u8.subarray(0, 200));
    const m = /encoding=["']([\w.-]+)["']/i.exec(head);
    if (m && !/^utf-?8$/i.test(m[1])) {
      try { return new TextDecoder(m[1]).decode(u8); } catch (e) { /* 모르는 이름이면 UTF-8로 */ }
    }
    return new TextDecoder('utf-8').decode(u8);
  }

  // 어떤 파일이든 종류를 알아보고 맞는 길로 보낸다: 악보 파일은 그대로, PDF·그림은 스캔, 소리는 노래 → 악보.
  async function importFile(file) {
    const name = file.name || '';
    const ext = (name.split('.').pop() || '').toLowerCase();
    const base = name.replace(/\.[^.]+$/, '');
    try {
      if (ext === 'pdf' || /^image\//.test(file.type) || ['png', 'jpg', 'jpeg', 'heic', 'webp', 'gif', 'bmp'].includes(ext)) return await scanFile(file);
      if (/^audio\//.test(file.type) || ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'].includes(ext)) return await hearFile(file, 'auto');
      const buffer = await file.arrayBuffer();
      let xml, generated = false;
      const head = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
      const isMidi = head[0] === 0x4d && head[1] === 0x54 && head[2] === 0x68 && head[3] === 0x64;
      const isZip = head[0] === 0x50 && head[1] === 0x4b;
      if (isMidi) {
        xml = core.modelToMusicXml(core.midiToModel(core.parseMidi(buffer), base));
        generated = true;
      } else if (isZip) {
        xml = await core.readMxl(buffer);
      } else if (['musicxml', 'xml'].includes(ext) || /^\s*<\?xml|^\s*<score-partwise/.test(decodeText(buffer.slice(0, 200)))) {
        xml = decodeText(buffer);
      } else {
        toast(t('toast.badType'), 5000);
        return;
      }
      const info = core.getXmlInfo(xml);
      await openNew({ xml, title: info.title || base, generated });
      if (isMidi) toast(t('toast.midiNote'), 5000);
    } catch (e) {
      console.error(e);
      toast(errText(e, 'toast.openFail'), 5000);
    }
  }
  // 여러 파일을 한꺼번에 넣으면 차례로 보관함에 들어간다 (마지막 것이 열린 채로 남는다).
  async function importFiles(files) {
    for (const f of Array.from(files || [])) await importFile(f);
  }

  /* ---------- 보관함, 공유 ---------- */
  function libRow(item, opts) {
    const li = document.createElement('li');
    if (opts.current) li.className = 'current';
    const info = document.createElement('div');
    info.className = 'info';
    const strong = document.createElement('strong');
    strong.textContent = item.title || t('untitled');
    const span = document.createElement('span');
    span.textContent = opts.detail;
    info.append(strong, span);
    const open = document.createElement('button');
    open.className = 'btn';
    open.type = 'button';
    open.textContent = t(opts.current ? 'lib.viewing' : 'lib.open');
    open.addEventListener('click', opts.open);
    li.append(info, open);
    if (opts.remove) {
      const del = document.createElement('button');
      del.className = 'btn quiet danger';
      del.type = 'button';
      del.textContent = t('lib.delete');
      del.addEventListener('click', async () => {
        if (del.dataset.armed !== '1') {
          del.dataset.armed = '1';
          del.textContent = t('lib.confirm');
          del.classList.remove('quiet');
          setTimeout(() => { del.dataset.armed = ''; del.textContent = t('lib.delete'); del.classList.add('quiet'); }, 3500);
          return;
        }
        try { await opts.remove(); toast(t('toast.deleted')); } catch (e) { console.error(e); toast(t('toast.deleteFail')); }
      });
      li.appendChild(del);
    }
    return { li, span };
  }
  const when = (ts) => (ts ? new Date(ts).toLocaleString(i18n.locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

  function renderLibrary() {
    const modeEl = $('lib-mode');
    if (!backend) modeEl.textContent = t(libStatus === 'starting' ? 'lib.checking' : 'lib.none');
    else if (backend.mode === 'cloud') modeEl.textContent = libStatus === 'slow' ? t('lib.slow') : libStatus === 'error' ? t('lib.error') : t('lib.cloud') + (libStatus === 'cached' ? ' ' + t('lib.cached') : '');
    else modeEl.textContent = t('lib.local');
    const ul = $('lib-list');
    ul.textContent = '';
    const list = libList.slice().sort((a, b) => b.updatedAt - a.updatedAt);
    ul.hidden = !list.length;
    $('lib-empty').hidden = !!list.length;
    list.forEach((item) => {
      const bits = [];
      if (item.transpose) bits.push(t('lib.tr', { v: signed(item.transpose) }));
      if (item.bpm) bits.push(t('lib.tempo', { v: item.bpm }));
      if (item.updatedAt) bits.push(when(item.updatedAt));
      ul.appendChild(libRow(item, {
        current: item.id === state.id, detail: bits.join(' · '),
        open: async () => {
          try {
            const rec = await backend.load(item.id);
            showScore();
            await openScore(rec);
          } catch (e) { console.error(e); toast(errText(e, 'toast.loadFail')); }
        },
        remove: async () => { await backend.remove(item.id); if (state.id === item.id) state.id = null; },
      }).li);
    });
    renderShared();
  }

  function renderShared() {
    const has = !!(backend && backend.shared);
    $('shared-wrap').hidden = !has;
    const ul = $('shared-list');
    ul.textContent = '';
    const list = has ? sharedList.slice().sort((a, b) => b.updatedAt - a.updatedAt) : [];
    ul.hidden = !list.length;
    $('shared-empty').hidden = !has || !!list.length;
    const spans = [];
    list.forEach((item) => {
      const row = libRow(item, {
        current: false, detail: when(item.updatedAt),
        open: async () => {
          try {
            const rec = await backend.shared.load(item.id);
            showScore();
            await openScore(Object.assign(rec, { id: null })); // 내 사본으로 열린다. 고치면 내 보관함에 따로 저장된다.
          } catch (e) { console.error(e); toast(errText(e, 'toast.loadFail')); }
        },
        remove: item.by === backend.uid ? () => backend.shared.remove(item.id) : null,
      });
      spans.push([row.span, item]);
      ul.appendChild(row.li);
    });
    const ids = Array.from(new Set(list.map((x) => x.by).filter(Boolean)));
    if (ids.length) backend.names(ids).then((names) => spans.forEach(([span, item]) => {
      span.textContent = t('lib.by', { name: names[item.by] || t('lib.someone') }) + ' · ' + when(item.updatedAt);
    }));
  }

  // 지금 보고 있는(고친) 악보를 '함께 보는 악보'에 올린다.
  async function shareCurrent() {
    if (!backend && backendPromise) await backendPromise;
    if (!backend || !backend.shared) { toast(t('toast.shareLocal'), 5000); return; }
    try {
      await backend.shared.share(snapshot());
      toast(t('toast.shared'), 4500);
    } catch (e) {
      console.error(e);
      toast(t(e && e.code === 'quota_exceeded' ? 'toast.quota' : 'toast.shareFail'), 4500);
    }
  }


  /* ---------- 안경으로 보내기 ---------- */
  // 안경 화면(glasses/)은 https 주소에서만 열린다. 이 앱이 그런 주소에 올라가 있으면 옆 폴더를, 아니면 기본 주소를 쓴다.
  const GLASSES_HOME = 'https://wondermaker-studio.github.io/musicmory-glasses/glasses/';
  function glassesBase() {
    if (location.protocol === 'https:' && !/(^|\.)claude\.ai$|claudeusercontent|anthropic/.test(location.hostname)) return new URL('glasses/', location.href).href;
    return GLASSES_HOME;
  }
  async function glassesLink() {
    const payload = JSON.stringify({
      t: state.title || '', x: state.currentXml || state.xml, b: state.bpm || undefined, k: 0,
      s: (state.sections || []).map((x) => ({ name: x.name, from: x.from, to: x.to })),
    });
    const bytes = new TextEncoder().encode(payload);
    if (typeof CompressionStream === 'undefined') throw new Error(t('gl.noZip'));
    const packed = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    let bin = '';
    for (let i = 0; i < packed.length; i += 0x8000) bin += String.fromCharCode.apply(null, packed.subarray(i, i + 0x8000));
    const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return glassesBase() + '#s=' + b64;
  }
  async function showGlassesLink() {
    const url = await glassesLink();
    $('gl-link').value = url;
    $('gl-open').href = url;
    $('gl-size').textContent = t('gl.size', { n: Math.ceil(url.length / 1024) });
    ['panel-lyrics', 'panel-voice', 'panel-listen'].forEach((id) => { if ($(id)) $(id).hidden = true; });
    $('panel-glasses').hidden = false;
  }
  async function copyGlassesLink() {
    const box = $('gl-link');
    try {
      await navigator.clipboard.writeText(box.value);
    } catch (e) {
      box.focus(); box.select();
      try { document.execCommand('copy'); } catch (e2) { /* 직접 길게 눌러 복사 */ }
    }
    toast(t('gl.copied'), 4000);
  }

  /* ---------- 재생 ---------- */
  let wakeLock = null;
  const PLAY_PATH = 'M7 4.5v15l13-7.5z';
  const PAUSE_PATH = 'M6.5 5h4v14h-4zM13.5 5h4v14h-4z';

  function showPosition() {
    const ph = $('playhead'), band = $('band');
    const s = tl && step >= 0 ? tl.steps[step] : null;
    // 따라가기를 끄면 재생 중에는 표시하지 않는다. 멈춰 있을 때는 고른 위치를 알 수 있게 선만 보인다.
    const showLine = !!s && (prefs.follow || !player.playing) && !state.editing;
    ph.hidden = !showLine;
    band.hidden = !s || !prefs.follow;
    if (!s) return;
    ph.style.left = s.x + s.w / 2 + 'px';
    ph.style.top = s.y - 8 + 'px';
    ph.style.height = s.h + 16 + 'px';
    band.style.top = s.y - 6 + 'px';
    band.style.height = s.h + 12 + 'px';
  }

  player.onState = (playing) => {
    $('play-icon').setAttribute('d', playing ? PAUSE_PATH : PLAY_PATH);
    $('btn-play').setAttribute('aria-label', t(playing ? 'pause' : 'play'));
    showPosition();
    if (playing && navigator.wakeLock) {
      navigator.wakeLock.request('screen').then((l) => { wakeLock = l; }).catch(() => {});
    } else if (wakeLock) {
      wakeLock.release().catch(() => {});
      wakeLock = null;
    }
  };

  player.onStep = (i) => {
    step = tl && tl.steps[i] ? i : -1;
    showPosition();
    updateHud();
    if (step < 0 || !player.playing || !prefs.follow) return;
    const s = tl.steps[step];
    const paper = $('paper').getBoundingClientRect();
    const top = paper.top + s.y, bottom = top + s.h;
    const headH = document.querySelector('.top').getBoundingClientRect().bottom;
    const barTop = $('transport').getBoundingClientRect().top;
    if (top < headH + 8 || bottom > barTop - 8) window.scrollTo({ top: window.scrollY + top - headH - 24, behavior: 'smooth' });
  };

  player.onLoopCleared = () => {
    state.loop = false;
    $('btn-loop').setAttribute('aria-pressed', 'false');
  };

  function togglePlay() {
    if (!tl || !tl.steps.length) return;
    if (player.playing) player.pause();
    else player.play();
  }

  function stepAt(clientX, clientY) {
    if (!tl) return -1;
    const paper = $('paper').getBoundingClientRect();
    const x = clientX - paper.left, y = clientY - paper.top;
    let best = -1, bestDist = Infinity;
    tl.steps.forEach((s, i) => {
      if (y < s.y - 44 || y > s.y + s.h + 44) return; // 코드(위)와 가사(아래)를 눌러도 그 음으로 본다
      const d = Math.abs(s.x + s.w / 2 - x) + (y < s.y || y > s.y + s.h ? 0.5 : 0);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    return best;
  }

  async function onSheetClick(e) {
    const i = stepAt(e.clientX, e.clientY);
    if (i >= 0) player.seek(i);
    if (!state.editing) return;
    const pr = $('paper').getBoundingClientRect(), x = e.clientX - pr.left, y = e.clientY - pr.top;
    const onText = !!(e.target.closest && e.target.closest('text'));
    if (onText) {
      // 글자를 눌렀으면 그 자리에서 고친다: 음표 아래 글자는 가사, 위 글자는 코드. 그 줄에서 가장 가까운 첫 파트 음표 기준.
      let best = null, bestD = Infinity;
      noteMap.forEach((n) => {
        if (n.part !== 0 || n.rest || Math.abs(n.y - y) > 110 * prefs.zoom) return;
        const d = Math.abs(n.x - x) + Math.abs(n.y - y) * 0.2;
        if (d < bestD) { bestD = d; best = n; }
      });
      if (best) {
        await selectEntry(best);
        if (y > best.y) editLyric(); else editChord();
        return;
      }
    }
    const hit = noteAt(x, y);
    if (hit) await selectEntry(hit);
    else if (i >= 0) selectStep(i);
  }

  function setFollow(on) {
    prefs.follow = on;
    savePrefs();
    $('btn-follow').setAttribute('aria-pressed', String(on));
    $('chk-follow').checked = on;
    showPosition();
  }

  /* ---------- 내보내기 ---------- */
  const safeName = (s) => (s || 'score').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'score';

  function exportData() {
    const key = keyNow();
    const song = audio.timelineToSong(tl, { speed: state.bpm / tl.baseBpm, title: state.title, fifths: key.fifths, minor: key.minor, acc: { chords: prefs.accChords, bass: prefs.accBass, drums: prefs.accDrums } });
    const base = safeName(state.title) + (state.transpose ? ' (' + key.name.replace('♯', '#').replace('♭', 'b') + ')' : '');
    return { base, midi: core.writeMidi(song), xml: new TextEncoder().encode(state.displayXml || state.currentXml) };
  }
  const picture = () => ({ svg: $('sheet').querySelector('svg'), paper: $('paper'), steps: tl.steps, title: state.title, composer: composerLine(), ink });

  async function saveFile(filename, blob) {
    if (inArtifact) {
      if (!downloads) throw { code: 'unavailable' };
      await downloads.save({ filename, data: blob });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // kind: 'pdf' | 'png' | 'xml' | 'midi' | 'zip'(전부)
  async function makeExport(kind) {
    const d = exportData();
    const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
    if (kind === 'pdf') return { name: d.base + '.pdf', blob: await exporter.toPdf(picture()) };
    if (kind === 'png') return { name: d.base + '.png', blob: await exporter.toPng(picture()) };
    if (kind === 'xml') return inArtifact ? { name: d.base + ' MusicXML.zip', blob: core.zipStore([{ name: d.base + '.musicxml', data: d.xml }]) }
      : { name: d.base + '.musicxml', blob: new Blob([d.xml], { type: 'application/vnd.recordare.musicxml+xml' }) };
    if (kind === 'midi') return inArtifact ? { name: d.base + ' MIDI.zip', blob: core.zipStore([{ name: d.base + '.mid', data: d.midi }]) }
      : { name: d.base + '.mid', blob: new Blob([d.midi], { type: 'audio/midi' }) };
    return {
      name: d.base + '.zip',
      blob: core.zipStore([
        { name: d.base + '.pdf', data: await bytes(await exporter.toPdf(picture())) }, { name: d.base + '.png', data: await bytes(await exporter.toPng(picture())) },
        { name: d.base + '.mid', data: d.midi }, { name: d.base + '.musicxml', data: d.xml },
      ]),
    };
  }

  async function exportAs(kind) {
    closeMenus();
    if (!tl) return;
    toast(t('exp.working'), 30000);
    try {
      const out = await makeExport(kind);
      await saveFile(out.name, out.blob);
      toast(t('toast.saved'));
    } catch (e) {
      if (e && e.code === 'declined') { toast(''); return; }
      console.error(e);
      toast(e && e.code === 'rate_limited' ? t('toast.saveBusy') : errText(e, 'toast.saveUnavailable'), 4500);
    }
  }

  function buildExportMenu() {
    const menu = $('export-menu');
    menu.textContent = '';
    const add = (label, kind) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.dataset.kind = kind;
      b.addEventListener('click', () => exportAs(kind));
      menu.appendChild(b);
    };
    add(t('exp.pdf'), 'pdf');
    add(t('exp.png'), 'png');
    add(t(inArtifact ? 'exp.xmlZip' : 'exp.xml'), 'xml');
    add(t(inArtifact ? 'exp.midiZip' : 'exp.midi'), 'midi');
    add(t('exp.all'), 'zip');
    const p = document.createElement('p');
    p.textContent = t(inArtifact ? 'exp.zipNote' : 'exp.note');
    menu.appendChild(p);
  }

  /* ---------- 튜너 ---------- */
  const STRINGS = {
    guitar: [40, 45, 50, 55, 59, 64], bass: [28, 33, 38, 43], ukulele: [67, 60, 64, 69],
    violin: [55, 62, 69, 76], viola: [48, 55, 62, 69], cello: [36, 43, 50, 57], a: [57, 69],
  };
  function renderStrings() {
    const box = $('tn-strings');
    box.textContent = '';
    refTone.stop();
    STRINGS[$('tn-inst').value].forEach((midi) => {
      const b = document.createElement('button');
      b.className = 'btn';
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      b.textContent = noteLabel(midi);
      b.addEventListener('click', () => {
        const on = refTone.toggle(midi, tuner.a4);
        box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      box.appendChild(b);
    });
  }

  let micError = false;
  tuner.onReading = (r) => {
    const face = $('tn-face');
    if (!r) {
      face.classList.remove('live', 'intune');
      $('tn-note').textContent = '–';
      $('tn-oct').textContent = '';
      $('tn-needle').style.left = '50%';
      $('tn-cents').textContent = '±0';
      $('tn-hz').textContent = '–';
      $('tn-verdict').textContent = t(tuner.running ? 'tn.listening' : 'tn.idle');
      return;
    }
    const c = Math.round(r.cents);
    const ok = Math.abs(r.cents) < 5;
    face.classList.add('live');
    face.classList.toggle('intune', ok);
    $('tn-note').textContent = r.name;
    $('tn-oct').textContent = r.octave;
    $('tn-needle').style.left = 50 + Math.max(-50, Math.min(50, r.cents)) + '%';
    $('tn-cents').textContent = (c > 0 ? '+' : c < 0 ? '−' : '±') + Math.abs(c);
    $('tn-hz').textContent = r.freq.toFixed(1);
    $('tn-verdict').textContent = t(ok ? 'tn.ok' : r.cents < 0 ? 'tn.low' : 'tn.high');
  };

  function tunerTexts() {
    $('tn-toggle').textContent = t(tuner.running ? 'tn.off' : 'tn.on');
    $('tn-msg').hidden = !micError;
    $('tn-msg').textContent = t(inArtifact ? 'tn.noMicPreview' : 'tn.noMic');
    if (!$('tn-face').classList.contains('live')) tuner.onReading(null);
  }

  async function toggleTuner() {
    if (tuner.running) {
      tuner.stop();
    } else {
      micError = false;
      try { await tuner.start(); } catch (e) { micError = true; }
    }
    tunerTexts();
  }

  /* ---------- 설정 ---------- */
  function renderSkins() {
    const box = $('skins');
    box.textContent = '';
    SKINS.forEach(([id, bg, accent]) => {
      const b = document.createElement('button');
      b.className = 'skin';
      b.type = 'button';
      b.dataset.skin = id;
      b.setAttribute('aria-pressed', String(root.dataset.skin === id));
      const dot = document.createElement('i');
      dot.style.background = 'linear-gradient(135deg, ' + bg + ' 50%, ' + accent + ' 50%)';
      const name = document.createElement('span');
      name.textContent = t('skin.' + id);
      b.append(dot, name);
      b.addEventListener('click', () => {
        root.dataset.skin = id;
        saveKey('sf-skin', id);
        renderSkins();
      });
      box.appendChild(b);
    });
  }

  function setLayout(name) {
    root.dataset.layout = name;
    saveKey('sf-layout', name);
    $('layouts').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layout === name)));
  }

  function openSettings(open) {
    $('settings').hidden = !open;
    if (open) $('settings-close').focus();
  }

  // 언어가 바뀌면 글자로 만든 부분을 모두 다시 채운다.
  function applyLanguage() {
    i18n.apply();
    const st = $('sheet-status');
    if (st.dataset.key) st.textContent = t(st.dataset.key);
    $('btn-play').setAttribute('aria-label', t(player.playing ? 'pause' : 'play'));
    renderSkins();
    updateHead();
    renderSections();
    renderLibrary();
    tunerTexts();
    if (!$('panel-voice').hidden) renderVoices();
    if (!$('secpanel').hidden) openSectionForm(!!editingSection);
    $('rec-toggle').textContent = t(recorder.active ? 'cr.stop' : 'cr.record');
    $('li-toggle').textContent = t(follower.running ? 'li.stop' : 'li.start');
    $('hear-bpm').placeholder = t('hr.auto');
    ['sing-status', 'scan-status', 'li-status', 'hear-status'].forEach((id) => { const el = $(id); if (el.dataset.key && !/\{/.test(t(el.dataset.key))) el.textContent = t(el.dataset.key); });
  }

  /* ---------- 믹서 ---------- */
  const MIX = [['mix-melody', 'noteVol'], ['mix-click', 'clickVol'], ['mix-chords', 'chordVol'], ['mix-bass', 'bassVol'], ['mix-drums', 'drumVol']];
  const ACC = [['acc-chords', 'accChords'], ['acc-bass', 'accBass'], ['acc-drums', 'accDrums']];
  function renderMixer() {
    MIX.forEach(([id, key]) => { $(id).value = Math.round(prefs[key] * 100); });
    $('click-sound').value = prefs.clickSound;
    ACC.forEach(([id, key]) => $(id).setAttribute('aria-pressed', String(prefs[key])));
  }
  function toggleMixer(open) {
    const el = $('mixer');
    const show = open === undefined ? el.hidden : open;
    el.hidden = !show;
    if (show) { toggleSecPanel(false); el.style.bottom = $('transport').getBoundingClientRect().height + 'px'; }
    $('btn-mixer').setAttribute('aria-pressed', String(show));
    $('btn-mixer').setAttribute('aria-expanded', String(show));
  }

  /* ---------- 화면 전환 ---------- */
  const TABS = ['score', 'create', 'tuner', 'library'];
  let lastWidth = 0;
  let layoutTimer = 0;

  function relayout() {
    if ($('view-score').hidden || !state.xml || !osmd) return;
    lastWidth = $('sheet').clientWidth;
    draw(false);
  }

  // 악보 화면으로 바로 바꾼다 (hashchange를 기다리지 않고, 그리기 전에 화면이 보이도록)
  function showScore() {
    if (location.hash !== '#score') location.hash = '#score';
    route(); // hashchange는 나중에 오므로 지금 바로 화면을 바꾼다 (두 번 불려도 괜찮다)
  }

  const headHeight = () => root.style.setProperty('--head-h', Math.round(document.querySelector('.top').getBoundingClientRect().height) + 'px');

  function route() {
    headHeight();
    const name = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'score';
    TABS.forEach((tab) => {
      $('view-' + tab).hidden = tab !== name;
      const link = document.querySelector('.tabs a[data-tab="' + tab + '"]');
      if (tab === name) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    $('transport').hidden = name !== 'score';
    $('main').classList.toggle('no-transport', name !== 'score');
    closeMenus();
    if (name !== 'score') { player.pause(); toggleMixer(false); toggleSecPanel(false); stopListen(); }
    if (name !== 'create' && recorder.active) { clearInterval(recTimer); recorder.stop(); $('rec-toggle').textContent = t('cr.record'); status('sing-status', ''); }
    if (name !== 'tuner') {
      if (tuner.running) { tuner.stop(); tunerTexts(); }
      refTone.stop();
      $('tn-strings').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
    }
    if (name === 'score' && tl && (drawnHidden || Math.abs($('sheet').clientWidth - lastWidth) > 4)) relayout();
  }

  /* ---------- 시작 ---------- */
  const typing = (e) => !!(e.target.closest && e.target.closest('input, select, textarea'));

  function bind() {
    ['btn-open', 'btn-open2', 'btn-open3'].forEach((id) => $(id).addEventListener('click', () => $('file').click()));
    $('btn-sample').addEventListener('click', () => { showScore(); openSample(); });
    $('file').addEventListener('change', (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      importFiles(files);
    });
    const paper = $('paper');
    paper.addEventListener('dragover', (e) => { e.preventDefault(); paper.classList.add('drag'); });
    paper.addEventListener('dragleave', () => paper.classList.remove('drag'));
    paper.addEventListener('drop', (e) => {
      e.preventDefault();
      paper.classList.remove('drag');
      importFiles(e.dataTransfer.files);
    });
    $('sheet').addEventListener('click', onSheetClick);

    // 정보 줄: 박자, 템포, 조
    $('hud-time').addEventListener('change', (e) => changeMeter(e.target.value));
    $('bpm-down').addEventListener('click', () => setBpm(state.bpm - 2));
    $('bpm-up').addEventListener('click', () => setBpm(state.bpm + 2));
    $('bpm-val').addEventListener('click', () => typeInto('bpm-val', 'bpm-input', state.bpm, (v) => setBpm(parseFloat(v))));
    $('tr-down').addEventListener('click', () => setTranspose(state.transpose - 1));
    $('tr-up').addEventListener('click', () => setTranspose(state.transpose + 1));
    $('tr-val').addEventListener('click', () => typeInto('tr-val', 'key-input', keyNow().name.replace('♯', '#').replace('♭', 'b'), applyKey));

    // 연주 조작대
    $('btn-play').addEventListener('click', togglePlay);
    $('btn-stop').addEventListener('click', () => {
      const loopStart = player.loop ? player.loop.start : 0;
      player.stop();
      if (loopStart) player.seek(loopStart);
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('btn-metro').addEventListener('click', (e) => {
      player.metronome = !player.metronome;
      e.currentTarget.setAttribute('aria-pressed', String(player.metronome));
    });
    $('btn-follow').addEventListener('click', () => setFollow(!prefs.follow));
    $('btn-loop').addEventListener('click', () => {
      state.loop = !state.loop;
      $('btn-loop').setAttribute('aria-pressed', String(state.loop));
      applyLoop(false);
      if (state.loop) {
        $('btn-loop').setAttribute('aria-pressed', 'true');
        const sec = activeSec();
        toast(sec ? t('toast.loopSection', { name: sec.name }) : t('toast.loopAll'));
      }
    });
    $('seek').addEventListener('input', (e) => {
      if (!tl) return;
      const v = parseFloat(e.target.value);
      let idx = 0;
      for (let i = 0; i < tl.steps.length && tl.steps[i].t <= v + 1e-6; i++) idx = i;
      player.seek(idx);
    });

    // 구간
    $('btn-add-section').addEventListener('click', () => { if ($('secpanel').hidden || editingSection) openSectionForm(false); else toggleSecPanel(false); });
    $('btn-edit-section').addEventListener('click', () => openSectionForm(true));
    $('sec-delete').addEventListener('click', deleteSection);
    $('sec-cancel').addEventListener('click', () => toggleSecPanel(false));
    $('sec-preset').addEventListener('change', (e) => { $('sec-custom-wrap').hidden = e.target.value !== ''; if (e.target.value === '') $('sec-custom').focus(); });
    $('section-form').addEventListener('submit', submitSection);

    // 도구, 수정, 메모
    $('btn-tools').addEventListener('click', () => {
      const menu = $('tools-menu'), open = menu.hidden;
      closeMenus();
      menu.hidden = !open;
      $('btn-tools').setAttribute('aria-expanded', String(open));
    });
    $('tools-menu').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => runTool(b.dataset.tool)));
    $('gl-copy').addEventListener('click', copyGlassesLink);
    $('gl-link').addEventListener('focus', () => $('gl-link').select());
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { $(b.dataset.close).hidden = true; }));
    $('ly-apply').addEventListener('click', applyLyrics);
    $('vo-apply').addEventListener('click', applyVoice);
    $('vo-save').addEventListener('click', saveVoice);
    $('vo-type').addEventListener('change', () => { $('vo-custom').hidden = $('vo-type').value !== '__custom'; });
    $('vo-auto').addEventListener('change', (e) => { prefs.autoFit = e.target.checked; prefs.voice = $('vo-type').value === '__custom' ? prefs.voice : $('vo-type').value; savePrefs(); });
    $('btn-edit').addEventListener('click', () => setEditing(!state.editing));
    $('view-mode').addEventListener('change', (e) => { state.view = e.target.value; setStatus('status.drawing'); requestAnimationFrame(() => draw(true)); });
    $('li-toggle').addEventListener('click', toggleListen);
    $('li-close').addEventListener('click', () => { stopListen(); $('panel-listen').hidden = true; });
    $('ly-dictate').addEventListener('click', toggleDictation);
    $('new-create').addEventListener('click', createBlank);
    $('ed-done').addEventListener('click', () => setEditing(false));
    $('ed-controls').querySelectorAll('[data-shift]').forEach((b) => b.addEventListener('click', () => editOp({ type: 'shift', semitones: parseInt(b.dataset.shift, 10) })));
    $('ed-controls').querySelectorAll('[data-op]').forEach((b) => b.addEventListener('click', () => {
      const op = b.dataset.op;
      if (op === 'undo') undoLast();
      else if (op === 'addbar') addBarAfter();
      else if (op === 'lyric') editLyric();
      else if (op === 'chord') editChord();
      else editOp(op);
    }));
    $('composer').addEventListener('click', editComposer);
    const inline = $('inline-edit');
    inline.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); closeInline(true, false); }
      else if (e.key === 'Tab') { e.preventDefault(); closeInline(true, true); }
      else if (e.key === 'Escape') closeInline(false);
    });
    inline.addEventListener('blur', () => closeInline(true, false));

    // 고른 음표를 위아래로 끌어 반음씩 옮긴다
    const box = $('selbox');
    let drag = null;
    box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { box.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      drag = { y: e.clientY, semis: 0 };
    });
    box.addEventListener('pointermove', (e) => {
      if (!drag) return;
      drag.semis = Math.round((drag.y - e.clientY) / Math.max(4, 6 * prefs.zoom));
      box.textContent = drag.semis ? signed(drag.semis) : '';
      box.style.transform = 'translateY(' + (e.clientY - drag.y) + 'px)';
    });
    const endDrag = () => {
      if (!drag) return;
      const semis = drag.semis;
      drag = null;
      box.style.transform = '';
      box.textContent = '';
      if (semis) editOp({ type: 'shift', semitones: semis });
    };
    box.addEventListener('pointerup', endDrag);
    box.addEventListener('pointercancel', endDrag);
    box.style.cssText += ';display:flex;align-items:flex-start;justify-content:center;font-size:11px;font-weight:700;color:#111';

    $('btn-ink').addEventListener('click', () => setInk($('panel-ink').hidden));
    $('ink-done').addEventListener('click', () => setInk(false));
    $('ink-undo').addEventListener('click', () => { if (!ink.undo()) toast(t('toast.nothingUndo')); });
    $('click-sound').addEventListener('change', (e) => {
      prefs.clickSound = e.target.value;
      player.clickSound = prefs.clickSound;
      savePrefs();
      audio.playClick(audio.audioCtx(), audio.audioCtx().destination, 0, 2, prefs.clickSound, 1.2 * Math.max(0.2, prefs.clickVol)); // 미리 듣기
    });
    document.querySelectorAll('[data-ink]').forEach((b) => b.addEventListener('click', () => { inkState.tool = b.dataset.ink; ink.setTool(inkState.tool); renderInkBar(); }));

    // 내보내기, 공유
    $('btn-export').addEventListener('click', () => {
      const menu = $('export-menu');
      if (!menu.hidden) return closeMenus();
      closeMenus();
      if (!tl) return;
      buildExportMenu();
      menu.hidden = false;
      $('btn-export').setAttribute('aria-expanded', 'true');
    });
    $('btn-share').addEventListener('click', shareCurrent);
    // 메뉴·믹서·구간 창은 바깥 아무 데나 누르면 닫힌다
    document.addEventListener('click', (e) => {
      const inside = (sel) => !!(e.target.closest && e.target.closest(sel));
      if (!inside('.menu-anchor')) closeMenus();
      if (!$('mixer').hidden && !inside('#mixer') && !inside('#btn-mixer')) toggleMixer(false);
      if (!$('secpanel').hidden && !inside('#secpanel') && !inside('.secbar')) toggleSecPanel(false);
    });

    // 믹서
    $('btn-mixer').addEventListener('click', () => toggleMixer());
    MIX.forEach(([id, key]) => $(id).addEventListener('input', (e) => { prefs[key] = e.target.value / 100; applyMix(); savePrefs(); }));
    ACC.forEach(([id, key]) => $(id).addEventListener('click', () => {
      prefs[key] = !prefs[key];
      applyMix(); savePrefs(); renderMixer();
      if (prefs[key] && key !== 'accDrums' && tl && !tl.chords.length) toast(t('mix.noChords'), 4500);
    }));

    // 설정
    $('btn-settings').addEventListener('click', () => openSettings(true));
    $('settings-close').addEventListener('click', () => openSettings(false));
    $('settings').addEventListener('click', (e) => { if (e.target === $('settings')) openSettings(false); });
    $('layouts').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      setLayout(b.dataset.layout);
      setTimeout(() => { if (Math.abs($('sheet').clientWidth - lastWidth) > 4) relayout(); }, 50);
    }));
    $('chk-follow').addEventListener('change', (e) => setFollow(e.target.checked));
    const setZoom = (v) => {
      prefs.zoom = Math.max(0.4, Math.min(1.8, Math.round(v * 10) / 10));
      savePrefs();
      updateHead();
      draw(false);
    };
    $('zoom-out').addEventListener('click', () => setZoom(prefs.zoom - 0.1));
    $('zoom-in').addEventListener('click', () => setZoom(prefs.zoom + 0.1));
    $('my-name').value = prefs.myName;
    $('my-name').addEventListener('input', (e) => { prefs.myName = e.target.value.trim().slice(0, 40); savePrefs(); });
    const langSel = $('lang');
    i18n.LANGS.forEach(([code, label]) => {
      const o = document.createElement('option');
      o.value = code; o.textContent = label;
      langSel.appendChild(o);
    });
    langSel.value = i18n.lang;
    langSel.addEventListener('change', () => { i18n.setLang(langSel.value); applyLanguage(); });

    // 만들기
    const setRecBpm = (v) => { recBpm = Math.max(40, Math.min(200, v)); $('rec-bpm').textContent = '♩ ' + recBpm; };
    $('rec-bpm-down').addEventListener('click', () => setRecBpm(recBpm - 2));
    $('rec-bpm-up').addEventListener('click', () => setRecBpm(recBpm + 2));
    $('rec-toggle').addEventListener('click', toggleRecord);
    $('rec-file').addEventListener('click', () => $('file-audio').click());
    $('file-audio').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) singToScore(f); });
    $('hear-pick').addEventListener('click', () => $('file-hear').click());
    $('file-hear').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) hearFile(f); });
    $('scan-pick').addEventListener('click', () => $('file-scan').click());
    $('file-scan').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) scanFile(f); });
    document.addEventListener('paste', (e) => {
      if (typing(e)) return;
      const f = e.clipboardData && Array.from(e.clipboardData.files || []).find((x) => /^image\//.test(x.type));
      if (f) { e.preventDefault(); scanFile(f); }
    });

    // 튜너
    $('tn-toggle').addEventListener('click', toggleTuner);
    const setA4 = (v) => {
      tuner.a4 = Math.max(415, Math.min(466, v));
      $('a4-val').textContent = tuner.a4 + ' Hz';
      renderStrings();
    };
    $('a4-down').addEventListener('click', () => setA4(tuner.a4 - 1));
    $('a4-up').addEventListener('click', () => setA4(tuner.a4 + 1));
    $('tn-inst').addEventListener('change', renderStrings);

    // 키보드: 스페이스 재생, 1~9 구간 이동, 수정 모드에서 ↑↓로 반음 이동 · ←→로 음표 고르기
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { openSettings(false); closeMenus(); toggleMixer(false); toggleSecPanel(false); return; }
      // 되돌리기: 메모 중이면 메모를, 아니면 악보를
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && /^z$/i.test(e.key) && !typing(e) && !$('view-score').hidden) {
        e.preventDefault();
        if (!$('panel-ink').hidden) { if (!ink.undo()) toast(t('toast.nothingUndo')); } else undoLast();
        return;
      }
      if ($('view-score').hidden || !$('settings').hidden || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Space') {
        if (e.target.closest && e.target.closest('button, a')) return;
        e.preventDefault();
        togglePlay();
        return;
      }
      if (/^[1-9]$/.test(e.key)) {
        const sec = sortedSections()[parseInt(e.key, 10) - 1];
        if (sec) { e.preventDefault(); jumpSection(sec, false); }
        return;
      }
      // 글자 키: 이름이 그 글자로 시작하는 구간으로 (A, B … 또는 Chorus → c). 같은 글자가 여럿이면 누를 때마다 다음 것.
      if (/^[a-z]$/i.test(e.key) && !(state.editing && /^l$/i.test(e.key))) {
        if (jumpByLetter(e.key)) e.preventDefault();
        return;
      }
      if (!state.editing || !state.sel || !tl) return;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        editOp({ type: 'shift', semitones: (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 12 : 1) });
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        moveSel(e.key === 'ArrowRight' ? 1 : -1);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        const info = tools.noteInfo(state.xml, state.sel.mi, state.sel.off, tgtOf(state.sel));
        if (info && !info.rest) editOp('toggle');
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        editLyric();
      }
    });
    window.addEventListener('hashchange', route);
    window.addEventListener('resize', () => {
      clearTimeout(layoutTimer);
      headHeight();
      layoutTimer = setTimeout(() => { if (Math.abs($('sheet').clientWidth - lastWidth) > 4) relayout(); }, 250);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flushSync();
      if (document.hidden && tuner.running) { tuner.stop(); tunerTexts(); }
    });
    window.addEventListener('pagehide', flushSync);
  }

  async function start() {
    bind();
    renderMixer();
    setFollow(prefs.follow);
    setLayout(root.dataset.layout === 'focus' ? 'focus' : 'basic');
    route();
    renderStrings();
    applyLanguage();
    osmd = new window.opensheetmusicdisplay.OpenSheetMusicDisplay($('sheet'), {
      autoResize: false, backend: 'svg', drawTitle: false, drawSubtitle: false, drawComposer: false, drawLyricist: false,
      drawCredits: false, drawPartNames: false, drawMeasureNumbers: true, followCursor: false,
    });
    lastWidth = $('sheet').clientWidth;
    await openSample();

    if (inArtifact) window.claude.use('downloads').then((d) => { downloads = d; }).catch(() => {});
    setupDictation();
    backendPromise = store.init(
      (list, st) => { if (list) libList = list; libStatus = st; renderLibrary(); },
      (list) => { if (list) sharedList = list; renderShared(); },
    );
    backend = await backendPromise;
    if (!backend) libStatus = 'none';
    renderLibrary();
  }

  window.SA.app = {
    state, prefs, player, tuner, glassesLink, ink, follower, hearFile, removeClicks, get listenStats() { return listenStats; }, applyXml, singToScore, scanFile, importFile, importFiles, exportData, makeExport, openScore, flushSync, keyNow,
    get timeline() { return tl; }, get osmd() { return osmd; }, get step() { return step; }, get backend() { return backend; },
  };
  start();
})();
