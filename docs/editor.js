'use strict';
// 편집 화면(6단계), 장면 타임라인, 대화상자를 그립니다.

const STEP_NEXT = ['성장 사진 편집 →', '처음과 지금 →', '편지 쓰기 →', '소리 편집 →', '엔딩과 저장 →', '장면 구성으로'];
const STEP_HELP = ['', '학년마다 두 장', '입학 사진 · 가족 사진', '내가 읽는 편지', '음악 · 목소리', '기기에 영상 저장'];
const GRADE_HINTS = ['입학 무렵 내 모습과 처음 해 본 일', '친구와 함께한 순간과 평범한 하루', '새로 도전한 일과 그 뒤의 표정', '가장 웃겼던 날과 그날 함께한 사람', '오래 연습한 일과 해냈던 순간', '간직하고 싶은 교실 모습과 지금의 내 얼굴'];
const SHOT_PROMPTS = [['처음 교실에 들어간 나', '그날 내 옆에 있던 것'], ['친해지고 싶었던 친구', '둘이 자주 하던 놀이'], ['처음 도전한 일', '끝나고 난 뒤의 표정'], ['평범한 쉬는 시간', '그날 유독 웃겼던 순간'], ['잘하고 싶어 연습한 일', '다시 해 보던 날'], ['기억하고 싶은 교실 풍경', '졸업을 앞둔 지금의 나']];
const EXAMPLE_LETTER = '내 입학식 사진 뒤에 엄마가 쓴 날짜가 있더라. 그날 내가 자꾸 뒤돌아보니까 아빠가 손 흔들어 줬잖아.\n\n그 사진 찍어 줘서 고마워. 집에 가면 앨범 같이 보자. 그날 얘기 더 듣고 싶어.';
const VIDEO_NOTE = `영상은 원할 때만 넣어도 돼요. MP4·WebM 파일, ${VIDEO_LIMIT_MB}MB 이하.`;

// ---------- 화면 조각 ----------
function settingSelect(key, label, items) { return `<label class="field">${label}<select data-setting="${key}">${items.map(([v, n]) => `<option value="${v}" ${project[key] === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`; }
function fontSelect(key, label) { return settingSelect(key, label, FONT_CATALOG.map(f => [f.id, f.label + ' · ' + f.description])); }
function numberSetting(key, label, min, max, inc = 1) { return `<label class="field">${label}<input type="number" data-setting="${key}" min="${min}" max="${max}" step="${inc}" value="${project[key]}"></label>`; }
function stylePanel() {
  return `<details class="options"><summary>화면 · 자막 · 글꼴 꾸미기</summary><label class="field">영상 제목<input data-setting="filmTitle" maxlength="50" value="${esc(project.filmTitle)}"></label>${settingSelect('theme', '화면 분위기', [['album', '따뜻한 앨범'], ['documentary', '깔끔한 다큐멘터리'], ['cinema', '차분한 영화']])}${settingSelect('transition', '장면 전환', [['sequence', '졸업영화 · 장면에 맞춰 전환'], ['fade', '서서히 밝아지는 디졸브'], ['slide', '옆에서 들어오기'], ['cut', '바로 전환']])}${fontSelect('titleFont', '제목 글꼴')}${fontSelect('captionFont', '자막 글꼴')}${numberSetting('captionSize', '자막 크기', 22, 40)}<label class="field">자막 색<input type="color" data-setting="captionColor" value="${project.captionColor}"></label><button class="text-button" id="fontLicenses">글꼴 8종 · 사용 허가 보기</button></details>`;
}
function presetPanel() {
  return `<section class="director-panel"><label class="preset-toggle"><input id="directedPreset" type="checkbox" ${project.directed ? 'checked' : ''}><strong>장면 사이 목소리와 여운</strong></label><p>6학년 사진 위로 어른에게 건네는 첫마디를 먼저 들려줄 수 있어요. 엔딩은 함께 찍은 사진과 마지막 인사로 마쳐요.</p></section>`;
}
function photoCard(key, title, hint) {
  const src = photoSource(key), own = ownPhoto(key), icon = {beforePhoto:'▧', nowPhoto:'🎓', family:'♡'}[key] || '▣';
  return `<div class="asset-card"><div class="asset-visual"><button data-photo="${key}" aria-label="${esc(title)} 사진 고르기">${src ? `<img src="${src}" alt="${esc(title)}">` : `<span class="asset-icon">${icon}</span><span>사진 넣기 ＋</span>`}</button>${own ? `<button class="remove" data-remove="${key}" aria-label="${esc(title)} 사진 삭제">×</button>` : ''}</div><b>${esc(title)}</b><small>${esc(hint)}</small></div>`;
}
function clipCard(key, title, hint) {
  const v = videoAsset(key);
  return `<div class="clip-card"><div class="clip-icon">▶</div><div><b>${esc(title)}</b><small>${esc(hint)}</small>${v ? `<span class="track-name">✓ ${esc(v.name)} · ${v.duration.toFixed(1)}초</span>` : `<span class="file-status">선택 · ${VIDEO_LIMIT_MB}MB 이하 영상</span>`}</div><button class="outline" data-video="${key}" aria-label="${esc(title)} 영상 ${v ? '바꾸기' : '넣기'}">${v ? '바꾸기' : '영상 넣기'}</button>${v ? `<div class="clip-actions"><button class="text-button" data-watch="${key}">이 영상 미리보기</button><button class="text-button danger" data-delete-video="${key}">영상 삭제</button></div>` : ''}</div>`;
}
function modeButtons(key, options) { return `<div class="mode-options">${options.map(([v, label, desc]) => `<button data-mode="${key}" data-value="${v}" class="${project[key] === v ? 'selected' : ''}"><b>${label}</b><small>${desc}</small></button>`).join('')}</div>`; }
function alignButton(key, label) { return `<button class="outline" data-align="${key}">${project.facePoints[key] ? '✓ ' : ''}${esc(label)} 얼굴 위치 맞추기</button>`; }

// ---------- 01 장면 구성 ----------
function storyStep() {
  const row = (id, name, detail, count) => `<button class="story-row" data-story="${id}"><span><b>${name}</b><small>${detail}</small></span><em>${count}</em><i aria-hidden="true">›</i></button>`;
  const n = photoCount();
  return `<div class="story-sheet"><div class="story-head"><h2>나의 장면 구성</h2><span>${fmt(total)}</span></div><p>${n ? '편집할 장면을 골라 주세요.' : '처음이라면 하루의 예시 영화를 먼저 보세요.'}</p>
    <button class="outline" data-story="sample">▶ 하루의 졸업영화 예시 보기</button>
    <button class="story-start" data-story="first">시작하기 · ${n === 12 ? '성장 사진 보기' : n ? '다음 사진 넣기' : '첫 사진 넣기'} <span>→</span></button>
    ${row('intro', '처음과 지금', '입학식 사진 한 장 + 지금 내 얼굴 한 장', '사진 2장')}
    ${row('grade', '여섯 해의 기억', '한 학년에 두 장씩. 예를 들면 운동회에서 달리는 나와 결승선에서 웃는 나', n + ' / 12장')}
    ${row('letter', '마음의 편지', '둘이 기억하는 하루로 시작해요. 편지 속에 어릴 적 가족사진도 넣을 수 있어요.', project.letter.trim() ? '작성됨' : '편지 1통')}
    ${row('ending', '마지막 인사', '함께 찍은 사진 한 장과 마지막 한마디. “다음엔 내가 먼저 손잡아 줄게요.”', '사진 1장')}
    </div>${stylePanel()}${presetPanel()}`;
}

// ---------- 02 성장 사진 ----------
function growthStep() {
  if (Math.floor(selectedPhoto / 2) !== grade) selectedPhoto = grade * 2;
  const n = selectedPhoto, nextEmpty = project.photos.findIndex(photo => !photo);
  const boxes = [grade * 2, grade * 2 + 1].map((k, i) => `<div class="photo-box"><button data-photo="${k}" aria-label="${grade + 1}학년 사진 ${i + 1} 추가 또는 바꾸기">${project.photos[k] ? `<img src="${project.photos[k]}" alt="${grade + 1}학년 사진 ${i + 1}">` : `<span class="upload-plus">＋</span><span>사진 ${i + 1} 넣기</span>`}</button>${project.photos[k] ? `<button class="remove" data-remove="${k}" aria-label="사진 삭제">×</button>` : ''}</div><div class="shot-label" style="grid-column: ${i + 1};">${SHOT_PROMPTS[grade][i]}</div>`).join('');
  return `<h2>성장 사진</h2><p class="section-desc">${grade + 1}학년 사진 두 장을 골라주세요. ${GRADE_HINTS[grade]} 중에서 골라도 좋아요.</p>
    <div class="photo-tabs">${Array.from({length:6}, (_, i) => `<button data-grade="${i}" class="${i === grade ? 'selected' : ''}">${i + 1}학년${project.photos[i * 2] && project.photos[i * 2 + 1] ? ' ✓' : ''}</button>`).join('')}</div>
    <div class="upload-row">${boxes}</div><p class="small-note">JPG · JFIF · PNG · WEBP / 사진당 ${PHOTO_LIMIT_MB}MB 이하</p>
    ${nextEmpty >= 0 ? `<button class="outline next-empty-photo" id="nextEmptyPhoto">${Math.floor(nextEmpty / 2) + 1}학년 ${nextEmpty % 2 === 0 ? '첫 번째' : '두 번째'} 사진 넣기 →</button>` : ''}
    <label class="field caption-label">이 시절을 한 문장으로<input type="text" id="caption" maxlength="45" value="${esc(project.captions[grade])}" placeholder="기억에 남는 순간을 적어요"></label>
    <div class="count-row"><span>추억이 차곡차곡 쌓이는 중</span><b>${photoCount()} / 12장</b></div><div class="count-bar"><span style="width:${photoCount() / 12 * 100}%"></span></div>
    <div class="options"><h3>사진 한 장씩 꾸미기</h3><div class="button-row">${[grade * 2, grade * 2 + 1].map(i => `<button class="outline ${i === n ? 'selected' : ''}" data-pick="${i}">사진 ${i % 2 + 1}</button>`).join('')}<button class="outline" id="swapPhotos">순서 바꾸기 ↔</button></div>
    <button class="outline" id="cropPhoto">크기·위치·움직임·스티커</button><button class="outline smile-action" id="smilePhoto">${project.edits[n].effect === 'smile' ? '✓ ' : ''}사진 속 얼굴 미소 짓기</button>
    <label class="field">선택한 사진의 자막<input id="photoCaption" maxlength="60" value="${esc(project.photoCaptions[n])}" placeholder="비워두면 학년별 문장을 사용해요"></label>
    <label class="field">사진 길이 <span id="photoSeconds">${project.photoDurations[n]}초</span><input id="photoDuration" type="range" min="3" max="12" step="0.5" value="${project.photoDurations[n]}"></label>
    <button class="text-button" id="applyDuration">이 길이를 사진 12장에 적용</button><button type="button" class="outline" id="quickCuts">성장 사진 12장에 빠른 컷 적용 · 총 44초</button></div>
    <details class="options"><summary>내 이름 · 학교 · 오프닝 사진 안내</summary><div class="field-row"><label class="field">내 이름<input type="text" data-field="name" maxlength="20" placeholder="이름을 입력해요" value="${esc(project.name)}"></label><label class="field">학교 이름<input type="text" data-field="school" maxlength="30" placeholder="우리 초등학교" value="${esc(project.school)}"></label></div><div class="hint-box">오프닝에 쓸 사진<br><b>1학년 첫 사진</b> → 어린 나<br><b>6학년 두 번째 사진</b> → 지금의 나<br>이 두 장은 ‘처음과 지금’에도 자동으로 쓰여요.</div></details>`;
}

// ---------- 03 처음과 지금 ----------
function openingStep() {
  const mode = project.introMode;
  return `<h2>시간을 겹치면, 우리가 보여요</h2><p class="section-desc">사진만으로 두 얼굴이 서서히 겹쳐져요.<br>두 눈과 입을 찍어 위치를 맞추면 더 자연스러워요.</p>
    <section class="meeting-section"><div class="section-label"><b>01 처음과 지금</b><small>${project.introDuration}초</small></div>
    ${modeButtons('introMode', [['dissolve', '사진 디졸브', '두 사진을 서서히 겹쳐요'], ['smile', '두 얼굴 미소 짓기', '두 눈과 입을 짚어 주세요'], ['flow', '영상 넣기', '원하면 영상을 넣어요']])}
    <div class="photo-pair">${photoCard('beforePhoto', '어린 나', '1학년·입학 무렵 사진 1장')}<span class="pair-arrow">↔</span>${photoCard('nowPhoto', '지금의 나', '6학년·최근 사진 1장')}</div>
    <p class="small-note">성장 사진의 첫 장과 마지막 장을 자동으로 가져와요. 여기서만 바꿀 수도 있어요.</p>
    ${mode !== 'flow' ? `<p class="small-note">${mode === 'smile' ? '사진마다 왼쪽 눈·오른쪽 눈·입 중심을 짚으세요. 원래 표정에서 입꼬리와 볼이 조금 올라갑니다. 정면에 가까운 얼굴이 좋아요.' : '두 사진에서 같은 위치를 짚어주세요.'}</p><div class="button-row">${alignButton('beforePhoto', '어린 나')}${alignButton('nowPhoto', '지금의 나')}</div>` : clipCard('introVideo', '어린 나와 지금의 나', '두 사진 대신 보여 줄 영상 한 편')}
    <button class="text-button" data-scene="intro">이 장면 보기 →</button></section>
    <details class="options"><summary>장면 길이 조절</summary>${numberSetting('introDuration', '처음과 지금 (초)', 8, 20)}${numberSetting('familyDuration', '편지 속 사진 (초)', 12, 40)}${numberSetting('endingDuration', '마지막 인사 (초)', 5, 20)}</details>
    <p class="small-note">${VIDEO_NOTE}</p>`;
}

// ---------- 04 편지 ----------
function familySection() {
  const bridge = project.includeFamily && project.directed ? `<label class="field">사진을 보여 주기 전에 건넬 첫마디<input id="bridgeLine" maxlength="70" value="${esc(project.bridgeText)}" placeholder="${esc(bridgeLine())}"></label><div class="button-row"><button class="outline" id="recordBridge">이 문장 녹음하기</button><button class="outline" id="playBridge">연결 장면 재생</button></div>` : '';
  const overlapMode = project.familyMode === 'overlap';
  const body = project.includeFamily ? `${modeButtons('familyMode', [['overlap', '사진 겹치기', '두 장 또는 세 장이 함께'], ['flow', '영상 넣기', '원하는 영상을 차례로']])}
    <p class="small-note">엄마·아빠·할머니 등 나를 돌봐 주신 어른의 어린 시절 사진을 부탁드려요. 옛 사진이 없다면 현재 사진도 좋아요.</p>
    ${activeAdults().map((a, i) => `<div class="adult-editor"><label class="field">${i + 1}번째 소중한 어른 · 부르는 이름<input data-adult="${i}" data-prop="label" maxlength="12" value="${esc(a.label)}"></label>${photoCard('adult' + i, a.label + '의 어린 시절', '초등학교 무렵 사진 1장 · 현재 사진도 가능')}${overlapMode ? alignButton('adult' + i, a.label) : clipCard('adult' + i, a.label + '와 나', '함께 보여 줄 영상 한 편')}</div>`).join('')}
    <label class="toggle-row"><input type="checkbox" id="secondAdult" ${project.secondAdult ? 'checked' : ''}>소중한 어른 한 분 더 넣기</label>
    <div class="hint-box"><b>${project.secondAdult ? '어른 두 분 + 나 = 세 장' : '어른 한 분 + 나 = 두 장'}의 사진</b><br>사진이 서서히 겹친 뒤 마지막에는 지금의 내가 남아요. 내 사진은 ‘처음과 지금’에서 가져와요.</div>
    ${overlapMode ? alignButton('nowPhoto', '지금의 나') : `<p class="small-note">${VIDEO_NOTE}</p>`}<button class="text-button" data-scene="family">겹쳐지는 장면 보기 →</button>` : '';
  return `<section class="meeting-section">${bridge}<div class="section-label"><b>편지에 사진 한 장 넣기</b><small>${project.familyDuration}초</small></div><label class="toggle-row"><input type="checkbox" id="includeFamily" ${project.includeFamily ? 'checked' : ''}>편지를 읽다가 이 사진을 보여 줄래요</label>${body}</section>`;
}
function letterStep() {
  return `<h2>마음의 편지</h2><p class="section-desc">함께해 준 소중한 분께 편지를 써 보세요.<br>영상에서 읽기 좋게 여러 장면으로 나누어 드려요.</p>
    <div class="hint-box"><b>나만 기억하는 고마운 하루</b><br>어디에서 무슨 일이 있었나요?<br>그때 그분이 해 준 말이나 행동은요?<br>오늘 그분께 직접 하고 싶은 말은요?</div>
    <label class="field">누구에게 전할까요?<input type="text" data-field="recipient" maxlength="30" value="${esc(project.recipient)}" placeholder="부모님께 / 할머니께 / 나를 응원해 준 분께"></label>
    <textarea data-field="letter" id="letter" maxlength="500" placeholder="가장 고마웠던 순간은 언제인가요?\n그때 어떤 마음이 들었나요?\n앞으로 어떤 사람이 되고 싶나요?">${esc(project.letter)}</textarea>
    <div class="letter-tools"><button class="text-button" id="letterExample">편지 예시 넣기</button><span id="letterCount">${project.letter.length} / 500자</span></div>
    <div class="sound-card"><h3>내 목소리로 읽어주기 <span style="font-weight:400;color:#929b85">· 선택</span></h3><p>편지 장면은 ${project.letterDuration}초예요. 더 긴 음성은 앞부분만 들어가요.</p><div class="record-row"><button class="outline" id="recordBtn">● 직접 녹음</button><button class="text-button" id="voiceUpload">음성 파일 넣기</button></div>${project.voice ? `<div class="track-name">✓ ${esc(project.voice.name)} <button class="text-button" id="removeVoice">삭제</button></div>` : ''}</div>
    ${familySection()}${numberSetting('letterDuration', '편지 장면 길이 (초)', 15, 90)}${fontSelect('letterFont', '편지 글꼴')}`;
}

// ---------- 05 소리 ----------
let voiceSelection = 'family';
function voiceTools() {
  const slots = sceneAudioSlots().filter(s => s.key !== 'letter');
  const slot = slots.find(s => s.key === voiceSelection) || slots[0];
  voiceSelection = slot.key;
  const asset = project.sceneVoices[slot.key];
  return `<section class="director-panel"><h3>장면별 한마디</h3><label class="field">목소리를 넣을 장면<select id="voiceScene">${slots.map(s => `<option value="${s.key}" ${s.key === slot.key ? 'selected' : ''}>${s.title}</option>`).join('')}</select></label><p>${slot.key === 'family' && project.directed ? esc(bridgeLine()) : '이 사진을 볼 때 떠오르는 말을 들려주세요.'}</p><div class="button-row"><button class="outline" id="addSceneVoice">녹음 또는 파일 넣기</button><button class="outline" id="listenScene">장면 듣기</button></div>${asset ? `<p>${esc(asset.name)} <button class="text-button" id="removeSceneVoice">삭제</button></p>` : ''}</section>`;
}
// 곡을 고르면 미리 들어볼 수 있게 합니다. 영상 미리보기를 누르면 멈춰요.
let songPreview = null, songPreviewId = '', songPreviewLoading = false;
function songPreviewLabel(id) { return songPreviewId !== id ? '▶ 들어보기' : songPreviewLoading ? '불러오는 중…' : '■ 멈추기'; }
function refreshSongButtons() {
  $$('[data-listen]').forEach(b => { const id = b.dataset.listen; b.textContent = songPreviewLabel(id); b.classList.toggle('playing', songPreviewId === id); b.setAttribute('aria-label', `${BUILTIN_MUSIC[id].title} ${songPreviewId === id ? '멈추기' : '들어보기'}`); });
}
function stopSongPreview() {
  if (songPreview) { songPreview.pause(); songPreview.removeAttribute('src'); songPreview.load(); }
  songPreview = null; songPreviewId = ''; songPreviewLoading = false; refreshSongButtons();
}
async function previewSong(id) {
  stopSongPreview();
  songPreviewId = id; songPreviewLoading = true; refreshSongButtons();
  try {
    const data = await loadBuiltinMusic(id);
    if (songPreviewId !== id) return;
    const a = new Audio(data); songPreview = a;
    a.volume = Math.min(1, .35 + project.volume);
    a.onended = () => { if (songPreview === a) stopSongPreview(); };
    a.addEventListener('loadedmetadata', () => { if (project.musicOffset < a.duration - 1) a.currentTime = project.musicOffset; }, {once:true});
    songPreviewLoading = false; refreshSongButtons();
    await a.play();
  } catch (e) {
    if (songPreviewId !== id) return;
    stopSongPreview(); toast(e?.name === 'NotAllowedError' ? '‘▶ 들어보기’를 한 번 더 눌러 주세요.' : e?.message || '음악을 재생하지 못했어요.');
  }
}
function soundStep() {
  const opt = (v, label) => `<option value="${v}" ${project.music === v ? 'selected' : ''}>${label}</option>`;
  return `${voiceTools()}<h2>음악과 목소리</h2><p class="section-desc">우리의 시간을 닮은 소리를 골라주세요.<br>목소리가 나올 때는 음악이 작아져요.</p>
    <section class="song-picks" aria-label="배경음악 세 곡"><h3>배경음악 세 곡 중 하나를 골라 보세요</h3><p>곡을 누르면 바로 들어볼 수 있어요.</p>${Object.entries(BUILTIN_MUSIC).map(([id, m]) => `<div class="song-pick ${project.music === id ? 'selected' : ''}"><button class="song-choose" data-song="${id}" aria-pressed="${project.music === id}"><span class="song-check">${project.music === id ? '✓' : '♪'}</span><span><b>${m.title}</b><small>${m.mood} 느낌</small></span></button><button class="song-listen" data-listen="${id}" aria-label="${m.title} ${songPreviewId === id ? '멈추기' : '들어보기'}">${songPreviewLabel(id)}</button></div>`).join('')}</section>
    <label class="field">배경음악<select id="musicSelect">${opt('none', '음악 없이, 담백하게')}${Object.entries(BUILTIN_MUSIC).map(([id, m]) => opt(id, `${m.title} · ${m.mood}`)).join('')}${opt('piano', '여섯 해의 순간 · 잔잔한 벨 멜로디')}${opt('upload', '내 음악 파일 사용하기')}</select></label>
    <div class="sound-card"><h3>나만의 배경음악</h3><p>사용할 수 있는 음악 파일을 넣어주세요.<br>짧은 음악은 영상 끝까지 반복돼요.</p><button class="outline" id="bgmUpload">♫ 음악 파일 고르기</button>${project.bgm ? `<div class="track-name">✓ ${esc(project.bgm.name)} <button class="text-button" id="removeBgm">삭제</button></div>` : ''}</div>
    <label class="field">배경음악 크기 <span id="volumeLabel">${Math.round(project.volume * 100)}%</span><div class="sound-card"><input id="volume" type="range" min="0" max="80" value="${project.volume * 100}" aria-label="배경음악 크기"></div></label>
    <p class="small-note">벨 멜로디는 이 앱이 직접 연주해요.<br>영상과 함께 들으려면 미리보기의 재생 버튼을 눌러 주세요.</p>
    ${numberSetting('musicOffset', '배경음악 시작 지점 (초)', 0, 600)}${numberSetting('voiceVolume', '목소리 크기 (1 = 원래 크기)', 0, 1.5, .1)}
    <details class="options"><summary>교사용 · 반 전체가 같은 음악으로 시작하기</summary><p class="small-note">위에서 배경음악을 고르거나 음악 파일을 넣은 뒤 아래 파일을 저장해 학생들에게 나눠 주세요. 학생은 ‘작업 불러오기’에서 이 파일을 골라 시작해요.</p><button class="outline" id="classScore" ${project.bgm || BUILTIN_MUSIC[project.music] ? '' : 'disabled'}>음악만 담은 학급 시작 파일 저장</button></details>`;
}

// ---------- 06 엔딩·저장 ----------
function endingStep() {
  const res = {'1080':'1920 × 1080', '480':'854 × 480'}[project.resolution] || '1280 × 720';
  const usesVideo = project.introMode === 'flow' && project.introVideo;
  return `${presetPanel()}<h2>마지막 인사</h2><p class="section-desc">사진이 천천히 사라지면, 마지막 인사가 나타나요.</p>
    <div class="photo-box ending-photo"><button data-photo="family">${project.family ? `<img src="${project.family}" alt="엔딩 사진">` : '<span class="upload-plus">＋</span><span>현재 함께 찍은 사진 1장 · 선택</span>'}</button>${project.family ? '<button class="remove" data-remove="family" aria-label="엔딩 사진 삭제">×</button>' : ''}</div>
    <label class="field ending-field">마지막 화면에 남길 말<input type="text" data-field="ending" maxlength="40" placeholder="함께해 주셔서 고맙습니다." value="${esc(project.ending)}"></label>
    <button type="button" class="outline ending-watch" id="endingWatch">▷ 엔딩 처음부터 보기</button>
    <ul class="checklist"><li>성장 사진<b>${photoCount()} / 12장</b></li><li>처음과 지금<b>${usesVideo ? '영상 사용' : '사진으로 재생'}</b></li>${project.includeFamily ? `<li>소중한 어른 사진<b>${activeAdults().filter(a => a.photo).length} / ${activeAdults().length}장</b></li>` : ''}<li>마음의 편지<b>${project.letter ? '작성 완료' : '아직 비어 있어요'}</b></li><li>내 목소리<b>${project.voice ? '준비 완료' : '사용 안 함'}</b></li></ul>
    ${settingSelect('resolution', '영상 해상도', [['480', '가볍게 · 854 × 480 (느린 태블릿)'], ['720', 'HD · 1280 × 720 (권장)'], ['1080', 'Full HD · 1920 × 1080']])}
    <button class="outline test-export" id="testOpening">첫 장면만 시험 저장</button>
    ${project.directed ? `<label class="field">엔딩 사진을 보여주는 시간<select id="tailHold">${[3, 4, 5].map(n => `<option ${n === project.tailSeconds ? 'selected' : ''}>${n}</option>`).join('')}</select>초</label>` : ''}
    <button class="primary" id="exportBtn">↓ 졸업영상 저장하기</button>
    <div class="finish-summary">${fmt(total)} · ${res} · Chrome·Edge는 WebM, Safari는 MP4로 저장돼요. 영상 길이만큼 시간이 걸려요. 저장하는 동안 이 탭을 열어 두고, 화면이 꺼지지 않게 해 주세요.</div>
    <p class="small-note">빈 사진 칸에는 기본 그림이 들어가요.<br>작업 파일을 저장하면 다른 기기에서도 이어 만들 수 있어요.</p>${stylePanel()}`;
}

// ---------- 화면 그리기 ----------
const STEP_VIEWS = [storyStep, growthStep, openingStep, letterStep, soundStep, endingStep];
function renderEditor() {
  if (step !== 4) stopSongPreview();
  updateTiming();
  const b = $('#editorBody'), opened = $$('#editorBody details[open] summary').map(e => e.textContent);
  $$('.steps button').forEach((btn, i) => btn.classList.toggle('active', i === step));
  b.innerHTML = STEP_VIEWS[step]();
  $$('#editorBody details').forEach(d => { if (opened.includes(d.querySelector('summary')?.textContent)) d.open = true; });
  $('.editor').classList.toggle('story-mode', step === 0);
  $('#nextStep').textContent = STEP_NEXT[step];
  $('#stepHelp').textContent = STEP_HELP[step];
  bindEditor();
}
function on(selector, event, handler) { const el = $(selector); if (el) el[event] = handler; }
function onAll(selector, event, handler) { $$(selector).forEach(el => el[event] = () => handler(el)); }
function refresh() { save(); renderEditor(); renderTimeline(); draw(); }

function bindEditor() {
  // 공통
  onAll('[data-field]', 'oninput', el => {
    project[el.dataset.field] = el.value; save();
    if (el.dataset.field === 'letter') { $('#letterCount').textContent = el.value.length + ' / 500자'; showLetterEnd(); }
    else draw();
  });
  onAll('[data-photo]', 'onclick', el => { photoTarget = el.dataset.photo; $('#photoInput').click(); });
  onAll('[data-remove]', 'onclick', el => { setPhoto(el.dataset.remove, null); loadImages(); refresh(); });
  onAll('[data-setting]', 'oninput', el => updateSetting(el));
  onAll('[data-setting]', 'onchange', async el => { updateSetting(el); try { await ensureFonts(); } catch (err) { toast(err.message); } renderEditor(); draw(); });
  on('#fontLicenses', 'onclick', showLicenses);
  on('#directedPreset', 'onchange', e => { project.directed = e.target.checked; refreshDirector(); });
  // 01
  onAll('[data-story]', 'onclick', el => {
    const kind = el.dataset.story;
    if (kind === 'sample') openDemo().then(opened => { if (opened) play(); });
    else if (kind === 'first') addNextGrowthPhoto();
    else setSceneEditor(kind);
  });
  // 02
  onAll('[data-grade]', 'onclick', el => { grade = Number(el.dataset.grade); selectedPhoto = grade * 2; pause(); renderEditor(); seek(composition.photoStarts[selectedPhoto]); });
  on('#nextEmptyPhoto', 'onclick', addNextGrowthPhoto);
  on('#caption', 'oninput', e => { project.captions[grade] = e.target.value; save(); draw(); });
  onAll('[data-pick]', 'onclick', el => { selectedPhoto = Number(el.dataset.pick); renderEditor(); pause(); seek(composition.photoStarts[selectedPhoto]); });
  on('#cropPhoto', 'onclick', () => openCrop(String(selectedPhoto)));
  on('#smilePhoto', 'onclick', () => openAlignment(String(selectedPhoto)));
  on('#photoCaption', 'oninput', e => { project.photoCaptions[selectedPhoto] = e.target.value; save(); draw(); });
  on('#photoDuration', 'oninput', e => { pause(); project.photoDurations[selectedPhoto] = Number(e.target.value); $('#photoSeconds').textContent = e.target.value + '초'; save(); renderTimeline(); seek(composition.photoStarts[selectedPhoto]); });
  on('#applyDuration', 'onclick', () => { project.photoDurations.fill(project.photoDurations[selectedPhoto]); save(); renderTimeline(); draw(); toast('사진 12장의 길이를 맞췄어요.'); });
  on('#quickCuts', 'onclick', () => { pause(); project.photoDurations = Direction.growthCutDurations(); project.singleGrowthPhotos = true; save(); renderTimeline(); renderEditor(); seek(composition.photoStarts[selectedPhoto]); toast('성장 사진 12장의 길이를 3~5초로 맞췄어요.'); });
  on('#swapPhotos', 'onclick', swapGradePhotos);
  // 03·04 사진 겹치기
  onAll('[data-mode]', 'onclick', el => { pause(); project[el.dataset.mode] = el.dataset.value; save(); renderEditor(); draw(); });
  onAll('[data-align]', 'onclick', el => openAlignment(el.dataset.align));
  onAll('[data-adult]', 'oninput', el => { pause(); project.adults[Number(el.dataset.adult)][el.dataset.prop] = el.value; save(); draw(); });
  for (const k of ['includeFamily', 'secondAdult']) on('#' + k, 'onchange', e => { pause(); project[k] = e.target.checked; refresh(); seek(composition.familyStart + project.familyDuration * .58); });
  onAll('[data-video]', 'onclick', el => { pause(); videoTarget = el.dataset.video; $('#videoInput').click(); });
  onAll('[data-delete-video]', 'onclick', el => { pause(); setVideo(el.dataset.deleteVideo, null); pruneVideos(); save(); renderEditor(); draw(); });
  onAll('[data-watch]', 'onclick', async el => {
    pause(); await prepareVideos().catch(e => toast(e.message));
    const key = el.dataset.watch;
    seek(key === 'introVideo' ? 2 : composition.familyStart + Number(key.slice(5)) * project.familyDuration / activeAdults().length + 2); play();
  });
  onAll('[data-scene]', 'onclick', async el => {
    pause(); await prepareVideos().catch(e => toast(e.message));
    if (el.dataset.scene === 'intro' && project.introMode === 'smile') { seek(0); play(); return; }
    seek(el.dataset.scene === 'intro' ? project.introDuration * .5 : composition.familyStart + project.familyDuration * .58);
  });
  // 04 편지
  on('#letterExample', 'onclick', () => { if (project.letter && !confirm('지금 쓴 편지를 예시로 바꿀까요?')) return; project.letter = EXAMPLE_LETTER; save(); renderEditor(); showLetterEnd(); });
  on('#recordBtn', 'onclick', toggleRecord);
  on('#voiceUpload', 'onclick', () => chooseAudio('voice'));
  on('#removeVoice', 'onclick', () => { pause(); project.voice = null; save(); renderEditor(); });
  on('#bridgeLine', 'oninput', e => { project.bridgeText = e.target.value; save(); draw(); });
  on('#recordBridge', 'onclick', () => recordingForScene('family'));
  on('#playBridge', 'onclick', () => { pause(); seek(composition.familyStart - 3); play(); });
  // 05 소리
  on('#voiceScene', 'onchange', e => { voiceSelection = e.target.value; renderEditor(); });
  on('#addSceneVoice', 'onclick', () => recordingForScene(voiceSelection));
  on('#listenScene', 'onclick', () => { const slot = sceneAudioSlots().find(s => s.key === voiceSelection); pause(); seek(slot.start); play(); });
  on('#removeSceneVoice', 'onclick', () => { delete project.sceneVoices[voiceSelection]; refreshDirector(); });
  on('#musicSelect', 'onchange', e => { pause(); stopSongPreview(); project.music = e.target.value; save(); if (BUILTIN_MUSIC[project.music]) { renderEditor(); previewSong(project.music); } else if (project.music === 'upload' && !project.bgm) chooseAudio('bgm'); else renderEditor(); });
  $$('[data-song]').forEach(b => b.onclick = () => { const id = b.dataset.song; pause(); project.music = id; save(); renderEditor(); if (songPreviewId !== id) previewSong(id); });
  $$('[data-listen]').forEach(b => b.onclick = () => { const id = b.dataset.listen; if (songPreviewId === id) stopSongPreview(); else { pause(); previewSong(id); } });
  on('#bgmUpload', 'onclick', () => chooseAudio('bgm'));
  on('#removeBgm', 'onclick', () => { pause(); project.bgm = null; project.music = 'none'; save(); renderEditor(); });
  on('#volume', 'oninput', e => { project.volume = Number(e.target.value) / 100; $('#volumeLabel').textContent = e.target.value + '%'; soundSession?.update(time); save(); });
  on('#classScore', 'onclick', saveClassStarter);
  // 06 엔딩·저장
  on('#endingWatch', 'onclick', () => { pause(); seek(composition.endingStart); play(); });
  on('[data-field="ending"]', 'onfocus', () => { pause(); seek(composition.endingStart + project.endingDuration * .82); });
  on('#testOpening', 'onclick', () => exportVideo(true));
  on('#tailHold', 'onchange', e => { project.tailSeconds = Number(e.target.value); if (project.endingDuration < project.tailSeconds + 1) project.endingDuration = project.tailSeconds + 1; refreshDirector(); });
  on('#exportBtn', 'onclick', () => exportVideo());
}
function updateSetting(el) {
  pause();
  project[el.dataset.setting] = el.type === 'number' ? Number(el.value) : el.value;
  StudioModel.normalize(project); save(); renderTimeline(); draw();
}
function refreshDirector() { pause(); save(); renderEditor(); renderTimeline(); seek(Math.min(time, total)); }
// 편지를 쓰는 동안 미리보기는 방금 쓴 글이 있는 마지막 쪽을 보여 줍니다.
function showLetterEnd() {
  if (playing) return;
  const pages = letterPageCount();
  seek(composition.letterStart + (pages - 1 + .5) / pages * project.letterDuration);
}
function swapGradePhotos() {
  const a = grade * 2, c = a + 1;
  for (const k of ['photos', 'photoDurations', 'photoCaptions']) [project[k][a], project[k][c]] = [project[k][c], project[k][a]];
  [project.edits[a], project.edits[c]] = [project.edits[c], project.edits[a]];
  [project.facePoints[a], project.facePoints[c]] = [project.facePoints[c], project.facePoints[a]];
  if (grade === 0 && !project.beforePhoto) delete project.facePoints.beforePhoto;
  if (grade === 5 && !project.nowPhoto) delete project.facePoints.nowPhoto;
  refresh();
}
function saveClassStarter() {
  const builtin = !!BUILTIN_MUSIC[project.music];
  if (!builtin && !project.bgm) return;
  const blank = newProject();
  Object.assign(blank, {music:builtin ? project.music : 'upload', bgm:builtin ? null : project.bgm, musicOffset:project.musicOffset, volume:project.volume});
  download(new Blob([JSON.stringify(blank)], {type:'application/json'}), '졸업영화_학급시작_음악.json');
  toast('학생은 ‘작업 불러오기’에서 이 파일을 골라 시작해요.');
}

// ---------- 단계 이동 ----------
function changeStep(n) {
  if (recording()) return toast('녹음을 마친 뒤 이동해 주세요.');
  step = n; renderEditor();
  if (n === 1) { pause(); seek(composition.photoStarts[selectedPhoto]); }
  if (n === 2) { pause(); seek(0); }
  if (n === 3) { pause(); showLetterEnd(); }
  if (n === 5) { pause(); seek(composition.endingStart + project.endingDuration * .82); }
}
function setSceneEditor(kind, index = 0) {
  if (mediaBusy || exporting || recording()) return;
  pause();
  if (kind === 'grade') { grade = index; selectedPhoto = grade * 2; }
  changeStep({intro:2, grade:1, family:3, letter:3, ending:5}[kind]);
  const scene = composition.scenes.find(s => s.kind === kind && (kind !== 'grade' || s.index === index));
  if (scene && kind !== 'letter') seek(scene.start + (kind === 'ending' ? scene.duration * .82 : 0));
  const body = $('#editorBody'); body.scrollTop = 0;
  if (kind === 'family') body.querySelector('.meeting-section')?.scrollIntoView({block:'nearest'});
  if (matchMedia('(max-width:830px)').matches && kind !== 'family') $('.editor').scrollIntoView({block:'start'});
}
function addNextGrowthPhoto() {
  if (mediaBusy || exporting || recording()) return;
  const index = project.photos.findIndex(photo => !photo);
  if (index < 0) { setSceneEditor('grade', grade); return; }
  setSceneEditor('grade', Math.floor(index / 2));
  selectedPhoto = index; photoTarget = String(index);
  renderEditor(); seek(composition.photoStarts[index]);
  $('#photoInput').click();
}

// ---------- 장면 타임라인 ----------
function renderTimeline() {
  updateTiming();
  const current = chapterAt(time), tl = $('#timeline');
  tl.style.gridTemplateColumns = `repeat(${composition.scenes.length},minmax(65px,1fr))`;
  tl.innerHTML = composition.scenes.map((s, i) => {
    const src = s.kind === 'intro' ? (beforePhoto() || sceneStills[0]) : s.kind === 'grade' ? (project.photos[s.index * 2] || project.photos[s.index * 2 + 1] || sceneStills[s.index]) : s.kind === 'family' ? project.adults[0].photo : s.kind === 'ending' ? project.family : null;
    const icon = {letter:'✉', family:'◎', intro:'↔'}[s.kind] || '◇';
    return `<button class="chapter ${i === current ? 'active' : ''}" data-chapter="${i}" data-kind="${s.kind}" aria-label="${s.title} 편집"><span class="chapter-thumb">${src ? `<img src="${src}" alt="">` : icon}</span><b>${s.title}</b><small>${fmt(s.start)} · ${s.duration}초</small></button>`;
  }).join('');
  onAll('[data-chapter]', 'onclick', el => { const scene = composition.scenes[Number(el.dataset.chapter)]; setSceneEditor(scene.kind, scene.index); });
}

// ---------- 대화상자 ----------
function makeDialog(title, body) {
  const d = document.createElement('dialog'); d.className = 'wide-dialog';
  d.innerHTML = `<div class="modal-heading"><h2>${title}</h2><button class="outline" data-close>닫기 ×</button></div>${body}`;
  document.body.append(d);
  d.querySelector('[data-close]').onclick = () => d.close();
  d.onclose = () => d.remove();
  return d;
}
function confirmLocal(message) {
  return new Promise(resolve => {
    const d = makeDialog('확인해 주세요', `<p>${esc(message)}</p><div class="button-row"><button class="outline" id="no">취소</button><button class="primary" id="yes">계속하기</button></div>`);
    let answer = false;
    d.querySelector('#yes').onclick = () => { answer = true; d.close(); };
    d.querySelector('#no').onclick = () => d.close();
    d.addEventListener('close', () => resolve(answer));
    d.showModal();
  });
}
function showLicenses() {
  makeDialog('글꼴과 사용 허가', `<p>아래 8종은 SIL Open Font License로 배포되는 글꼴이에요. 웹용(WOFF2) 파일과 허가문을 앱에 함께 넣었고, 외부 글꼴 서버에 접속하지 않아요.</p>${FONT_CATALOG.map(f => `<p><b>${f.label}</b> · ${f.description}<br><a href="fonts/${f.license}" download>원문 허가문 저장</a></p>`).join('')}`).showModal();
}

// 왼쪽 눈 → 오른쪽 눈 → 입 중심을 짚어 얼굴 위치를 맞춥니다.
function openAlignment(key) {
  pause();
  const im = imageOf(assetSource(key));
  if (!im) return toast('먼저 사진을 넣어주세요.');
  let points = (project.facePoints[key] || []).map(p => [...p]), index = 0;
  const labels = ['사진 왼쪽 눈', '사진 오른쪽 눈', '입 중심'], gradeSmile = /^\d+$/.test(key);
  const d = makeDialog(gradeSmile ? '미소 지을 얼굴 짚기' : '두 눈과 입 위치 맞추기', `<p>사진에 보이는 <b>왼쪽 눈 → 오른쪽 눈 → 입 중심</b> 순서로 누르세요.<br>세 점을 기준으로 이 기기에서 얼굴 위치와 선택한 표정 효과를 적용해요.</p><div class="button-row">${labels.map((l, i) => `<button class="outline" data-point="${i}">${i + 1}. ${l}</button>`).join('')}</div><canvas id="alignCanvas" width="760" height="520" aria-label="얼굴 위치를 누르는 사진"></canvas><p id="alignStatus"></p><div class="button-row"><button class="outline" id="resetPoints">다시 찍기</button><button class="primary" id="applyPoints">이 위치로 맞추기</button></div>`);
  d.showModal();
  const c = d.querySelector('canvas'), cx = c.getContext('2d'), scale = Math.min(740 / im.width, 500 / im.height), w = im.width * scale, h = im.height * scale, x = (760 - w) / 2, y = (520 - h) / 2;
  function paint() {
    cx.fillStyle = '#10151c'; cx.fillRect(0, 0, 760, 520); cx.drawImage(im, x, y, w, h);
    points.forEach((p, i) => {
      if (!p) return;
      cx.fillStyle = ['#6bd8cb', '#ffcc76', '#fe8b9e'][i]; cx.beginPath(); cx.arc(x + p[0] * w, y + p[1] * h, 7, 0, Math.PI * 2); cx.fill();
      cx.font = 'bold 18px sans-serif'; cx.fillText(String(i + 1), x + p[0] * w + 10, y + p[1] * h - 8);
    });
    d.querySelectorAll('[data-point]').forEach((b, i) => b.classList.toggle('selected', i === index));
    const valid = StudioModel.validPoints(points);
    d.querySelector('#applyPoints').disabled = !valid;
    d.querySelector('#alignStatus').textContent = valid ? '준비됐어요. 아래 버튼을 눌러 적용하세요.' : `${labels[index]} 위치를 찍어주세요. 두 눈은 왼쪽부터, 입은 눈 아래에 있어야 해요.`;
  }
  c.onpointerdown = e => {
    const r = c.getBoundingClientRect(), px = ((e.clientX - r.left) * 760 / r.width - x) / w, py = ((e.clientY - r.top) * 520 / r.height - y) / h;
    if (px < 0 || px > 1 || py < 0 || py > 1) return;
    points[index] = [px, py]; index = Math.min(2, index + 1); paint();
  };
  d.querySelectorAll('[data-point]').forEach(b => b.onclick = () => { index = Number(b.dataset.point); paint(); });
  d.querySelector('#resetPoints').onclick = () => { points = []; index = 0; paint(); };
  d.querySelector('#applyPoints').onclick = () => {
    if (!StudioModel.validPoints(points)) return;
    project.facePoints[key] = points;
    if (gradeSmile) project.edits[key].effect = 'smile';
    save(); d.close(); renderEditor();
    const start = gradeSmile ? composition.photoStarts[Number(key)] : key.startsWith('adult') ? composition.familyStart : 0;
    if (gradeSmile || (!key.startsWith('adult') && project.introMode === 'smile')) { seek(start); play(); }
    else seek(start + (key.startsWith('adult') ? project.familyDuration * .60 : project.introDuration * .5));
  };
  paint();
}

function openCrop(key) {
  pause();
  if (!assetSource(key)) return toast('먼저 사진을 넣어주세요.');
  const draft = {...project.edits[key]}, at = composition.photoStarts[Number(key)] || 0;
  const d = makeDialog('사진 꾸미기', `<canvas id="cropPreview" width="800" height="450"></canvas><div class="field-row"><label class="field">사진 크기<select data-edit="fit"><option value="contain">전체 보이기</option><option value="cover">화면 채우기</option></select></label><label class="field">움직임<select data-edit="effect"><option value="none">움직임 없이</option>${project.facePoints[key] ? '<option value="smile">미소 짓기</option>' : ''}<option value="zoom">천천히 확대</option><option value="pan">천천히 옆으로</option></select></label><label class="field">스티커<select data-edit="sticker">${['', '★', '♥', '✦', '♪'].map(x => `<option value="${x}">${x || '없음'}</option>`).join('')}</select></label></div>${[['zoom', '확대', 1, 2.5], ['x', '좌우 위치', -1, 1], ['y', '상하 위치', -1, 1]].map(([k, l, min, max]) => `<label class="field">${l}<input type="range" data-edit="${k}" min="${min}" max="${max}" step=".01" value="${draft[k]}"></label>`).join('')}<div class="button-row"><button class="outline" id="rotatePhoto">90° 회전</button><button class="primary" id="applyCrop">사진에 적용</button></div>`);
  d.showModal();
  // 미리보기 화면에 잠시 그려 옮겨 온 뒤, 원래 화면으로 되돌립니다.
  function paint() {
    const saved = project.edits[key];
    project.edits[key] = draft; draw(at);
    d.querySelector('canvas').getContext('2d').drawImage(canvas, 0, 0, 800, 450);
    project.edits[key] = saved; draw();
  }
  d.querySelectorAll('[data-edit]').forEach(e => { e.value = draft[e.dataset.edit]; e.oninput = () => { draft[e.dataset.edit] = e.type === 'range' ? Number(e.value) : e.value; paint(); }; });
  d.querySelector('#rotatePhoto').onclick = () => { draft.rotation = (draft.rotation + 90) % 360; paint(); };
  d.querySelector('#applyCrop').onclick = () => { project.edits[key] = draft; save(); d.close(); seek(at); };
  paint();
}

function recordingForScene(key) {
  const slot = sceneAudioSlots().find(s => s.key === key);
  if (!slot) return;
  pause();
  const owner = project, limit = slot.end - slot.start;
  const d = makeDialog(slot.title + ' 목소리', `<p>한 문장을 들려주세요. 이 장면에는 최대 ${limit}초가 들어가요.</p><p id="micStatus" role="status">준비되면 녹음을 눌러주세요.</p><div class="button-row"><button class="primary" id="sceneRecord">녹음 시작</button><button class="outline" id="sceneImport">음성 파일 고르기</button></div><input type="file" id="sceneAudioFile" accept="audio/*" hidden>`);
  const start = d.querySelector('#sceneRecord'), status = d.querySelector('#micStatus'), picker = d.querySelector('#sceneAudioFile'), importer = d.querySelector('#sceneImport');
  let stream, mic, timer, cancelled = false;
  const release = () => { clearInterval(timer); stream?.getTracks().forEach(track => track.stop()); };
  const storeAsset = asset => { if (cancelled || owner !== project) return; owner.sceneVoices[key] = asset; save(); d.close(); renderEditor(); toast('장면에 목소리를 넣었어요.'); };
  d.addEventListener('close', () => { cancelled = true; if (mic?.state === 'recording') mic.stop(); release(); });
  importer.onclick = () => picker.click();
  picker.onchange = async () => {
    const f = picker.files[0]; if (!f) return;
    if (f.size > AUDIO_LIMIT_MB * 1024 * 1024) { status.textContent = `${AUDIO_LIMIT_MB}MB 이하의 음성 파일을 골라주세요.`; return; }
    start.disabled = importer.disabled = true; let ac;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const buffer = await ac.decodeAudioData(await f.arrayBuffer());
      const data = (await dataURL(f)).replace(/^data:[^;]*;/, 'data:audio/x-local;');
      storeAsset({data, name:f.name, duration:buffer.duration});
    } catch { status.textContent = '이 음성을 읽지 못했어요. MP3나 WAV 파일로 시도해 주세요.'; }
    finally { if (ac) await ac.close(); start.disabled = importer.disabled = false; }
  };
  start.onclick = async () => {
    if (mic?.state === 'recording') { mic.stop(); return; }
    start.disabled = importer.disabled = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (cancelled) { release(); return; }
      mic = new MediaRecorder(stream); const chunks = [];
      mic.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      const began = performance.now();
      mic.onstop = async () => {
        release(); if (cancelled) return;
        start.disabled = true;
        try { const blob = new Blob(chunks, {type:mic.mimeType}); storeAsset({data:await dataURL(blob), name:slot.title + ' 녹음', duration:(performance.now() - began) / 1000}); }
        catch { status.textContent = '녹음을 저장하지 못했어요. 다시 시도해 주세요.'; start.disabled = importer.disabled = false; }
      };
      mic.start(); start.disabled = false; start.textContent = '녹음 마치기'; status.textContent = '녹음 중…';
      timer = setInterval(() => { const elapsed = (performance.now() - began) / 1000; status.textContent = '녹음 중 ' + fmt(elapsed) + ' / ' + fmt(limit); if (elapsed >= limit && mic.state === 'recording') mic.stop(); }, 200);
    } catch { release(); status.textContent = '마이크를 사용할 수 없어요. 음성 파일을 고를 수 있어요.'; start.disabled = importer.disabled = false; }
  };
  d.showModal();
}

async function showPrivacy() {
  if (recording()) return toast('녹음을 마친 뒤 열어주세요.');
  if (mediaBusy || exporting) return;
  pause();
  const d = makeDialog('저장과 개인정보', `<div class="privacy-badge">사진·영상·음성·편지·얼굴 위치를 서버로 보내지 않아요</div><p>사진 고르기부터 영상 만들기까지 모든 작업이 이 기기의 브라우저 안에서 이루어져요. 로그인, 광고, 방문 분석, 외부 서비스 연결을 앱에 넣지 않았어요.</p><h3>기본은 임시 작업</h3><p>지금 작업은 메모리에만 있어요. 탭을 닫거나 새로고침하면 사라질 수 있으니 <b>작업 파일 저장</b>으로 내려받아 주세요.</p><label class="toggle-row"><input type="checkbox" id="localSaveOpt" ${localSaving ? 'checked' : ''}>이 기기에 자동 저장하기 (선택)</label><p>선택한 경우에만 이 브라우저의 저장 공간에 보관해요. 공용 컴퓨터에서는 켜지 않는 것을 권해요. 이전 작업도 아래 버튼을 눌러야 불러와요.</p><div class="button-row"><button class="outline" id="loadLocal">이 기기에 저장한 작업 불러오기</button><button class="outline danger" id="deleteLocal">이 기기에 저장한 작업 지우기</button></div><button class="outline" id="newSession">현재 임시 작업 비우기</button><h3>기억해 주세요</h3><p>내려받은 영상·작업 파일은 브라우저 저장 삭제로 지워지지 않아요. 다운로드 폴더와 기기의 클라우드 동기화는 직접 관리해 주세요.<br>웹페이지를 열 때 호스팅 서비스가 IP 등 접속 기록을 남길 수 있어요. 학생 작품 파일은 앱이 전송하지 않아요.</p>`);
  d.showModal();
  d.querySelector('#localSaveOpt').onchange = async e => { localSaving = e.target.checked; clearTimeout(saveTimer); if (localSaving) { save(); await persistLocal(); } storageStatus(); };
  d.querySelector('#loadLocal').onclick = async () => {
    try {
      const value = await readLocal();
      if (!value) return toast('이 기기에 저장한 작업이 없어요.');
      const restored = validate(value);
      if (dirty && !await confirmLocal('현재 작업을 기기에 저장된 작업으로 바꿀까요?')) return;
      await replaceProject(restored); dirty = false; d.close(); toast('이 기기에 저장한 작업을 불러왔어요.');
    } catch { toast('기기 저장을 읽지 못했어요. 작업 파일로 불러와 주세요.'); }
  };
  d.querySelector('#deleteLocal').onclick = async () => {
    if (!await confirmLocal('이 브라우저에 저장된 작업을 영구히 지울까요? 현재 화면의 작업과 내려받은 파일은 남아요.')) return;
    try { await deleteLocal(); d.querySelector('#localSaveOpt').checked = false; storageStatus(); toast('이 브라우저에 저장된 작업을 지웠어요.'); }
    catch { toast('다른 작업 탭을 닫은 뒤 다시 지워주세요.'); }
  };
  d.querySelector('#newSession').onclick = async () => {
    if (!await confirmLocal('현재 화면의 임시 작업을 비울까요? 저장하지 않은 내용은 복구할 수 없어요.')) return;
    localSaving = false; clearTimeout(saveTimer); step = 0;
    await replaceProject(newProject()); dirty = false; storageStatus(); d.close();
  };
}

// ---------- 작업 바꾸기 ----------
async function replaceProject(next) {
  pause(); project = next;
  pruneVideos(); await loadImages();
  renderEditor(); renderTimeline(); seek(0);
  ensureFonts().then(() => draw()).catch(e => toast(e.message));
}
// 예시 그림은 이 기기에서 직접 그립니다. 실제 학생 사진은 들어 있지 않아요.
async function openDemo() {
  if (recording()) { toast('녹음을 먼저 마쳐주세요.'); return false; }
  if ((photoCount() || project.letter) && !confirm('현재 작업을 예시로 바꿀까요? 필요하면 작업 파일을 먼저 저장해 주세요.')) return false;
  const p = newProject();
  Object.assign(p, {
    name:'김하루', school:'우리초등학교', letter:EXAMPLE_LETTER, music:'piano',
    photos:Array.from({length:12}, (_, i) => sceneStills[[0,1,1,2,2,4,3,1,4,2,5,0][i]]),
    captions:['제 자리에서 창문이 보였어요.', '빌려 준 색연필은 아직 제 필통에 있어요.', '피구공이 오면 눈부터 감았는데요.', '책 속에 낙엽을 넣어 둔 걸 잊고 있었어요.', '한 바퀴만 더, 하고 뛰었어요.', '복도 끝까지 이렇게 짧았나 싶어요.'],
    beforePhoto:illustratedPortrait(0, '#b18c50'), nowPhoto:illustratedPortrait(1, '#6b8199'), family:illustratedGroup(),
    includeFamily:true, secondAdult:true, bridgeText:'엄마, 아빠, 내 입학식 날 기억나?', introMode:'dissolve', familyMode:'overlap',
    ending:'졸업식 날에도 뒤돌아볼게. 그때 찍어 줘.'
  });
  p.adults[0].photo = illustratedPortrait(2, '#a96e58'); p.adults[0].memory = '친구들과 운동장에서 노는 걸 좋아했어요.';
  p.adults[1].photo = illustratedPortrait(3, '#586f6c');
  for (const k of ['beforePhoto', 'nowPhoto', 'adult0', 'adult1']) p.facePoints[k] = [[260 / 600, 270 / 600], [340 / 600, 270 / 600], [.5, 334 / 600]];
  await replaceProject(p); save();
  toast('예시 작품을 열었어요.');
  return true;
}

// ---------- 파일 넣기 ----------
// 파일을 처리하는 동안에는 다른 버튼을 잠시 막습니다.
function fileInput(id, handler) {
  const input = $('#' + id);
  input.onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (mediaBusy || exporting || recording()) return toast('진행 중인 작업을 마친 뒤 파일을 넣어주세요.');
    pause(); mediaBusy = true; $('header').inert = true; $('.editor').inert = true;
    try { await handler(f); } finally { mediaBusy = false; $('header').inert = false; $('.editor').inert = false; }
  };
}
function chooseAudio(target) { audioTarget = target; $('#audioInput').click(); }
fileInput('photoInput', async f => {
  if (f.size > PHOTO_LIMIT_MB * 1024 * 1024) return toast(`사진은 ${PHOTO_LIMIT_MB}MB 이하로 골라주세요.`);
  try {
    const raw = await dataURL(f);
    const im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = rej; x.src = raw; });
    const c = document.createElement('canvas'), scale = Math.min(1, 1600 / Math.max(im.width, im.height));
    c.width = Math.round(im.width * scale); c.height = Math.round(im.height * scale);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    setPhoto(photoTarget, c.toDataURL('image/jpeg', .88));
    await loadImages();
    const growth = /^\d+$/.test(String(photoTarget));
    if (growth) { selectedPhoto = Number(photoTarget); grade = Math.floor(selectedPhoto / 2); }
    save(); renderEditor(); renderTimeline();
    if (growth) seek(composition.photoStarts[selectedPhoto]); else draw();
    toast('추억 한 장을 담았어요.');
  } catch { toast('이 사진을 열 수 없어요. JPG나 PNG로 다시 골라주세요.'); }
});
fileInput('audioInput', async f => {
  if (f.size > AUDIO_LIMIT_MB * 1024 * 1024) return toast(`음악·음성 파일은 ${AUDIO_LIMIT_MB}MB 이하로 골라주세요.`);
  try {
    const AC = window.AudioContext || window.webkitAudioContext, ac = new AC();
    let buf;
    try { buf = await ac.decodeAudioData(await f.arrayBuffer()); } finally { await ac.close(); }
    project[audioTarget] = {data:await dataURL(f), name:f.name, duration:buf.duration};
    if (audioTarget === 'bgm') project.music = 'upload';
    save(); renderEditor();
    toast(audioTarget === 'voice' && buf.duration > project.letterDuration ? `음성이 길어 앞 ${project.letterDuration}초만 영상에 들어가요.` : '소리를 담았어요.');
  } catch { toast('재생 가능한 MP3·WAV 파일로 다시 골라주세요.'); }
});
fileInput('videoInput', async f => {
  if (f.size > VIDEO_LIMIT_MB * 1024 * 1024) return toast(`영상은 ${VIDEO_LIMIT_MB}MB 이하 파일로 골라주세요.`);
  toast('영상을 확인하고 있어요…');
  try {
    const data = (await dataURL(f)).replace(/^data:[^;]*;/, 'data:' + (f.name.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4') + ';');
    const asset = {data, name:f.name, duration:0};
    asset.duration = (await mediaFromAsset(asset)).video.duration;
    setVideo(videoTarget, asset); save(); renderEditor();
    seek(videoTarget === 'introVideo' ? 3 : composition.familyStart + 3 + Number(videoTarget.slice(5)) * (project.familyDuration / activeAdults().length));
    toast('영상을 넣었어요. 재생 버튼으로 확인해 보세요.');
  } catch (e) { toast(e.message); }
  finally { pruneVideos(); }
});
fileInput('projectInput', async f => {
  if (f.size > PROJECT_LIMIT_MB * 1024 * 1024) return toast(`작업 파일이 너무 커요. ${PROJECT_LIMIT_MB}MB 이하 파일을 사용해 주세요.`);
  try {
    const p = validate(JSON.parse(await f.text()));
    if (!confirm('현재 작업을 저장한 파일의 내용으로 바꿀까요?')) return;
    await replaceProject(p); save(); toast('작업을 불러왔어요.');
  } catch (e) { toast(e.message || '작업 파일을 확인해 주세요.'); }
});

// ---------- 상단·재생 버튼 ----------
$$('.steps button').forEach(b => b.onclick = () => changeStep(Number(b.dataset.step)));
$('#nextStep').onclick = () => changeStep((step + 1) % 6);
$('#playBtn').onclick = () => playing ? pause() : play();
$('#scrub').oninput = e => { pause(); seek(Number(e.target.value)); };
$('#fullBtn').onclick = () => {
  const full = canvas.requestFullscreen || canvas.webkitRequestFullscreen;
  if (!full) return toast('이 기기에서는 전체 화면을 지원하지 않아요.');
  Promise.resolve(full.call(canvas)).catch(() => toast('전체 화면을 지원하지 않는 환경이에요.'));
};
$('#demoBtn').onclick = openDemo;
$('#privacyBtn').onclick = showPrivacy;
$('#importBtn').onclick = () => $('#projectInput').click();
$('#backupBtn').onclick = () => { download(new Blob([JSON.stringify(project)], {type:'application/json'}), fileName() + '_작업.json'); dirty = false; toast('작업 파일을 내려받았어요. 사진과 음성이 포함되므로 개인 폴더에 보관하세요.'); };
$('#cancelExport').onclick = () => { exportCancelled = true; };
$('#exportDialog').addEventListener('cancel', e => { e.preventDefault(); exportCancelled = true; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && exporting) { exportCancelled = true; toast('다른 탭으로 이동하거나 화면이 꺼져 영상 저장을 취소했어요. 이 탭을 연 상태에서 다시 저장해 주세요.'); }
  else if (document.hidden && playing) pause();
});
window.addEventListener('beforeunload', e => { if (dirty || exporting || recording()) { e.preventDefault(); e.returnValue = ''; } });

// ---------- 시작 ----------
project = newProject();
renderEditor(); renderTimeline(); draw(); storageStatus();
ensureFonts().then(() => draw()).catch(e => toast(e.message));
