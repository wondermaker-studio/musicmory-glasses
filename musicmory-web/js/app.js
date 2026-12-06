/* Musicmory app: 화면과 기능 연결 */
(function () {
  'use strict';
  const { core, audio, store, i18n, tools, listen, scan, leadsheet, edit, exporter, arrange, hear, Ink } = window.SA;
  const t = i18n.t;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const inArtifact = !!(window.claude && window.claude.use);
  // 휴대폰 앱(Capacitor)으로 실행 중인지
  const cap = window.Capacitor;
  const inApp = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  const appPlugin = (name) => (inApp ? (cap.registerPlugin ? cap.registerPlugin(name) : cap.Plugins && cap.Plugins[name]) : null);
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
    follow: true, clickSound: 'click', pianoStyle: 'auto', sing: false, zoom: window.innerWidth < 600 ? 0.7 : 1, myName: '', voices: [], voice: 'soprano', autoFit: false,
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
  player.sing = !!prefs.sing;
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
            display = state.view === 'piano' ? arrange.withPiano(display, prefs.pianoStyle, state.bpm) : arrange.withTab(display);
          } catch (e) {
            toast(errText(e, 'toast.openFail'), 4500);
            state.view = 'lead';
          }
        }
        $('view-mode').value = state.view;
        $('piano-style').hidden = state.view !== 'piano';
        $('view-mode').querySelector('option[value="piano"]').disabled = (state.info.parts || []).includes('Piano');
        state.displayXml = display;
        // 파트가 하나면 파트 이름을 적지 않는다 (피아노+멜로디처럼 여럿일 때만 적는다)
        osmd.setOptions({ autoBeam: state.generated, drawPartNames: state.info.partCount > 1 || state.view !== 'lead' });
        await osmd.load(display);
      }
      $('marks').textContent = '';
      osmd.zoom = prefs.zoom;
      osmd.render();
      // 피아노 반주 보기에서는 반주 악보도 함께 소리 낸다
      tl = audio.buildTimeline(osmd, $('paper'), state.currentXml, state.view === 'piano' ? 0 : state.info.partCount || 1);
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
      if (sf.open) sfMark();
      if (wasPlaying) player.play();
    } catch (e) {
      console.error(e);
      setStatus('status.fail');
    }
  }

  async function openScore(rec) {
    if (leadsheet.isLeadSheet(rec.xml)) return openChords(rec);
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

  // 제목 바꾸기: 제목을 누르면 그 자리에서 고친다. 악보 파일(MusicXML) 안의 제목도 같이 바꾼다.
  function renameScore() {
    const h = $('score-title');
    if (h.hidden) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'title-input';
    input.maxLength = 80;
    input.value = state.title || '';
    input.placeholder = t('untitled');
    input.setAttribute('aria-label', t('title.rename'));
    h.hidden = true;
    h.after(input);
    input.focus();
    input.select();
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      const v = input.value.trim().slice(0, 80);
      input.remove();
      h.hidden = false;
      if (!save || !v || v === state.title) return;
      state.title = v;
      try {
        const doc = core.parseXml(state.xml);
        let work = doc.querySelector('work');
        if (!work) { work = doc.createElement('work'); doc.documentElement.insertBefore(work, doc.documentElement.firstElementChild); }
        let wt = work.querySelector('work-title');
        if (!wt) { wt = doc.createElement('work-title'); work.appendChild(wt); }
        wt.textContent = v;
        const mt = doc.querySelector('movement-title');
        if (mt) mt.textContent = v;
        state.xml = core.serialize(doc);
        state.info = core.getXmlInfo(state.xml);
      } catch (e) { /* 제목만 바꾼다 */ }
      state.sample = false;
      updateHead();
      scheduleSync(true);
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));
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
        $('ly-text').focus({ preventScroll: true });
        centerOn($('panel-lyrics'));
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
        await applyXml(arrange.withPiano(state.xml, prefs.pianoStyle, state.bpm));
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
  const clickOut = new audio.ElementOut(); // 아이폰: 메트로놈을 미리 만든 소리 파일로 튼다
  const status = (id, key, vars) => { const el = $(id); el.hidden = !key; el.textContent = key ? t(key, vars) : ''; el.dataset.key = key || ''; };
  const recNow = () => (performance.now() - recorder.startedAt) / 1000; // 녹음 시작부터 지난 시간(초)

  // 녹음 메트로놈: 6/8·9/8·12/8은 8분음표마다 (6/8이면 한 마디 6번)
  function recMeter(bpm, beats, beatType) {
    if (!beats) [beats, beatType] = $('rec-time').value.split('/').map(Number);
    const compound = beatType === 8 && beats % 3 === 0 && beats > 3;
    const unitQ = compound ? 0.5 : 4 / beatType;
    return { beats, beatType, compound, beatSec: (unitQ * 60) / (bpm || recBpm), perBar: Math.round((beats * 4) / beatType / unitQ) };
  }
  const clickLevel = (meter, k) => (k === 0 ? 2 : meter.compound && k % 3 === 0 ? 1 : 0);

  function clickAt(ctx, when, level) {
    audio.playClick(ctx, ctx.destination, when, level, prefs.clickSound, 1.4 * Math.max(0.15, prefs.clickVol));
  }

  /* 녹음한 것을 어디에 넣을지: 새 악보 / 열린 악보 끝에 잇기 / 열린 악보의 몇째 마디부터 바꾸기 */
  function recTarget() {
    const mode = $('rec-target').value;
    if (mode === 'new' || !state.xml) return { mode: 'new' };
    const from = Math.max(1, parseInt($('rec-from').value, 10) || 1);
    let info;
    try { info = tools.meterAt(state.xml, mode === 'append' ? Math.max(1, tools.meterAt(state.xml, 1).lastNoteBar) : from); } catch (e) { return { mode: 'new' }; }
    return { mode, from, beats: info.beats, beatType: info.beatType, bars: info.bars };
  }
  // 고르는 칸을 바꾸면: 열린 악보의 빠르기·박자를 따른다
  function syncRecTarget() {
    const mode = $('rec-target').value;
    const has = !!state.xml;
    $('rec-from-wrap').hidden = mode !== 'replace';
    const note = $('rec-target-note');
    if (mode === 'new') { note.hidden = true; return; }
    note.hidden = false;
    if (!has) { note.textContent = t('cr.noOpen'); return; }
    const tg = recTarget();
    if (tg.mode === 'new') return;
    $('rec-from').max = String(Math.max(1, tg.bars));
    const time = tg.beats + '/' + tg.beatType;
    if (![...$('rec-time').options].some((o) => o.value === time)) $('rec-time').add(new Option(time, time));
    $('rec-time').value = time;
    setRecBpm(state.bpm || recBpm);
    note.textContent = t(mode === 'append' ? 'cr.appendNote' : 'cr.replaceNote', { title: state.title || t('untitled'), bar: tg.from, time, bpm: recBpm });
  }
  function setRecBpm(v) { recBpm = Math.max(40, Math.min(200, Math.round(v))); $('rec-bpm').textContent = '♩ ' + recBpm; }

  async function toggleRecord() {
    if (recorder.active) return finishRecording();
    player.pause();
    const music = $('rec-kind').value === 'music';
    if (!music && audio.useElement()) clickOut.prime(); // 누른 순간에 소리 통로를 열어 둔다 (아이폰)
    try {
      await recorder.start({ music });
    } catch (e) {
      status('sing-status', inArtifact ? 'cr.noMicPreview' : 'cr.noMic');
      return;
    }
    const meter = recMeter();
    const target = recTarget();
    recClock = { meter, music, target, first: 0, next: 0, mode: 'none' };
    $('rec-toggle').textContent = t('cr.stop');
    if (music) { // 주변 음악: 메트로놈 없이 바로 듣는다 (빠르기와 박자는 끝난 뒤 음악에서 찾는다)
      status('sing-status', 'cr.listeningMusic');
      if (!startPoly()) startLive(meter, 0); // 여러 음 실시간 화면이 안 되는 기기면 한 가락 화면으로
      return;
    }
    status('sing-status', 'cr.counting');
    recClock.first = await startClicks(meter);
    startLive(meter, recClock.first + meter.perBar * meter.beatSec);
  }
  // 메트로놈을 켠다. 첫 클릭의 녹음 시각(초)을 돌려준다.
  // 아이폰: 마디 몇 개 분량의 클릭을 소리 파일로 만들어 되풀이해 튼다 / 다른 곳: 소리 엔진으로 박마다 친다
  // cue: [{ t, midi, dur }] 첫 클릭부터의 초. 예비박 동안 앞 마디(또는 으뜸음)를 함께 들려준다.
  // bars: 아이폰에서 소리 파일 하나로 만들 마디 수 (예비박 포함). 그 뒤로는 클릭만 되풀이한다.
  async function startClicks(meter, cue, bars) {
    const vol = 1.4 * Math.max(0.15, prefs.clickVol);
    if (audio.useElement() && cue && cue.length) {
      const barSec = meter.perBar * meter.beatSec;
      const n = Math.max(2, bars || 24);
      try {
        const buf = await audio.renderSound(n * barSec + 0.1, 22050, (ctx, dest) => {
          for (let k = 0; k < n * meter.perBar; k++) audio.playClick(ctx, dest, 0.005 + k * meter.beatSec, clickLevel(meter, k % meter.perBar), prefs.clickSound, vol);
          cue.forEach((c) => audio.cueTone(ctx, dest, c.midi, 0.005 + c.t, c.dur, 0.32));
        });
        clickOut.el.onended = null;
        await clickOut.play(buf, false);
        const first = recNow() + 0.005;
        // 긴 녹음: 다 틀고 나면 클릭만 이어서 되풀이
        clickOut.el.onended = async () => {
          clickOut.el.onended = null;
          if (!recorder.active) return;
          try {
            const loop = await audio.renderSound(4 * barSec, 22050, (ctx, dest) => {
              for (let k = 0; k < 4 * meter.perBar; k++) audio.playClick(ctx, dest, 0.005 + k * meter.beatSec, clickLevel(meter, k % meter.perBar), prefs.clickSound, vol);
            });
            if (recorder.active) await clickOut.play(loop, true);
          } catch (e) { /* 클릭 없이 계속 */ }
        };
        return first;
      } catch (e) { console.warn('cue track failed', e); }
    }
    if (audio.useElement()) {
      const barSec = meter.perBar * meter.beatSec;
      const bars = Math.max(1, Math.ceil(8 / barSec));
      try {
        const buf = await audio.renderSound(bars * barSec, 32000, (ctx, dest) => {
          for (let k = 0; k < bars * meter.perBar; k++) audio.playClick(ctx, dest, 0.005 + k * meter.beatSec, clickLevel(meter, k % meter.perBar), prefs.clickSound, vol);
        });
        await clickOut.play(buf, true);
        return recNow() + 0.005;
      } catch (e) { console.warn('click track failed', e); return recNow() + 0.3; }
    }
    const ctx = await audio.readyCtx();
    const ctxFirst = ctx.currentTime + 0.3;
    const first = recNow() + 0.3;
    if (cue) cue.forEach((c) => audio.cueTone(ctx, ctx.destination, c.midi, ctxFirst + c.t, c.dur, 0.32));
    let next = 0;
    clearInterval(recTimer);
    recTimer = setInterval(() => {
      while (ctxFirst + next * meter.beatSec < ctx.currentTime + 0.3) {
        clickAt(ctx, Math.max(ctx.currentTime, ctxFirst + next * meter.beatSec), clickLevel(meter, next % meter.perBar));
        next++;
      }
    }, 50);
    return first;
  }
  function stopClicks() {
    clearInterval(recTimer);
    recTimer = 0;
    if (clickOut.el) clickOut.el.onended = null;
    clickOut.pause();
  }
  // 다른 화면으로 가면 녹음을 멈춘다 (악보로 만들지 않음)
  function abortRecording() {
    if (!recorder.active) return;
    stopClicks();
    stopLive(false);
    recorder.stop();
    $('rec-toggle').textContent = t('cr.record');
    status('sing-status', '');
  }

  /* 실시간 악보: 부르는 동안 들린 음을 박자 칸에 맞춰 바로 그린다 (끝나면 더 정확하게 다시 듣고 악보를 연다)
   * downbeat: 첫 마디 첫 박의 녹음 시각(초). 주변 음악이면 0 (예비박 없음) */
  let live = null, liveOsmd = null;
  function startLive(meter, downbeat) {
    if (!recorder.analyser) return;
    const music = recClock && recClock.music;
    const grid = parseInt($('rec-grid').value, 10) || 2;
    const buf = new Float32Array(recorder.analyser.fftSize);
    const sr = recorder.ctx.sampleRate;
    const L = new listen.Live(recBpm, Math.max(1, grid));
    if (state.xml && recTarget().mode !== 'new') L.setKey(scoreKey());
    live = { L, timer: 0, drawn: '', drawing: false, lastDraw: 0, meter };
    $('live').hidden = false;
    $('poly').hidden = true; $('live-sheet').parentElement.hidden = false; $('live-note').parentElement.hidden = false;
    $('live-note').textContent = '–';
    $('live-sheet').textContent = '';
    if (!liveOsmd) {
      liveOsmd = new opensheetmusicdisplay.OpenSheetMusicDisplay($('live-sheet'), {
        autoResize: false, backend: 'svg', drawTitle: false, drawSubtitle: false, drawComposer: false, drawLyricist: false,
        drawPartNames: false, drawMeasureNumbers: true, drawMetronomeMarks: false, autoBeam: true,
      });
    }
    const latency = audio.IOS ? 0.12 : 0.07; // 마이크로 들어온 소리가 분석될 때까지 걸리는 대략의 시간
    const gate = music ? 0.002 : 0.006; // 멀리서 나는 음악은 소리가 작다
    live.timer = setInterval(() => {
      if (!recorder.active || !recorder.analyser) return;
      recorder.analyser.getFloatTimeDomainData(buf);
      let rms = 0;
      for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
      rms = Math.sqrt(rms / buf.length);
      const hit = audio.detectPitch(buf, sr, gate);
      const midi = hit && hit.freq > 60 && hit.freq < 1600 ? 69 + 12 * Math.log2(hit.freq / 440) : null;
      const tNow = recNow() - downbeat - latency;
      $('live-note').textContent = midi === null ? '–' : noteLabel(Math.round(midi));
      if (tNow < 0) {
        $('live-bar').textContent = t('cr.counting');
        return;
      }
      if ($('sing-status').dataset.key === 'cr.counting') status('sing-status', 'cr.recording');
      const barLen = (meter.beats * 16) / meter.beatType;
      live.L.push(tNow, midi, music ? rms * 3 : rms);
      const units = live.L.current * live.L.slotUnits;
      $('live-bar').textContent = t('live.bar', { n: Math.floor(units / barLen) + 1 });
      drawLive(barLen);
    }, 25);
  }
  async function drawLive(barLen) {
    if (!live || live.drawing || performance.now() - live.lastDraw < 350) return;
    const all = live.L.events(live.L.current); // 지금 칸은 아직 채우는 중이라 빼고 그린다
    const curBar = Math.floor((live.L.current * live.L.slotUnits) / barLen);
    const from = Math.max(0, curBar - 3); // 마지막 네 마디만
    const events = all.filter((e) => e.start + e.dur > from * barLen).map((e) => {
      const st = Math.max(e.start, from * barLen);
      return { start: st - from * barLen, dur: e.start + e.dur - st, pitches: e.pitches };
    });
    const key = from + '|' + curBar + '|' + events.map((e) => e.start + ':' + e.dur + ':' + e.pitches[0]).join(',');
    if (key === live.drawn) return;
    live.drawing = true;
    live.lastDraw = performance.now();
    try {
      const avg = events.length ? events.reduce((a, e) => a + e.pitches[0], 0) / events.length : 67;
      const model = { title: '', tempo: recBpm, fifths: 0, beats: live.meter.beats, beatType: live.meter.beatType, bars: curBar - from + 1, parts: [{ name: '', clef: avg < 54 ? 'F' : 'G', events }] };
      let xml = core.modelToMusicXml(model);
      if (from > 0) xml = xml.replace(/<measure number="(\d+)"/g, (m, n) => '<measure number="' + (parseInt(n, 10) + from) + '"');
      await liveOsmd.load(xml);
      if (!live) return;
      liveOsmd.zoom = Math.min(prefs.zoom, 0.8);
      liveOsmd.render();
      live.drawn = key;
    } catch (e) { /* 다음 번에 다시 그린다 */ }
    if (live) live.drawing = false;
  }
  function stopLive(keep) {
    stopPoly(keep);
    if (!live) return;
    clearInterval(live.timer);
    live = null;
    if (!keep) $('live').hidden = true;
  }

  /* ---------- 들리는 음악 실시간 악보 (여러 음·화음) ----------
   * 마이크 소리를 Basic Pitch에 2초씩 넣어 찾은 음을 큰보표(높은음·낮은음자리표)에 시간 순으로 바로 찍고,
   * 아래 건반에 지금 울리는 음을 켠다. 멈추면 전체를 다시 들어 박자에 맞춘 악보를 연다. */
  let poly = null;
  const LETTER = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6], SHARP = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
  const diaOf = (m) => (Math.floor(m / 12) - 1) * 7 + LETTER[mod(m, 12)];
  function polyCanvas(el, cssH) {
    const dpr = Math.min(3, window.devicePixelRatio || 1), w = el.clientWidth || 360;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(cssH * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(cssH * dpr); }
    const g = el.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { g, w, h: cssH };
  }
  // now: 화면 오른쪽 끝의 시각(초). notes: [{t, d, p, open}]
  function drawPoly(notes, now) {
    const ink = '#23362F', faint = '#9AA59F', hot = '#7B5CFF';
    const { g, w, h } = polyCanvas($('poly-staff'), 222);
    g.clearRect(0, 0, w, h);
    const gap = 9, tBot = 78, bBot = 166; // 높은음자리표 맨 아래 줄(E4), 낮은음자리표 맨 아래 줄(G2)
    const yT = (d) => tBot - (d - 30) * (gap / 2), yB = (d) => bBot - (d - 18) * (gap / 2);
    const left = 46, right = w - 10, pps = Math.max(70, Math.min(140, w / 4.2));
    g.strokeStyle = faint; g.lineWidth = 1;
    for (let k = 0; k < 5; k++) {
      [tBot - k * gap, bBot - k * gap].forEach((y) => { g.beginPath(); g.moveTo(8, y + 0.5); g.lineTo(w - 6, y + 0.5); g.stroke(); });
    }
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(8.5, tBot - 4 * gap); g.lineTo(8.5, bBot); g.stroke();
    g.fillStyle = ink;
    g.textBaseline = 'alphabetic';
    g.font = '50px "Bravura","Noto Music","Apple Symbols","Segoe UI Symbol",serif';
    g.fillText('\u{1D11E}', 12, tBot + 9);
    g.font = '33px "Bravura","Noto Music","Apple Symbols","Segoe UI Symbol",serif';
    g.fillText('\u{1D122}', 13, bBot - 3 * gap + 2);
    // 박자 대신 1초마다 흐린 세로줄
    g.strokeStyle = 'rgba(35,54,47,0.08)';
    for (let s = Math.ceil(now - (right - left) / pps); s <= now; s++) {
      const x = right - (now - s) * pps;
      if (x < left) continue;
      g.beginPath(); g.moveTo(x + 0.5, tBot - 4 * gap); g.lineTo(x + 0.5, bBot); g.stroke();
    }
    g.save();
    g.beginPath(); g.rect(left - 14, 0, w - left + 14, h); g.clip();
    notes.forEach((n) => {
      const x = right - (now - n.t) * pps;
      const x2 = right - (now - (n.open ? now : n.t + n.d)) * pps;
      if (x2 < left - 20 || x > w + 10) return;
      const d = diaOf(n.p), treble = n.p >= 60, y = treble ? yT(d) : yB(d);
      const live = n.open || now - (n.t + n.d) < 0.15;
      // 덧줄
      g.strokeStyle = faint; g.lineWidth = 1;
      const ledgers = [];
      if (treble) { for (let L = 28; L >= d; L -= 2) ledgers.push(yT(L)); for (let L = 40; L <= d; L += 2) ledgers.push(yT(L)); }
      else { for (let L = 16; L >= d; L -= 2) ledgers.push(yB(L)); for (let L = 28; L <= d; L += 2) ledgers.push(yB(L)); }
      ledgers.forEach((ly) => { g.beginPath(); g.moveTo(x - 9, ly + 0.5); g.lineTo(x + 9, ly + 0.5); g.stroke(); });
      // 길이: 음표 뒤로 흐린 띠
      g.fillStyle = live ? 'rgba(123,92,255,0.22)' : 'rgba(35,54,47,0.12)';
      if (x2 - x > 8) g.fillRect(x + 4, y - 2.5, x2 - x - 4, 5);
      g.fillStyle = live ? hot : ink;
      g.beginPath(); g.ellipse(x, y, gap * 0.62, gap * 0.45, -0.35, 0, Math.PI * 2); g.fill();
      if (SHARP[mod(n.p, 12)]) { g.font = '600 14px system-ui, sans-serif'; g.fillText('♯', x - 17, y + 5); }
    });
    g.restore();
    // 건반: 지금 울리는 음
    const k = polyCanvas($('poly-keys'), 58), kg = k.g;
    const wide = k.w >= 700, lo = wide ? 21 : 36, hi = wide ? 108 : 96;
    const whites = [];
    for (let m = lo; m <= hi; m++) if (!SHARP[mod(m, 12)]) whites.push(m);
    const kw = k.w / whites.length;
    const on = new Set(notes.filter((n) => n.open || (n.t <= now + 0.05 && n.t + n.d >= now - 0.25)).map((n) => n.p));
    kg.clearRect(0, 0, k.w, k.h);
    whites.forEach((m, i) => {
      kg.fillStyle = on.has(m) ? hot : '#FFFFFF';
      kg.fillRect(i * kw + 0.5, 0, kw - 1, k.h - 1);
      kg.strokeStyle = '#C9CEC8'; kg.strokeRect(i * kw + 0.5, 0.5, kw - 1, k.h - 1.5);
    });
    let wi = 0;
    for (let m = lo; m <= hi; m++) {
      if (!SHARP[mod(m, 12)]) { wi++; continue; }
      kg.fillStyle = on.has(m) ? hot : '#1F2623';
      kg.fillRect(wi * kw - kw * 0.32, 0, kw * 0.64, k.h * 0.6);
    }
    // 가운데 도 표시
    const ci = whites.indexOf(60);
    if (ci >= 0) { kg.fillStyle = '#9AA59F'; kg.beginPath(); kg.arc(ci * kw + kw / 2, k.h - 8, 2.2, 0, Math.PI * 2); kg.fill(); }
  }
  function startPoly() {
    stopPoly();
    if (!recorder.analyser || !hear.Stream) return false;
    const S = new hear.Stream();
    poly = { S, raf: 0, ready: false, warned: false };
    $('poly').hidden = false;
    $('live').hidden = false;
    $('live-sheet').parentElement.hidden = true;
    $('live-note').parentElement.hidden = true;
    $('poly-count').textContent = t('poly.loading');
    hear.loadModel().then(() => { if (poly && poly.S === S) poly.ready = true; }).catch(() => {});
    const tapped = recorder.tap((x, sr) => {
      if (!poly || poly.S !== S) return;
      S.pushAt(x, sr);
      if (poly.ready) S.pump().catch((e) => console.warn('live listen', e));
    });
    if (!tapped) { stopPoly(); return false; }
    const frame = () => {
      if (!poly || poly.S !== S) return;
      const sec = S.seconds;
      $('poly-time').textContent = Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0');
      if (poly.ready) $('poly-count').textContent = t('poly.notes', { n: S.notes.length });
      if (S.skipped && !poly.warned) { poly.warned = true; toast(t('poly.slow'), 4000); }
      // 소리가 들어오고 모델이 계산하는 시간만큼 조금 늦게 보인다
      const lag = S.ms && S.ms < 400 ? 0.35 : Math.max(0.35, sec - S.dataEnd);
      drawPoly(S.notes, Math.max(0, sec - lag));
      poly.raf = requestAnimationFrame(frame);
    };
    frame();
    return true;
  }
  function stopPoly(keep) {
    if (!poly) return;
    cancelAnimationFrame(poly.raf);
    poly.S.stopped = true;
    recorder.untap();
    poly = null;
    if (!keep) { $('poly').hidden = true; $('live-sheet').parentElement.hidden = false; $('live-note').parentElement.hidden = false; }
  }

  async function finishRecording() {
    stopClicks();
    const c = recClock;
    const seconds = recorder.active ? recNow() : 0;
    stopLive(true);
    $('rec-toggle').textContent = t('cr.record');
    const blob = await recorder.stop();
    if (!blob || !c) { $('live').hidden = true; return; }
    const target = c.target;
    let opts;
    if (c.music) opts = { music: true };
    else {
      // 예비박 한 마디가 끝난 자리가 악보의 첫 박
      opts = { bpm: recBpm, beats: c.meter.beats, beatType: c.meter.beatType, offset: c.first + c.meter.perBar * c.meter.beatSec,
        clickStart: c.first, clickSec: c.meter.beatSec, grid: parseInt($('rec-grid').value, 10) || 2 };
    }
    // 녹음한 소리는 이 기기에 보관한다 (다시 악보로 만들거나 파일로 저장할 수 있게)
    try {
      const d = new Date();
      const name = t(c.music ? 'rc.nameMusic' : 'rc.nameVoice') + ' ' + d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      await store.recordings.add({ name, blob, seconds, kind: c.music ? 'music' : 'voice', opts });
      refreshRecs();
    } catch (e) { console.warn('could not keep recording', e); }
    if (c.music) await musicToScore(blob, target);
    else await singToScore(blob, opts, target);
    $('live').hidden = true;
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

  // 만든 악보를 둔다: 새 악보로 열거나, 열린 악보에 잇거나 그 자리를 바꾼다
  async function deliverModel(model, target, extra) {
    if (!target || target.mode === 'new' || !state.xml) {
      let xml = core.modelToMusicXml(model);
      if (extra && extra.harmonize) { try { xml = tools.harmonize(xml, 'triads'); } catch (e) { /* 코드 없이 */ } }
      await openNew({ xml, title: model.title, generated: true });
      return null;
    }
    // 화면은 조옮김한 악보를 보여 주므로, 그걸 보고 부른 음을 원래 조로 돌린다
    const shift = state.transpose || 0;
    if (shift) model.parts.forEach((p) => p.events.forEach((e) => { if (e.pitches) e.pitches = e.pitches.map((m) => m - shift); }));
    const res = tools.spliceMeasures(state.xml, core.modelToMusicXml(model), target.from, target.mode);
    await applyXml(res.xml, { generated: true });
    showScore();
    return res;
  }

  // 노래 → 악보. opts가 있으면 메트로놈에 맞춰 녹음한 것 (박 자리를 안다).
  // AI 모델(여러 음·사람 목소리에 강함)로 듣고, 모델을 못 쓰면 단선율 음높이 추적으로 대신한다.
  async function transcribeSung(file, opts, onP, key) {
    const meter = opts && opts.beats ? opts : recMeter();
    const title = (file.name || '').replace(/\.[^.]+$/, '') || undefined;
    let res;
    try {
      await hear.loadModel();
      const { pcm } = await hear.decode(file);
      let notes = await hear.detectNotes(pcm, (p) => onP(Math.round(p * 90)));
      const dbg = opts && opts.debug;
      if (dbg) dbg.push(['detect', notes.map((n) => n.t.toFixed(2) + '+' + n.d.toFixed(2) + ':' + n.p).join(' ')]);
      let offset = opts && opts.offset;
      // 예비박 동안 들려준 안내음(앞 마디·으뜸음)이 녹음에 들어갔으면 버린다
      if (offset !== undefined) notes = notes.filter((n) => n.t + n.d > offset - 0.05 || n.t > offset - 0.2);
      if (opts && opts.clickStart !== undefined) { // 메트로놈 소리가 녹음에 섞였으면: 녹음 지연을 재고 클릭 소리는 지운다
        const fixed = removeClicks(notes, opts.clickStart, opts.clickSec);
        notes = fixed.notes;
        offset += fixed.delay;
      }
      // 들은 음 다듬기: 부른 높이에 가장 가까운 음, 한 음 안의 음정 변화, 조성에 맞는 음
      try {
        notes = (await listen.refineNotes(notes.filter((n) => n.p >= 36 && n.p <= 88), pcm, 22050, (p) => onP(90 + Math.round(p * 10)), { key: key || (opts && opts.key) })).notes;
      } catch (e) { console.warn('refine failed', e); }
      if (dbg) dbg.push(['refined', notes.map((n) => n.t.toFixed(2) + '+' + n.d.toFixed(2) + ':' + n.p).join(' '), 'offset', offset]);
      const grid = offset !== undefined ? { start: offset, spb: 60 / opts.bpm } : undefined;
      res = hear.notesToModel(notes, { mode: 'melody', voice: true, out: hear.lastOutput, snap: opts && opts.grid, bpm: opts && opts.bpm, beats: opts ? meter.beats : 0, beatType: opts ? meter.beatType : 0, grid, title: title || 'My melody' });
    } catch (e) {
      if (e && e.message === 'err.noNotesHeard') throw new Error('err.noVoice');
      console.warn('model path failed, using pitch tracker', e);
      const { pcm, sampleRate } = await listen.decodeFile(file);
      res = await listen.transcribe(pcm, sampleRate, Object.assign({ beats: meter.beats, beatType: meter.beatType, title }, opts || {}), (p) => onP(Math.round(p * 100)));
    }
    // 박자 칸에 맞추기 (기본: 8분음표). 메트로놈에 맞춰 부른 노래일 때만
    if (opts && opts.grid) listen.quantizeModel(res.model, opts.grid);
    res.model.composer = prefs.myName || ''; // 내가 부른 곡은 내 이름을 작곡가로
    return res;
  }
  // 열린 악보의 조성(보이는 음 기준): 악보에 넣는 녹음은 이 조성에 맞춰 음을 고른다
  function scoreKey() {
    const k = keyNow();
    return { tonic: (((k.fifths * 7) % 12) + 12 + (k.minor ? 9 : 0)) % 12, minor: k.minor };
  }
  async function singToScore(file, opts, target) {
    const key = target && target.mode !== 'new' && state.xml ? scoreKey() : undefined;
    try {
      status('sing-status', 'cr.working', { p: 0 });
      const res = await transcribeSung(file, opts, (p) => status('sing-status', 'cr.working', { p }), key);
      const put = await deliverModel(res.model, target);
      status('sing-status', '');
      toast(put ? t(target.mode === 'append' ? 'cr.appended' : 'cr.replaced', { n: put.bars, bar: put.from }) : t('cr.done', { n: res.notes, bpm: res.bpm }), 5000);
    } catch (e) {
      console.error(e);
      status('sing-status', e && /^err\./.test(e.message) ? e.message : 'toast.openFail');
    }
  }

  // 주변에서 튼 음악을 녹음한 것 → 악보 (빠르기·박자를 음악에서 찾는다)
  async function musicToScore(blob, target) {
    try {
      status('sing-status', 'hr.loading', { p: 0 });
      const into = target && target.mode !== 'new' && state.xml;
      const res = await hear.transcribe(blob, {
        mode: into ? 'melody' : $('hear-mode').value,
        bpm: into ? state.bpm : 0, beats: into ? target.beats : 0, beatType: into ? target.beatType : 0, title: t('rc.nameMusic'),
      }, (st, p) => status('sing-status', st === 'model' ? 'hr.loading' : st === 'listen' ? 'hr.listening' : 'hr.writing', { p }));
      const put = await deliverModel(res.model, into ? target : null, { harmonize: res.mode === 'melody' });
      status('sing-status', '');
      toast(put ? t(target.mode === 'append' ? 'cr.appended' : 'cr.replaced', { n: put.bars, bar: put.from })
        : t('hr.done', { what: t('hr.' + res.mode), n: res.notes, bpm: res.bpm, time: res.beats + '/' + res.beatType }), 6000);
    } catch (e) {
      console.error(e);
      hearFail('sing-status', e);
    }
  }
  // 오디오 → 악보가 실패했을 때: 아는 오류는 그 설명을, 모르는 오류는 어느 단계에서 무엇 때문인지 보여 준다 (알려 주면 고칠 수 있게)
  function hearFail(id, e) {
    const m = e && e.message;
    if (m && /^err\./.test(m)) return status(id, m);
    if (e && e.stage) {
      const mem = /memory|allocat|out of|OOM|texture/i.test(m || '');
      if (mem) return status(id, 'err.audioMemory');
      return status(id, 'hr.failAt', { stage: t('hr.stage' + e.stage[0].toUpperCase() + e.stage.slice(1)), msg: String(m || '').slice(0, 160) });
    }
    status(id, 'hr.fail');
  }

  // 오디오 파일(피아노, 노래, 밴드 곡) → 악보. mode: 'auto' | 'lead' | 'piano' | 'melody'
  // 듣는 동안 그 파일을 틀어 준다 (함께 들으면서 확인)
  let hearing = false;
  let hearLast = null; // 마지막으로 악보로 만든 파일 (설정을 바꿔 다시 쓰기용)
  async function hearFile(file, mode, redo) {
    if (hearing) return;
    hearing = true;
    location.hash = '#create';
    const au = $('hear-audio');
    $('hear-redo-row').hidden = true;
    if (!redo) try {
      if (au.dataset.url) URL.revokeObjectURL(au.dataset.url);
      au.dataset.url = URL.createObjectURL(file);
      au.src = au.dataset.url;
      au.hidden = false;
      const p = au.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* 틀지 못해도 악보는 만든다 */ }
    try {
      const [beats, beatType] = $('hear-time').value === 'auto' ? [0, 0] : $('hear-time').value.split('/').map(Number); // 자동이면 박자를 직접 판단
      const bpm = parseInt($('hear-bpm').value, 10);
      const res = await hear.transcribe(file, {
        mode: mode || $('hear-mode').value, bpm: bpm >= 40 && bpm <= 220 ? bpm : 0, beats, beatType,
        title: (file.name || '').replace(/\.[^.]+$/, '') || undefined,
      }, (st, p) => status('hear-status', st === 'model' ? 'hr.loading' : st === 'listen' ? 'hr.listening' : 'hr.writing', { p }));
      if (redo && hearLast && hearLast.id && state.id === hearLast.id && state.xml) {
        // 다시 쓰기: 방금 만든 악보를 새 결과로 바꾼다 (되돌리기로 앞의 결과로 돌아갈 수 있다)
        let xml = core.modelToMusicXml(res.model);
        if (res.mode === 'melody') { try { xml = tools.harmonize(xml, 'triads'); } catch (e) { /* 코드 없이 */ } }
        await applyXml(xml, { generated: true });
        showScore();
        await flushSync();
      } else await deliverModel(res.model, null, { harmonize: res.mode === 'melody' });
      hearLast = { file, id: state.id };
      status('hear-status', '');
      toast(t('hr.done', { what: t('hr.' + res.mode), n: res.notes, bpm: res.bpm, time: res.beats + '/' + res.beatType }) + (res.clipped ? ' ' + t('hr.clipped') : ''), 6000);
    } catch (e) {
      console.error(e);
      hearFail('hear-status', e);
    } finally {
      hearing = false;
      hearRedoShow(false);
    }
  }
  // 파일을 넣은 뒤 결과·빠르기·박자를 바꾸면 "다시 쓰기"를 눈에 띄게
  function hearRedoShow(changed) {
    const row = $('hear-redo-row');
    row.hidden = !hearLast;
    if (!hearLast) return;
    $('hear-redo-name').textContent = hearLast.file.name || '';
    $('hear-redo').classList.toggle('primary', !!changed);
    $('hear-redo-hint').hidden = !changed;
  }

  /* ---------- 내 녹음 목록: 듣기, 다시 악보로, 파일로 저장, 지우기 ---------- */
  const fmtSec = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const dayKey = (ms) => { const d = new Date(ms || 0); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function dayName(ms) {
    const d = new Date(ms || 0), now = new Date();
    const k = dayKey(ms);
    if (k === dayKey(now.getTime())) return t('rc.today');
    if (k === dayKey(now.getTime() - 86400000)) return t('rc.yesterday');
    try { return d.toLocaleDateString(i18n.locale, { year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric', month: 'long', day: 'numeric', weekday: 'short' }); } catch (e) { return k; }
  }
  const recsOpenDays = new Set();
  async function refreshRecs() {
    const box = $('recs-list');
    let list = [];
    try { list = await store.recordings.list(); } catch (e) { /* 저장소를 못 쓰면 빈 목록 */ }
    box.textContent = '';
    $('recs-empty').hidden = list.length > 0;
    const total = list.reduce((a, r) => a + (r.seconds || 0), 0);
    $('lib-recs-count').textContent = list.length ? t('rc.count', { n: list.length, time: fmtSec(total) }) : t('rc.empty');
    $('lib-recs-peek').textContent = list.slice(0, 2).map((r) => r.name).join(' · ');
    // 날짜별 폴더 (최근 날짜가 위, 가장 최근 날짜는 열어 둔다)
    const days = new Map();
    list.forEach((r) => { const k = dayKey(r.date); if (!days.has(k)) days.set(k, []); days.get(k).push(r); });
    let first = true;
    days.forEach((recs, k) => {
      const det = document.createElement('details');
      det.className = 'day';
      det.dataset.day = k;
      det.open = first || recsOpenDays.has(k);
      first = false;
      det.addEventListener('toggle', () => { if (det.open) recsOpenDays.add(k); else recsOpenDays.delete(k); });
      const sum = document.createElement('summary');
      const nm = document.createElement('span');
      nm.textContent = dayName(recs[0].date);
      const sm = document.createElement('small');
      sm.textContent = t('rc.count', { n: recs.length, time: fmtSec(recs.reduce((a, r) => a + (r.seconds || 0), 0)) });
      sum.append(nm, sm);
      const ul = document.createElement('ul');
      ul.className = 'recs';
      recs.forEach((r) => ul.appendChild(recRow(r)));
      det.append(sum, ul);
      box.appendChild(det);
    });
  }
  function recRow(r) {
    const li = document.createElement('li');
    const nm = document.createElement('div');
    nm.className = 'rn';
    const b = document.createElement('b');
    b.textContent = r.name;
    const sm = document.createElement('small');
    let tm = '';
    try { tm = new Date(r.date).toLocaleTimeString(i18n.locale, { hour: 'numeric', minute: '2-digit' }) + ' · '; } catch (e) { /* 시간 없이 */ }
    sm.textContent = tm + fmtSec(r.seconds || 0) + ' · ' + Math.max(1, Math.round(r.size / 1024)) + ' KB';
    nm.append(b, sm);
    li.appendChild(nm);
    const btn = (key, fn, cls) => {
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'btn' + (cls ? ' ' + cls : '');
      x.textContent = t(key);
      x.addEventListener('click', fn);
      li.appendChild(x);
    };
    btn('rc.play', () => playRec(r.id));
    btn('rc.score', () => rescoreRec(r.id), 'primary');
    btn('rc.save', () => saveRec(r.id));
    btn('rc.delete', async () => {
      if (!confirm(t('rc.confirmDelete', { name: r.name }))) return;
      await store.recordings.remove(r.id);
      refreshRecs();
    });
    return li;
  }
  async function recFile(id) {
    const r = await store.recordings.get(id);
    if (!r) return null;
    const ext = /mp4|m4a|aac/.test(r.type) ? 'm4a' : /ogg/.test(r.type) ? 'ogg' : /wav/.test(r.type) ? 'wav' : 'webm';
    const safe = r.name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'recording';
    return { r, file: new File([r.blob], safe + '.' + ext, { type: r.type }) };
  }
  async function playRec(id) {
    const x = await recFile(id);
    if (!x) return;
    const au = $('recs-audio');
    if (au.dataset.url) URL.revokeObjectURL(au.dataset.url);
    au.dataset.url = URL.createObjectURL(x.file);
    au.src = au.dataset.url;
    au.hidden = false;
    const p = au.play();
    if (p && p.catch) p.catch(() => {});
  }
  // 다시 악보로: 지금 고른 '넣을 곳'(새 악보 / 잇기 / 바꾸기)을 따른다
  async function rescoreRec(id) {
    const x = await recFile(id);
    if (!x) return;
    const target = recTarget();
    location.hash = '#create'; // 진행 상황은 만들기 화면에 보인다
    if (x.r.kind === 'music') return musicToScore(x.file, target);
    return singToScore(x.file, x.r.opts || undefined, target);
  }
  // 파일로 저장: 공유 시트(파일 앱에 저장, 메일, 에어드롭 …)를 쓰고, 안 되면 내려받기
  async function saveRec(id) {
    const x = await recFile(id);
    if (!x) return;
    try {
      if (navigator.canShare && navigator.canShare({ files: [x.file] })) { await navigator.share({ files: [x.file], title: x.r.name }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(x.file);
    a.download = x.file.name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  /* ---------- 악보 보면서 불러서 고치기 ----------
   * 🎤를 누르고 악보에서 시작 마디(와 끝 마디)를 누른 뒤 녹음 → 부르는 음이 그 자리에 바로 써진다.
   * 멈추면 녹음을 더 정확하게 다시 듣고 그 마디들을 확정한다 (되돌리기 한 번으로 원래대로). */
  const sf = { open: false, from: 1, to: 0, rec: null };
  // 마디마다 화면 위 상자 (줄이 바뀌어도 마디는 한 줄 안에 있다)
  function barBoxes() {
    const out = new Map();
    try {
      const svg = $('sheet').querySelector('svg');
      if (!svg || !osmd.GraphicSheet) return out;
      const pr = $('paper').getBoundingClientRect(), sr = svg.getBoundingClientRect();
      const ox = sr.left - pr.left, oy = sr.top - pr.top, k = 10 * osmd.zoom;
      const own = state.info && state.info.partCount ? state.info.partCount : 1;
      osmd.GraphicSheet.MeasureList.forEach((row, mi) => {
        let box = null;
        (row || []).slice(0, Math.max(1, own)).forEach((gm) => {
          if (!gm || !gm.PositionAndShape) return;
          const ps = gm.PositionAndShape, pos = ps.AbsolutePosition, size = ps.Size;
          const x0 = ox + pos.x * k, y0 = oy + (pos.y + ps.BorderTop) * k, x1 = x0 + size.width * k, y1 = oy + (pos.y + ps.BorderBottom) * k;
          box = box ? { x0: Math.min(box.x0, x0), y0: Math.min(box.y0, y0), x1: Math.max(box.x1, x1), y1: Math.max(box.y1, y1) } : { x0, y0, x1, y1 };
        });
        if (box) out.set(mi + 1, box);
      });
    } catch (e) { /* 표시만 못 한다 */ }
    return out;
  }
  function barAt(clientX, clientY) {
    const pr = $('paper').getBoundingClientRect(), x = clientX - pr.left, y = clientY - pr.top;
    let best = 0, bestD = Infinity;
    barBoxes().forEach((b, n) => {
      const dx = x < b.x0 ? b.x0 - x : x > b.x1 ? x - b.x1 : 0;
      const dy = y < b.y0 - 40 ? b.y0 - 40 - y : y > b.y1 + 40 ? y - b.y1 - 40 : 0;
      const d = dx + dy * 3;
      if (d < bestD) { bestD = d; best = n; }
    });
    return bestD < 60 ? best : 0;
  }
  // 고른 마디(들)를 칠한다. 녹음 중이면 지금 부르는 마디를 진하게
  function sfMark() {
    let layer = $('sf-marks');
    if (!layer) { layer = document.createElement('div'); layer.id = 'sf-marks'; $('paper').insertBefore(layer, $('sheet')); }
    layer.textContent = '';
    if (!sf.open) return;
    const boxes = barBoxes();
    const last = sf.to || sf.from;
    for (let n = sf.from; n <= last; n++) {
      const b = boxes.get(n);
      if (!b) continue;
      const d = document.createElement('div');
      d.className = 'sf-bar' + (sf.rec && sf.rec.bar === n ? ' now' : '') + (n === sf.from ? ' first' : '');
      d.style.cssText = 'left:' + (b.x0 - 2) + 'px;top:' + (b.y0 - 10) + 'px;width:' + (b.x1 - b.x0 + 4) + 'px;height:' + (b.y1 - b.y0 + 20) + 'px';
      layer.appendChild(d);
    }
    if (sf.rec && sf.rec.bar > last && boxes.get(sf.rec.bar)) { // 끝을 안 정했으면 지금 마디도 보인다
      const b = boxes.get(sf.rec.bar), d = document.createElement('div');
      d.className = 'sf-bar now';
      d.style.cssText = 'left:' + (b.x0 - 2) + 'px;top:' + (b.y0 - 10) + 'px;width:' + (b.x1 - b.x0 + 4) + 'px;height:' + (b.y1 - b.y0 + 20) + 'px';
      layer.appendChild(d);
    }
  }
  function sfInfo() {
    $('sf-from').value = String(sf.from);
    $('sf-to').value = sf.to ? String(sf.to) : '';
    $('sf-from').max = $('sf-to').max = String(tl ? tl.scoreMeasures : 1);
    if (!sf.rec) $('sf-msg').textContent = t('sf.pick', { from: sf.from, to: sf.to ? sf.to : t('sf.end') });
    sfMark();
  }
  function openSingFix(open) {
    if (!open && sf.rec) sfStop(false);
    sf.open = open && !!state.xml;
    $('singfix').hidden = !sf.open;
    document.body.classList.toggle('sf-open', sf.open);
    $('btn-singfix').setAttribute('aria-pressed', String(sf.open));
    if (sf.open) {
      toggleMixer(false);
      toggleSecPanel(false);
      // 시작 마디: 고른 음표 → 재생 위치 → 1마디
      let cur = 1;
      if (state.sel) cur = state.sel.mi + 1;
      else if (tl && tl.steps.length) cur = tl.measures[tl.steps[Math.min(player.pos, tl.steps.length - 1)].mIdx].n + 1;
      sf.from = cur;
      sf.to = 0;
      $('singfix').style.bottom = $('transport').getBoundingClientRect().height + 'px';
      $('sf-rec').textContent = t('sf.record');
      $('sf-now').textContent = '';
    }
    sfInfo();
    if (sf.open) root.style.setProperty('--sf-h', Math.round($('singfix').getBoundingClientRect().height) + 'px');
  }
  // 악보를 누르면: 처음엔 시작 마디, 그 뒤 마디를 누르면 끝 마디, 앞을 누르면 새로 시작
  function sfPick(e) {
    const n = barAt(e.clientX, e.clientY);
    if (!n) return;
    if (sf.to || n <= sf.from || !sf.picked) { sf.from = n; sf.to = 0; sf.picked = true; }
    else { sf.to = n; sf.picked = false; }
    sfInfo();
  }

  // 예비박 한 마디 동안 들려줄 소리: 앞 마디의 멜로디. 첫 마디(또는 앞 마디가 비었으면)는 으뜸음을 두 박 동안.
  // 화면에 보이는 높이(조옮김 반영) 그대로 들려준다.
  function countInCue(from, meter, bpm) {
    const spq = 60 / bpm, barQ = (meter.beats * 4) / meter.beatType, cue = [];
    const melodyOf = (n) => {
      const out = [];
      if (!tl) return out;
      tl.steps.forEach((s) => {
        const m = tl.measures[s.mIdx];
        if (m.n !== n - 1) return;
        let top = null;
        s.notes.forEach((x) => { if (x.part === 0 && (!top || x.midi > top.midi)) top = x; });
        if (top) out.push({ q: s.q - m.q, midi: top.midi, len: top.len });
      });
      return out;
    };
    if (from > 1) {
      melodyOf(from - 1).forEach((x) => { if (x.q < barQ - 1e-6) cue.push({ t: x.q * spq, midi: x.midi, dur: Math.min(x.len, barQ - x.q) * spq * 0.95 }); });
    }
    if (!cue.length) {
      const key = keyNow();
      const tonicPc = ((key.fifths * 7) % 12 + 12 + (key.minor ? 9 : 0)) % 12;
      const near = melodyOf(from)[0] || melodyOf(from + 1)[0];
      const ref = near ? near.midi : 64;
      let midi = ref - ((((ref - tonicPc) % 12) + 12) % 12); // ref 아래 가장 가까운 으뜸음
      if (ref - midi > 6) midi += 12;
      const twoBeats = meter.compound ? barQ / 2 : Math.min(barQ, 2 * (4 / meter.beatType));
      cue.push({ t: 0, midi, dur: twoBeats * spq * 0.95 });
    }
    return cue;
  }

  async function sfRecord() {
    if (sf.rec) return sfStop(true);
    player.pause();
    if (audio.useElement()) clickOut.prime();
    const orig = state.xml;
    const m = tools.meterAt(orig, sf.from);
    const bpm = state.bpm || 100;
    const meter = recMeter(bpm, m.beats, m.beatType);
    try { await recorder.start({ music: false }); } catch (e) { toast(t(inArtifact ? 'cr.noMicPreview' : 'cr.noMic'), 5000); return; }
    const grid = parseInt($('rec-grid').value, 10) || 2;
    sf.rec = { orig, meter, bpm, grid, bar: sf.from, L: new listen.Live(bpm, grid), drawn: '', drawing: false, lastDraw: 0, liveXml: null, timer: 0, first: 0 };
    sf.rec.L.setKey(scoreKey());
    $('sf-rec').textContent = t('sf.stop');
    $('sf-msg').textContent = t('cr.counting');
    $('btn-singfix').classList.add('rec');
    sfMark();
    sf.rec.first = await startClicks(meter, countInCue(sf.from, meter, bpm), sf.to ? sf.to - sf.from + 3 : 24);
    if (!sf.rec) return;
    const downbeat = sf.rec.first + meter.perBar * meter.beatSec;
    const barLen = (meter.beats * 16) / meter.beatType;
    const maxBars = sf.to ? sf.to - sf.from + 1 : 0;
    const buf = recorder.analyser ? new Float32Array(recorder.analyser.fftSize) : null;
    const sr = recorder.ctx ? recorder.ctx.sampleRate : 48000;
    sf.rec.timer = setInterval(() => {
      const r = sf.rec;
      if (!r || !recorder.active) return;
      const tNow = recNow() - downbeat - (audio.IOS ? 0.12 : 0.07);
      let midi = null, rms = 0;
      if (buf && recorder.analyser) {
        recorder.analyser.getFloatTimeDomainData(buf);
        for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
        rms = Math.sqrt(rms / buf.length);
        const hit = audio.detectPitch(buf, sr, 0.006);
        midi = hit && hit.freq > 60 && hit.freq < 1600 ? 69 + 12 * Math.log2(hit.freq / 440) : null;
      }
      $('sf-now').textContent = midi === null ? '–' : noteLabel(Math.round(midi - (state.transpose || 0)) + (state.transpose || 0));
      if (tNow < 0) return;
      r.L.push(tNow, midi, rms);
      const bar = Math.floor((r.L.current * r.L.slotUnits) / barLen); // 0부터
      if (maxBars && bar >= maxBars) { sfStop(true); return; } // 끝 마디까지 불렀으면 저절로 멈춘다
      if (sf.from + bar !== r.bar) { r.bar = sf.from + bar; sfMark(); }
      $('sf-msg').textContent = t('sf.singing', { bar: r.bar });
      sfLive(barLen, bar);
    }, 25);
  }
  // 지금까지 부른 음을 악보의 그 자리에 바로 써 넣는다 (자주 그리면 느려서 0.6초마다)
  async function sfLive(barLen, bar) {
    const r = sf.rec;
    if (!r || r.drawing || performance.now() - r.lastDraw < 600) return;
    const events = r.L.events(r.L.current);
    const key = bar + '|' + events.map((e) => e.start + ':' + e.dur + ':' + e.pitches[0]).join(',');
    if (key === r.drawn) return;
    r.drawing = true;
    r.lastDraw = performance.now();
    try {
      const shift = state.transpose || 0;
      const model = { title: '', tempo: r.bpm, fifths: 0, beats: r.meter.beats, beatType: r.meter.beatType, bars: bar + 1,
        parts: [{ name: '', clef: 'G', events: events.map((e) => ({ start: e.start, dur: e.dur, pitches: e.pitches.map((p) => p - shift) })) }] };
      const res = tools.spliceMeasures(r.orig, core.modelToMusicXml(model), sf.from, 'replace', { keepRests: true });
      if (sf.rec !== r) return;
      r.liveXml = res.xml;
      state.xml = res.xml;
      state.info = core.getXmlInfo(res.xml);
      await draw(true);
      sfMark();
      sfScroll(sf.from + bar);
      r.drawn = key;
    } catch (e) { console.warn('live write failed', e); }
    r.drawing = false;
  }
  function sfScroll(n) {
    const b = barBoxes().get(n);
    if (!b) return;
    const pr = $('paper').getBoundingClientRect();
    const top = pr.top + b.y0, bottom = pr.top + b.y1;
    const headH = document.querySelector('.top').getBoundingClientRect().bottom;
    const limit = $('singfix').getBoundingClientRect().top;
    if (top < headH + 8 || bottom > limit - 8) window.scrollTo({ top: window.scrollY + top - headH - 40, behavior: 'smooth' });
  }
  // 멈춤. keep=true면 녹음을 다시 정확하게 듣고 그 마디들을 확정한다
  async function sfStop(keep) {
    const r = sf.rec;
    if (!r) return;
    sf.rec = null;
    clearInterval(r.timer);
    stopClicks();
    $('btn-singfix').classList.remove('rec');
    $('sf-rec').textContent = t('sf.record');
    $('sf-now').textContent = '';
    const seconds = recorder.active ? recNow() : 0;
    const blob = await recorder.stop();
    // 화면은 부르는 동안 써 넣은 악보 그대로 두고, 원래 악보 위에 확정한다
    state.xml = r.orig;
    state.info = core.getXmlInfo(r.orig);
    if (!keep || !blob) { await draw(true); sfInfo(); return; }
    const opts = { bpm: r.bpm, beats: r.meter.beats, beatType: r.meter.beatType, offset: r.first + r.meter.perBar * r.meter.beatSec, clickStart: r.first, clickSec: r.meter.beatSec, grid: r.grid };
    try {
      const d = new Date();
      await store.recordings.add({ name: (state.title || t('rc.nameVoice')) + ' · ' + t('sf.barN', { n: sf.from }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), blob, seconds, kind: 'voice', opts });
    } catch (e) { console.warn('could not keep recording', e); }
    $('sf-msg').textContent = t('sf.final', { p: 0 });
    const target = { mode: 'replace', from: sf.from };
    try {
      const res = await transcribeSung(blob, opts, (p) => { $('sf-msg').textContent = t('sf.final', { p }); }, scoreKey());
      // 끝 마디를 정했으면 그 뒤로 넘친 음은 버린다
      if (sf.to) {
        const len = ((sf.to - sf.from + 1) * r.meter.beats * 16) / r.meter.beatType;
        res.model.parts.forEach((p) => { p.events = p.events.filter((e) => e.start < len).map((e) => Object.assign({}, e, { dur: Math.min(e.dur, len - e.start) })); });
        res.model.bars = Math.min(res.model.bars || Infinity, sf.to - sf.from + 1);
      }
      const put = await deliverModel(res.model, target);
      toast(t('cr.replaced', { n: put ? put.bars : 0, bar: sf.from }), 5000);
    } catch (e) {
      console.warn('final pass failed, keeping the live version', e);
      if (r.liveXml) { await applyXml(r.liveXml, { generated: true }); toast(t('cr.replaced', { n: r.bar - sf.from + 1, bar: sf.from }), 5000); }
      else { await draw(true); toast(t(e && /^err\./.test(e.message) ? e.message : 'err.noVoice'), 5000); }
    }
    sfInfo();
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

  /* ---------- 가사·코드 악보 (리드시트) ---------- */
  // PDF·스크린샷에서 가사와 코드를 읽어 정리한 악보. 보관함에는 일반 악보와 같은 자리에 저장한다.
  const cs = { rec: null, size: 18, saveTimer: 0, tap: false, pick: null, partLock: 0 };
  try { cs.size = Math.max(13, Math.min(34, parseInt(localStorage.getItem('sf-cs-size'), 10) || 18)); } catch (e) { /* 기본 크기 */ }
  async function leadFiles(files) {
    files = Array.from(files || []).filter(Boolean);
    if (!files.length) return;
    location.hash = '#create';
    status('ls-status', 'ls.reading', { d: 1, n: files.length });
    try {
      const res = await leadsheet.read(files, (d, n) => status('ls-status', 'ls.reading', { d: Math.min(d + 1, n), n }));
      status('ls-status', '');
      // 코드가 하나도 없으면 오선 악보일 가능성이 크다: 미리보기(Claude)에서는 음표까지 읽는 스캔으로
      if (!res.chordLines && inArtifact && files.length === 1) return scanFile(files[0]);
      const title = leadsheet.parse(res.text).meta.title || t('ls.untitled');
      const rec = { id: null, title, xml: leadsheet.wrap(res.text), transpose: 0, type: 'chords' };
      if (!backend && backendPromise) await backendPromise;
      if (backend) { try { rec.id = await backend.save(rec); } catch (e) { console.error(e); } }
      await openChords(rec);
      toast(res.chordLines ? t('ls.done', { c: res.chordLines, l: res.lyricLines }) : t('ls.noChords'), 6000);
    } catch (e) {
      console.error(e);
      const m = e && e.message;
      // 오선 악보만 있는 그림: 미리보기(Claude)에서는 음표까지 읽는 스캔으로 넘긴다
      if (m === 'err.noText' && inArtifact && files.length === 1) { status('ls-status', ''); return scanFile(files[0]); }
      status('ls-status', m && /^err\./.test(m) ? m : 'ls.fail');
    }
  }
  async function openChords(rec) {
    flushSync();
    player.stop();
    clearTimeout(cs.saveTimer);
    cs.rec = { id: rec.id || null, title: rec.title || '', text: leadsheet.unwrap(rec.xml), transpose: rec.transpose || 0 };
    $('cs-edit').hidden = true;
    $('cs-gl').hidden = true;
    $('cs-body').hidden = false;
    cs.tap = false;
    closeChordPicker();
    window.scrollTo(0, 0);
    if (location.hash !== '#chords') location.hash = '#chords';
    route();
    renderChords();
    renderLibrary();
  }
  function renderChords() {
    const r = cs.rec;
    if (!r) return;
    const { meta } = leadsheet.parse(r.text);
    const key = meta.key || leadsheet.guessKey(r.text);
    $('cs-title').textContent = meta.title || r.title || t('ls.untitled');
    const bits = [];
    if (meta.artist) bits.push(meta.artist);
    if (key) bits.push(t('ls.keyIs', { k: leadsheet.transposeKey(key, r.transpose) }) + (r.transpose ? ' (' + t('ls.orig', { k: key }) + ')' : ''));
    if (meta.capo) bits.push('Capo ' + meta.capo);
    if (meta.tempo) bits.push('♩=' + meta.tempo);
    if (meta.time) bits.push(meta.time);
    $('cs-meta').textContent = bits.join(' · ');
    $('cs-key').textContent = r.transpose ? (r.transpose > 0 ? '+' : '') + r.transpose + (key ? ' · ' + leadsheet.transposeKey(key, r.transpose) : '') : key || '0';
    const body = $('cs-body');
    body.style.setProperty('--cs-size', cs.size + 'px');
    body.classList.toggle('tap', !!cs.tap);
    body.textContent = '';
    body.appendChild(leadsheet.render(r.text, { transpose: r.transpose, tap: !!cs.tap }));
    $('cs-tap-btn').setAttribute('aria-pressed', cs.tap ? 'true' : 'false');
    $('cs-tap-hint').hidden = !cs.tap;
    // 파트 막대: 누르면 그 파트로
    const bar = $('cs-parts');
    const parts = leadsheet.partsOf(r.text);
    bar.textContent = '';
    bar.hidden = parts.length < 2;
    parts.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.part = String(i);
      b.setAttribute('aria-pressed', 'false');
      b.title = p.name;
      if (p.short) { const s = document.createElement('b'); s.textContent = p.short; b.appendChild(s); }
      b.appendChild(document.createTextNode(p.name));
      bar.appendChild(b);
    });
    chordsPartNow();
  }
  function chordsGoPart(i) {
    const sec = document.getElementById('cs-part-' + i);
    if (!sec) return;
    cs.partLock = Date.now();
    markPart(i);
    sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function markPart(i) {
    const bar = $('cs-parts');
    let on = null;
    bar.querySelectorAll('.chip').forEach((c) => { const v = c.dataset.part === String(i); c.setAttribute('aria-pressed', v ? 'true' : 'false'); if (v) on = c; });
    if (on && on.scrollIntoView && bar.scrollWidth > bar.clientWidth) {
      const x = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2;
      bar.scrollLeft = Math.max(0, x);
    }
  }
  // 지금 화면 위쪽에 있는 파트를 막대에 표시
  function chordsPartNow() {
    if ($('view-chords').hidden || $('cs-parts').hidden) return;
    if (cs.partLock && Date.now() - cs.partLock < 900) return;
    const line = $('cs-parts').getBoundingClientRect().bottom + 12;
    let cur = 0;
    document.querySelectorAll('#cs-body .cs-sec[data-part]').forEach((sec) => { if (sec.getBoundingClientRect().top <= line) cur = +sec.dataset.part; });
    markPart(cur);
  }
  function chordsTap(on) {
    cs.tap = on === undefined ? !cs.tap : !!on;
    if (cs.tap) chordsEdit(false);
    closeChordPicker();
    renderChords();
  }

  /* 코드 고르기: 가사 글자(넣기)나 이미 있는 코드(바꾸기·지우기)를 눌렀을 때 */
  const CP_ROOTS = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const CP_QUALS = ['', 'm', '7', 'maj7', 'm7', 'sus4', 'sus2', 'add9', '6', '9', 'dim', 'aug', 'm7b5'];
  function chordsFlats() { const r = cs.rec; const { meta } = leadsheet.parse(r.text); return leadsheet.prefersFlats(meta.key || leadsheet.guessKey(r.text), r.transpose, r.text); }
  function cpParse(v) {
    const m = /^([A-G](?:#|b)?)([^/]*)(?:\/([A-G](?:#|b)?))?$/.exec(v.trim());
    return m ? { root: m[1], qual: m[2], bass: m[3] || '' } : { root: '', qual: '', bass: '' };
  }
  function cpSet(v, typed) {
    if (!typed) $('cp-text').value = v;
    const c = cpParse(v);
    const mark = (id, val) => $(id).querySelectorAll('.chip[data-v]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === val ? 'true' : 'false'));
    mark('cp-root', c.root); mark('cp-qual', c.root ? c.qual : '\u0000'); mark('cp-bass', c.root ? c.bass : '\u0000');
    $('cp-recent').querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', b.dataset.chord === v ? 'true' : 'false'));
  }
  function cpRow(id, label, vals, fn, show) {
    const row = $(id);
    row.textContent = '';
    const lab = document.createElement('span');
    lab.className = 'lab';
    lab.textContent = label;
    row.appendChild(lab);
    vals.forEach((v) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.v = v;
      b.textContent = show ? show(v) : v;
      b.addEventListener('click', () => fn(v));
      row.appendChild(b);
    });
  }
  function openChordPicker(target) {
    const r = cs.rec;
    cs.pick = target;
    const flats = chordsFlats();
    // 최근(이 곡에서 쓴) 코드
    const rec = $('cp-recent');
    rec.textContent = '';
    const used = leadsheet.chordsUsed(r.text).slice(0, 12);
    if (used.length) {
      const lab = document.createElement('span'); lab.className = 'lab'; lab.textContent = t('ls.recent'); rec.appendChild(lab);
      used.forEach((ch) => {
        const v = leadsheet.transposeChord(ch, r.transpose, flats);
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip'; b.dataset.chord = v; b.textContent = v;
        b.addEventListener('click', () => { cpSet(v); chordPickOk(); });
        rec.appendChild(b);
      });
    }
    const cur = () => cpParse($('cp-text').value);
    cpRow('cp-root', t('ls.root'), CP_ROOTS, (v) => { const c = cur(); cpSet(v + c.qual + (c.bass ? '/' + c.bass : '')); });
    cpRow('cp-qual', t('ls.quality'), CP_QUALS, (v) => { const c = cur(); if (c.root) cpSet(c.root + v + (c.bass ? '/' + c.bass : '')); }, (v) => v || 'maj');
    cpRow('cp-bass', t('ls.bass'), [''].concat(CP_ROOTS), (v) => { const c = cur(); if (c.root) cpSet(c.root + c.qual + (v ? '/' + v : '')); }, (v) => (v ? '/' + v : '–'));
    // 고른 낱말: 글자(음절)마다 칸 — 코드가 붙을 자리를 고른다
    const where = $('cp-where');
    where.textContent = '';
    if (target.slots) {
      const lab = document.createElement('span'); lab.className = 'lab'; lab.textContent = t('ls.where'); where.appendChild(lab);
      target.slots.forEach((sl, k) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip slot'; b.dataset.k = String(k);
        const sm = document.createElement('small');
        sm.textContent = sl.chord ? leadsheet.transposeChord(sl.chord, r.transpose, flats) : '\u00a0';
        b.appendChild(sm);
        b.appendChild(document.createTextNode(sl.ch));
        b.addEventListener('click', () => cpSlot(k, true));
        where.appendChild(b);
      });
      cpSlot(target.pos, false);
    } else {
      cpSet(target.chord ? leadsheet.transposeChord(target.chord, r.transpose, flats) : '');
      $('cp-del').hidden = !target.chord;
    }
    $('cp-word').textContent = target.slots ? '“' + target.slots.map((x) => x.ch).join('') + '”' : '';
    $('cs-pick').hidden = false;
    document.body.classList.add('picking');
    // 고른 낱말이 아래 판에 가리지 않게
    requestAnimationFrame(() => {
      const el = document.querySelector('#cs-body i.on') || document.querySelector('#cs-body i.sel');
      if (!el) return;
      const top = $('cs-pick').querySelector('.cp-in').getBoundingClientRect().top;
      const rc = el.getBoundingClientRect();
      if (rc.bottom > top - 16) window.scrollBy({ top: rc.bottom - top + 60, behavior: 'smooth' });
      else if (rc.top < 90) window.scrollBy({ top: rc.top - 120, behavior: 'smooth' });
    });
  }
  // 낱말 안에서 코드 자리 고르기
  function cpSlot(k, user) {
    const p = cs.pick;
    if (!p || !p.slots) return;
    p.pos = k;
    const sl = p.slots[k];
    $('cp-where').querySelectorAll('.chip.slot').forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === String(k) ? 'true' : 'false'));
    document.querySelectorAll('#cs-body i.on').forEach((i) => i.classList.remove('on'));
    if (sl.el) sl.el.classList.add('on');
    const flats = chordsFlats();
    // 그 자리에 코드가 있으면 그 코드를, 없으면 지금 고른 코드를 그대로 둔다
    if (sl.chord) cpSet(leadsheet.transposeChord(sl.chord, cs.rec.transpose, flats));
    else if (!user) cpSet('');
    $('cp-del').hidden = !sl.chord;
  }
  function closeChordPicker() {
    $('cs-pick').hidden = true;
    cs.pick = null;
    document.body.classList.remove('picking');
    document.querySelectorAll('#cs-body i.sel, #cs-body i.on').forEach((i) => i.classList.remove('sel', 'on'));
  }
  function chordPickApply(chord) {
    const r = cs.rec, p = cs.pick;
    if (!r || !p) return;
    const t0 = p.slots ? Object.assign({ l: p.l }, p.slots[p.pos]) : p;
    // 화면에 보이는 조(조옮김한 것)로 고른 코드를 원래 조로 되돌려 저장한다
    const orig = chord ? leadsheet.transposeChord(chord, -r.transpose, leadsheet.prefersFlats(leadsheet.parse(r.text).meta.key || leadsheet.guessKey(r.text), 0, r.text)) : '';
    r.text = t0.chord && t0.at !== undefined ? leadsheet.replaceChord(r.text, t0.l, t0.at, t0.len, orig) : leadsheet.setChordAt(r.text, t0.l, t0.c, orig);
    closeChordPicker();
    const y = window.scrollY;
    renderChords();
    window.scrollTo(0, y);
    clearTimeout(cs.saveTimer);
    cs.saveTimer = setTimeout(() => saveChords(true), 600);
  }
  function chordPickOk() {
    const v = $('cp-text').value.trim().replace(/♯/g, '#').replace(/♭/g, 'b');
    if (!v) return chordPickApply('');
    if (!leadsheet.isChord(v)) { toast(t('ls.badChord', { c: v }), 3500); return; }
    chordPickApply(v);
  }
  // 낱말 하나를 고른다: 그 낱말의 글자들을 칸으로 (코드가 이미 있는 글자는 그 코드와 함께)
  function chordsPickWord(el) {
    const l = el.dataset.l, w = el.dataset.w;
    const line = el.closest('.cs-line');
    const els = Array.from(line.querySelectorAll('i[data-w="' + w + '"]')).filter((i) => i.dataset.l === l);
    if (!els.length) return;
    closeChordPicker();
    els.forEach((i) => i.classList.add('sel'));
    const slots = els.map((i) => ({ el: i, ch: i.textContent, c: +i.dataset.c, chord: i.dataset.chord, at: i.dataset.at !== undefined ? +i.dataset.at : undefined, len: i.dataset.len !== undefined ? +i.dataset.len : undefined }));
    // 처음 자리: 누른 글자에 코드가 있으면 거기, 아니면 낱말에 있는 첫 코드, 없으면 첫 글자
    let pos = els.indexOf(el);
    if (!slots[pos].chord) { const k = slots.findIndex((x) => x.chord); pos = k >= 0 ? k : 0; }
    openChordPicker({ l: +l, slots, pos });
  }
  function chordsBodyClick(e) {
    if (!cs.tap) return;
    const ch = e.target.closest('.cs-ch[data-chord]');
    if (ch) {
      // 코드를 누르면 그 아래 낱말을 고르고 그 코드 자리로
      const i = ch.closest('.cs-seg').querySelector('i[data-w]');
      if (i && i.dataset.chord) return chordsPickWord(i);
      return openChordPicker({ l: +ch.dataset.l, at: +ch.dataset.at, len: +ch.dataset.len, chord: ch.dataset.chord });
    }
    const add = e.target.closest('.cs-add');
    if (add) { closeChordPicker(); return openChordPicker({ l: +add.dataset.l, c: +add.dataset.c }); }
    let el = e.target.closest('i[data-c]');
    if (!el) return;
    // 띄어쓰기를 눌렀으면 바로 앞 낱말로
    if (!el.dataset.w) { let p = el.previousElementSibling; if (!p) { const ps = el.closest('.cs-seg').previousElementSibling; p = ps && ps.querySelector('.cs-ly i:last-child'); } while (p && !p.dataset.w) p = p.previousElementSibling; if (!p) return; el = p; }
    chordsPickWord(el);
  }
  // 새로 쓰기: 빈 틀로 시작해 편집 화면을 연다
  async function newLeadSheet() {
    const text = t('ls.template').replace(/\\n/g, '\n') + '\n';
    await openChords({ id: null, title: '', xml: leadsheet.wrap(text), transpose: 0 });
    chordsEdit(true);
  }
  function editInsertPart(name) {
    const ta = $('cs-text');
    const v = ta.value, pos = ta.selectionStart || 0;
    // 같은 종류가 이미 있으면 번호를 붙인다 (Verse 2, Chorus 2…)
    let label = name;
    if (name === 'Verse') {
      const n = (v.match(/^#\s*Verse\b/gim) || []).length;
      label = 'Verse ' + (n + 1);
    }
    const lineStart = v.lastIndexOf('\n', pos - 1) + 1;
    const ins = (lineStart > 0 && v[lineStart - 2] !== '\n' ? '\n' : '') + '# ' + label + '\n';
    ta.value = v.slice(0, lineStart) + ins + v.slice(lineStart);
    const at = lineStart + ins.length;
    ta.setSelectionRange(at, at);
    ta.focus();
  }
  function editAutoParts() {
    const ta = $('cs-text');
    // 이미 붙은 파트 이름을 지우고 다시 나눈다
    const bare = ta.value.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n').replace(/\n{3,}/g, '\n\n');
    const out = leadsheet.autoParts(bare);
    if (out === bare) { toast(t('ls.autoNone'), 4000); return; }
    ta.value = out;
    toast(t('ls.autoDone', { n: leadsheet.partsOf(out).length }), 3500);
  }
  function chordsRecord() {
    const r = cs.rec;
    return { id: r.id || undefined, title: leadsheet.parse(r.text).meta.title || r.title, xml: leadsheet.wrap(r.text), transpose: r.transpose, type: 'chords' };
  }
  async function saveChords(full) {
    const r = cs.rec;
    if (!r) return;
    if (!backend && backendPromise) await backendPromise;
    if (!backend) return;
    try {
      if (full || !r.id) r.id = await backend.save(chordsRecord());
      else await backend.patch(r.id, { transpose: r.transpose });
    } catch (e) { console.error(e); toast(t('toast.saveFail')); }
  }
  function chordsTranspose(d) {
    const r = cs.rec;
    if (!r) return;
    r.transpose = Math.max(-11, Math.min(11, r.transpose + d));
    renderChords();
    clearTimeout(cs.saveTimer);
    cs.saveTimer = setTimeout(() => saveChords(false), 800);
  }
  function chordsSize(d) {
    cs.size = Math.max(13, Math.min(34, cs.size + d));
    try { localStorage.setItem('sf-cs-size', String(cs.size)); } catch (e) { /* 이번만 */ }
    renderChords();
  }
  function chordsEdit(open) {
    if (open && cs.tap) { cs.tap = false; closeChordPicker(); renderChords(); }
    $('cs-edit').hidden = !open;
    $('cs-body').hidden = !!open;
    $('cs-parts').hidden = !!open || $('cs-parts').childElementCount < 2;
    if (open) { $('cs-text').value = cs.rec.text; $('cs-text').focus(); }
  }
  async function chordsSaveEdit() {
    const fx = leadsheet.fromChordRows($('cs-text').value);
    cs.rec.text = fx.text.replace(/\s+$/, '') + '\n';
    if (fx.n) toast(t('ls.moved', { n: fx.n }), 3500);
    chordsEdit(false);
    renderChords();
    await saveChords(true);
    toast(t('ls.saved'));
  }
  async function chordsGlasses() {
    const r = cs.rec;
    try {
      const url = await glassesLink({ t: leadsheet.parse(r.text).meta.title || r.title, c: r.text, k: r.transpose });
      $('cs-gl-link').value = url;
      $('cs-gl-open').href = url;
      $('cs-gl').hidden = false;
      $('cs-gl').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (e) { toast(e.message, 4000); }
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
      if (ext === 'pdf' || /^image\//.test(file.type) || ['png', 'jpg', 'jpeg', 'heic', 'webp', 'gif', 'bmp'].includes(ext)) return await leadFiles([file]);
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
    const list = Array.from(files || []);
    // 그림 여러 장(한 곡의 스크린샷)은 한 곡의 가사·코드 악보로 합친다
    const pics = list.filter((f) => /^image\//.test(f.type) || /\.(png|jpe?g|heic|webp|gif|bmp)$/i.test(f.name || ''));
    if (pics.length > 1) await leadFiles(pics);
    for (const f of list) if (pics.length < 2 || !pics.includes(f)) await importFile(f);
  }

  // 보관함 안의 '내 녹음' 폴더: 누르면 녹음 목록이 열리고, '‹ 보관함'으로 돌아온다
  // 보관함 폴더: null(첫 화면) | 'scores' | 'leads' | 'recs' | 'shared'
  let libFolder = null;
  const LIB_PANELS = { scores: 'lib-scores', leads: 'lib-leads', recs: 'lib-recs', shared: 'lib-shared' };
  function openFolder(name) {
    libFolder = LIB_PANELS[name] ? name : null;
    $('lib-main').hidden = !!libFolder;
    document.querySelector('#view-library .libhead').hidden = !!libFolder && libFolder !== 'scores';
    Object.keys(LIB_PANELS).forEach((k) => { $(LIB_PANELS[k]).hidden = k !== libFolder; });
    if (libFolder !== 'recs') { const au = $('recs-audio'); au.pause(); au.hidden = true; }
    if (libFolder === 'recs') refreshRecs();
    window.scrollTo(0, 0);
  }
  function openRecsFolder(open) { openFolder(open ? 'recs' : null); }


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
    const all = libList.slice().sort((a, b) => b.updatedAt - a.updatedAt);
    const fill = (ulId, emptyId, list, countId, peekId) => {
      const ul = $(ulId);
      ul.textContent = '';
      ul.hidden = !list.length;
      $(emptyId).hidden = !!list.length;
      $(countId).textContent = t('lib.nItems', { n: list.length });
      $(peekId).textContent = list.slice(0, 2).map((x) => x.title || t('untitled')).join(' · ');
      list.forEach((item) => {
        const bits = [];
        if (item.transpose) bits.push(t('lib.tr', { v: signed(item.transpose) }));
        if (item.bpm) bits.push(t('lib.tempo', { v: item.bpm }));
        if (item.updatedAt) bits.push(when(item.updatedAt));
        ul.appendChild(libRow(item, {
          current: item.type === 'chords' ? !!(cs.rec && cs.rec.id === item.id && location.hash === '#chords') : item.id === state.id && location.hash !== '#chords', detail: bits.join(' · '),
          open: async () => {
            try {
              const rec = await backend.load(item.id);
              if (leadsheet.isLeadSheet(rec.xml)) return openChords(rec);
              showScore();
              await openScore(rec);
            } catch (e) { console.error(e); toast(errText(e, 'toast.loadFail')); }
          },
          remove: async () => { await backend.remove(item.id); if (state.id === item.id) state.id = null; },
        }).li);
      });
    };
    fill('lib-list', 'lib-empty', all.filter((x) => x.type !== 'chords'), 'lib-scores-count', 'lib-scores-peek');
    fill('lead-list', 'lead-empty', all.filter((x) => x.type === 'chords'), 'lib-leads-count', 'lib-leads-peek');
    renderShared();
  }

  function renderShared() {
    const has = !!(backend && backend.shared);
    $('shared-wrap').hidden = !has;
    $('lib-shared-li').hidden = !has;
    if (!has && libFolder === 'shared') openFolder(null);
    $('lib-shared-count').textContent = t('lib.nItems', { n: has ? sharedList.length : 0 });
    $('lib-shared-peek').textContent = has ? sharedList.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 2).map((x) => x.title || t('untitled')).join(' · ') : '';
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
            if (leadsheet.isLeadSheet(rec.xml)) return openChords(Object.assign(rec, { id: null }));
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
  const GLASSES_HOME = 'https://wondermaker-studio.github.io/musicmory-glasses/musicmory-web/glasses/';
  function glassesBase() {
    if (!inApp && location.protocol === 'https:' && !/(^|\.)claude\.ai$|claudeusercontent|anthropic|^localhost$/.test(location.hostname)) return new URL('glasses/', location.href).href;
    return GLASSES_HOME;
  }
  async function glassesLink(obj) {
    const payload = JSON.stringify(obj || {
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
  async function copyGlassesLink(e, id) {
    const box = $(id || 'gl-link');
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

  // 악보를 누르면 열려 있던 도구 창(음역 맞추기, 안경, 가사, 연주 따라가기)은 닫는다. 수정·펜 모드는 그대로.
  function closeToolPanels() {
    ['panel-voice', 'panel-glasses', 'panel-lyrics'].forEach((id) => { const el = $(id); if (el && !el.hidden && !el.contains(document.activeElement)) el.hidden = true; });
    if (!$('panel-listen').hidden && !follower.running) $('panel-listen').hidden = true;
  }
  async function onSheetClick(e) {
    closeToolPanels();
    if (sf.open) { if (!sf.rec) sfPick(e); return; } // 불러서 고치기: 누른 마디를 고른다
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

  // 앱에서는 파일을 임시 폴더에 쓰고 공유 시트(파일에 저장, 카카오톡, 메일, AirDrop…)를 띄운다.
  async function saveInApp(filename, blob) {
    const fs = appPlugin('Filesystem'), share = appPlugin('Share');
    if (!fs || !share) throw { code: 'unavailable' };
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    const name = filename.replace(/[\\/:*?"<>|]/g, '_');
    const res = await fs.writeFile({ path: name, data: btoa(bin), directory: 'CACHE' });
    try {
      await share.share({ title: name, files: [res.uri] });
    } catch (e) {
      if (/cancel/i.test((e && (e.message || e.errorMessage)) || '')) throw { code: 'declined' };
      throw e;
    }
  }

  async function saveFile(filename, blob) {
    if (inArtifact) {
      if (!downloads) throw { code: 'unavailable' };
      await downloads.save({ filename, data: blob });
      return;
    }
    if (inApp) return saveInApp(filename, blob);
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

  // 글 넣는 칸을 화면 가운데로 (휴대폰 키보드가 올라온 뒤에도 보이게)
  function centerOn(el) {
    const go = () => { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); } };
    requestAnimationFrame(go);
    setTimeout(go, 350); // 키보드가 다 올라온 뒤 한 번 더
  }

  /* ---------- 소리·마이크 점검: 기기에서 무엇이 막혔는지 한눈에 ---------- */
  async function runDiag() {
    const out = $('diag-out'), lines = [];
    const show = () => { out.hidden = false; out.textContent = lines.join('\n'); };
    $('diag-run').disabled = true;
    try {
      lines.push('App: ' + (inApp ? 'iOS/Android app' : 'browser') + ' · ' + (audio.IOS ? 'iOS' : navigator.platform));
      lines.push('Playback: ' + (audio.useElement() ? '<audio> element' : 'Web Audio'));
      const ctx = audio.audioCtx();
      lines.push('Web Audio: ' + ctx.state + ' · ' + ctx.sampleRate + ' Hz');
      lines.push('Audio session: ' + (navigator.audioSession ? navigator.audioSession.type : '-'));
      show();
      audio.playShort(0.7, (c, d, t0) => {
        const o = c.createOscillator(), g = c.createGain();
        o.frequency.value = 660; g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.25, t0 + 0.02); g.gain.setTargetAtTime(0.0001, t0 + 0.45, 0.05);
        o.connect(g).connect(d); o.start(t0); o.stop(t0 + 0.7);
      });
      lines.push(t('diag.beep'));
      show();
      await new Promise((r) => setTimeout(r, 300));
      ctx.resume().catch(() => {});
      lines.push('Web Audio (after tap): ' + ctx.state);
      let mic = null;
      try {
        mic = await audio.openMic(2048);
        lines.push('Mic: allowed · ' + (mic.stream.getAudioTracks()[0] || {}).label + ' · processing ' + mic.ctx.state);
        lines.push(t('diag.sing'));
        show();
        const buf = new Float32Array(2048);
        let max = 0, pitches = [];
        for (let i = 0; i < 50; i++) {
          await new Promise((r) => setTimeout(r, 50));
          mic.analyser.getFloatTimeDomainData(buf);
          let rms = 0;
          for (let k = 0; k < buf.length; k++) rms += buf[k] * buf[k];
          max = Math.max(max, Math.sqrt(rms / buf.length));
          const hit = audio.detectPitch(buf, mic.ctx.sampleRate, 0.003);
          if (hit) pitches.push(noteLabel(Math.round(69 + 12 * Math.log2(hit.freq / 440))));
        }
        lines.push('Mic level (max): ' + max.toFixed(4) + (max < 0.0005 ? '  ⚠ ' + t('diag.silent') : '  ✓'));
        lines.push('Heard notes: ' + (pitches.length ? Array.from(new Set(pitches)).slice(0, 8).join(' ') : '-'));
        lines.push('Mic processing after 2.5 s: ' + mic.ctx.state);
      } catch (e) {
        lines.push('Mic: ' + (e && (e.name || e.message)));
      } finally {
        if (mic) mic.close();
      }
    } catch (e) {
      lines.push('Error: ' + (e && e.message));
    }
    show();
    $('diag-run').disabled = false;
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
    $('acc-sing').setAttribute('aria-pressed', String(!!prefs.sing));
  }
  function toggleMixer(open) {
    const el = $('mixer');
    const show = open === undefined ? el.hidden : open;
    el.hidden = !show;
    if (show) { if (sf.open && !sf.rec) openSingFix(false); toggleSecPanel(false); el.style.bottom = $('transport').getBoundingClientRect().height + 'px'; }
    $('btn-mixer').setAttribute('aria-pressed', String(show));
    $('btn-mixer').setAttribute('aria-expanded', String(show));
  }

  /* ---------- 화면 전환 ---------- */
  const TABS = ['score', 'create', 'tuner', 'library', 'chords'];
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
      if (tab === 'chords') return; // 가사·코드 악보 화면은 보관함 탭 아래에 있다
      const link = document.querySelector('.tabs a[data-tab="' + tab + '"]');
      if (tab === name || (tab === 'library' && name === 'chords')) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    $('transport').hidden = name !== 'score';
    $('main').classList.toggle('no-transport', name !== 'score');
    closeMenus();
    if (name !== 'score') { player.pause(); toggleMixer(false); toggleSecPanel(false); stopListen(); }
    if (name !== 'score' && sf.open) openSingFix(false);
    if (name !== 'create' && recorder.active && !sf.rec) abortRecording();
    if (name !== 'create') { const au = $('hear-audio'); if (!au.paused) au.pause(); }
    if (name !== 'library') { const au = $('recs-audio'); if (!au.paused) au.pause(); }
    if (name === 'create') syncRecTarget();
    if (name === 'library') refreshRecs();
    else if (libFolder) openFolder(null);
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
    document.querySelectorAll('#lib-folders .stack').forEach((b) => b.addEventListener('click', () => openFolder(b.dataset.folder)));
    document.querySelectorAll('#view-library .lib-back').forEach((b) => b.addEventListener('click', () => openFolder(null)));
    $('lib-leads-new').addEventListener('click', newLeadSheet);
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
    $('btn-glasses').addEventListener('click', () => { showGlassesLink().catch((e) => toast(errText(e, 'toast.openFail'), 4500)); });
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
    $('score-title').addEventListener('click', renameScore);
    $('score-title').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); renameScore(); } });
    $('piano-style').value = prefs.pianoStyle;
    $('piano-style').addEventListener('change', (e) => { prefs.pianoStyle = e.target.value; savePrefs(); setStatus('status.drawing'); requestAnimationFrame(() => draw(true)); });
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
      audio.playShort(0.4, (c, d, t0) => audio.playClick(c, d, t0, 2, prefs.clickSound, 1.2 * Math.max(0.2, prefs.clickVol))); // 미리 듣기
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
    $('acc-sing').addEventListener('click', () => {
      prefs.sing = !prefs.sing;
      player.sing = prefs.sing;
      savePrefs(); renderMixer();
      if (player.playing) player.seek(player.pos); // 바로 바뀌게
      if (prefs.sing && tl && !tl.steps.some((st) => st.notes.some((n) => n.lyric))) toast(t('mix.noLyrics'), 4500);
    });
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
    // 두 손가락 확대·축소 (맥 트랙패드의 핀치·Ctrl+휠도 같은 방식)
    (() => {
      const paper = $('paper');
      let pinch = null, wheelTimer = 0;
      const layers = () => Array.from(paper.children).filter((el) => el.id !== 'inline-edit');
      const preview = (k, cx, cy) => {
        paper.classList.add('pinching');
        paper.style.setProperty('--pinch-x', cx + 'px');
        paper.style.setProperty('--pinch-y', cy + 'px');
        layers().forEach((el) => { el.style.transform = 'scale(' + k + ')'; });
      };
      const commit = async (k, cy) => {
        const target = Math.max(0.4, Math.min(1.8, Math.round(prefs.zoom * k * 20) / 20));
        const r = paper.getBoundingClientRect(), frac = r.height ? cy / r.height : 0, screenY = r.top + cy;
        if (Math.abs(target - prefs.zoom) < 0.01) { layers().forEach((el) => { el.style.transform = ''; }); paper.classList.remove('pinching'); return; }
        prefs.zoom = target;
        savePrefs();
        updateHead();
        await draw(false);
        layers().forEach((el) => { el.style.transform = ''; });
        paper.classList.remove('pinching');
        // 손가락 사이에 있던 자리가 화면의 같은 높이에 오게
        const r2 = paper.getBoundingClientRect();
        window.scrollBy(0, r2.top + frac * r2.height - screenY);
      };
      const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
      paper.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 2) return;
        const r = paper.getBoundingClientRect();
        pinch = { d0: dist(e.touches), k: 1, cx: (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, cy: (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top };
      }, { passive: true });
      paper.addEventListener('touchmove', (e) => {
        if (!pinch || e.touches.length !== 2) return;
        e.preventDefault();
        const lo = 0.4 / prefs.zoom, hi = 1.8 / prefs.zoom;
        pinch.k = Math.max(lo, Math.min(hi, dist(e.touches) / pinch.d0));
        preview(pinch.k, pinch.cx, pinch.cy);
      }, { passive: false });
      const end = (e) => {
        if (!pinch || e.touches.length >= 2) return;
        const p = pinch;
        pinch = null;
        commit(p.k, p.cy);
      };
      paper.addEventListener('touchend', end);
      paper.addEventListener('touchcancel', end);
      // iOS 사파리의 제스처 이벤트(웹 화면 전체가 커지는 것)를 막는다
      ['gesturestart', 'gesturechange'].forEach((ev) => paper.addEventListener(ev, (e) => e.preventDefault()));
      let wheelK = 1, wheelY = 0;
      paper.addEventListener('wheel', (e) => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        const r = paper.getBoundingClientRect();
        wheelK = Math.max(0.4 / prefs.zoom, Math.min(1.8 / prefs.zoom, wheelK * Math.exp(-e.deltaY / 200)));
        wheelY = e.clientY - r.top;
        preview(wheelK, e.clientX - r.left, wheelY);
        clearTimeout(wheelTimer);
        wheelTimer = setTimeout(() => { const k = wheelK; wheelK = 1; commit(k, wheelY); }, 250);
      }, { passive: false });
    })();
    $('diag-run').addEventListener('click', runDiag);
    $('ly-text').addEventListener('focus', () => centerOn($('panel-lyrics')));
    // 아래 조작대 높이만큼 악보 아래에 여백을 둔다 (휴대폰에서 조작대가 얇아지면 악보가 더 보이게)
    if (window.ResizeObserver) new ResizeObserver(() => root.style.setProperty('--dock-h', Math.round($('transport').getBoundingClientRect().height) + 'px')).observe($('transport'));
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
    $('btn-singfix').addEventListener('click', () => openSingFix(!sf.open));
    $('sf-close').addEventListener('click', () => openSingFix(false));
    $('sf-rec').addEventListener('click', sfRecord);
    $('sf-from').addEventListener('change', () => { sf.from = Math.max(1, Math.min(tl ? tl.scoreMeasures : 1, parseInt($('sf-from').value, 10) || 1)); if (sf.to && sf.to < sf.from) sf.to = 0; sfInfo(); });
    $('sf-to').addEventListener('change', () => { const v = parseInt($('sf-to').value, 10); sf.to = v >= sf.from ? Math.min(v, tl ? tl.scoreMeasures : v) : 0; sfInfo(); });
    $('rec-target').addEventListener('change', syncRecTarget);
    $('rec-from').addEventListener('change', syncRecTarget);
    $('rec-kind').addEventListener('change', () => { $('rec-grid').disabled = $('rec-kind').value === 'music'; });
    $('rec-bpm-down').addEventListener('click', () => setRecBpm(recBpm - 2));
    $('rec-bpm-up').addEventListener('click', () => setRecBpm(recBpm + 2));
    $('rec-toggle').addEventListener('click', toggleRecord);
    $('rec-file').addEventListener('click', () => $('file-audio').click());
    $('file-audio').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) singToScore(f, undefined, recTarget()); });
    $('hear-pick').addEventListener('click', () => $('file-hear').click());
    $('hear-redo').addEventListener('click', () => { if (hearLast) hearFile(hearLast.file, undefined, true); });
    ['hear-mode', 'hear-bpm', 'hear-time'].forEach((id) => { $(id).addEventListener('change', () => hearRedoShow(true)); $(id).addEventListener('input', () => hearRedoShow(true)); });
    $('file-hear').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) hearFile(f); });
    $('ls-pick').addEventListener('click', () => $('file-lead').click());
    $('file-lead').addEventListener('change', (e) => { const fs = Array.from(e.target.files || []); e.target.value = ''; if (fs.length) leadFiles(fs); });
    $('cs-back').addEventListener('click', () => { location.hash = '#library'; openFolder('leads'); });
    $('cs-down').addEventListener('click', () => chordsTranspose(-1));
    $('cs-up').addEventListener('click', () => chordsTranspose(1));
    $('cs-small').addEventListener('click', () => chordsSize(-2));
    $('cs-big').addEventListener('click', () => chordsSize(2));
    $('cs-edit-btn').addEventListener('click', () => chordsEdit($('cs-edit').hidden));
    $('cs-save').addEventListener('click', chordsSaveEdit);
    $('cs-cancel').addEventListener('click', () => chordsEdit(false));
    $('cs-glasses').addEventListener('click', chordsGlasses);
    $('cs-tap-btn').addEventListener('click', () => chordsTap());
    $('cs-body').addEventListener('click', chordsBodyClick);
    $('cs-parts').addEventListener('click', (e) => { const b = e.target.closest('.chip[data-part]'); if (b) chordsGoPart(+b.dataset.part); });
    document.addEventListener('scroll', () => { if (cs.rec) requestAnimationFrame(chordsPartNow); }, { passive: true, capture: true });
    $('cp-ok').addEventListener('click', chordPickOk);
    $('cp-del').addEventListener('click', () => chordPickApply(''));
    $('cp-cancel').addEventListener('click', closeChordPicker);
    $('cp-text').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); chordPickOk(); } else if (e.key === 'Escape') closeChordPicker(); });
    $('cp-text').addEventListener('input', () => cpSet($('cp-text').value.trim(), true));
    $('ls-new').addEventListener('click', newLeadSheet);
    $('cs-ins').addEventListener('click', (e) => { const b = e.target.closest('[data-part]'); if (b) editInsertPart(b.dataset.part); });
    $('cs-auto').addEventListener('click', editAutoParts);
    $('cs-gl-copy').addEventListener('click', (e) => copyGlassesLink(e, 'cs-gl-link'));
    $('cs-gl-close').addEventListener('click', () => { $('cs-gl').hidden = true; });
    $('scan-card').hidden = !inArtifact; // 오선 악보의 음표까지 읽는 스캔은 Claude가 있는 미리보기에서만
    $('scan-pick').addEventListener('click', () => $('file-scan').click());
    $('file-scan').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) scanFile(f); });
    document.addEventListener('paste', (e) => {
      if (typing(e)) return;
      const f = e.clipboardData && Array.from(e.clipboardData.files || []).find((x) => /^image\//.test(x.type));
      if (f) { e.preventDefault(); leadFiles([f]); }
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

  /* 아래에 뜨는 작은 창(구간, 불러서 고치기)의 숫자 칸: 누르면 화면 전체가 올라가지 않고, 그 창만 키보드 바로 위로 */
  (function keyboardPanels() {
    const vv = window.visualViewport;
    if (!vv) return;
    let active = null, savedY = null;
    const reset = (panel) => {
      panel.style.top = '';
      panel.style.bottom = $('transport').getBoundingClientRect().height + 'px';
      panel.classList.remove('kb');
    };
    const place = () => {
      if (!active) return;
      const panel = active.closest('.mixer');
      if (!panel) return;
      const kb = window.innerHeight - vv.height - vv.offsetTop; // 키보드가 가린 높이
      if (kb > 80) {
        panel.classList.add('kb');
        panel.style.bottom = 'auto';
        panel.style.top = Math.max(vv.offsetTop + 4, vv.offsetTop + vv.height - panel.offsetHeight - 4) + 'px';
      } else reset(panel);
      if (savedY !== null && Math.abs(window.scrollY - savedY) > 2) window.scrollTo(0, savedY); // 악보는 제자리에
    };
    const isNum = (el) => el && el.matches && el.matches('.mixer input');
    // 누를 때 브라우저가 화면을 끌어올리지 않게: 직접 초점을 준다
    document.addEventListener('touchstart', (e) => {
      const inp = e.target.closest && e.target.closest('.mixer input');
      if (!inp || document.activeElement === inp) return;
      savedY = window.scrollY;
      e.preventDefault();
      inp.focus({ preventScroll: true });
      try { inp.select(); } catch (err) { /* 숫자 칸은 select가 안 될 수 있다 */ }
    }, { passive: false, capture: true });
    document.addEventListener('focusin', (e) => {
      if (!isNum(e.target)) return;
      active = e.target;
      if (savedY === null) savedY = window.scrollY;
      [30, 200, 450].forEach((ms) => setTimeout(place, ms));
    });
    document.addEventListener('focusout', (e) => {
      if (e.target !== active) return;
      const panel = active.closest('.mixer');
      active = null;
      setTimeout(() => { if (!active) { savedY = null; if (panel && !panel.hidden) reset(panel); } }, 120);
    });
    vv.addEventListener('resize', place);
    vv.addEventListener('scroll', place);
  })();

  /* ---------- 뒤로: 화면 왼쪽 끝에서 오른쪽으로 밀기 ---------- */
  function goBack() {
    const view = location.hash.slice(1);
    if (!$('cs-pick').hidden) { closeChordPicker(); return true; }
    if (view === 'chords') { if (!$('cs-edit').hidden) { chordsEdit(false); return true; } location.hash = '#library'; openFolder('leads'); return true; }
    if (view === 'library' && libFolder) { openFolder(null); return true; }
    if (history.length > 1) { history.back(); return true; }
    return false;
  }
  (function edgeSwipe() {
    const ind = $('edge-back');
    let sw = null;
    document.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) { sw = null; return; }
      const t0 = e.touches[0];
      // 왼쪽 끝 24px 안에서 시작한 손가락만 (악보 위 펜 쓰기 중에는 쓰지 않는다)
      if (t0.clientX > 24 || (ink.tool && location.hash.slice(1) === "score")) { sw = null; return; }
      sw = { x: t0.clientX, y: t0.clientY, dx: 0, on: false };
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (!sw) return;
      const t1 = e.touches[0];
      sw.dx = t1.clientX - sw.x;
      const dy = Math.abs(t1.clientY - sw.y);
      if (!sw.on && dy > 30 && dy > sw.dx) { sw = null; ind.style.opacity = '0'; return; }
      if (sw.dx > 12) sw.on = true;
      if (sw.on) {
        const k = Math.min(1, sw.dx / 90);
        ind.style.transition = 'none';
        ind.style.top = t1.clientY + 'px';
        ind.style.opacity = String(k);
        ind.style.transform = 'translateX(' + (-48 + k * 64) + 'px) scale(' + (0.7 + 0.3 * k) + ')';
      }
    }, { passive: true });
    const end = () => {
      if (!sw) return;
      const go = sw.on && sw.dx > 80;
      sw = null;
      ind.style.transition = 'opacity .2s, transform .2s';
      ind.style.opacity = '0';
      ind.style.transform = 'translateX(-48px)';
      if (go) goBack();
    };
    document.addEventListener('touchend', end);
    document.addEventListener('touchcancel', () => { sw = null; ind.style.opacity = '0'; });
  })();

  window.SA.app = {
    get polyStream() { return poly && poly.S; }, get chordSheet() { return cs.rec; }, leadFiles, openChords, state, prefs, player, tuner, glassesLink, ink, follower, hearFile, removeClicks, goBack, get listenStats() { return listenStats; }, applyXml, singToScore, scanFile, importFile, importFiles, exportData, makeExport, openScore, flushSync, keyNow,
    transcribeSung, barBox: (n) => barBoxes().get(n), get singFix() { return { open: sf.open, from: sf.from, to: sf.to, rec: !!sf.rec, bar: sf.rec ? sf.rec.bar : 0 }; },
    get timeline() { return tl; }, get osmd() { return osmd; }, get step() { return step; }, get backend() { return backend; },
  };
  start();
})();
