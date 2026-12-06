/* Musicmory i18n: English (main), 한국어, 中文, 日本語, Español */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});

  const en = {
    'tab.score': 'Score', 'tab.tuner': 'Tuner', 'tab.library': 'Library', settings: 'Settings',
    open: 'Open score', export: 'Export', addSection: '+ Section', removeSection: 'Remove section', sections: 'Sections',
    'sec.name': 'Name', 'sec.custom': 'Custom name', 'sec.from': 'From bar', 'sec.to': 'To bar', add: 'Add', cancel: 'Cancel', close: 'Close',
    'sec.presets': 'Intro|Verse 1|Verse 2|Pre-chorus|Chorus|Bridge|Interlude|Outro',
    'hud.bar': 'Bar', 'hud.chord': 'Chord', 'hud.next': 'Next',
    'status.drawing': 'Drawing the score…', 'status.fail': "Couldn't draw this score. Try another file.",
    'hint.score': 'Opens MusicXML (.musicxml, .xml, .mxl) and MIDI (.mid) files. Tap a note to play from there.',
    'dock.follow': 'Follow', 'dock.loop': 'Loop', 'dock.metro': 'Metronome', 'dock.restart': 'Restart',
    play: 'Play', pause: 'Pause', tempo: 'Tempo', transpose: 'Transpose', less: 'Decrease', more: 'Increase', position: 'Playback position',
    'set.color': 'Color', 'set.layout': 'Layout', 'layout.basic': 'Standard', 'layout.focus': 'Performance', 'set.lang': 'Language',
    'set.size': 'Score size', 'set.noteVol': 'Score sound', 'set.clickVol': 'Metronome volume',
    'set.follow': 'Follow playback (highlight the current line and scroll automatically)',
    'skin.mint': 'Mint Night', 'skin.ivory': 'Ivory Day', 'skin.blue': 'Deep Blue', 'skin.white': 'Clean White', 'skin.cobalt': 'Cobalt Paper', 'skin.violet': 'Violet', 'skin.coral': 'Coral Studio', 'skin.amber': 'Amber Studio',
    sample: 'Sample', 'meta.bars': '{n} bars', 'meta.parts': '{n} parts', untitled: 'Untitled', major: '{k} major', minor: '{k} minor',
    'toast.scanLater': 'PDF and photo scanning arrives in a later stage. For now, open MusicXML or MIDI files.',
    'toast.badType': "This file type can't be opened. Choose a MusicXML (.musicxml, .xml, .mxl) or MIDI (.mid) file.",
    'toast.midiNote': 'MIDI was converted to notation on a 16th-note grid. Triplets and overlapping notes are simplified.',
    'toast.saveFail': "The score opened, but couldn't be saved to the library. Try opening it again later.",
    'toast.quota': 'The score opened, but the library is full. Delete some scores and open it again.',
    'toast.openFail': 'Something went wrong opening the file.', 'toast.loadFail': "Couldn't load the score.",
    'toast.deleted': 'Deleted.', 'toast.deleteFail': "Couldn't delete. Try again shortly.",
    'toast.zipSaved': 'Saved. Unzip to get the .mid and .musicxml files.', 'toast.saveBusy': 'A save dialog is already open. Try again shortly.',
    'toast.saveUnavailable': "Files can't be saved here.", 'toast.loopSection': 'Looping “{name}”.', 'toast.loopAll': 'Looping the whole piece.',
    'toast.sectionRange': 'Enter bar numbers from 1 to {n}, with the start no later than the end.',
    'exp.midi': 'MIDI file (.mid)', 'exp.xml': 'MusicXML file (.musicxml)', 'exp.zip': 'MIDI + MusicXML bundle (.zip)',
    'exp.note': 'MIDI goes to DAWs such as Logic and Ableton. MusicXML goes to Sibelius, Dorico, MuseScore and Finale. The current transposition and tempo are applied.',
    'exp.zipNote': 'This preview page can only save a zip. Unzip it, then take the MIDI to your DAW and the MusicXML to your notation app. The current transposition and tempo are applied.',
    'exp.none': "File saving isn't available on this screen.",
    'tn.idle': 'Turn on the mic and hold one note', 'tn.listening': 'Listening. Hold one note', 'tn.ok': 'In tune', 'tn.low': 'Flat. Tune up', 'tn.high': 'Sharp. Tune down',
    'tn.on': 'Turn on mic', 'tn.off': 'Turn off mic', 'tn.a4': 'A4 reference', 'tn.scaleLow': '♭ flat −50', 'tn.scaleHigh': '+50 sharp ♯',
    'tn.ref': 'Reference tones', 'tn.inst': 'Instrument', 'inst.guitar': 'Guitar', 'inst.bass': 'Bass', 'inst.ukulele': 'Ukulele', 'inst.violin': 'Violin', 'inst.viola': 'Viola', 'inst.cello': 'Cello', 'inst.a': 'Reference A',
    'tn.refHint': 'Tap a note to keep it sounding. Tap again to stop.',
    'tn.noMicPreview': "The microphone isn't available on this preview page. The tuner turns on once the app is hosted at its own address. Reference tones work now.",
    'tn.noMic': "The microphone isn't available. Allow microphone access in your browser's site settings, then tap again.",
    'lib.sample': 'Open sample', 'lib.empty': 'No saved scores yet. Open a MusicXML or MIDI file with “Open score” and it is saved here automatically.',
    'lib.checking': 'Checking where scores are saved…', 'lib.none': "This browser can't save scores. Opened scores disappear when you close the window.",
    'lib.cloud': 'Saved to your account. The same list appears on your phone, tablet and computer.', 'lib.cached': '(last seen list)',
    'lib.slow': 'Not connected to the library yet. The list appears once connected.', 'lib.error': "Couldn't load the library. Reopen the page.",
    'lib.local': "Saved in this device's browser. Not synced with other devices yet.",
    'lib.open': 'Open', 'lib.viewing': 'Viewing', 'lib.delete': 'Delete', 'lib.confirm': 'Really delete', 'lib.tr': 'Transposed {v}', 'lib.tempo': 'Tempo {v}',
    'err.xmlParse': "This MusicXML file can't be read. It may be damaged.", 'err.timewise': 'Timewise MusicXML is not supported yet. Export it as partwise.',
    'err.notMusicXml': 'This is not a MusicXML score.', 'err.notMidi': 'This is not a MIDI file.', 'err.midiEmpty': 'This MIDI file has no notes to turn into a score.',
    'err.zip': "This compressed file can't be read.", 'err.mxlEmpty': 'No score was found inside this .mxl file.',
    'err.notFound': "This score wasn't found in the library.", 'err.partial': 'Part of the score data is missing. Open the file again to save it.',
  };

  const ko = {
    'tab.score': '악보', 'tab.tuner': '튜너', 'tab.library': '보관함', settings: '설정',
    open: '악보 열기', export: '내보내기', addSection: '+ 구간', removeSection: '구간 삭제', sections: '구간',
    'sec.name': '이름', 'sec.custom': '직접 입력', 'sec.from': '시작 마디', 'sec.to': '끝 마디', add: '추가', cancel: '취소', close: '닫기',
    'sec.presets': '인트로|벌스 1|벌스 2|프리코러스|코러스|브리지|간주|아웃트로',
    'hud.bar': '마디', 'hud.chord': '코드', 'hud.next': '다음',
    'status.drawing': '악보를 그리는 중입니다…', 'status.fail': '이 악보를 그리지 못했습니다. 다른 파일로 다시 시도해 주세요.',
    'hint.score': 'MusicXML(.musicxml, .xml, .mxl)과 MIDI(.mid) 파일을 열 수 있습니다. 음표를 누르면 그 자리부터 재생합니다.',
    'dock.follow': '따라가기', 'dock.loop': '반복', 'dock.metro': '메트로놈', 'dock.restart': '처음으로',
    play: '재생', pause: '일시정지', tempo: '템포', transpose: '조옮김', less: '줄이기', more: '늘리기', position: '재생 위치',
    'set.color': '색상', 'set.layout': '화면 구성', 'layout.basic': '기본', 'layout.focus': '연주 집중', 'set.lang': '언어',
    'set.size': '악보 크기', 'set.noteVol': '악보 소리', 'set.clickVol': '메트로놈 볼륨',
    'set.follow': '재생 위치 따라가기 (지금 줄 강조 표시와 자동 넘김)',
    'skin.mint': '민트 나이트', 'skin.ivory': '아이보리 데이', 'skin.blue': '딥 블루', 'skin.white': '클린 화이트', 'skin.cobalt': '코발트 페이퍼', 'skin.violet': '바이올렛', 'skin.coral': '코랄 스튜디오', 'skin.amber': '앰버 스튜디오',
    sample: '예시 악보', 'meta.bars': '{n}마디', 'meta.parts': '파트 {n}개', untitled: '제목 없음', major: '{k}장조', minor: '{k}단조',
    'toast.scanLater': 'PDF와 사진 악보 스캔은 다음 단계에서 추가됩니다. 지금은 MusicXML과 MIDI 파일을 열 수 있습니다.',
    'toast.badType': '이 파일 형식은 열 수 없습니다. MusicXML(.musicxml, .xml, .mxl)이나 MIDI(.mid) 파일을 골라 주세요.',
    'toast.midiNote': 'MIDI를 16분음표 단위 악보로 옮겼습니다. 셋잇단음표나 겹치는 음은 단순하게 표시됩니다.',
    'toast.saveFail': '악보는 열었지만 보관함에 저장하지 못했습니다. 잠시 뒤 다시 열어 주세요.',
    'toast.quota': '악보는 열었지만 보관함이 가득 찼습니다. 악보를 지운 뒤 다시 열어 주세요.',
    'toast.openFail': '파일을 여는 중 문제가 생겼습니다.', 'toast.loadFail': '악보를 불러오지 못했습니다.',
    'toast.deleted': '삭제했습니다.', 'toast.deleteFail': '삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
    'toast.zipSaved': '저장했습니다. 압축을 풀면 .mid와 .musicxml 파일이 나옵니다.', 'toast.saveBusy': '저장 창이 이미 열려 있습니다. 잠시 뒤 다시 눌러 주세요.',
    'toast.saveUnavailable': '여기서는 파일을 저장할 수 없습니다.', 'toast.loopSection': '‘{name}’ 구간을 반복합니다.', 'toast.loopAll': '곡 전체를 반복합니다.',
    'toast.sectionRange': '마디 번호는 1부터 {n}까지, 시작이 끝보다 크지 않게 입력해 주세요.',
    'exp.midi': 'MIDI 파일 (.mid)', 'exp.xml': 'MusicXML 파일 (.musicxml)', 'exp.zip': 'MIDI + MusicXML 묶음 (.zip)',
    'exp.note': 'MIDI는 Logic·Ableton 등 DAW로, MusicXML은 Sibelius·Dorico·MuseScore·Finale로 가져갑니다. 지금 조옮김과 템포가 반영됩니다.',
    'exp.zipNote': '이 미리보기 페이지는 zip으로만 저장할 수 있습니다. 압축을 풀어 MIDI는 DAW로, MusicXML은 악보 프로그램으로 가져가세요. 지금 조옮김과 템포가 반영됩니다.',
    'exp.none': '이 화면에서는 파일 저장을 쓸 수 없습니다.',
    'tn.idle': '마이크를 켜고 한 음을 길게 내 보세요', 'tn.listening': '듣고 있습니다. 한 음을 길게 내 보세요', 'tn.ok': '맞습니다', 'tn.low': '낮습니다. 조금 올리세요', 'tn.high': '높습니다. 조금 내리세요',
    'tn.on': '마이크 켜기', 'tn.off': '마이크 끄기', 'tn.a4': '기준 A4', 'tn.scaleLow': '♭ 낮음 −50', 'tn.scaleHigh': '+50 높음 ♯',
    'tn.ref': '기준음 듣기', 'tn.inst': '악기', 'inst.guitar': '기타', 'inst.bass': '베이스', 'inst.ukulele': '우쿨렐레', 'inst.violin': '바이올린', 'inst.viola': '비올라', 'inst.cello': '첼로', 'inst.a': '기준 A',
    'tn.refHint': '음을 누르면 계속 울리고, 다시 누르면 멈춥니다.',
    'tn.noMicPreview': '이 미리보기 페이지에서는 마이크를 쓸 수 없습니다. 앱을 정식 주소로 올리면 튜너가 켜집니다. 기준음 듣기는 지금도 됩니다.',
    'tn.noMic': '마이크를 쓸 수 없습니다. 브라우저의 사이트 설정에서 마이크를 허용한 뒤 다시 눌러 주세요.',
    'lib.sample': '예시 악보 열기', 'lib.empty': '아직 저장한 악보가 없습니다. ‘악보 열기’로 MusicXML이나 MIDI 파일을 불러오면 여기에 자동으로 저장됩니다.',
    'lib.checking': '저장 위치를 확인하는 중입니다…', 'lib.none': '이 브라우저에서는 악보를 저장할 수 없습니다. 연 악보는 창을 닫으면 사라집니다.',
    'lib.cloud': '내 계정에 저장됩니다. 같은 계정으로 연 폰·패드·컴퓨터에서 같은 목록이 보입니다.', 'lib.cached': '(마지막으로 본 목록)',
    'lib.slow': '보관함에 아직 연결되지 않았습니다. 연결되면 목록이 나타납니다.', 'lib.error': '보관함을 불러오지 못했습니다. 페이지를 다시 열어 주세요.',
    'lib.local': '이 기기의 브라우저에 저장됩니다. 다른 기기와는 아직 동기화되지 않습니다.',
    'lib.open': '열기', 'lib.viewing': '보는 중', 'lib.delete': '삭제', 'lib.confirm': '정말 삭제', 'lib.tr': '조옮김 {v}', 'lib.tempo': '템포 {v}',
    'err.xmlParse': 'MusicXML을 읽을 수 없습니다. 파일이 손상됐을 수 있습니다.', 'err.timewise': 'timewise 형식 MusicXML은 아직 지원하지 않습니다. partwise로 내보내 주세요.',
    'err.notMusicXml': 'MusicXML 악보 파일이 아닙니다.', 'err.notMidi': 'MIDI 파일이 아닙니다.', 'err.midiEmpty': '이 MIDI 파일에는 악보로 옮길 음표가 없습니다.',
    'err.zip': '압축 파일을 읽을 수 없습니다.', 'err.mxlEmpty': '이 .mxl 파일 안에서 악보를 찾지 못했습니다.',
    'err.notFound': '보관함에서 이 악보를 찾지 못했습니다.', 'err.partial': '악보 데이터가 일부 없습니다. 파일을 다시 열어 저장해 주세요.',
  };

  const zh = {
    'tab.score': '乐谱', 'tab.tuner': '调音器', 'tab.library': '曲库', settings: '设置',
    open: '打开乐谱', export: '导出', addSection: '+ 段落', removeSection: '删除段落', sections: '段落',
    'sec.name': '名称', 'sec.custom': '自定义名称', 'sec.from': '起始小节', 'sec.to': '结束小节', add: '添加', cancel: '取消', close: '关闭',
    'sec.presets': '前奏|主歌 1|主歌 2|导歌|副歌|桥段|间奏|尾奏',
    'hud.bar': '小节', 'hud.chord': '和弦', 'hud.next': '下一个',
    'status.drawing': '正在绘制乐谱…', 'status.fail': '无法绘制此乐谱，请换一个文件再试。',
    'hint.score': '可打开 MusicXML（.musicxml、.xml、.mxl）和 MIDI（.mid）文件。点按音符即可从该处播放。',
    'dock.follow': '跟随', 'dock.loop': '循环', 'dock.metro': '节拍器', 'dock.restart': '回到开头',
    play: '播放', pause: '暂停', tempo: '速度', transpose: '移调', less: '减少', more: '增加', position: '播放位置',
    'set.color': '配色', 'set.layout': '布局', 'layout.basic': '标准', 'layout.focus': '演奏专注', 'set.lang': '语言',
    'set.size': '乐谱大小', 'set.noteVol': '乐谱音量', 'set.clickVol': '节拍器音量',
    'set.follow': '跟随播放位置（高亮当前行并自动滚动）',
    'skin.mint': '薄荷夜', 'skin.ivory': '象牙白', 'skin.blue': '深蓝', 'skin.white': '净白', 'skin.cobalt': '钴蓝纸', 'skin.violet': '紫罗兰', 'skin.coral': '珊瑚工作室', 'skin.amber': '琥珀工作室',
    sample: '示例', 'meta.bars': '{n} 小节', 'meta.parts': '{n} 个声部', untitled: '未命名', major: '{k} 大调', minor: '{k} 小调',
    'toast.scanLater': 'PDF 和照片扫描将在后续阶段加入。目前可打开 MusicXML 和 MIDI 文件。',
    'toast.badType': '无法打开此类文件。请选择 MusicXML（.musicxml、.xml、.mxl）或 MIDI（.mid）文件。',
    'toast.midiNote': '已按十六分音符网格将 MIDI 转为乐谱。三连音和重叠的音会被简化。',
    'toast.saveFail': '乐谱已打开，但未能保存到曲库。请稍后重新打开。',
    'toast.quota': '乐谱已打开，但曲库已满。请删除一些乐谱后重新打开。',
    'toast.openFail': '打开文件时出了问题。', 'toast.loadFail': '无法载入乐谱。',
    'toast.deleted': '已删除。', 'toast.deleteFail': '删除失败，请稍后再试。',
    'toast.zipSaved': '已保存。解压后可得到 .mid 和 .musicxml 文件。', 'toast.saveBusy': '保存窗口已打开，请稍后再试。',
    'toast.saveUnavailable': '此处无法保存文件。', 'toast.loopSection': '正在循环“{name}”。', 'toast.loopAll': '正在循环整首乐曲。',
    'toast.sectionRange': '请输入 1 到 {n} 之间的小节号，且起始不得晚于结束。',
    'exp.midi': 'MIDI 文件 (.mid)', 'exp.xml': 'MusicXML 文件 (.musicxml)', 'exp.zip': 'MIDI + MusicXML 打包 (.zip)',
    'exp.note': 'MIDI 可导入 Logic、Ableton 等 DAW，MusicXML 可导入 Sibelius、Dorico、MuseScore 和 Finale。会应用当前的移调和速度。',
    'exp.zipNote': '此预览页面只能保存 zip。解压后，将 MIDI 导入 DAW，将 MusicXML 导入打谱软件。会应用当前的移调和速度。',
    'exp.none': '此画面无法保存文件。',
    'tn.idle': '打开麦克风并持续发出一个音', 'tn.listening': '正在聆听，请持续发出一个音', 'tn.ok': '音准正确', 'tn.low': '偏低，请调高一点', 'tn.high': '偏高，请调低一点',
    'tn.on': '打开麦克风', 'tn.off': '关闭麦克风', 'tn.a4': '基准 A4', 'tn.scaleLow': '♭ 偏低 −50', 'tn.scaleHigh': '+50 偏高 ♯',
    'tn.ref': '参考音', 'tn.inst': '乐器', 'inst.guitar': '吉他', 'inst.bass': '贝斯', 'inst.ukulele': '尤克里里', 'inst.violin': '小提琴', 'inst.viola': '中提琴', 'inst.cello': '大提琴', 'inst.a': '基准 A',
    'tn.refHint': '点按音名持续发声，再点一次停止。',
    'tn.noMicPreview': '此预览页面无法使用麦克风。应用部署到正式网址后调音器即可使用。参考音现在就能用。',
    'tn.noMic': '无法使用麦克风。请在浏览器的网站设置中允许麦克风，然后再点一次。',
    'lib.sample': '打开示例', 'lib.empty': '还没有保存的乐谱。用“打开乐谱”载入 MusicXML 或 MIDI 文件后，会自动保存到这里。',
    'lib.checking': '正在确认保存位置…', 'lib.none': '此浏览器无法保存乐谱。关闭窗口后打开的乐谱会消失。',
    'lib.cloud': '已保存到你的账户。手机、平板和电脑上会显示同一份列表。', 'lib.cached': '（上次看到的列表）',
    'lib.slow': '尚未连接到曲库。连接后会显示列表。', 'lib.error': '无法载入曲库，请重新打开页面。',
    'lib.local': '保存在此设备的浏览器中，尚未与其他设备同步。',
    'lib.open': '打开', 'lib.viewing': '正在查看', 'lib.delete': '删除', 'lib.confirm': '确认删除', 'lib.tr': '移调 {v}', 'lib.tempo': '速度 {v}',
    'err.xmlParse': '无法读取此 MusicXML 文件，文件可能已损坏。', 'err.timewise': '暂不支持 timewise 格式的 MusicXML，请导出为 partwise。',
    'err.notMusicXml': '这不是 MusicXML 乐谱文件。', 'err.notMidi': '这不是 MIDI 文件。', 'err.midiEmpty': '此 MIDI 文件没有可转为乐谱的音符。',
    'err.zip': '无法读取此压缩文件。', 'err.mxlEmpty': '在此 .mxl 文件中未找到乐谱。',
    'err.notFound': '曲库中未找到此乐谱。', 'err.partial': '部分乐谱数据缺失。请重新打开文件以保存。',
  };

  const ja = {
    'tab.score': '楽譜', 'tab.tuner': 'チューナー', 'tab.library': 'ライブラリ', settings: '設定',
    open: '楽譜を開く', export: '書き出し', addSection: '+ セクション', removeSection: 'セクションを削除', sections: 'セクション',
    'sec.name': '名前', 'sec.custom': '名前を入力', 'sec.from': '開始小節', 'sec.to': '終了小節', add: '追加', cancel: 'キャンセル', close: '閉じる',
    'sec.presets': 'イントロ|Aメロ 1|Aメロ 2|Bメロ|サビ|ブリッジ|間奏|アウトロ',
    'hud.bar': '小節', 'hud.chord': 'コード', 'hud.next': '次',
    'status.drawing': '楽譜を描画しています…', 'status.fail': 'この楽譜を描画できませんでした。別のファイルでお試しください。',
    'hint.score': 'MusicXML（.musicxml、.xml、.mxl）と MIDI（.mid）ファイルを開けます。音符をタップするとそこから再生します。',
    'dock.follow': '追従', 'dock.loop': 'ループ', 'dock.metro': 'メトロノーム', 'dock.restart': '最初へ',
    play: '再生', pause: '一時停止', tempo: 'テンポ', transpose: '移調', less: '下げる', more: '上げる', position: '再生位置',
    'set.color': 'カラー', 'set.layout': 'レイアウト', 'layout.basic': '標準', 'layout.focus': '演奏集中', 'set.lang': '言語',
    'set.size': '楽譜サイズ', 'set.noteVol': '楽譜の音量', 'set.clickVol': 'メトロノームの音量',
    'set.follow': '再生位置に追従（現在の段をハイライトして自動スクロール）',
    'skin.mint': 'ミントナイト', 'skin.ivory': 'アイボリーデイ', 'skin.blue': 'ディープブルー', 'skin.white': 'クリーンホワイト', 'skin.cobalt': 'コバルトペーパー', 'skin.violet': 'バイオレット', 'skin.coral': 'コーラルスタジオ', 'skin.amber': 'アンバースタジオ',
    sample: 'サンプル', 'meta.bars': '{n}小節', 'meta.parts': '{n}パート', untitled: '無題', major: '{k}メジャー', minor: '{k}マイナー',
    'toast.scanLater': 'PDF と写真のスキャンは今後の段階で追加されます。現在は MusicXML と MIDI ファイルを開けます。',
    'toast.badType': 'この形式のファイルは開けません。MusicXML（.musicxml、.xml、.mxl）または MIDI（.mid）ファイルを選んでください。',
    'toast.midiNote': 'MIDI を16分音符単位で楽譜に変換しました。3連符や重なる音は簡略化されます。',
    'toast.saveFail': '楽譜は開きましたが、ライブラリに保存できませんでした。しばらくしてからもう一度開いてください。',
    'toast.quota': '楽譜は開きましたが、ライブラリがいっぱいです。楽譜を削除してからもう一度開いてください。',
    'toast.openFail': 'ファイルを開く際に問題が発生しました。', 'toast.loadFail': '楽譜を読み込めませんでした。',
    'toast.deleted': '削除しました。', 'toast.deleteFail': '削除できませんでした。しばらくしてからお試しください。',
    'toast.zipSaved': '保存しました。解凍すると .mid と .musicxml ファイルが入っています。', 'toast.saveBusy': '保存ダイアログがすでに開いています。しばらくしてからお試しください。',
    'toast.saveUnavailable': 'ここではファイルを保存できません。', 'toast.loopSection': '「{name}」をループします。', 'toast.loopAll': '曲全体をループします。',
    'toast.sectionRange': '小節番号は 1 から {n} の範囲で、開始が終了より後にならないよう入力してください。',
    'exp.midi': 'MIDI ファイル (.mid)', 'exp.xml': 'MusicXML ファイル (.musicxml)', 'exp.zip': 'MIDI + MusicXML セット (.zip)',
    'exp.note': 'MIDI は Logic や Ableton などの DAW へ、MusicXML は Sibelius、Dorico、MuseScore、Finale へ読み込めます。現在の移調とテンポが反映されます。',
    'exp.zipNote': 'このプレビューページでは zip でのみ保存できます。解凍して、MIDI は DAW へ、MusicXML は楽譜ソフトへ読み込んでください。現在の移調とテンポが反映されます。',
    'exp.none': 'この画面ではファイルを保存できません。',
    'tn.idle': 'マイクをオンにして、1つの音を長く出してください', 'tn.listening': '聞いています。1つの音を長く出してください', 'tn.ok': '合っています', 'tn.low': '低いです。少し上げてください', 'tn.high': '高いです。少し下げてください',
    'tn.on': 'マイクをオン', 'tn.off': 'マイクをオフ', 'tn.a4': '基準 A4', 'tn.scaleLow': '♭ 低い −50', 'tn.scaleHigh': '+50 高い ♯',
    'tn.ref': '基準音', 'tn.inst': '楽器', 'inst.guitar': 'ギター', 'inst.bass': 'ベース', 'inst.ukulele': 'ウクレレ', 'inst.violin': 'バイオリン', 'inst.viola': 'ビオラ', 'inst.cello': 'チェロ', 'inst.a': '基準 A',
    'tn.refHint': '音名をタップすると鳴り続け、もう一度タップすると止まります。',
    'tn.noMicPreview': 'このプレビューページではマイクを使えません。アプリを正式なアドレスで公開するとチューナーが使えます。基準音は今すぐ使えます。',
    'tn.noMic': 'マイクを使えません。ブラウザのサイト設定でマイクを許可してから、もう一度タップしてください。',
    'lib.sample': 'サンプルを開く', 'lib.empty': '保存した楽譜はまだありません。「楽譜を開く」で MusicXML か MIDI ファイルを読み込むと、ここに自動で保存されます。',
    'lib.checking': '保存先を確認しています…', 'lib.none': 'このブラウザでは楽譜を保存できません。開いた楽譜はウィンドウを閉じると消えます。',
    'lib.cloud': 'アカウントに保存されます。スマートフォン、タブレット、パソコンで同じ一覧が表示されます。', 'lib.cached': '（前回表示した一覧）',
    'lib.slow': 'まだライブラリに接続できていません。接続されると一覧が表示されます。', 'lib.error': 'ライブラリを読み込めませんでした。ページを開き直してください。',
    'lib.local': 'この端末のブラウザに保存されます。他の端末とはまだ同期されません。',
    'lib.open': '開く', 'lib.viewing': '表示中', 'lib.delete': '削除', 'lib.confirm': '本当に削除', 'lib.tr': '移調 {v}', 'lib.tempo': 'テンポ {v}',
    'err.xmlParse': 'この MusicXML ファイルを読み込めません。ファイルが破損している可能性があります。', 'err.timewise': 'timewise 形式の MusicXML にはまだ対応していません。partwise で書き出してください。',
    'err.notMusicXml': 'MusicXML の楽譜ファイルではありません。', 'err.notMidi': 'MIDI ファイルではありません。', 'err.midiEmpty': 'この MIDI ファイルには楽譜にできる音符がありません。',
    'err.zip': 'この圧縮ファイルを読み込めません。', 'err.mxlEmpty': 'この .mxl ファイルの中に楽譜が見つかりませんでした。',
    'err.notFound': 'ライブラリにこの楽譜が見つかりませんでした。', 'err.partial': '楽譜データの一部がありません。ファイルを開き直して保存してください。',
  };

  const es = {
    'tab.score': 'Partitura', 'tab.tuner': 'Afinador', 'tab.library': 'Biblioteca', settings: 'Ajustes',
    open: 'Abrir partitura', export: 'Exportar', addSection: '+ Sección', removeSection: 'Quitar sección', sections: 'Secciones',
    'sec.name': 'Nombre', 'sec.custom': 'Nombre propio', 'sec.from': 'Desde compás', 'sec.to': 'Hasta compás', add: 'Añadir', cancel: 'Cancelar', close: 'Cerrar',
    'sec.presets': 'Intro|Estrofa 1|Estrofa 2|Pre-estribillo|Estribillo|Puente|Interludio|Outro',
    'hud.bar': 'Compás', 'hud.chord': 'Acorde', 'hud.next': 'Sig.',
    'status.drawing': 'Dibujando la partitura…', 'status.fail': 'No se pudo dibujar esta partitura. Prueba con otro archivo.',
    'hint.score': 'Abre archivos MusicXML (.musicxml, .xml, .mxl) y MIDI (.mid). Toca una nota para reproducir desde ahí.',
    'dock.follow': 'Seguir', 'dock.loop': 'Bucle', 'dock.metro': 'Metrónomo', 'dock.restart': 'Inicio',
    play: 'Reproducir', pause: 'Pausa', tempo: 'Tempo', transpose: 'Transponer', less: 'Reducir', more: 'Aumentar', position: 'Posición de reproducción',
    'set.color': 'Color', 'set.layout': 'Diseño', 'layout.basic': 'Estándar', 'layout.focus': 'Interpretación', 'set.lang': 'Idioma',
    'set.size': 'Tamaño de partitura', 'set.noteVol': 'Sonido de la partitura', 'set.clickVol': 'Volumen del metrónomo',
    'set.follow': 'Seguir la reproducción (resaltar la línea actual y avanzar automáticamente)',
    'skin.mint': 'Menta noche', 'skin.ivory': 'Marfil día', 'skin.blue': 'Azul profundo', 'skin.white': 'Blanco limpio', 'skin.cobalt': 'Papel cobalto', 'skin.violet': 'Violeta', 'skin.coral': 'Estudio coral', 'skin.amber': 'Estudio ámbar',
    sample: 'Ejemplo', 'meta.bars': '{n} compases', 'meta.parts': '{n} partes', untitled: 'Sin título', major: '{k} mayor', minor: '{k} menor',
    'toast.scanLater': 'El escaneo de PDF y fotos llegará en una etapa posterior. Por ahora, abre archivos MusicXML o MIDI.',
    'toast.badType': 'Este tipo de archivo no se puede abrir. Elige un archivo MusicXML (.musicxml, .xml, .mxl) o MIDI (.mid).',
    'toast.midiNote': 'El MIDI se convirtió a notación en una cuadrícula de semicorcheas. Los tresillos y las notas superpuestas se simplifican.',
    'toast.saveFail': 'La partitura se abrió, pero no se pudo guardar en la biblioteca. Vuelve a abrirla más tarde.',
    'toast.quota': 'La partitura se abrió, pero la biblioteca está llena. Borra algunas partituras y ábrela de nuevo.',
    'toast.openFail': 'Hubo un problema al abrir el archivo.', 'toast.loadFail': 'No se pudo cargar la partitura.',
    'toast.deleted': 'Borrada.', 'toast.deleteFail': 'No se pudo borrar. Inténtalo de nuevo en un momento.',
    'toast.zipSaved': 'Guardado. Descomprime para obtener los archivos .mid y .musicxml.', 'toast.saveBusy': 'Ya hay un cuadro de guardado abierto. Inténtalo de nuevo en un momento.',
    'toast.saveUnavailable': 'Aquí no se pueden guardar archivos.', 'toast.loopSection': 'Repitiendo «{name}».', 'toast.loopAll': 'Repitiendo toda la pieza.',
    'toast.sectionRange': 'Escribe números de compás del 1 al {n}, con el inicio no posterior al final.',
    'exp.midi': 'Archivo MIDI (.mid)', 'exp.xml': 'Archivo MusicXML (.musicxml)', 'exp.zip': 'Paquete MIDI + MusicXML (.zip)',
    'exp.note': 'El MIDI va a DAW como Logic y Ableton. El MusicXML va a Sibelius, Dorico, MuseScore y Finale. Se aplican la transposición y el tempo actuales.',
    'exp.zipNote': 'Esta página de vista previa solo puede guardar un zip. Descomprímelo y lleva el MIDI a tu DAW y el MusicXML a tu editor de partituras. Se aplican la transposición y el tempo actuales.',
    'exp.none': 'En esta pantalla no se pueden guardar archivos.',
    'tn.idle': 'Activa el micrófono y sostén una nota', 'tn.listening': 'Escuchando. Sostén una nota', 'tn.ok': 'Afinado', 'tn.low': 'Bajo. Sube un poco', 'tn.high': 'Alto. Baja un poco',
    'tn.on': 'Activar micrófono', 'tn.off': 'Apagar micrófono', 'tn.a4': 'Referencia La4', 'tn.scaleLow': '♭ bajo −50', 'tn.scaleHigh': '+50 alto ♯',
    'tn.ref': 'Tonos de referencia', 'tn.inst': 'Instrumento', 'inst.guitar': 'Guitarra', 'inst.bass': 'Bajo', 'inst.ukulele': 'Ukelele', 'inst.violin': 'Violín', 'inst.viola': 'Viola', 'inst.cello': 'Violonchelo', 'inst.a': 'La de referencia',
    'tn.refHint': 'Toca una nota para que siga sonando. Toca de nuevo para pararla.',
    'tn.noMicPreview': 'El micrófono no está disponible en esta página de vista previa. El afinador se activará cuando la app esté alojada en su propia dirección. Los tonos de referencia ya funcionan.',
    'tn.noMic': 'El micrófono no está disponible. Permite el acceso al micrófono en los ajustes del sitio de tu navegador y toca de nuevo.',
    'lib.sample': 'Abrir ejemplo', 'lib.empty': 'Aún no hay partituras guardadas. Abre un archivo MusicXML o MIDI con «Abrir partitura» y se guardará aquí automáticamente.',
    'lib.checking': 'Comprobando dónde se guardan las partituras…', 'lib.none': 'Este navegador no puede guardar partituras. Las partituras abiertas desaparecen al cerrar la ventana.',
    'lib.cloud': 'Se guarda en tu cuenta. La misma lista aparece en tu teléfono, tableta y ordenador.', 'lib.cached': '(última lista vista)',
    'lib.slow': 'Aún sin conexión con la biblioteca. La lista aparecerá al conectarse.', 'lib.error': 'No se pudo cargar la biblioteca. Vuelve a abrir la página.',
    'lib.local': 'Se guarda en el navegador de este dispositivo. Aún no se sincroniza con otros dispositivos.',
    'lib.open': 'Abrir', 'lib.viewing': 'Viendo', 'lib.delete': 'Borrar', 'lib.confirm': 'Borrar de verdad', 'lib.tr': 'Transpuesta {v}', 'lib.tempo': 'Tempo {v}',
    'err.xmlParse': 'No se puede leer este archivo MusicXML. Puede estar dañado.', 'err.timewise': 'Aún no se admite MusicXML en formato timewise. Expórtalo como partwise.',
    'err.notMusicXml': 'Este archivo no es una partitura MusicXML.', 'err.notMidi': 'Este archivo no es MIDI.', 'err.midiEmpty': 'Este archivo MIDI no tiene notas para convertir en partitura.',
    'err.zip': 'No se puede leer este archivo comprimido.', 'err.mxlEmpty': 'No se encontró ninguna partitura dentro de este archivo .mxl.',
    'err.notFound': 'Esta partitura no se encontró en la biblioteca.', 'err.partial': 'Falta parte de los datos de la partitura. Abre el archivo de nuevo para guardarlo.',
  };


  /* ---------- 2차 추가: 만들기, 도구, 믹서 ---------- */
  Object.assign(en, {
    'tab.create': 'Create', tools: 'Tools', 'tool.chords': 'Auto chords (simple)', 'tool.chords7': 'Auto chords (sevenths)', 'tool.lyrics': 'Lyrics…',
    'tool.edit': 'Edit notes', 'tool.voice': 'Fit my voice…', 'tool.sections': 'Split into sections', 'tool.undo': 'Undo last change',
    editSection: 'Edit', save: 'Save', delete: 'Delete',
    'dock.mixer': 'Mixer', 'mix.melody': 'Melody', 'mix.click': 'Metronome', 'mix.chords': 'Chords', 'mix.bass': 'Bass', 'mix.drums': 'Drums',
    'mix.hint': 'Chords and bass follow the chord symbols in the score. No chords yet? Use Tools → Auto chords.',
    'ly.title': 'Lyrics', 'ly.hint': 'Separate words with spaces and syllables with hyphens (Twin-kle). Korean, Chinese and Japanese text goes one character per note. Type _ to skip a note.',
    'ly.apply': 'Apply', 'ly.result': '{used} of {notes} notes now have lyrics.',
    'vo.title': 'Fit my voice', 'vo.hint': 'Pick your voice type and the score moves to a key that fits it.',
    'vo.soprano': 'Soprano', 'vo.mezzo': 'Mezzo-soprano', 'vo.alto': 'Alto', 'vo.tenor': 'Tenor', 'vo.baritone': 'Baritone', 'vo.bass': 'Bass',
    'vo.fit': 'Moved {v} semitones. The melody now fits this range.', 'vo.wide': 'Moved {v} semitones. This melody is wider than the range, so the top or bottom notes may still be a stretch.', 'vo.none': 'It already fits. Nothing changed.',
    'ed.pick': 'Tap a note to edit it.', 'ed.rest': 'Make rest', 'ed.lyric': 'Lyric', 'ed.chord': 'Chord', 'ed.set': 'Set', 'ed.done': 'Done',
    'toast.chordsDone': 'Chords added. Turn on Chords and Bass in the mixer to hear them.', 'toast.sectionsDone': 'Split into {n} sections. Tap one, then Edit, to rename it or change its bars.',
    'toast.undone': 'Undone.', 'toast.nothingUndo': 'Nothing to undo.',
    'err.noMelody': 'This score has no melody notes to work from.', 'err.noNote': 'No note was found there.', 'err.badChord': "That chord name isn't recognized. Try names like C, Am7, F#m or Bb/D.",
    'err.noVoice': 'No clear melody was heard. Sing or hum one note at a time, close to the mic.', 'err.audioDecode': "This audio file can't be read.",
    'err.pdfLib': "The PDF reader couldn't load.", 'err.pdfRead': "This PDF can't be read.", 'err.imageRead': "This image can't be read.", 'err.scanEmpty': 'No notes could be read from this page.',
    'cr.singTitle': 'Sing to score', 'cr.singHint': 'Sing or hum one melody. Record with the click and your notes land on the beat. Headphones keep the click out of the recording.',
    'cr.time': 'Time', 'cr.record': 'Record', 'cr.stop': 'Stop and write score', 'cr.audioFile': 'Open audio file',
    'cr.counting': 'Count-in. Start on the next bar', 'cr.recording': 'Recording. Sing along with the click', 'cr.working': 'Turning your singing into notes… {p}%',
    'cr.done': '{n} notes at ♩ = {bpm}. Check it, then add chords or lyrics from Tools.',
    'cr.noMicPreview': "Recording needs a microphone, which this preview page can't use. Record with your phone's voice recorder and open the audio file instead.",
    'cr.noMic': "The microphone isn't available. Allow it in your browser's site settings, then try again.",
    'cr.scanTitle': 'Scan a score (experimental)', 'cr.scanHint': 'Reads a PDF, photo or screenshot with AI and rebuilds the melody line with its chords and lyrics. Expect mistakes on dense or handwritten scores, and fix them with Tools → Edit notes. You can also paste a screenshot here.',
    'cr.scanPick': 'Choose PDF or image', 'cr.scanPrep': 'Preparing the pages…', 'cr.scanPage': 'Reading page {i} of {n}…', 'cr.scanDone': 'Read {m} bars from {p} page(s). Check it against the original.',
    'cr.scanUnavailable': "Scanning isn't available on this screen.", 'cr.scanDeclined': 'Scanning needs your permission to send the image to Claude.',
    'cr.scanBusy': 'Too many requests right now. Try again in a minute.', 'cr.scanFail': "The scan didn't work. Try a sharper, straighter image.",
    'cr.fileTitle': 'Open a file', 'cr.fileHint': 'MusicXML (.musicxml, .xml, .mxl) and MIDI (.mid) files open as written.',
  });
  Object.assign(ko, {
    'tab.create': '만들기', tools: '도구', 'tool.chords': '자동 코드 (기본)', 'tool.chords7': '자동 코드 (세븐스)', 'tool.lyrics': '가사 넣기…',
    'tool.edit': '음표 수정', 'tool.voice': '내 음역에 맞추기…', 'tool.sections': '구간 자동 나누기', 'tool.undo': '방금 바꾼 것 되돌리기',
    editSection: '수정', save: '저장', delete: '삭제',
    'dock.mixer': '믹서', 'mix.melody': '멜로디', 'mix.click': '메트로놈', 'mix.chords': '코드', 'mix.bass': '베이스', 'mix.drums': '드럼',
    'mix.hint': '코드와 베이스는 악보의 코드 기호를 따라 연주합니다. 코드가 없으면 도구 → 자동 코드를 쓰세요.',
    'ly.title': '가사', 'ly.hint': '낱말은 띄어쓰기로, 음절은 하이픈으로 나눕니다(Twin-kle). 한글·한자·가나는 한 글자가 한 음에 들어갑니다. 음을 건너뛰려면 _ 를 넣으세요.',
    'ly.apply': '적용', 'ly.result': '음표 {notes}개 중 {used}개에 가사가 들어갔습니다.',
    'vo.title': '내 음역에 맞추기', 'vo.hint': '목소리 종류를 고르면 그 음역에 맞는 조로 옮깁니다.',
    'vo.soprano': '소프라노', 'vo.mezzo': '메조소프라노', 'vo.alto': '알토', 'vo.tenor': '테너', 'vo.baritone': '바리톤', 'vo.bass': '베이스',
    'vo.fit': '반음 {v}개 옮겼습니다. 멜로디가 이 음역 안에 들어옵니다.', 'vo.wide': '반음 {v}개 옮겼습니다. 이 멜로디는 음역보다 넓어서 가장 높거나 낮은 음은 여전히 어려울 수 있습니다.', 'vo.none': '이미 맞습니다. 바꾸지 않았습니다.',
    'ed.pick': '고칠 음표를 누르세요.', 'ed.rest': '쉼표로', 'ed.lyric': '가사', 'ed.chord': '코드', 'ed.set': '넣기', 'ed.done': '완료',
    'toast.chordsDone': '코드를 넣었습니다. 믹서에서 코드와 베이스를 켜면 들을 수 있습니다.', 'toast.sectionsDone': '{n}개 구간으로 나눴습니다. 구간을 누른 뒤 수정을 누르면 이름과 마디를 바꿀 수 있습니다.',
    'toast.undone': '되돌렸습니다.', 'toast.nothingUndo': '되돌릴 것이 없습니다.',
    'err.noMelody': '이 악보에는 기준으로 삼을 멜로디 음표가 없습니다.', 'err.noNote': '그 자리에서 음표를 찾지 못했습니다.', 'err.badChord': '알 수 없는 코드 이름입니다. C, Am7, F#m, Bb/D 같은 이름으로 넣어 주세요.',
    'err.noVoice': '또렷한 멜로디가 들리지 않았습니다. 마이크 가까이에서 한 음씩 부르거나 흥얼거려 주세요.', 'err.audioDecode': '이 오디오 파일을 읽을 수 없습니다.',
    'err.pdfLib': 'PDF 읽기 도구를 불러오지 못했습니다.', 'err.pdfRead': '이 PDF를 읽을 수 없습니다.', 'err.imageRead': '이 그림을 읽을 수 없습니다.', 'err.scanEmpty': '이 쪽에서 음표를 읽지 못했습니다.',
    'cr.singTitle': '노래를 악보로', 'cr.singHint': '멜로디 하나를 부르거나 흥얼거리세요. 메트로놈에 맞춰 녹음하면 음표가 박자에 맞게 들어갑니다. 이어폰을 쓰면 메트로놈 소리가 녹음에 섞이지 않습니다.',
    'cr.time': '박자', 'cr.record': '녹음', 'cr.stop': '멈추고 악보 만들기', 'cr.audioFile': '오디오 파일 열기',
    'cr.counting': '예비박입니다. 다음 마디부터 부르세요', 'cr.recording': '녹음 중입니다. 메트로놈에 맞춰 부르세요', 'cr.working': '노래를 음표로 옮기는 중… {p}%',
    'cr.done': '음표 {n}개, ♩ = {bpm}. 확인한 뒤 도구에서 코드나 가사를 넣어 보세요.',
    'cr.noMicPreview': '녹음에는 마이크가 필요한데 이 미리보기 페이지에서는 쓸 수 없습니다. 폰의 음성 녹음 앱으로 녹음한 뒤 오디오 파일로 열어 주세요.',
    'cr.noMic': '마이크를 쓸 수 없습니다. 브라우저의 사이트 설정에서 마이크를 허용한 뒤 다시 눌러 주세요.',
    'cr.scanTitle': '악보 스캔 (실험 기능)', 'cr.scanHint': 'PDF, 사진, 스크린샷을 AI로 읽어 멜로디와 코드·가사를 다시 그립니다. 복잡하거나 손으로 쓴 악보는 틀릴 수 있으니 도구 → 음표 수정으로 고쳐 주세요. 스크린샷을 여기에 붙여넣어도 됩니다.',
    'cr.scanPick': 'PDF 또는 그림 고르기', 'cr.scanPrep': '쪽을 준비하는 중…', 'cr.scanPage': '{n}쪽 중 {i}쪽을 읽는 중…', 'cr.scanDone': '{p}쪽에서 {m}마디를 읽었습니다. 원본과 비교해 확인해 주세요.',
    'cr.scanUnavailable': '이 화면에서는 스캔을 쓸 수 없습니다.', 'cr.scanDeclined': '스캔하려면 그림을 Claude에 보내도록 허용해야 합니다.',
    'cr.scanBusy': '지금 요청이 많습니다. 1분 뒤 다시 시도해 주세요.', 'cr.scanFail': '스캔하지 못했습니다. 더 선명하고 반듯한 그림으로 다시 해 보세요.',
    'cr.fileTitle': '파일 열기', 'cr.fileHint': 'MusicXML(.musicxml, .xml, .mxl)과 MIDI(.mid) 파일은 적힌 그대로 엽니다.',
  });
  Object.assign(zh, {
    'tab.create': '创建', tools: '工具', 'tool.chords': '自动和弦（基础）', 'tool.chords7': '自动和弦（七和弦）', 'tool.lyrics': '填写歌词…',
    'tool.edit': '修改音符', 'tool.voice': '匹配我的音域…', 'tool.sections': '自动划分段落', 'tool.undo': '撤销上一步',
    editSection: '编辑', save: '保存', delete: '删除',
    'dock.mixer': '混音', 'mix.melody': '旋律', 'mix.click': '节拍器', 'mix.chords': '和弦', 'mix.bass': '贝斯', 'mix.drums': '鼓',
    'mix.hint': '和弦与贝斯按乐谱上的和弦标记演奏。还没有和弦？请用 工具 → 自动和弦。',
    'ly.title': '歌词', 'ly.hint': '用空格分隔单词，用连字符分隔音节（Twin-kle）。中文、韩文和日文每个字对应一个音。输入 _ 可跳过一个音。',
    'ly.apply': '应用', 'ly.result': '{notes} 个音符中已有 {used} 个填上歌词。',
    'vo.title': '匹配我的音域', 'vo.hint': '选择你的声部，乐谱会移到适合的调。',
    'vo.soprano': '女高音', 'vo.mezzo': '女中音', 'vo.alto': '女低音', 'vo.tenor': '男高音', 'vo.baritone': '男中音', 'vo.bass': '男低音',
    'vo.fit': '已移动 {v} 个半音。旋律现在在该音域内。', 'vo.wide': '已移动 {v} 个半音。这段旋律比该音域宽，最高或最低的音可能仍然吃力。', 'vo.none': '已经合适，未作更改。',
    'ed.pick': '点按要修改的音符。', 'ed.rest': '改为休止符', 'ed.lyric': '歌词', 'ed.chord': '和弦', 'ed.set': '设定', 'ed.done': '完成',
    'toast.chordsDone': '已添加和弦。在混音中打开和弦和贝斯即可听到。', 'toast.sectionsDone': '已划分为 {n} 个段落。点按段落后再点“编辑”，可改名或调整小节。',
    'toast.undone': '已撤销。', 'toast.nothingUndo': '没有可撤销的操作。',
    'err.noMelody': '此乐谱没有可用的旋律音符。', 'err.noNote': '该位置没有找到音符。', 'err.badChord': '无法识别这个和弦名。请使用 C、Am7、F#m、Bb/D 这样的名称。',
    'err.noVoice': '没有听到清晰的旋律。请靠近麦克风，一个音一个音地唱或哼。', 'err.audioDecode': '无法读取此音频文件。',
    'err.pdfLib': '无法加载 PDF 阅读组件。', 'err.pdfRead': '无法读取此 PDF。', 'err.imageRead': '无法读取此图片。', 'err.scanEmpty': '未能从此页读出音符。',
    'cr.singTitle': '唱歌成谱', 'cr.singHint': '唱或哼一条旋律。跟着节拍器录音，音符会落在拍点上。戴耳机可避免节拍器声被录进去。',
    'cr.time': '拍号', 'cr.record': '录音', 'cr.stop': '停止并生成乐谱', 'cr.audioFile': '打开音频文件',
    'cr.counting': '预备拍。下一小节开始唱', 'cr.recording': '正在录音。请跟着节拍器唱', 'cr.working': '正在把歌声转成音符… {p}%',
    'cr.done': '{n} 个音符，♩ = {bpm}。确认后可在工具中添加和弦或歌词。',
    'cr.noMicPreview': '录音需要麦克风，但此预览页面无法使用。请先用手机的录音应用录好，再作为音频文件打开。',
    'cr.noMic': '无法使用麦克风。请在浏览器的网站设置中允许麦克风后再试。',
    'cr.scanTitle': '扫描乐谱（实验功能）', 'cr.scanHint': '用 AI 读取 PDF、照片或截图，重新绘制旋律及其和弦与歌词。复杂或手写的乐谱可能出错，请用 工具 → 修改音符 更正。也可以直接在此粘贴截图。',
    'cr.scanPick': '选择 PDF 或图片', 'cr.scanPrep': '正在准备页面…', 'cr.scanPage': '正在读取第 {i} / {n} 页…', 'cr.scanDone': '已从 {p} 页读出 {m} 小节。请对照原谱检查。',
    'cr.scanUnavailable': '此画面无法使用扫描。', 'cr.scanDeclined': '扫描需要你允许将图片发送给 Claude。',
    'cr.scanBusy': '当前请求过多，请一分钟后再试。', 'cr.scanFail': '扫描失败。请换一张更清晰、更端正的图片。',
    'cr.fileTitle': '打开文件', 'cr.fileHint': 'MusicXML（.musicxml、.xml、.mxl）和 MIDI（.mid）文件会按原样打开。',
  });
  Object.assign(ja, {
    'tab.create': '作成', tools: 'ツール', 'tool.chords': '自動コード（基本）', 'tool.chords7': '自動コード（セブンス）', 'tool.lyrics': '歌詞を入力…',
    'tool.edit': '音符を修正', 'tool.voice': '自分の音域に合わせる…', 'tool.sections': 'セクションに自動分割', 'tool.undo': '直前の変更を元に戻す',
    editSection: '編集', save: '保存', delete: '削除',
    'dock.mixer': 'ミキサー', 'mix.melody': 'メロディ', 'mix.click': 'メトロノーム', 'mix.chords': 'コード', 'mix.bass': 'ベース', 'mix.drums': 'ドラム',
    'mix.hint': 'コードとベースは楽譜のコード記号に沿って演奏します。コードがない場合は ツール → 自動コード を使ってください。',
    'ly.title': '歌詞', 'ly.hint': '単語は空白で、音節はハイフンで区切ります（Twin-kle）。日本語・韓国語・中国語は1文字が1音に入ります。音符を飛ばすには _ を入力します。',
    'ly.apply': '適用', 'ly.result': '{notes} 個の音符のうち {used} 個に歌詞が入りました。',
    'vo.title': '自分の音域に合わせる', 'vo.hint': '声の種類を選ぶと、その音域に合うキーに移します。',
    'vo.soprano': 'ソプラノ', 'vo.mezzo': 'メゾソプラノ', 'vo.alto': 'アルト', 'vo.tenor': 'テノール', 'vo.baritone': 'バリトン', 'vo.bass': 'バス',
    'vo.fit': '{v} 半音移しました。メロディがこの音域に収まります。', 'vo.wide': '{v} 半音移しました。このメロディは音域より広いため、最高音や最低音はまだ難しいかもしれません。', 'vo.none': 'すでに合っています。変更していません。',
    'ed.pick': '修正する音符をタップしてください。', 'ed.rest': '休符にする', 'ed.lyric': '歌詞', 'ed.chord': 'コード', 'ed.set': '設定', 'ed.done': '完了',
    'toast.chordsDone': 'コードを追加しました。ミキサーでコードとベースをオンにすると聞けます。', 'toast.sectionsDone': '{n} 個のセクションに分けました。セクションをタップして「編集」を押すと、名前や小節を変更できます。',
    'toast.undone': '元に戻しました。', 'toast.nothingUndo': '元に戻す操作がありません。',
    'err.noMelody': 'この楽譜には基準となるメロディの音符がありません。', 'err.noNote': 'その位置に音符が見つかりませんでした。', 'err.badChord': 'コード名を認識できません。C、Am7、F#m、Bb/D のように入力してください。',
    'err.noVoice': 'はっきりしたメロディが聞き取れませんでした。マイクの近くで1音ずつ歌うかハミングしてください。', 'err.audioDecode': 'この音声ファイルを読み込めません。',
    'err.pdfLib': 'PDF リーダーを読み込めませんでした。', 'err.pdfRead': 'この PDF を読み込めません。', 'err.imageRead': 'この画像を読み込めません。', 'err.scanEmpty': 'このページから音符を読み取れませんでした。',
    'cr.singTitle': '歌を楽譜に', 'cr.singHint': 'メロディを1つ歌うかハミングしてください。メトロノームに合わせて録音すると、音符が拍に合います。イヤホンを使うとメトロノームの音が録音に入りません。',
    'cr.time': '拍子', 'cr.record': '録音', 'cr.stop': '停止して楽譜にする', 'cr.audioFile': '音声ファイルを開く',
    'cr.counting': '予備拍です。次の小節から歌ってください', 'cr.recording': '録音中です。メトロノームに合わせて歌ってください', 'cr.working': '歌を音符に変換しています… {p}%',
    'cr.done': '音符 {n} 個、♩ = {bpm}。確認してから、ツールでコードや歌詞を追加できます。',
    'cr.noMicPreview': '録音にはマイクが必要ですが、このプレビューページでは使えません。スマートフォンの録音アプリで録音し、音声ファイルとして開いてください。',
    'cr.noMic': 'マイクを使えません。ブラウザのサイト設定でマイクを許可してから、もう一度お試しください。',
    'cr.scanTitle': '楽譜スキャン（試験機能）', 'cr.scanHint': 'PDF、写真、スクリーンショットを AI で読み取り、メロディとそのコード・歌詞を描き直します。複雑な楽譜や手書きの楽譜では間違うことがあるため、ツール → 音符を修正 で直してください。スクリーンショットをここに貼り付けることもできます。',
    'cr.scanPick': 'PDF または画像を選ぶ', 'cr.scanPrep': 'ページを準備しています…', 'cr.scanPage': '{n} ページ中 {i} ページ目を読み取り中…', 'cr.scanDone': '{p} ページから {m} 小節を読み取りました。原本と見比べて確認してください。',
    'cr.scanUnavailable': 'この画面ではスキャンを使えません。', 'cr.scanDeclined': 'スキャンするには、画像を Claude に送信する許可が必要です。',
    'cr.scanBusy': '現在リクエストが多すぎます。1分後にもう一度お試しください。', 'cr.scanFail': 'スキャンできませんでした。より鮮明でまっすぐな画像でお試しください。',
    'cr.fileTitle': 'ファイルを開く', 'cr.fileHint': 'MusicXML（.musicxml、.xml、.mxl）と MIDI（.mid）ファイルは書かれたとおりに開きます。',
  });
  Object.assign(es, {
    'tab.create': 'Crear', tools: 'Herramientas', 'tool.chords': 'Acordes automáticos (básicos)', 'tool.chords7': 'Acordes automáticos (séptimas)', 'tool.lyrics': 'Letra…',
    'tool.edit': 'Editar notas', 'tool.voice': 'Ajustar a mi voz…', 'tool.sections': 'Dividir en secciones', 'tool.undo': 'Deshacer el último cambio',
    editSection: 'Editar', save: 'Guardar', delete: 'Borrar',
    'dock.mixer': 'Mezcla', 'mix.melody': 'Melodía', 'mix.click': 'Metrónomo', 'mix.chords': 'Acordes', 'mix.bass': 'Bajo', 'mix.drums': 'Batería',
    'mix.hint': 'Los acordes y el bajo siguen los cifrados de la partitura. ¿Aún no hay acordes? Usa Herramientas → Acordes automáticos.',
    'ly.title': 'Letra', 'ly.hint': 'Separa las palabras con espacios y las sílabas con guiones (Twin-kle). El coreano, el chino y el japonés van a un carácter por nota. Escribe _ para saltar una nota.',
    'ly.apply': 'Aplicar', 'ly.result': '{used} de {notes} notas tienen letra.',
    'vo.title': 'Ajustar a mi voz', 'vo.hint': 'Elige tu tipo de voz y la partitura pasa a una tonalidad que le queda bien.',
    'vo.soprano': 'Soprano', 'vo.mezzo': 'Mezzosoprano', 'vo.alto': 'Contralto', 'vo.tenor': 'Tenor', 'vo.baritone': 'Barítono', 'vo.bass': 'Bajo',
    'vo.fit': 'Se movió {v} semitonos. La melodía ya cabe en este registro.', 'vo.wide': 'Se movió {v} semitonos. Esta melodía es más amplia que el registro, así que las notas más altas o más bajas pueden seguir costando.', 'vo.none': 'Ya queda bien. No se cambió nada.',
    'ed.pick': 'Toca una nota para editarla.', 'ed.rest': 'Convertir en silencio', 'ed.lyric': 'Letra', 'ed.chord': 'Acorde', 'ed.set': 'Poner', 'ed.done': 'Listo',
    'toast.chordsDone': 'Acordes añadidos. Activa Acordes y Bajo en la mezcla para oírlos.', 'toast.sectionsDone': 'Dividida en {n} secciones. Toca una y luego Editar para cambiarle el nombre o los compases.',
    'toast.undone': 'Deshecho.', 'toast.nothingUndo': 'No hay nada que deshacer.',
    'err.noMelody': 'Esta partitura no tiene notas de melodía con las que trabajar.', 'err.noNote': 'No se encontró ninguna nota ahí.', 'err.badChord': 'No se reconoce ese nombre de acorde. Prueba con C, Am7, F#m o Bb/D.',
    'err.noVoice': 'No se oyó una melodía clara. Canta o tararea nota a nota, cerca del micrófono.', 'err.audioDecode': 'No se puede leer este archivo de audio.',
    'err.pdfLib': 'No se pudo cargar el lector de PDF.', 'err.pdfRead': 'No se puede leer este PDF.', 'err.imageRead': 'No se puede leer esta imagen.', 'err.scanEmpty': 'No se pudieron leer notas en esta página.',
    'cr.singTitle': 'Cantar a partitura', 'cr.singHint': 'Canta o tararea una melodía. Si grabas con el metrónomo, las notas caen en el pulso. Con auriculares el clic no se cuela en la grabación.',
    'cr.time': 'Compás', 'cr.record': 'Grabar', 'cr.stop': 'Parar y escribir partitura', 'cr.audioFile': 'Abrir archivo de audio',
    'cr.counting': 'Compás de entrada. Empieza en el siguiente', 'cr.recording': 'Grabando. Canta con el metrónomo', 'cr.working': 'Convirtiendo tu canto en notas… {p}%',
    'cr.done': '{n} notas a ♩ = {bpm}. Revísala y añade acordes o letra desde Herramientas.',
    'cr.noMicPreview': 'Grabar requiere un micrófono, que esta página de vista previa no puede usar. Graba con la grabadora de tu teléfono y abre el archivo de audio.',
    'cr.noMic': 'El micrófono no está disponible. Permítelo en los ajustes del sitio de tu navegador y vuelve a intentarlo.',
    'cr.scanTitle': 'Escanear partitura (experimental)', 'cr.scanHint': 'Lee un PDF, una foto o una captura con IA y reconstruye la línea melódica con sus acordes y su letra. Puede equivocarse con partituras densas o manuscritas; corrígelo con Herramientas → Editar notas. También puedes pegar aquí una captura.',
    'cr.scanPick': 'Elegir PDF o imagen', 'cr.scanPrep': 'Preparando las páginas…', 'cr.scanPage': 'Leyendo la página {i} de {n}…', 'cr.scanDone': 'Se leyeron {m} compases de {p} página(s). Compárala con el original.',
    'cr.scanUnavailable': 'El escaneo no está disponible en esta pantalla.', 'cr.scanDeclined': 'Para escanear hace falta tu permiso para enviar la imagen a Claude.',
    'cr.scanBusy': 'Hay demasiadas solicitudes ahora. Inténtalo de nuevo en un minuto.', 'cr.scanFail': 'El escaneo no funcionó. Prueba con una imagen más nítida y recta.',
    'cr.fileTitle': 'Abrir un archivo', 'cr.fileHint': 'Los archivos MusicXML (.musicxml, .xml, .mxl) y MIDI (.mid) se abren tal como están escritos.',
  });


  /* ---------- 3차 추가: 악보 위 편집, 메모, 내보내기, 공유, 박자·조 ---------- */
  Object.assign(en, {
    edit: 'Edit', markup: 'Pen', share: 'Share', by: 'Music by {name}', 'composer.add': 'Add composer',
    'ed.pick': 'Tap a note. Drag the highlight up or down, or press ↑ ↓, to move it by half steps. Tap a lyric or chord to retype it.',
    'ed.split': 'Split ½', 'ed.join': 'Join next', 'ed.note': 'Rest ↔ note', 'ed.slur': 'Slur', 'ed.undo': 'Undo',
    'ink.pen': 'Pen', 'ink.hi': 'Highlighter', 'ink.text': 'Text', 'ink.erase': 'Eraser', 'ink.hint': 'Write on the score with a finger, pencil or mouse. Notes stay with their bar when you transpose or resize.',
    'exp.pdf': 'PDF', 'exp.png': 'Image (PNG)', 'exp.xml': 'MusicXML', 'exp.midi': 'MIDI', 'exp.all': 'Everything (.zip)', 'exp.xmlZip': 'MusicXML (.zip)', 'exp.midiZip': 'MIDI (.zip)',
    'exp.note': 'PDF and image are for printing and sharing. MIDI goes to DAWs such as Logic and Ableton; MusicXML goes to Sibelius, Dorico, MuseScore and Finale. The current key, tempo and your notes are included.',
    'exp.zipNote': 'This preview page can save MIDI and MusicXML only inside a zip. PDF and image save directly. The current key, tempo and your notes are included.',
    'exp.working': 'Preparing the file…', 'toast.saved': 'Saved.',
    'err.tuplet': "Tuplets can't be split or joined yet.", 'err.tooShort': "This note is too short to split.", 'err.noNext': 'There is no next note in this bar to work with.',
    'err.cantJoin': "These two don't add up to a single note value.", 'err.exportImage': "The score couldn't be turned into an image.",
    'err.meterMulti': 'Changing the meter works on single-melody scores for now.', 'err.badKey': 'Type a key such as C, Bb, F#, Am or C#m.',
    'meter.working': 'Rewriting in {m}…', 'meter.done': 'Rewritten in {m}. Every note is kept. Undo is in Tools.', 'meter.inexact': 'Some very short or triplet notes were rounded to sixteenths.',
    'key.enharmonic': "{a} isn't a practical key signature, so {b} is used.",
    'set.name': 'My name', 'set.nameHint': 'Written as the composer on scores you sing or record.',
    'vo.custom': 'Custom…', 'vo.name': 'Name', 'vo.low': 'Lowest note', 'vo.high': 'Highest note', 'vo.save': 'Save voice', 'vo.auto': 'Fit new scores to this voice automatically',
    'vo.octDown': ' Sing it an octave below the written notes.', 'vo.octUp': ' Sing it an octave above the written notes.',
    'lib.shared': 'Shared scores', 'lib.sharedHint': 'Everyone you share this page with sees these. Open one, change it, and share your version back.',
    'lib.sharedEmpty': 'Nothing shared yet. Open a score and press Share.', 'lib.by': 'by {name}', 'lib.someone': 'someone',
    'toast.shared': 'Shared. It is now under Library → Shared scores.', 'toast.shareFail': "Couldn't share. Try again shortly.", 'toast.shareLocal': 'Sharing works on the Musicmory page inside Claude. Here, use Export and send the file.',
    'cr.scanPage': 'Reading… {d} of {n} pages done, {m} bars so far', 'mix.noChords': 'This score has no chord symbols yet. Use Tools → Auto chords first.',
    'sec.jump': 'Press {n} to jump here',
  });
  Object.assign(ko, {
    edit: '수정', markup: '펜', share: '공유', by: '작곡 {name}', 'composer.add': '작곡가 넣기',
    'ed.pick': '음표를 누르세요. 표시된 부분을 위아래로 끌거나 ↑ ↓ 키를 누르면 반음씩 움직입니다. 가사나 코드를 누르면 바로 고칠 수 있습니다.',
    'ed.split': '반으로 나누기', 'ed.join': '다음 음과 합치기', 'ed.note': '쉼표 ↔ 음표', 'ed.slur': '이음줄', 'ed.undo': '되돌리기',
    'ink.pen': '펜', 'ink.hi': '형광펜', 'ink.text': '글자', 'ink.erase': '지우개', 'ink.hint': '손가락, 펜, 마우스로 악보 위에 적으세요. 조옮김하거나 크기를 바꿔도 메모는 그 마디를 따라갑니다.',
    'exp.pdf': 'PDF', 'exp.png': '이미지 (PNG)', 'exp.xml': 'MusicXML', 'exp.midi': 'MIDI', 'exp.all': '전부 (.zip)', 'exp.xmlZip': 'MusicXML (.zip)', 'exp.midiZip': 'MIDI (.zip)',
    'exp.note': 'PDF와 이미지는 인쇄·공유용입니다. MIDI는 Logic·Ableton 등 DAW로, MusicXML은 Sibelius·Dorico·MuseScore·Finale로 가져갑니다. 지금 조, 템포, 메모가 반영됩니다.',
    'exp.zipNote': '이 미리보기 페이지에서 MIDI와 MusicXML은 zip 안에만 저장할 수 있습니다. PDF와 이미지는 바로 저장됩니다. 지금 조, 템포, 메모가 반영됩니다.',
    'exp.working': '파일을 준비하는 중…', 'toast.saved': '저장했습니다.',
    'err.tuplet': '잇단음표는 아직 나누거나 합칠 수 없습니다.', 'err.tooShort': '이 음은 너무 짧아서 나눌 수 없습니다.', 'err.noNext': '이 마디에 합칠 다음 음이 없습니다.',
    'err.cantJoin': '두 음을 합치면 한 음표 길이로 쓸 수 없습니다.', 'err.exportImage': '악보를 그림으로 바꾸지 못했습니다.',
    'err.meterMulti': '박자 바꾸기는 지금은 멜로디 한 줄 악보에서만 됩니다.', 'err.badKey': 'C, Bb, F#, Am, C#m 같은 조 이름을 넣어 주세요.',
    'meter.working': '{m}로 다시 쓰는 중…', 'meter.done': '{m}로 다시 썼습니다. 음은 하나도 빠지지 않았습니다. 되돌리기는 도구에 있습니다.', 'meter.inexact': '아주 짧은 음이나 셋잇단음표 일부는 16분음표로 맞췄습니다.',
    'key.enharmonic': '{a}은(는) 실제로 쓰기 어려운 조표라서 {b}(으)로 적었습니다.',
    'set.name': '내 이름', 'set.nameHint': '내가 부르거나 녹음한 악보에 작곡가로 적힙니다.',
    'vo.custom': '직접 설정…', 'vo.name': '이름', 'vo.low': '가장 낮은 음', 'vo.high': '가장 높은 음', 'vo.save': '음역 저장', 'vo.auto': '새 악보를 이 음역에 자동으로 맞추기',
    'vo.octDown': ' 적힌 음보다 한 옥타브 아래로 부르면 됩니다.', 'vo.octUp': ' 적힌 음보다 한 옥타브 위로 부르면 됩니다.',
    'lib.shared': '함께 보는 악보', 'lib.sharedHint': '이 페이지를 공유받은 사람 모두에게 보입니다. 열어서 고친 뒤 내 버전을 다시 공유할 수 있습니다.',
    'lib.sharedEmpty': '아직 공유한 악보가 없습니다. 악보를 열고 공유를 누르세요.', 'lib.by': '{name} 님', 'lib.someone': '누군가',
    'toast.shared': '공유했습니다. 보관함 → 함께 보는 악보에 있습니다.', 'toast.shareFail': '공유하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'toast.shareLocal': '공유는 Claude 안의 Musicmory 페이지에서 됩니다. 여기서는 내보내기로 파일을 보내 주세요.',
    'cr.scanPage': '읽는 중… {n}쪽 중 {d}쪽 완료, 지금까지 {m}마디', 'mix.noChords': '이 악보에는 아직 코드 기호가 없습니다. 먼저 도구 → 자동 코드를 쓰세요.',
    'sec.jump': '{n} 키를 누르면 여기로 갑니다',
  });
  Object.assign(zh, {
    edit: '编辑', markup: '画笔', share: '分享', by: '作曲 {name}', 'composer.add': '添加作曲者',
    'ed.pick': '点按一个音符。上下拖动高亮处，或按 ↑ ↓，可按半音移动。点按歌词或和弦可直接重新输入。',
    'ed.split': '对半拆分', 'ed.join': '与下一个合并', 'ed.note': '休止符 ↔ 音符', 'ed.slur': '连线', 'ed.undo': '撤销',
    'ink.pen': '笔', 'ink.hi': '荧光笔', 'ink.text': '文字', 'ink.erase': '橡皮', 'ink.hint': '用手指、触控笔或鼠标在乐谱上书写。移调或缩放后，批注仍跟随所在小节。',
    'exp.pdf': 'PDF', 'exp.png': '图片 (PNG)', 'exp.xml': 'MusicXML', 'exp.midi': 'MIDI', 'exp.all': '全部 (.zip)', 'exp.xmlZip': 'MusicXML (.zip)', 'exp.midiZip': 'MIDI (.zip)',
    'exp.note': 'PDF 和图片用于打印与分享。MIDI 可导入 Logic、Ableton 等 DAW，MusicXML 可导入 Sibelius、Dorico、MuseScore 和 Finale。会包含当前的调、速度和批注。',
    'exp.zipNote': '此预览页面只能把 MIDI 和 MusicXML 放在 zip 中保存。PDF 和图片可直接保存。会包含当前的调、速度和批注。',
    'exp.working': '正在准备文件…', 'toast.saved': '已保存。',
    'err.tuplet': '连音暂时无法拆分或合并。', 'err.tooShort': '这个音太短，无法拆分。', 'err.noNext': '这一小节里没有可以合并的下一个音。',
    'err.cantJoin': '这两个音合起来无法写成一个音符时值。', 'err.exportImage': '无法把乐谱转成图片。',
    'err.meterMulti': '更改拍号目前只支持单旋律乐谱。', 'err.badKey': '请输入调名，例如 C、Bb、F#、Am 或 C#m。',
    'meter.working': '正在改写为 {m}…', 'meter.done': '已改写为 {m}。所有音都保留了。可在工具中撤销。', 'meter.inexact': '部分极短的音或三连音已取整为十六分音符。',
    'key.enharmonic': '{a} 不是实用的调号，因此使用 {b}。',
    'set.name': '我的名字', 'set.nameHint': '会作为作曲者写在你演唱或录制的乐谱上。',
    'vo.custom': '自定义…', 'vo.name': '名称', 'vo.low': '最低音', 'vo.high': '最高音', 'vo.save': '保存音域', 'vo.auto': '新乐谱自动匹配此音域',
    'vo.octDown': ' 请比谱面低一个八度演唱。', 'vo.octUp': ' 请比谱面高一个八度演唱。',
    'lib.shared': '共享乐谱', 'lib.sharedHint': '你分享了此页面的所有人都能看到。打开后修改，再把你的版本分享回来。',
    'lib.sharedEmpty': '还没有共享的乐谱。打开一份乐谱并点“分享”。', 'lib.by': '来自 {name}', 'lib.someone': '某人',
    'toast.shared': '已分享。现在可在 曲库 → 共享乐谱 中找到。', 'toast.shareFail': '分享失败，请稍后再试。', 'toast.shareLocal': '分享功能在 Claude 内的 Musicmory 页面中可用。这里请用导出并发送文件。',
    'cr.scanPage': '读取中… 已完成 {d} / {n} 页，目前 {m} 小节', 'mix.noChords': '此乐谱还没有和弦标记。请先用 工具 → 自动和弦。',
    'sec.jump': '按 {n} 跳到这里',
  });
  Object.assign(ja, {
    edit: '編集', markup: 'ペン', share: '共有', by: '作曲 {name}', 'composer.add': '作曲者を追加',
    'ed.pick': '音符をタップしてください。ハイライトを上下にドラッグするか ↑ ↓ キーで半音ずつ動かせます。歌詞やコードをタップすると直接書き直せます。',
    'ed.split': '半分に分割', 'ed.join': '次の音と結合', 'ed.note': '休符 ↔ 音符', 'ed.slur': 'スラー', 'ed.undo': '元に戻す',
    'ink.pen': 'ペン', 'ink.hi': '蛍光ペン', 'ink.text': '文字', 'ink.erase': '消しゴム', 'ink.hint': '指、ペン、マウスで楽譜に書き込めます。移調やサイズ変更をしても、メモはその小節に付いていきます。',
    'exp.pdf': 'PDF', 'exp.png': '画像 (PNG)', 'exp.xml': 'MusicXML', 'exp.midi': 'MIDI', 'exp.all': 'すべて (.zip)', 'exp.xmlZip': 'MusicXML (.zip)', 'exp.midiZip': 'MIDI (.zip)',
    'exp.note': 'PDF と画像は印刷・共有用です。MIDI は Logic や Ableton などの DAW へ、MusicXML は Sibelius、Dorico、MuseScore、Finale へ読み込めます。現在のキー、テンポ、メモが反映されます。',
    'exp.zipNote': 'このプレビューページでは MIDI と MusicXML は zip の中にのみ保存できます。PDF と画像は直接保存されます。現在のキー、テンポ、メモが反映されます。',
    'exp.working': 'ファイルを準備しています…', 'toast.saved': '保存しました。',
    'err.tuplet': '連符はまだ分割・結合できません。', 'err.tooShort': 'この音は短すぎて分割できません。', 'err.noNext': 'この小節には結合できる次の音がありません。',
    'err.cantJoin': 'この2つを合わせると1つの音価で書けません。', 'err.exportImage': '楽譜を画像に変換できませんでした。',
    'err.meterMulti': '拍子の変更は、今のところ単旋律の楽譜のみ対応しています。', 'err.badKey': 'C、Bb、F#、Am、C#m のようなキー名を入力してください。',
    'meter.working': '{m} に書き直しています…', 'meter.done': '{m} に書き直しました。音は1つも減っていません。元に戻すにはツールを使ってください。', 'meter.inexact': 'ごく短い音や3連符の一部は16分音符に丸めました。',
    'key.enharmonic': '{a} は実用的な調号ではないため、{b} を使いました。',
    'set.name': '自分の名前', 'set.nameHint': '自分で歌ったり録音した楽譜に作曲者として記載されます。',
    'vo.custom': 'カスタム…', 'vo.name': '名前', 'vo.low': '最低音', 'vo.high': '最高音', 'vo.save': '音域を保存', 'vo.auto': '新しい楽譜をこの音域に自動で合わせる',
    'vo.octDown': ' 記譜より1オクターブ下で歌ってください。', 'vo.octUp': ' 記譜より1オクターブ上で歌ってください。',
    'lib.shared': '共有楽譜', 'lib.sharedHint': 'このページを共有した全員に表示されます。開いて編集し、自分のバージョンを共有し直せます。',
    'lib.sharedEmpty': '共有された楽譜はまだありません。楽譜を開いて「共有」を押してください。', 'lib.by': '{name} さん', 'lib.someone': '誰か',
    'toast.shared': '共有しました。ライブラリ → 共有楽譜 にあります。', 'toast.shareFail': '共有できませんでした。しばらくしてからお試しください。', 'toast.shareLocal': '共有は Claude 内の Musicmory ページで使えます。ここでは書き出してファイルを送ってください。',
    'cr.scanPage': '読み取り中… {n} ページ中 {d} ページ完了、現在 {m} 小節', 'mix.noChords': 'この楽譜にはまだコード記号がありません。先に ツール → 自動コード を使ってください。',
    'sec.jump': '{n} キーでここへ移動',
  });
  Object.assign(es, {
    edit: 'Editar', markup: 'Lápiz', share: 'Compartir', by: 'Música de {name}', 'composer.add': 'Añadir compositor',
    'ed.pick': 'Toca una nota. Arrastra el resaltado hacia arriba o abajo, o pulsa ↑ ↓, para moverla por semitonos. Toca una letra o un acorde para reescribirlo.',
    'ed.split': 'Dividir ½', 'ed.join': 'Unir con la siguiente', 'ed.note': 'Silencio ↔ nota', 'ed.slur': 'Ligadura', 'ed.undo': 'Deshacer',
    'ink.pen': 'Lápiz', 'ink.hi': 'Resaltador', 'ink.text': 'Texto', 'ink.erase': 'Goma', 'ink.hint': 'Escribe sobre la partitura con el dedo, un lápiz o el ratón. Las notas siguen a su compás al transponer o cambiar el tamaño.',
    'exp.pdf': 'PDF', 'exp.png': 'Imagen (PNG)', 'exp.xml': 'MusicXML', 'exp.midi': 'MIDI', 'exp.all': 'Todo (.zip)', 'exp.xmlZip': 'MusicXML (.zip)', 'exp.midiZip': 'MIDI (.zip)',
    'exp.note': 'PDF e imagen sirven para imprimir y compartir. El MIDI va a DAW como Logic y Ableton; el MusicXML va a Sibelius, Dorico, MuseScore y Finale. Se incluyen la tonalidad, el tempo y tus notas actuales.',
    'exp.zipNote': 'Esta página de vista previa solo puede guardar MIDI y MusicXML dentro de un zip. PDF e imagen se guardan directamente. Se incluyen la tonalidad, el tempo y tus notas actuales.',
    'exp.working': 'Preparando el archivo…', 'toast.saved': 'Guardado.',
    'err.tuplet': 'Los grupos irregulares aún no se pueden dividir ni unir.', 'err.tooShort': 'Esta nota es demasiado corta para dividirla.', 'err.noNext': 'No hay una nota siguiente en este compás.',
    'err.cantJoin': 'Estas dos no suman una sola figura.', 'err.exportImage': 'No se pudo convertir la partitura en imagen.',
    'err.meterMulti': 'Cambiar el compás funciona por ahora con partituras de una sola melodía.', 'err.badKey': 'Escribe una tonalidad como C, Bb, F#, Am o C#m.',
    'meter.working': 'Reescribiendo en {m}…', 'meter.done': 'Reescrita en {m}. Se conservan todas las notas. Deshacer está en Herramientas.', 'meter.inexact': 'Algunas notas muy cortas o tresillos se redondearon a semicorcheas.',
    'key.enharmonic': '{a} no es una armadura práctica, así que se usa {b}.',
    'set.name': 'Mi nombre', 'set.nameHint': 'Se escribe como compositor en las partituras que cantas o grabas.',
    'vo.custom': 'Personalizado…', 'vo.name': 'Nombre', 'vo.low': 'Nota más grave', 'vo.high': 'Nota más aguda', 'vo.save': 'Guardar voz', 'vo.auto': 'Ajustar las partituras nuevas a esta voz automáticamente',
    'vo.octDown': ' Cántala una octava por debajo de lo escrito.', 'vo.octUp': ' Cántala una octava por encima de lo escrito.',
    'lib.shared': 'Partituras compartidas', 'lib.sharedHint': 'Las ven todas las personas con quienes compartes esta página. Abre una, cámbiala y comparte tu versión.',
    'lib.sharedEmpty': 'Aún no hay nada compartido. Abre una partitura y pulsa Compartir.', 'lib.by': 'de {name}', 'lib.someone': 'alguien',
    'toast.shared': 'Compartida. Ya está en Biblioteca → Partituras compartidas.', 'toast.shareFail': 'No se pudo compartir. Inténtalo de nuevo en un momento.', 'toast.shareLocal': 'Compartir funciona en la página de Musicmory dentro de Claude. Aquí, usa Exportar y envía el archivo.',
    'cr.scanPage': 'Leyendo… {d} de {n} páginas listas, {m} compases por ahora', 'mix.noChords': 'Esta partitura aún no tiene cifrado. Usa primero Herramientas → Acordes automáticos.',
    'sec.jump': 'Pulsa {n} para saltar aquí',
  });


  /* ---------- 4차 추가: 보기(피아노·TAB), 빈 악보, 내 연주 따라가기, 말로 가사 ---------- */
  Object.assign(en, {
    'view.label': 'View', 'view.lead': 'Lead sheet', 'view.piano': '+ Piano', 'view.tab': '+ Guitar TAB',
    'err.needChords': 'A piano part needs chord symbols. Use Tools → Auto chords first.',
    'tool.listen': 'Practice check…', 'li.title': 'Practice check: play or sing, and see which notes were right',
    'li.hint': 'For practising on your own. Press Start, then play or sing the melody from the highlighted note. The app listens and moves to the next note only when it hears the right one, and colours each note: green = right, yellow = a little out of tune, red = a different note came first. At the end you get a score. (This does not change the music; to change notes, use Sing on the bottom bar or Edit.)',
    'li.start': 'Start listening', 'li.stop': 'Stop', 'li.listening': 'Listening. Start from the highlighted note.',
    'li.done': '{ok} in tune, {off} a little off, {miss} wrong first, out of {n} notes.',
    'li.noMicPreview': "Listening needs a microphone, which this preview page can't use. It works once the app is hosted at its own address.",
    'ed.addbar': '+ Bar', 'ly.dictate': 'Speak the lyrics', 'ly.dictateStop': 'Stop listening',
    'ly.dictateDenied': 'Dictation is turned off for this page. Allow it in the page permissions.', 'ly.dictateFail': "Dictation didn't start. Try again.",
    'cr.newTitle': 'Write from scratch', 'cr.newHint': 'Opens empty bars in edit mode. Turn a rest into a note, split it for shorter notes, and move it with ↑ ↓ or by dragging.',
    'cr.bars': 'Bars', 'cr.newCreate': 'Create blank score',
  });
  Object.assign(ko, {
    'view.label': '보기', 'view.lead': '리드시트', 'view.piano': '+ 피아노', 'view.tab': '+ 기타 TAB',
    'err.needChords': '피아노 악보를 만들려면 코드 기호가 필요합니다. 먼저 도구 → 자동 코드를 쓰세요.',
    'tool.listen': '연습 채점…', 'li.title': '연습 채점: 내가 연주·노래하면 맞았는지 표시',
    'li.hint': '혼자 연습할 때 쓰는 기능이에요. 시작을 누르고, 표시된 음표부터 멜로디를 악기로 연주하거나 노래하세요. 앱이 듣고 맞는 음이 나오면 다음 음표로 넘어가며 음표마다 색을 칠해요: 초록 = 맞음, 노랑 = 음정이 조금 벗어남, 빨강 = 다른 음을 먼저 냄. 끝나면 몇 개 맞았는지 알려 줘요. (악보는 바뀌지 않아요. 음을 바꾸려면 아래 🎤 불러서 고치기나 수정을 쓰세요.)',
    'li.start': '듣기 시작', 'li.stop': '멈추기', 'li.listening': '듣고 있습니다. 표시된 음표부터 시작하세요.',
    'li.done': '음표 {n}개 중 정확 {ok}개, 조금 벗어남 {off}개, 틀린 음 먼저 {miss}개.',
    'li.noMicPreview': '듣기에는 마이크가 필요한데 이 미리보기 페이지에서는 쓸 수 없습니다. 앱을 정식 주소에 올리면 됩니다.',
    'ed.addbar': '+ 마디', 'ly.dictate': '말로 가사 넣기', 'ly.dictateStop': '듣기 멈추기',
    'ly.dictateDenied': '이 페이지에서 받아쓰기가 꺼져 있습니다. 페이지 권한에서 허용해 주세요.', 'ly.dictateFail': '받아쓰기를 시작하지 못했습니다. 다시 눌러 주세요.',
    'cr.newTitle': '빈 악보에 직접 쓰기', 'cr.newHint': '빈 마디를 수정 모드로 엽니다. 쉼표를 음표로 바꾸고, 반으로 나눠 짧은 음을 만들고, ↑ ↓ 키나 끌기로 음높이를 정하세요.',
    'cr.bars': '마디 수', 'cr.newCreate': '빈 악보 만들기',
  });
  Object.assign(zh, {
    'view.label': '视图', 'view.lead': '主旋律谱', 'view.piano': '+ 钢琴', 'view.tab': '+ 吉他 TAB',
    'err.needChords': '生成钢琴谱需要和弦标记。请先用 工具 → 自动和弦。',
    'tool.listen': '练习评分…', 'li.title': '练习评分：演奏或演唱，看看哪些音对了',
    'li.hint': '用于自己练习。点开始，从高亮的音符开始演奏或演唱旋律。应用会听，只有听到正确的音才前进，并给每个音符上色：绿 = 正确，黄 = 音准稍偏，红 = 先发出了别的音。结束时显示得分。（不会修改乐谱；要改音请用底部的🎤或编辑。）',
    'li.start': '开始聆听', 'li.stop': '停止', 'li.listening': '正在聆听。请从高亮的音符开始。',
    'li.done': '共 {n} 个音符：准确 {ok} 个，稍有偏差 {off} 个，先出错 {miss} 个。',
    'li.noMicPreview': '聆听需要麦克风，但此预览页面无法使用。应用部署到正式网址后即可使用。',
    'ed.addbar': '+ 小节', 'ly.dictate': '口述歌词', 'ly.dictateStop': '停止聆听',
    'ly.dictateDenied': '此页面的听写已关闭。请在页面权限中允许。', 'ly.dictateFail': '听写未能开始，请再试一次。',
    'cr.newTitle': '从空白开始写', 'cr.newHint': '以编辑模式打开空白小节。把休止符改成音符，对半拆分得到更短的音，用 ↑ ↓ 或拖动调整音高。',
    'cr.bars': '小节数', 'cr.newCreate': '创建空白乐谱',
  });
  Object.assign(ja, {
    'view.label': '表示', 'view.lead': 'リードシート', 'view.piano': '+ ピアノ', 'view.tab': '+ ギター TAB',
    'err.needChords': 'ピアノ譜を作るにはコード記号が必要です。先に ツール → 自動コード を使ってください。',
    'tool.listen': '練習チェック…', 'li.title': '練習チェック：演奏・歌って、合っていたか表示',
    'li.hint': '一人で練習するときの機能です。開始を押し、ハイライトされた音符からメロディを演奏するか歌ってください。正しい音が聞こえたときだけ次へ進み、音符に色を付けます：緑 = 正しい、黄 = 少し音程がずれた、赤 = 別の音が先に出た。最後に結果を表示します。（楽譜は変わりません。音を変えるには下の🎤か編集を使ってください。）',
    'li.start': '聞き取り開始', 'li.stop': '停止', 'li.listening': '聞いています。ハイライトされた音符から始めてください。',
    'li.done': '音符 {n} 個中、正確 {ok} 個、少しずれ {off} 個、先に違う音 {miss} 個。',
    'li.noMicPreview': '聞き取りにはマイクが必要ですが、このプレビューページでは使えません。アプリを正式なアドレスで公開すると使えます。',
    'ed.addbar': '+ 小節', 'ly.dictate': '声で歌詞を入力', 'ly.dictateStop': '聞き取りを止める',
    'ly.dictateDenied': 'このページでは音声入力がオフになっています。ページの権限で許可してください。', 'ly.dictateFail': '音声入力を開始できませんでした。もう一度お試しください。',
    'cr.newTitle': '白紙から書く', 'cr.newHint': '空の小節を編集モードで開きます。休符を音符に変え、半分に分割して短い音を作り、↑ ↓ キーやドラッグで音の高さを決めます。',
    'cr.bars': '小節数', 'cr.newCreate': '白紙の楽譜を作成',
  });
  Object.assign(es, {
    'view.label': 'Vista', 'view.lead': 'Partitura guía', 'view.piano': '+ Piano', 'view.tab': '+ TAB de guitarra',
    'err.needChords': 'La parte de piano necesita cifrado. Usa primero Herramientas → Acordes automáticos.',
    'tool.listen': 'Revisión de práctica…', 'li.title': 'Revisión de práctica: toca o canta y mira qué notas acertaste',
    'li.hint': 'Para practicar por tu cuenta. Pulsa Empezar y toca o canta la melodía desde la nota resaltada. La app escucha y solo avanza cuando oye la nota correcta, y colorea cada nota: verde = correcta, amarillo = algo desafinada, rojo = sonó otra nota antes. Al final verás el resultado. (No cambia la partitura; para cambiar notas usa 🎤 abajo o Editar.)',
    'li.start': 'Empezar a escuchar', 'li.stop': 'Parar', 'li.listening': 'Escuchando. Empieza por la nota resaltada.',
    'li.done': 'De {n} notas: {ok} afinadas, {off} algo desviadas, {miss} con otra nota antes.',
    'li.noMicPreview': 'Para escuchar hace falta un micrófono, que esta página de vista previa no puede usar. Funcionará cuando la app esté alojada en su propia dirección.',
    'ed.addbar': '+ Compás', 'ly.dictate': 'Dictar la letra', 'ly.dictateStop': 'Dejar de escuchar',
    'ly.dictateDenied': 'El dictado está desactivado en esta página. Permítelo en los permisos de la página.', 'ly.dictateFail': 'El dictado no se inició. Inténtalo de nuevo.',
    'cr.newTitle': 'Escribir desde cero', 'cr.newHint': 'Abre compases vacíos en modo edición. Convierte un silencio en nota, divídela para notas más cortas y muévela con ↑ ↓ o arrastrando.',
    'cr.bars': 'Compases', 'cr.newCreate': 'Crear partitura en blanco',
  });


  /* ---------- 5차 추가: 오디오 → 악보 (피아노, 노래, 밴드 곡) ---------- */
  Object.assign(en, {
    'hr.title': 'Audio to score', 'hr.hint': 'Open a recording of piano, singing or a whole song. An AI model listens inside your browser and writes a piano score (both hands with chords) or a lead sheet (melody with chords). Clear solo recordings work best; full band mixes give a rough draft to fix with Edit.',
    'hr.result': 'Result', 'hr.auto': 'Auto', 'hr.lead': 'Melody + chords', 'hr.piano': 'Piano score (both hands + chords)', 'hr.melody': 'Melody only', 'hr.bpm': 'Tempo (leave empty to detect)',
    'hr.redo': "Write again", 'hr.redoHint': "Settings changed — tap “Write again” to redo the same file with them.", 'hr.pick': 'Choose audio file', 'hr.loading': 'Loading the listening model (first time only)…', 'hr.listening': 'Listening… {p}%', 'hr.writing': 'Writing the score…',
    'hr.done': 'Written as {what}: {n} notes heard at ♩ = {bpm}. Check it and fix with Edit.', 'hr.clipped': 'Only the first 6 minutes were used.',
    'hr.fail': "The audio couldn't be turned into a score. Try a clearer recording.", 'err.modelLoad': "The listening model couldn't load. Check the connection and try again.",
    'err.noNotesHeard': 'No notes were heard in this audio.',
  });
  Object.assign(ko, {
    'hr.title': '오디오를 악보로', 'hr.hint': '피아노 연주, 노래, 곡 전체 녹음을 여세요. 브라우저 안에서 AI 모델이 듣고 피아노 악보(양손 + 코드)나 리드시트(멜로디 + 코드)로 씁니다. 악기 하나만 또렷하게 녹음된 것이 가장 정확하고, 여러 악기가 섞인 곡은 초안이니 수정으로 다듬어 주세요.',
    'hr.result': '결과', 'hr.auto': '자동', 'hr.lead': '멜로디 + 코드', 'hr.piano': '피아노 악보 (양손 + 코드)', 'hr.melody': '멜로디만', 'hr.bpm': '템포 (비우면 자동으로 찾음)',
    'hr.redo': "다시 쓰기", 'hr.redoHint': "설정을 바꿨어요 — ‘다시 쓰기’를 누르면 같은 파일을 바뀐 설정으로 다시 써요.", 'hr.pick': '오디오 파일 고르기', 'hr.loading': '듣기 모델을 불러오는 중… (처음 한 번만)', 'hr.listening': '듣는 중… {p}%', 'hr.writing': '악보를 쓰는 중…',
    'hr.done': '{what}(으)로 썼습니다: 음 {n}개, ♩ = {bpm}. 확인한 뒤 수정으로 다듬어 주세요.', 'hr.clipped': '앞의 6분만 사용했습니다.',
    'hr.fail': '이 오디오를 악보로 바꾸지 못했습니다. 더 또렷한 녹음으로 해 보세요.', 'err.modelLoad': '듣기 모델을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요.',
    'err.noNotesHeard': '이 오디오에서 음을 듣지 못했습니다.',
  });
  Object.assign(zh, {
    'hr.title': '音频转乐谱', 'hr.hint': '打开钢琴演奏、歌声或整首歌曲的录音。AI 模型会在浏览器中聆听，写成钢琴谱（双手 + 和弦）或主旋律谱（旋律 + 和弦）。单一乐器的清晰录音最准确；多乐器混音只是草稿，请用编辑修正。',
    'hr.result': '结果', 'hr.auto': '自动', 'hr.lead': '旋律 + 和弦', 'hr.piano': '钢琴谱（双手 + 和弦）', 'hr.melody': '仅旋律', 'hr.bpm': '速度（留空则自动检测）',
    'hr.redo': "重新生成", 'hr.redoHint': "设置已更改——点“重新生成”，用新设置重写同一个文件。", 'hr.pick': '选择音频文件', 'hr.loading': '正在加载聆听模型…（仅首次）', 'hr.listening': '聆听中… {p}%', 'hr.writing': '正在写谱…',
    'hr.done': '已写成{what}：听到 {n} 个音，♩ = {bpm}。请检查并用编辑修正。', 'hr.clipped': '只使用了前 6 分钟。',
    'hr.fail': '无法把这段音频转成乐谱。请换一段更清晰的录音。', 'err.modelLoad': '无法加载聆听模型。请检查网络后重试。',
    'err.noNotesHeard': '在这段音频中没有听到音符。',
  });
  Object.assign(ja, {
    'hr.title': '音声を楽譜に', 'hr.hint': 'ピアノ演奏、歌、曲全体の録音を開いてください。ブラウザの中で AI モデルが聞き取り、ピアノ譜（両手 + コード）かリードシート（メロディ + コード）に書きます。楽器1つのはっきりした録音が最も正確です。複数の楽器が混ざった曲は下書きなので、編集で整えてください。',
    'hr.result': '結果', 'hr.auto': '自動', 'hr.lead': 'メロディ + コード', 'hr.piano': 'ピアノ譜（両手 + コード）', 'hr.melody': 'メロディのみ', 'hr.bpm': 'テンポ（空欄なら自動検出）',
    'hr.redo': "書き直す", 'hr.redoHint': "設定を変えました —「書き直す」で同じファイルを新しい設定で書き直します。", 'hr.pick': '音声ファイルを選ぶ', 'hr.loading': '聞き取りモデルを読み込んでいます…（初回のみ）', 'hr.listening': '聞き取り中… {p}%', 'hr.writing': '楽譜を書いています…',
    'hr.done': '{what}として書きました：音 {n} 個、♩ = {bpm}。確認して編集で整えてください。', 'hr.clipped': '最初の6分だけを使いました。',
    'hr.fail': 'この音声を楽譜にできませんでした。もっとはっきりした録音でお試しください。', 'err.modelLoad': '聞き取りモデルを読み込めませんでした。接続を確認してもう一度お試しください。',
    'err.noNotesHeard': 'この音声から音が聞き取れませんでした。',
  });
  Object.assign(es, {
    'hr.title': 'Audio a partitura', 'hr.hint': 'Abre una grabación de piano, de canto o de una canción completa. Un modelo de IA la escucha dentro del navegador y escribe una partitura de piano (dos manos con acordes) o una partitura guía (melodía con acordes). Las grabaciones claras de un solo instrumento dan el mejor resultado; las mezclas de banda son un borrador que puedes corregir con Editar.',
    'hr.result': 'Resultado', 'hr.auto': 'Automático', 'hr.lead': 'Melodía + acordes', 'hr.piano': 'Partitura de piano (dos manos + acordes)', 'hr.melody': 'Solo melodía', 'hr.bpm': 'Tempo (vacío para detectarlo)',
    'hr.redo': "Volver a escribir", 'hr.redoHint': "Cambiaste los ajustes: toca “Volver a escribir” para rehacer el mismo archivo.", 'hr.pick': 'Elegir archivo de audio', 'hr.loading': 'Cargando el modelo de escucha (solo la primera vez)…', 'hr.listening': 'Escuchando… {p}%', 'hr.writing': 'Escribiendo la partitura…',
    'hr.done': 'Escrita como {what}: {n} notas a ♩ = {bpm}. Revísala y corrígela con Editar.', 'hr.clipped': 'Solo se usaron los primeros 6 minutos.',
    'hr.fail': 'No se pudo convertir este audio en partitura. Prueba con una grabación más clara.', 'err.modelLoad': 'No se pudo cargar el modelo de escucha. Revisa la conexión e inténtalo de nuevo.',
    'err.noNotesHeard': 'No se oyeron notas en este audio.',
  });


  /* ---------- 6차 추가 ---------- */
  Object.assign(en, { 'mix.sound': 'Click sound', 'snd.click': 'Click', 'snd.wood': 'Wood block', 'snd.beep': 'Soft beep', 'snd.cowbell': 'Cowbell', 'snd.stick': 'Stick',
    'ed.baked': 'The piano part is now part of the score, so you can edit it on its own. Its notes also play back.', 'sec.jump': 'Press {n} to jump here' });
  Object.assign(ko, { 'mix.sound': '메트로놈 소리', 'snd.click': '클릭', 'snd.wood': '우드블록', 'snd.beep': '부드러운 삐', 'snd.cowbell': '카우벨', 'snd.stick': '스틱',
    'ed.baked': '피아노 줄을 악보에 넣었습니다. 이제 멜로디와 따로 고칠 수 있고, 재생할 때 피아노 소리도 납니다.', 'sec.jump': '{n} 키를 누르면 여기로 갑니다' });
  Object.assign(zh, { 'mix.sound': '节拍器音色', 'snd.click': '咔嗒', 'snd.wood': '木鱼', 'snd.beep': '柔和蜂鸣', 'snd.cowbell': '牛铃', 'snd.stick': '鼓棒',
    'ed.baked': '钢琴声部已加入乐谱，现在可以单独编辑，播放时也会发声。', 'sec.jump': '按 {n} 跳到这里' });
  Object.assign(ja, { 'mix.sound': 'メトロノームの音', 'snd.click': 'クリック', 'snd.wood': 'ウッドブロック', 'snd.beep': 'やわらかいビープ', 'snd.cowbell': 'カウベル', 'snd.stick': 'スティック',
    'ed.baked': 'ピアノのパートを楽譜に加えました。メロディとは別に編集でき、再生でもピアノが鳴ります。', 'sec.jump': '{n} キーでここへ移動' });
  Object.assign(es, { 'mix.sound': 'Sonido del clic', 'snd.click': 'Clic', 'snd.wood': 'Caja china', 'snd.beep': 'Pitido suave', 'snd.cowbell': 'Cencerro', 'snd.stick': 'Baqueta',
    'ed.baked': 'La parte de piano ya forma parte de la partitura: puedes editarla por separado y también suena al reproducir.', 'sec.jump': 'Pulsa {n} para saltar aquí' });


  Object.assign(en, { 'lic.title': 'Open-source licenses', 'lic.intro': 'Musicmory uses the following open-source software.' });
  Object.assign(ko, { 'lic.title': '오픈소스 라이선스', 'lic.intro': 'Musicmory는 다음 오픈소스 소프트웨어를 사용합니다.' });
  Object.assign(zh, { 'lic.title': '开源许可', 'lic.intro': 'Musicmory 使用了以下开源软件。' });
  Object.assign(ja, { 'lic.title': 'オープンソースライセンス', 'lic.intro': 'Musicmory は次のオープンソースソフトウェアを使用しています。' });
  Object.assign(es, { 'lic.title': 'Licencias de código abierto', 'lic.intro': 'Musicmory usa el siguiente software de código abierto.' });

  /* ---------- 안경으로 보내기 ---------- */
  Object.assign(en, { 'poly.notes': '{n} notes', 'poly.loading': 'Getting ready to listen…', 'poly.slow': 'This device is slow: live view skips some parts. The finished score uses everything.', 'gl.short': '👓 Glasses', 'tool.glasses': 'Send to glasses…', 'gl.title': 'Send to glasses',
    'gl.hint': 'Opens this score on Meta Ray-Ban Display. The glasses keep every song you send, so you only do this once per song.',
    'gl.step1': 'Copy the link below.', 'gl.step2': 'In the Meta AI app: Web Apps → Add (or edit Musicmory) → paste the link → Save.', 'gl.step3': 'Open Musicmory on the glasses. Swipe ◀ ▶ for sections, pinch to play, swipe ▲ for the menu.',
    'gl.copy': 'Copy link', 'gl.preview': 'Preview', 'gl.copied': 'Link copied. Paste it in the Meta AI app.', 'gl.size': 'Link size: {n} KB', 'gl.noZip': 'This browser cannot make the link. Try Chrome.' });
  Object.assign(ko, { 'poly.notes': '음표 {n}개', 'poly.loading': '들을 준비 중…', 'poly.slow': '이 기기가 느려 실시간 화면은 일부를 건너뛰어요. 완성 악보는 전부 듣고 만듭니다.', 'gl.short': '👓 안경', 'tool.glasses': '안경으로 보내기…', 'gl.title': '안경으로 보내기',
    'gl.hint': '이 악보를 Meta Ray-Ban Display에서 엽니다. 안경은 보낸 곡을 모두 기억하니, 곡마다 한 번만 하면 됩니다.',
    'gl.step1': '아래 링크를 복사하세요.', 'gl.step2': 'Meta AI 앱: Web Apps → 추가(또는 Musicmory 수정) → 링크 붙여넣기 → Save.', 'gl.step3': '안경에서 Musicmory를 여세요. ◀ ▶ 스와이프는 구간 이동, 집기는 재생, ▲ 스와이프는 메뉴입니다.',
    'gl.copy': '링크 복사', 'gl.preview': '미리 보기', 'gl.copied': '링크를 복사했어요. Meta AI 앱에 붙여 넣으세요.', 'gl.size': '링크 크기: {n} KB', 'gl.noZip': '이 브라우저에서는 링크를 만들 수 없어요. Chrome으로 해 보세요.' });
  Object.assign(zh, { 'poly.notes': '{n} 个音符', 'poly.loading': '准备中…', 'poly.slow': '设备较慢，实时画面会跳过部分内容。完成的乐谱会使用全部录音。', 'gl.short': '👓 眼镜', 'tool.glasses': '发送到眼镜…', 'gl.title': '发送到眼镜',
    'gl.hint': '在 Meta Ray-Ban Display 上打开这份乐谱。眼镜会记住你发送的每首歌，每首只需发送一次。',
    'gl.step1': '复制下面的链接。', 'gl.step2': '在 Meta AI 应用中：Web Apps → 添加（或编辑 Musicmory）→ 粘贴链接 → Save。', 'gl.step3': '在眼镜上打开 Musicmory。左右滑动切换段落，捏合播放，上滑打开菜单。',
    'gl.copy': '复制链接', 'gl.preview': '预览', 'gl.copied': '链接已复制。请粘贴到 Meta AI 应用中。', 'gl.size': '链接大小：{n} KB', 'gl.noZip': '此浏览器无法生成链接。请使用 Chrome。' });
  Object.assign(ja, { 'poly.notes': '{n} 音', 'poly.loading': '準備中…', 'poly.slow': 'この端末は遅いため、リアルタイム表示は一部を飛ばします。完成した楽譜はすべてを使います。', 'gl.short': '👓 グラス', 'tool.glasses': 'グラスに送る…', 'gl.title': 'グラスに送る',
    'gl.hint': 'この楽譜を Meta Ray-Ban Display で開きます。送った曲はグラスに保存されるので、1曲につき1回で済みます。',
    'gl.step1': '下のリンクをコピーします。', 'gl.step2': 'Meta AI アプリで：Web Apps → 追加（または Musicmory を編集）→ リンクを貼り付け → Save。', 'gl.step3': 'グラスで Musicmory を開きます。左右スワイプでセクション移動、つまんで再生、上スワイプでメニュー。',
    'gl.copy': 'リンクをコピー', 'gl.preview': 'プレビュー', 'gl.copied': 'リンクをコピーしました。Meta AI アプリに貼り付けてください。', 'gl.size': 'リンクのサイズ：{n} KB', 'gl.noZip': 'このブラウザではリンクを作れません。Chrome をお試しください。' });
  Object.assign(es, { 'poly.notes': '{n} notas', 'poly.loading': 'Preparando…', 'poly.slow': 'Este dispositivo es lento: la vista en vivo omite partes. La partitura final usa todo.', 'gl.short': '👓 Gafas', 'tool.glasses': 'Enviar a las gafas…', 'gl.title': 'Enviar a las gafas',
    'gl.hint': 'Abre esta partitura en las Meta Ray-Ban Display. Las gafas guardan cada canción que envías, así que basta con hacerlo una vez por canción.',
    'gl.step1': 'Copia el enlace de abajo.', 'gl.step2': 'En la app Meta AI: Web Apps → Añadir (o editar Musicmory) → pega el enlace → Save.', 'gl.step3': 'Abre Musicmory en las gafas. Desliza ◀ ▶ para cambiar de sección, pellizca para reproducir y desliza ▲ para el menú.',
    'gl.copy': 'Copiar enlace', 'gl.preview': 'Vista previa', 'gl.copied': 'Enlace copiado. Pégalo en la app Meta AI.', 'gl.size': 'Tamaño del enlace: {n} KB', 'gl.noZip': 'Este navegador no puede crear el enlace. Prueba con Chrome.' });

  /* ---------- 제목 바꾸기 · 피아노 편곡 · 실시간 악보 · 노래 목소리 ---------- */
  Object.assign(en, { 'title.rename': 'Rename', 'pn.style': 'Piano style', 'pn.auto': 'Auto arrangement', 'pn.ballad': 'Ballad (flowing)', 'pn.pop': 'Pop (rhythmic)', 'pn.waltz': 'Waltz (3/4)', 'pn.block': 'Simple chords',
    'cr.grid': 'Rhythm', 'cr.grid8': '♪ Eighth notes', 'cr.grid16': '♬ Sixteenth notes', 'cr.grid4': '♩ Quarter notes', 'live.bar': 'Bar {n}',
    'mix.sing': 'Sing lyrics', 'mix.singHint': 'A synthesized voice sings the melody on its lyrics.', 'mix.noLyrics': 'This score has no lyrics yet, so the voice sings "ah". Add lyrics in Tools → Lyrics.',
    'ly.hint': 'Paste the lyrics. Each line starts on a new musical phrase, and English words are split into syllables automatically (or use hyphens: Twin-kle). Korean, Chinese and Japanese go one character per note. Type _ to skip a note.' });
  Object.assign(ko, { 'title.rename': '제목 바꾸기', 'pn.style': '피아노 스타일', 'pn.auto': '자동 편곡', 'pn.ballad': '발라드 (펼침화음)', 'pn.pop': '팝 (리듬)', 'pn.waltz': '왈츠 (3/4)', 'pn.block': '간단한 화음',
    'cr.grid': '박자 맞춤', 'cr.grid8': '♪ 8분음표', 'cr.grid16': '♬ 16분음표', 'cr.grid4': '♩ 4분음표', 'live.bar': '{n}마디',
    'mix.sing': '가사로 노래', 'mix.singHint': '합성 목소리가 가사를 붙여 멜로디를 불러 줍니다.', 'mix.noLyrics': '아직 가사가 없어서 "아~"로 부릅니다. 도구 → 가사에서 가사를 넣어 보세요.',
    'ly.hint': '가사를 붙여 넣으세요. 줄마다 새 소절(프레이즈)의 첫 음부터 들어가고, 영어 낱말은 음절로 자동으로 나눕니다(직접 나누려면 Twin-kle처럼 하이픈). 한글·한자·가나는 한 글자가 한 음에 들어갑니다. 음을 건너뛰려면 _ 를 넣으세요.' });
  Object.assign(zh, { 'title.rename': '重命名', 'pn.style': '钢琴风格', 'pn.auto': '自动编配', 'pn.ballad': '抒情（分解和弦）', 'pn.pop': '流行（节奏）', 'pn.waltz': '华尔兹（3/4）', 'pn.block': '简单和弦',
    'cr.grid': '节奏对齐', 'cr.grid8': '♪ 八分音符', 'cr.grid16': '♬ 十六分音符', 'cr.grid4': '♩ 四分音符', 'live.bar': '第 {n} 小节',
    'mix.sing': '唱出歌词', 'mix.singHint': '合成人声按歌词演唱旋律。', 'mix.noLyrics': '这份乐谱还没有歌词，人声会唱"啊"。请在 工具 → 歌词 中添加。',
    'ly.hint': '粘贴歌词。每一行从新的乐句开始，英文单词会自动分成音节（也可用连字符：Twin-kle）。中文、韩文和日文每个字对应一个音。输入 _ 可跳过一个音。' });
  Object.assign(ja, { 'title.rename': 'タイトルを変更', 'pn.style': 'ピアノのスタイル', 'pn.auto': '自動アレンジ', 'pn.ballad': 'バラード（分散和音）', 'pn.pop': 'ポップ（リズム）', 'pn.waltz': 'ワルツ（3/4）', 'pn.block': 'シンプルな和音',
    'cr.grid': 'リズム補正', 'cr.grid8': '♪ 8分音符', 'cr.grid16': '♬ 16分音符', 'cr.grid4': '♩ 4分音符', 'live.bar': '{n}小節',
    'mix.sing': '歌詞で歌う', 'mix.singHint': '合成音声が歌詞でメロディーを歌います。', 'mix.noLyrics': 'まだ歌詞がないので「あー」で歌います。ツール → 歌詞 で入れてください。',
    'ly.hint': '歌詞を貼り付けます。行ごとに新しいフレーズの最初の音から入り、英単語は自動で音節に分けます（ハイフンでも可：Twin-kle）。日本語・韓国語・中国語は1文字が1音に入ります。音符を飛ばすには _ を入力します。' });
  Object.assign(es, { 'title.rename': 'Cambiar nombre', 'pn.style': 'Estilo de piano', 'pn.auto': 'Arreglo automático', 'pn.ballad': 'Balada (arpegios)', 'pn.pop': 'Pop (rítmico)', 'pn.waltz': 'Vals (3/4)', 'pn.block': 'Acordes simples',
    'cr.grid': 'Ritmo', 'cr.grid8': '♪ Corcheas', 'cr.grid16': '♬ Semicorcheas', 'cr.grid4': '♩ Negras', 'live.bar': 'Compás {n}',
    'mix.sing': 'Cantar la letra', 'mix.singHint': 'Una voz sintetizada canta la melodía con su letra.', 'mix.noLyrics': 'Esta partitura aún no tiene letra, así que la voz canta "ah". Añádela en Herramientas → Letra.',
    'ly.hint': 'Pega la letra. Cada línea empieza en una nueva frase musical y las palabras en inglés se dividen en sílabas automáticamente (o usa guiones: Twin-kle). El coreano, el chino y el japonés van a un carácter por nota. Escribe _ para saltar una nota.' });

  Object.assign(en, { 'diag.title': 'Sound & mic check', 'diag.hint': 'If you hear nothing or the tuner does not move, run this and send a screenshot of the result.', 'diag.run': 'Run check', 'diag.beep': 'A short beep just played. Did you hear it?', 'diag.sing': 'Now sing or hum for 2 seconds…', 'diag.silent': 'no sound is coming in from the mic' });
  Object.assign(ko, { 'diag.title': '소리·마이크 점검', 'diag.hint': '소리가 안 나거나 튜너가 안 움직이면 눌러 보고, 결과 화면을 캡처해서 보내 주세요.', 'diag.run': '점검하기', 'diag.beep': '방금 "삐" 소리를 냈어요. 들렸나요?', 'diag.sing': '이제 2초 동안 노래하거나 흥얼거려 보세요…', 'diag.silent': '마이크로 소리가 들어오지 않아요' });
  Object.assign(zh, { 'diag.title': '声音与麦克风检查', 'diag.hint': '如果没有声音或调音器不动，请运行检查并发送结果截图。', 'diag.run': '开始检查', 'diag.beep': '刚刚播放了一声"哔"。听到了吗？', 'diag.sing': '现在请唱或哼 2 秒…', 'diag.silent': '麦克风没有收到声音' });
  Object.assign(ja, { 'diag.title': '音とマイクのチェック', 'diag.hint': '音が出ない・チューナーが動かないときは実行して、結果のスクリーンショットを送ってください。', 'diag.run': 'チェックする', 'diag.beep': '短い「ピッ」を鳴らしました。聞こえましたか？', 'diag.sing': '2秒間、歌うかハミングしてください…', 'diag.silent': 'マイクから音が入っていません' });
  Object.assign(es, { 'diag.title': 'Prueba de sonido y micrófono', 'diag.hint': 'Si no oyes nada o el afinador no se mueve, ejecuta la prueba y envía una captura del resultado.', 'diag.run': 'Probar', 'diag.beep': 'Acaba de sonar un pitido corto. ¿Lo oíste?', 'diag.sing': 'Ahora canta o tararea durante 2 segundos…', 'diag.silent': 'no entra sonido por el micrófono' });

  /* ---------- 녹음 개편: 주변 음악, 이어 녹음·다시 녹음, 내 녹음 ---------- */
  Object.assign(en, {
    'cr.kind': 'Listen to', 'cr.kindVoice': 'My voice / instrument', 'cr.kindMusic': 'Music playing nearby',
    'cr.target': 'Put it in', 'cr.tNew': 'A new score', 'cr.tAppend': 'The end of the open score', 'cr.tReplace': 'The open score, from bar…', 'cr.fromBar': 'Bar',
    'cr.noOpen': 'Open a score first (Library), then come back here.',
    'cr.appendNote': 'Adds to the end of "{title}" at ♩ = {bpm} in {time}.', 'cr.replaceNote': 'Re-records "{title}" from bar {bar} at ♩ = {bpm} in {time}. Only the bars you sing are replaced.',
    'cr.appended': 'Added {n} bars from bar {bar}. Undo puts it back.', 'cr.replaced': 'Replaced {n} bars from bar {bar}. Undo puts it back.',
    'cr.listeningMusic': 'Listening to the music… Tap Stop when the part you want has played. Tempo and time signature are found from the music.',
    'hr.done': 'Written as {what}: {n} notes at ♩ = {bpm}, {time}. Check it and fix with Edit.',
    'rc.title': 'My recordings', 'rc.hint': 'Every recording is kept on this device. Play it, turn it into a score again (into a new score or the open one), or save it to Files.',
    'rc.empty': 'No recordings yet.', 'rc.play': '▶ Play', 'rc.score': 'Score', 'rc.save': 'Save', 'rc.delete': 'Delete', 'rc.confirmDelete': 'Delete "{name}"?',
    'rc.nameVoice': 'Singing', 'rc.nameMusic': 'Music',
  });
  Object.assign(ko, {
    'cr.kind': '들을 소리', 'cr.kindVoice': '내 노래·악기', 'cr.kindMusic': '주변에서 트는 음악',
    'cr.target': '넣을 곳', 'cr.tNew': '새 악보', 'cr.tAppend': '열린 악보 끝에 이어서', 'cr.tReplace': '열린 악보의 몇째 마디부터 다시', 'cr.fromBar': '마디',
    'cr.noOpen': '먼저 보관함에서 악보를 연 뒤 여기로 돌아오세요.',
    'cr.appendNote': '"{title}" 끝에 이어 붙입니다 (♩ = {bpm}, {time}).', 'cr.replaceNote': '"{title}"의 {bar}마디부터 다시 녹음합니다 (♩ = {bpm}, {time}). 부른 마디만 바뀝니다.',
    'cr.appended': '{bar}마디부터 {n}마디를 이어 붙였어요. 되돌리기로 취소할 수 있어요.', 'cr.replaced': '{bar}마디부터 {n}마디를 바꿨어요. 되돌리기로 취소할 수 있어요.',
    'cr.listeningMusic': '음악을 듣는 중… 원하는 부분이 끝나면 멈춤을 누르세요. 빠르기와 박자는 음악에서 찾아 맞춥니다.',
    'hr.done': '{what}(으)로 썼습니다: 음 {n}개, ♩ = {bpm}, {time}박자. 확인한 뒤 수정으로 다듬어 주세요.',
    'rc.title': '내 녹음', 'rc.hint': '녹음은 모두 이 기기에 보관됩니다. 다시 듣거나, 다시 악보로 만들거나(새 악보 또는 열린 악보에), 파일 앱에 저장할 수 있어요.',
    'rc.empty': '아직 녹음이 없어요.', 'rc.play': '▶ 듣기', 'rc.score': '악보로', 'rc.save': '저장', 'rc.delete': '지우기', 'rc.confirmDelete': '"{name}"을(를) 지울까요?',
    'rc.nameVoice': '노래', 'rc.nameMusic': '음악',
  });
  Object.assign(zh, {
    'cr.kind': '听取', 'cr.kindVoice': '我的歌声 / 乐器', 'cr.kindMusic': '周围播放的音乐',
    'cr.target': '放到', 'cr.tNew': '新乐谱', 'cr.tAppend': '已打开乐谱的末尾', 'cr.tReplace': '已打开乐谱，从第几小节起', 'cr.fromBar': '小节',
    'cr.noOpen': '请先在乐谱库中打开一个乐谱，再回到这里。',
    'cr.appendNote': '接在"{title}"末尾（♩ = {bpm}，{time}）。', 'cr.replaceNote': '从"{title}"第 {bar} 小节起重录（♩ = {bpm}，{time}）。只替换你唱的小节。',
    'cr.appended': '已从第 {bar} 小节起添加 {n} 小节。可撤销。', 'cr.replaced': '已从第 {bar} 小节起替换 {n} 小节。可撤销。',
    'cr.listeningMusic': '正在听音乐… 想要的部分放完后点停止。速度和拍号会从音乐中找出。',
    'hr.done': '已写成{what}：{n} 个音，♩ = {bpm}，{time}。请检查并用编辑修正。',
    'rc.title': '我的录音', 'rc.hint': '所有录音都保存在本设备上。可以播放、重新转成乐谱（新乐谱或已打开的乐谱），或保存到文件。',
    'rc.empty': '还没有录音。', 'rc.play': '▶ 播放', 'rc.score': '转乐谱', 'rc.save': '保存', 'rc.delete': '删除', 'rc.confirmDelete': '删除"{name}"？',
    'rc.nameVoice': '歌声', 'rc.nameMusic': '音乐',
  });
  Object.assign(ja, {
    'cr.kind': '聞く音', 'cr.kindVoice': '自分の歌・楽器', 'cr.kindMusic': '近くで流れている音楽',
    'cr.target': '入れる先', 'cr.tNew': '新しい楽譜', 'cr.tAppend': '開いている楽譜の最後に続けて', 'cr.tReplace': '開いている楽譜の○小節目から録り直し', 'cr.fromBar': '小節',
    'cr.noOpen': '先にライブラリで楽譜を開いてから、ここに戻ってください。',
    'cr.appendNote': '「{title}」の最後に続けます（♩ = {bpm}、{time}）。', 'cr.replaceNote': '「{title}」の{bar}小節目から録り直します（♩ = {bpm}、{time}）。歌った小節だけが変わります。',
    'cr.appended': '{bar}小節目から{n}小節を追加しました。元に戻せます。', 'cr.replaced': '{bar}小節目から{n}小節を置き換えました。元に戻せます。',
    'cr.listeningMusic': '音楽を聞いています… 欲しい部分が終わったら停止を押してください。テンポと拍子は音楽から見つけます。',
    'hr.done': '{what}として書きました：音 {n} 個、♩ = {bpm}、{time}拍子。確認して編集で整えてください。',
    'rc.title': '自分の録音', 'rc.hint': '録音はすべてこの端末に保存されます。再生、もう一度楽譜に（新しい楽譜か開いている楽譜に）、ファイルに保存ができます。',
    'rc.empty': 'まだ録音はありません。', 'rc.play': '▶ 再生', 'rc.score': '楽譜に', 'rc.save': '保存', 'rc.delete': '削除', 'rc.confirmDelete': '「{name}」を削除しますか？',
    'rc.nameVoice': '歌', 'rc.nameMusic': '音楽',
  });
  Object.assign(es, {
    'cr.kind': 'Escuchar', 'cr.kindVoice': 'Mi voz / instrumento', 'cr.kindMusic': 'Música que suena cerca',
    'cr.target': 'Ponerlo en', 'cr.tNew': 'Una partitura nueva', 'cr.tAppend': 'El final de la partitura abierta', 'cr.tReplace': 'La partitura abierta, desde el compás…', 'cr.fromBar': 'Compás',
    'cr.noOpen': 'Abre primero una partitura en la Biblioteca y vuelve aquí.',
    'cr.appendNote': 'Se añade al final de "{title}" a ♩ = {bpm} en {time}.', 'cr.replaceNote': 'Regraba "{title}" desde el compás {bar} a ♩ = {bpm} en {time}. Solo cambian los compases que cantes.',
    'cr.appended': 'Se añadieron {n} compases desde el {bar}. Deshacer lo revierte.', 'cr.replaced': 'Se reemplazaron {n} compases desde el {bar}. Deshacer lo revierte.',
    'cr.listeningMusic': 'Escuchando la música… Pulsa Detener cuando haya sonado la parte que quieres. El tempo y el compás se detectan de la música.',
    'hr.done': 'Escrita como {what}: {n} notas a ♩ = {bpm}, {time}. Revísala y corrígela con Editar.',
    'rc.title': 'Mis grabaciones', 'rc.hint': 'Todas las grabaciones se guardan en este dispositivo. Escúchalas, conviértelas otra vez en partitura (nueva o la abierta) o guárdalas en Archivos.',
    'rc.empty': 'Aún no hay grabaciones.', 'rc.play': '▶ Escuchar', 'rc.score': 'Partitura', 'rc.save': 'Guardar', 'rc.delete': 'Borrar', 'rc.confirmDelete': '¿Borrar "{name}"?',
    'rc.nameVoice': 'Canto', 'rc.nameMusic': 'Música',
  });

  /* ---------- 악보 보면서 불러서 고치기 ---------- */
  Object.assign(en, { 'dock.sing': 'Sing', 'sf.from': 'Bar', 'sf.pick': 'Tap a bar to start (tap a later bar for the end): {from} → {to}', 'sf.end': 'stop', 'sf.toHint': 'Last bar (empty = until you stop)',
    'sf.record': '● Record', 'sf.stop': '■ Stop', 'sf.singing': 'Singing bar {bar}… your notes are written in as you sing.', 'sf.final': 'Listening again more carefully… {p}%', 'sf.barN': 'bar {n}' });
  Object.assign(ko, { 'dock.sing': '불러서 고치기', 'sf.from': '마디', 'sf.pick': '악보에서 시작 마디를 누르세요 (뒤 마디를 한 번 더 누르면 끝): {from} → {to}', 'sf.end': '멈출 때까지', 'sf.toHint': '끝 마디 (비우면 멈출 때까지)',
    'sf.record': '● 녹음', 'sf.stop': '■ 멈춤', 'sf.singing': '{bar}마디를 부르는 중… 부르는 음이 바로 악보에 들어가요.', 'sf.final': '더 정확하게 다시 듣는 중… {p}%', 'sf.barN': '{n}마디' });
  Object.assign(zh, { 'dock.sing': '唱着改', 'sf.from': '小节', 'sf.pick': '点开始的小节（再点后面的小节为结束）：{from} → {to}', 'sf.end': '直到停止', 'sf.toHint': '结束小节（空 = 直到停止）',
    'sf.record': '● 录音', 'sf.stop': '■ 停止', 'sf.singing': '正在唱第 {bar} 小节… 唱的音会立即写进乐谱。', 'sf.final': '正在更仔细地重听… {p}%', 'sf.barN': '第{n}小节' });
  Object.assign(ja, { 'dock.sing': '歌って直す', 'sf.from': '小節', 'sf.pick': '始める小節を押してください（後ろの小節をもう一度で終わり）：{from} → {to}', 'sf.end': '止めるまで', 'sf.toHint': '終わりの小節（空 = 止めるまで）',
    'sf.record': '● 録音', 'sf.stop': '■ 停止', 'sf.singing': '{bar}小節を歌っています… 歌った音がすぐ楽譜に入ります。', 'sf.final': 'もっと正確に聞き直しています… {p}%', 'sf.barN': '{n}小節' });
  Object.assign(es, { 'dock.sing': 'Cantar', 'sf.from': 'Compás', 'sf.pick': 'Toca el compás de inicio (otro posterior para el final): {from} → {to}', 'sf.end': 'hasta que pares', 'sf.toHint': 'Último compás (vacío = hasta que pares)',
    'sf.record': '● Grabar', 'sf.stop': '■ Detener', 'sf.singing': 'Cantando el compás {bar}… tus notas se escriben mientras cantas.', 'sf.final': 'Escuchando otra vez con más cuidado… {p}%', 'sf.barN': 'compás {n}' });

  /* 보관함 녹음 폴더 · 가사·코드 악보 · 오디오 파일 오류 */
  Object.assign(en, {
    'rc.count': '{n} recordings · {time}', 'lib.back': 'Library',
    'ls.title': 'Lyrics & chords sheet', 'ls.hint': 'Open a PDF, screenshot or photo of a song with lyrics and chords. The text is read on this device (no internet needed) and laid out cleanly: chords sit right above their words, sections are labeled, and you can change the key. Several screenshots of one song become one sheet.',
    'ls.pick': 'Choose PDF or screenshots', 'ls.reading': 'Reading page {d} of {n}…', 'ls.done': 'Organized {c} chord lines and {l} lyric lines. If anything is off, fix it with Edit.',
    'ls.noChords': "No chords were found, so it shows the lyrics. Add chords with Edit by typing them like [Am].", 'ls.fail': "This file couldn't be read as a lyrics & chords sheet.",
    'ls.untitled': 'Untitled song', 'ls.key': 'Key', 'ls.size': 'Text', 'ls.edit': 'Edit', 'ls.save': 'Save', 'ls.cancel': 'Cancel', 'ls.saved': 'Saved',
    'ls.editHint': 'Put each chord in brackets just before the word it belongs to, e.g. [G]Amazing [C]grace. Or write a line of chords above the lyric line — they are moved onto the words when you save. Start a section with #, e.g. # Chorus.',
    'ls.keyIs': 'Key {k}', 'ls.orig': 'original {k}', 'ls.kind': 'Lyrics & chords',
    'ls.new': "Write a new one", 'ls.tap': "Place chords", 'ls.tapHint': "Tap a word to select it. Then pick which letter the chord sits on and the chord below. Tap a chord to change or remove it. “+” adds one at the end of the line.", 'ls.where': "Where", 'ls.moved': "Moved {n} chord lines onto the lyrics", 'ls.addPart': "Add part", 'ls.autoParts': "Split into parts automatically", 'ls.autoNone': "Couldn’t find parts. Leave a blank line between verses and choruses, then try again.", 'ls.autoDone': "Split into {n} parts", 'ls.pickTitle': "Chord", 'ls.put': "Put chord", 'ls.remove': "Remove", 'ls.recent': "In this song", 'ls.root': "Root", 'ls.quality': "Type", 'ls.bass': "Bass", 'ls.badChord': "“{c}” isn’t a chord name (e.g. G, Am7, D/F#)", 'ls.template': "{title: New song}\n{key: C}\n\n# Verse 1\nWrite the lyrics here\nOne line per line of the song\n\n# Chorus\nChorus lyrics here", 'lib.fScores': "Scores", 'lib.fLeads': "Lyrics & chords", 'lib.leadsEmpty': "No lyrics & chords sheets yet. Open a PDF or screenshot on the Create tab, or write a new one.", 'lib.nItems': "{n} items", 'rc.today': "Today", 'rc.yesterday': "Yesterday",
    'err.noText': 'No lyrics or chords were found in this file. A score with only staff notation can’t be read here yet.',
    'err.ocrNeedsUpdate': 'Reading pictures needs the latest app. Build and install it again from Xcode (Shift+⌘+K, then ⌘+R).',
    'err.ocrLoad': "The text reader couldn't load. Check the connection and try again.",
    'err.audioDecodeNative': "This audio file can't be read, even by the iPhone. Try an MP3, M4A or WAV file.",
    'err.audioMemory': 'This audio is too long to process on this device. Try a shorter part (under 3 minutes).',
    'hr.failAt': "Stopped while {stage}: {msg}", 'hr.stageDecode': 'opening the file', 'hr.stageModel': 'loading the listening model', 'hr.stageListen': 'listening', 'hr.stageWrite': 'writing the score',
  });
  Object.assign(ko, {
    'rc.count': '녹음 {n}개 · {time}', 'lib.back': '보관함',
    'ls.title': '가사·코드 악보', 'ls.hint': '가사와 코드가 있는 곡의 PDF, 스크린샷, 사진을 여세요. 글자는 이 기기 안에서 읽고(인터넷 필요 없음) 깔끔하게 정리합니다. 코드는 해당 가사 바로 위에, 구간(Verse·후렴 등)은 이름표로 나오고, 조옮김도 됩니다. 한 곡을 여러 장 캡처한 스크린샷은 한 곡으로 합쳐집니다.',
    'ls.pick': 'PDF·스크린샷 고르기', 'ls.reading': '{n}쪽 중 {d}쪽 읽는 중…', 'ls.done': '코드 줄 {c}개, 가사 줄 {l}개를 정리했어요. 틀린 곳은 ‘편집’으로 고칠 수 있어요.',
    'ls.noChords': '코드를 찾지 못해 가사만 보여 줘요. ‘편집’에서 [Am]처럼 적으면 코드가 붙어요.', 'ls.fail': '이 파일을 가사·코드 악보로 읽지 못했어요.',
    'ls.untitled': '제목 없는 곡', 'ls.key': '조', 'ls.size': '글자', 'ls.edit': '편집', 'ls.save': '저장', 'ls.cancel': '취소', 'ls.saved': '저장했어요',
    'ls.editHint': '코드는 그 코드가 붙는 가사 바로 앞에 대괄호로 적어요. 예: [G]주 하나님 [C]지으신. 또는 가사 줄 바로 위 줄에 코드만 적어도 돼요 — 저장하면 그 자리 글자 위로 옮겨져요. 구간은 #으로 시작해요. 예: # 후렴.',
    'ls.keyIs': '{k}조', 'ls.orig': '원래 {k}', 'ls.kind': '가사·코드',
    'ls.new': "새로 쓰기", 'ls.tap': "코드 넣기", 'ls.tapHint': "낱말을 누르면 골라져요. 아래에서 코드가 붙을 글자와 코드를 고르세요. 코드를 누르면 바꾸거나 지울 수 있어요. 줄 끝의 ‘+’는 줄 끝에 코드를 더해요.", 'ls.where': "자리", 'ls.moved': "코드 줄 {n}개를 가사 위로 옮겼어요", 'ls.addPart': "파트 넣기", 'ls.autoParts': "파트 자동 나누기", 'ls.autoNone': "파트를 찾지 못했어요. 절과 후렴 사이에 빈 줄을 두고 다시 해 보세요.", 'ls.autoDone': "{n}개 파트로 나눴어요", 'ls.pickTitle': "코드", 'ls.put': "넣기", 'ls.remove': "지우기", 'ls.recent': "이 곡의 코드", 'ls.root': "근음", 'ls.quality': "종류", 'ls.bass': "베이스", 'ls.badChord': "“{c}”는 코드 이름이 아니에요 (예: G, Am7, D/F#)", 'ls.template': "{title: 새 노래}\n{key: C}\n\n# Verse 1\n여기에 가사를 적어요\n노래 한 줄을 한 줄에\n\n# Chorus\n후렴 가사", 'lib.fScores': "악보", 'lib.fLeads': "가사·코드", 'lib.leadsEmpty': "아직 가사·코드 악보가 없어요. 만들기에서 PDF나 스크린샷을 열거나, 새로 써 보세요.", 'lib.nItems': "{n}개", 'rc.today': "오늘", 'rc.yesterday': "어제",
    'err.noText': '이 파일에서 가사나 코드를 찾지 못했어요. 오선 악보(음표)만 있는 그림은 아직 읽지 못해요.',
    'err.ocrNeedsUpdate': '그림을 읽으려면 앱을 새로 설치해야 해요. Xcode에서 Shift+⌘+K, ⌘+R로 다시 설치하세요.',
    'err.ocrLoad': '글자 읽기 도구를 불러오지 못했어요. 연결을 확인하고 다시 해 보세요.',
    'err.audioDecodeNative': '이 오디오 파일은 iPhone도 열지 못했어요. MP3, M4A, WAV 파일로 해 보세요.',
    'err.audioMemory': '이 기기에서 처리하기에 너무 긴 오디오예요. 3분 이하로 잘라서 해 보세요.',
    'hr.failAt': '{stage} 멈췄어요: {msg}', 'hr.stageDecode': '파일을 여는 중에', 'hr.stageModel': '듣기 모델을 불러오는 중에', 'hr.stageListen': '듣는 중에', 'hr.stageWrite': '악보를 쓰는 중에',
  });
  Object.assign(zh, {
    'rc.count': '{n} 段录音 · {time}', 'lib.back': '乐谱库',
    'ls.title': '歌词和弦谱', 'ls.hint': '打开带歌词和和弦的歌曲 PDF、截图或照片。文字在本设备上识别（无需联网），并整理清楚：和弦在对应歌词正上方，段落有标签，还可以移调。同一首歌的多张截图会合成一份。',
    'ls.pick': '选择 PDF 或截图', 'ls.reading': '正在读第 {d}/{n} 页…', 'ls.done': '已整理 {c} 行和弦、{l} 行歌词。有错可以用“编辑”修改。',
    'ls.noChords': '没有找到和弦，只显示歌词。在“编辑”中写成 [Am] 即可加和弦。', 'ls.fail': '无法把此文件读成歌词和弦谱。',
    'ls.untitled': '无标题歌曲', 'ls.key': '调', 'ls.size': '字号', 'ls.edit': '编辑', 'ls.save': '保存', 'ls.cancel': '取消', 'ls.saved': '已保存',
    'ls.editHint': '把和弦写在方括号里，放在对应歌词前，例如 [G]奇异[C]恩典。也可以在歌词上一行只写和弦，保存时会移到对应的字上。段落以 # 开头。',
    'ls.keyIs': '{k} 调', 'ls.orig': '原调 {k}', 'ls.kind': '歌词和弦',
    'ls.new': "新建", 'ls.tap': "放和弦", 'ls.tapHint': "点一个词来选中它，然后在下方选择和弦放在哪个字上以及和弦。点和弦可以修改或删除。行末的“+”在行尾加和弦。", 'ls.where': "位置", 'ls.moved': "已把 {n} 行和弦移到歌词上", 'ls.addPart': "加段落", 'ls.autoParts': "自动分段", 'ls.autoNone': "没找到段落。请在主歌和副歌之间空一行再试。", 'ls.autoDone': "已分成 {n} 段", 'ls.pickTitle': "和弦", 'ls.put': "放入", 'ls.remove': "删除", 'ls.recent': "本曲和弦", 'ls.root': "根音", 'ls.quality': "类型", 'ls.bass': "低音", 'ls.badChord': "“{c}”不是和弦名（例：G、Am7、D/F#）", 'ls.template': "{title: 新歌}\n{key: C}\n\n# Verse 1\n在这里写歌词\n一行写一句\n\n# Chorus\n副歌歌词", 'lib.fScores': "乐谱", 'lib.fLeads': "歌词和弦谱", 'lib.leadsEmpty': "还没有歌词和弦谱。在“制作”里打开 PDF 或截图，或新建一份。", 'lib.nItems': "{n} 个", 'rc.today': "今天", 'rc.yesterday': "昨天",
    'err.noText': '此文件中没有找到歌词或和弦。只有五线谱的图片暂时还读不了。',
    'err.ocrNeedsUpdate': '读取图片需要新版应用。请在 Xcode 中重新安装（Shift+⌘+K，然后 ⌘+R）。',
    'err.ocrLoad': '文字识别组件加载失败。请检查网络后重试。',
    'err.audioDecodeNative': 'iPhone 也无法读取此音频。请试试 MP3、M4A 或 WAV。', 'err.audioMemory': '音频太长，本设备处理不了。请截取 3 分钟以内的片段。',
    'hr.failAt': '{stage}时停止：{msg}', 'hr.stageDecode': '打开文件', 'hr.stageModel': '加载听音模型', 'hr.stageListen': '听音', 'hr.stageWrite': '写谱',
  });
  Object.assign(ja, {
    'rc.count': '録音 {n} 件 · {time}', 'lib.back': 'ライブラリ',
    'ls.title': '歌詞・コード譜', 'ls.hint': '歌詞とコードがある曲の PDF、スクリーンショット、写真を開きます。文字はこの端末内で読み取り（ネット不要）、きれいに整えます。コードは歌詞の真上に、セクションはラベル付きで表示され、移調もできます。1曲を複数枚に分けたスクリーンショットは1曲にまとめます。',
    'ls.pick': 'PDF・スクリーンショットを選ぶ', 'ls.reading': '{n} ページ中 {d} ページ目を読んでいます…', 'ls.done': 'コード行 {c}、歌詞行 {l} を整えました。違うところは「編集」で直せます。',
    'ls.noChords': 'コードが見つからなかったので歌詞だけ表示します。「編集」で [Am] のように書くとコードが付きます。', 'ls.fail': 'このファイルを歌詞・コード譜として読めませんでした。',
    'ls.untitled': '無題の曲', 'ls.key': 'キー', 'ls.size': '文字', 'ls.edit': '編集', 'ls.save': '保存', 'ls.cancel': 'キャンセル', 'ls.saved': '保存しました',
    'ls.editHint': 'コードは付く歌詞の直前に角かっこで書きます。例: [G]ふるさと[C]の。歌詞の上の行にコードだけを書いても、保存するとその文字の上に移ります。セクションは # で始めます。',
    'ls.keyIs': 'キー {k}', 'ls.orig': '元 {k}', 'ls.kind': '歌詞・コード',
    'ls.new': "新しく書く", 'ls.tap': "コードを置く", 'ls.tapHint': "単語をタップして選び、下でコードを置く文字とコードを選びます。コードをタップすると変更・削除できます。行末の「+」は行の最後に追加します。", 'ls.where': "位置", 'ls.moved': "{n} 行のコードを歌詞の上に移しました", 'ls.addPart': "パートを追加", 'ls.autoParts': "パートを自動で分ける", 'ls.autoNone': "パートが見つかりませんでした。Aメロとサビの間に空行を入れて、もう一度試してください。", 'ls.autoDone': "{n} パートに分けました", 'ls.pickTitle': "コード", 'ls.put': "置く", 'ls.remove': "削除", 'ls.recent': "この曲のコード", 'ls.root': "ルート", 'ls.quality': "種類", 'ls.bass': "ベース", 'ls.badChord': "「{c}」はコード名ではありません（例：G、Am7、D/F#）", 'ls.template': "{title: 新しい曲}\n{key: C}\n\n# Verse 1\nここに歌詞を書きます\n1行に歌の1行\n\n# Chorus\nサビの歌詞", 'lib.fScores': "楽譜", 'lib.fLeads': "歌詞・コード", 'lib.leadsEmpty': "歌詞・コード譜はまだありません。「作る」で PDF やスクリーンショットを開くか、新しく書いてください。", 'lib.nItems': "{n} 件", 'rc.today': "今日", 'rc.yesterday': "昨日",
    'err.noText': 'このファイルから歌詞やコードが見つかりませんでした。五線譜だけの画像はまだ読めません。',
    'err.ocrNeedsUpdate': '画像を読むには新しいアプリが必要です。Xcode で入れ直してください（Shift+⌘+K → ⌘+R）。',
    'err.ocrLoad': '文字認識ツールを読み込めませんでした。接続を確認してもう一度お試しください。',
    'err.audioDecodeNative': 'この音声ファイルは iPhone でも開けませんでした。MP3、M4A、WAV でお試しください。', 'err.audioMemory': 'この端末で処理するには長すぎます。3分以内に切ってお試しください。',
    'hr.failAt': '{stage}に止まりました: {msg}', 'hr.stageDecode': 'ファイルを開く途中', 'hr.stageModel': '聞き取りモデルを読み込む途中', 'hr.stageListen': '聞き取り中', 'hr.stageWrite': '楽譜を書く途中',
  });
  Object.assign(es, {
    'rc.count': '{n} grabaciones · {time}', 'lib.back': 'Biblioteca',
    'ls.title': 'Hoja de letra y acordes', 'ls.hint': 'Abre un PDF, captura o foto de una canción con letra y acordes. El texto se lee en este dispositivo (sin internet) y se ordena: cada acorde queda sobre su palabra, las secciones llevan nombre y puedes cambiar el tono. Varias capturas de una canción se unen en una sola hoja.',
    'ls.pick': 'Elegir PDF o capturas', 'ls.reading': 'Leyendo página {d} de {n}…', 'ls.done': 'Se ordenaron {c} líneas de acordes y {l} de letra. Si algo está mal, corrígelo con Editar.',
    'ls.noChords': 'No se encontraron acordes; se muestra la letra. Añádelos con Editar escribiendo [Am].', 'ls.fail': 'No se pudo leer este archivo como hoja de letra y acordes.',
    'ls.untitled': 'Canción sin título', 'ls.key': 'Tono', 'ls.size': 'Texto', 'ls.edit': 'Editar', 'ls.save': 'Guardar', 'ls.cancel': 'Cancelar', 'ls.saved': 'Guardado',
    'ls.editHint': 'Escribe cada acorde entre corchetes justo antes de su palabra, p. ej. [G]Sublime [C]gracia. O escribe una línea de acordes encima de la letra: al guardar se colocan sobre las palabras. Empieza una sección con #.',
    'ls.keyIs': 'Tono {k}', 'ls.orig': 'original {k}', 'ls.kind': 'Letra y acordes',
    'ls.new': "Escribir una nueva", 'ls.tap': "Poner acordes", 'ls.tapHint': "Toca una palabra para elegirla. Luego elige abajo la letra donde va el acorde y el acorde. Toca un acorde para cambiarlo o quitarlo. “+” añade uno al final de la línea.", 'ls.where': "Dónde", 'ls.moved': "{n} líneas de acordes colocadas sobre la letra", 'ls.addPart': "Añadir parte", 'ls.autoParts': "Dividir en partes automáticamente", 'ls.autoNone': "No se encontraron partes. Deja una línea en blanco entre estrofas y coros e inténtalo de nuevo.", 'ls.autoDone': "Dividida en {n} partes", 'ls.pickTitle': "Acorde", 'ls.put': "Poner", 'ls.remove': "Quitar", 'ls.recent': "En esta canción", 'ls.root': "Raíz", 'ls.quality': "Tipo", 'ls.bass': "Bajo", 'ls.badChord': "“{c}” no es un acorde (p. ej. G, Am7, D/F#)", 'ls.template': "{title: Canción nueva}\n{key: C}\n\n# Verse 1\nEscribe la letra aquí\nUna línea por cada línea\n\n# Chorus\nLetra del coro", 'lib.fScores': "Partituras", 'lib.fLeads': "Letras y acordes", 'lib.leadsEmpty': "Aún no hay hojas de letras y acordes. Abre un PDF o captura en Crear, o escribe una nueva.", 'lib.nItems': "{n} elementos", 'rc.today': "Hoy", 'rc.yesterday': "Ayer",
    'err.noText': 'No se encontró letra ni acordes en este archivo. Las partituras solo con pentagrama aún no se pueden leer aquí.',
    'err.ocrNeedsUpdate': 'Para leer imágenes hace falta la app nueva. Vuelve a instalarla desde Xcode (Shift+⌘+K y ⌘+R).',
    'err.ocrLoad': 'No se pudo cargar el lector de texto. Revisa la conexión e inténtalo de nuevo.',
    'err.audioDecodeNative': 'Ni el iPhone pudo abrir este audio. Prueba con MP3, M4A o WAV.', 'err.audioMemory': 'Este audio es demasiado largo para este dispositivo. Prueba con un fragmento de menos de 3 minutos.',
    'hr.failAt': 'Se detuvo al {stage}: {msg}', 'hr.stageDecode': 'abrir el archivo', 'hr.stageModel': 'cargar el modelo', 'hr.stageListen': 'escuchar', 'hr.stageWrite': 'escribir la partitura',
  });

  const DICT = { en, ko, zh, ja, es };
  const LANGS = [['en', 'English'], ['ko', '한국어'], ['zh', '中文'], ['ja', '日本語'], ['es', 'Español']];
  const LOCALE = { en: 'en-US', ko: 'ko-KR', zh: 'zh-CN', ja: 'ja-JP', es: 'es-ES' };
  const SOLFEGE = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };

  let lang = 'en';
  function detect() {
    try {
      const saved = localStorage.getItem('sf-lang');
      if (saved && DICT[saved]) return saved;
    } catch (e) { /* 저장소를 못 쓰면 브라우저 언어로 */ }
    const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
    for (const p of prefs) {
      const code = String(p).slice(0, 2).toLowerCase();
      if (DICT[code]) return code;
    }
    return 'en';
  }

  function t(key, vars) {
    let s = DICT[lang][key];
    if (s === undefined) s = en[key];
    if (s === undefined) return key;
    if (vars) Object.keys(vars).forEach((k) => { s = s.replace('{' + k + '}', vars[k]); });
    return s;
  }

  // data-i18n="키" → 글자, data-i18n-label="키" → aria-label
  function apply(root) {
    (root || document).querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.getAttribute('data-i18n')); });
    (root || document).querySelectorAll('[data-i18n-label]').forEach((el) => { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-label'))); });
    document.documentElement.lang = lang;
  }

  function setLang(code) {
    if (!DICT[code]) return;
    lang = code;
    try { localStorage.setItem('sf-lang', code); } catch (e) { /* 무시 */ }
    apply();
  }

  // 조 이름: 'F♯', minor → "F♯ minor" / "F♯단조" / "Fa♯ menor" …
  function keyLabel(name, minor) {
    let k = minor ? name.slice(0, -1) : name;
    if (lang === 'es') k = SOLFEGE[k[0]] + k.slice(1);
    return t(minor ? 'minor' : 'major', { k });
  }

  lang = detect();
  SA.i18n = { t, apply, setLang, keyLabel, LANGS, get lang() { return lang; }, get locale() { return LOCALE[lang]; } };
})();
