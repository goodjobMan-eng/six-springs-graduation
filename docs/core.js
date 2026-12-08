'use strict';
// 상태, 작업 파일, 사진·영상·소리, 재생, 영상 저장을 담당합니다.
// 모든 처리는 이 브라우저 안에서만 이루어지며 어떤 서버로도 보내지 않습니다.

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const canvas = $('#film'), ctx = canvas.getContext('2d');
const imageCache = new Map(), videoCache = new Map();
const VIDEO_LIMIT_MB = 50, PHOTO_LIMIT_MB = 20, AUDIO_LIMIT_MB = 30, PROJECT_LIMIT_MB = 350;

let project, composition, total = 0;
let step = 0, grade = 0, selectedPhoto = 0, time = 0;
let playing = false, exporting = false, raf = 0, playStarted = 0, baseTime = 0, playGeneration = 0, soundSession = null;
let photoTarget = '0', audioTarget = 'bgm', videoTarget = 'introVideo';
let recorder = null, recordStream = null, recordChunks = [], recordInterval = 0, recordSeconds = 0;
let exportRecorder = null, exportCancelled = false, toastTimer = 0, mediaBusy = false;

// ---------- 작은 도구 ----------
function esc(v) { return String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function durText(t) { const s = Math.round(t), m = Math.floor(s / 60), r = s % 60; return '약 ' + (m ? m + '분' + (r ? ' ' : '') : '') + (r || !m ? r + '초' : ''); }
function fmt(t) { return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); }
function toast(s) { const el = $('#toast'); el.textContent = s; el.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('visible'), 4500); }
function photoCount() { return project.photos.filter(Boolean).length; }
function dataURL(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); }); }
function download(blob, name) { const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
function fileName() { return (project.name || '나의').replace(/[\\/:*?"<>|]/g, '_') + '_졸업영화'; }
function recording() { return recorder?.state === 'recording'; }

// ---------- 작업 데이터 ----------
const IMAGE_DATA = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const AUDIO_DATA = /^data:(audio\/[\w.+-]+|video\/webm|application\/octet-stream)(;\s?codecs=[\w.,-]+)?;base64,[A-Za-z0-9+/]+={0,2}$/;
const VIDEO_DATA = /^data:video\/(mp4|webm);base64,[A-Za-z0-9+/]+={0,2}$/;
function validPhoto(v) { return typeof v === 'string' && IMAGE_DATA.test(v) ? v : null; }
function validAudio(v, fallbackName) { return v && typeof v.data === 'string' && AUDIO_DATA.test(v.data) ? {data:v.data, name:String(v.name || fallbackName).slice(0, 150), duration:Number(v.duration) || 0} : null; }
function validVideo(v) { return v && typeof v.data === 'string' && VIDEO_DATA.test(v.data) ? {data:v.data, name:String(v.name || '영상').slice(0, 150), duration:Number(v.duration) || 0} : null; }

// 앱에 들어 있는 배경음악 세 곡. 고를 때만 이 기기로 불러옵니다.
const BUILTIN_MUSIC = {
  bright:{title:'우리반의 하루', mood:'밝은'},
  calm:{title:'여섯 해의 하루', mood:'잔잔한'},
  moving:{title:'처음 학교 온 날', mood:'뭉클한'}
};
const MUSIC_CHOICES = ['none', ...Object.keys(BUILTIN_MUSIC), 'piano', 'upload'];
const musicData = {}, musicLoading = {};
function registerMusic(id, data) { if (BUILTIN_MUSIC[id]) musicData[id] = data; }
function loadBuiltinMusic(id) {
  if (musicData[id]) return Promise.resolve(musicData[id]);
  return musicLoading[id] ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = `music/${id}.js?v=1`;
    s.onload = () => musicData[id] ? ok(musicData[id]) : fail(Error('음악을 불러오지 못했어요.'));
    s.onerror = () => { delete musicLoading[id]; s.remove(); fail(Error('음악을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.')); };
    document.head.append(s);
  });
}

function newProject() {
  const p = StudioModel.normalize({
    version:3, includeFamily:false, beforePhoto:null, nowPhoto:null, introVideo:null,
    adults:[{label:'엄마', photo:null, era:'child', memory:'', video:null}, {label:'아빠', photo:null, era:'child', memory:'', video:null}],
    secondAdult:false, name:'', school:'', recipient:'부모님께', letter:'', ending:'함께 걸어 주셔서 고맙습니다.',
    photos:Array(12).fill(null), family:null, captions:Array(6).fill(''), music:'none', volume:.22, bgm:null, voice:null
  });
  return Object.assign(p, {
    directed:true, transition:'sequence', titleFont:'gowunbatang', letterFont:'gowunbatang', bridgeText:'', tailSeconds:4,
    sceneVoices:{}, photoDurations:Direction.growthCutDurations(), singleGrowthPhotos:true,
    introDuration:12, letterDuration:40, endingDuration:12
  });
}

// 불러온 작업 파일은 정해진 형식만 받아들입니다.
function validate(p) {
  if (!p || ![1, 2, 3].includes(p.version) || !Array.isArray(p.photos) || p.photos.length !== 12) throw Error('작업 파일 형식이 맞지 않아요.');
  const out = newProject();
  for (const k of ['name', 'school', 'recipient', 'letter', 'ending']) out[k] = String(p[k] || '').slice(0, k === 'letter' ? 500 : 60);
  out.photos = p.photos.map(validPhoto);
  for (const k of ['family', 'beforePhoto', 'nowPhoto']) out[k] = validPhoto(p[k]);
  out.captions = Array.from({length:6}, (_, i) => String(p.captions?.[i] || '').slice(0, 45));
  out.music = MUSIC_CHOICES.includes(p.music) ? p.music : 'none';
  out.volume = Math.max(0, Math.min(.8, Number(p.volume) || 0));
  out.bgm = validAudio(p.bgm, '배경음악');
  out.voice = validAudio(p.voice, '음성');
  out.includeFamily = p.includeFamily !== false;
  out.secondAdult = p.secondAdult === true;
  out.introVideo = validVideo(p.introVideo);
  out.adults = out.adults.map((a, i) => {
    const raw = p.adults?.[i] || {};
    return {label:String(raw.label || a.label).slice(0, 12), photo:validPhoto(raw.photo), era:raw.era === 'current' ? 'current' : 'child', memory:String(raw.memory || '').slice(0, 70), video:validVideo(raw.video)};
  });
  StudioModel.normalize(out, p);
  out.directed = p.directed === true;
  out.singleGrowthPhotos = p.singleGrowthPhotos === true;
  out.bridgeText = String(p.bridgeText || '').slice(0, 70);
  out.tailSeconds = StudioModel.clamp(p.tailSeconds, 3, 5, 4);
  out.sceneVoices = {};
  for (const key of ['intro', 'family', 'ending', ...Array.from({length:6}, (_, i) => 'grade' + i)]) {
    const item = p.sceneVoices?.[key];
    if (item && typeof item.data === 'string' && item.data.length <= 43e6) {
      const asset = validAudio(item, '장면 목소리');
      if (asset) out.sceneVoices[key] = {...asset, name:asset.name.slice(0, 100), duration:StudioModel.clamp(item.duration, 0, 600, 0)};
    }
  }
  return out;
}

function updateTiming() {
  StudioModel.normalize(project);
  composition = StudioModel.timeline(project);
  total = composition.total;
  $('#scrub').max = total;
  $('.duration').textContent = fmt(total);
  $('#exportProgress').max = total;
  $('#exportDuration').textContent = durText(total);
}
function chapterAt(t) { const s = composition.scenes; for (let i = s.length - 1; i >= 0; i--) if (t >= s[i].start) return i; return 0; }

const beforePhoto = () => project.beforePhoto || project.photos[0];
const nowPhoto = () => project.nowPhoto || project.photos[11];
const activeAdults = () => project.adults.slice(0, project.secondAdult ? 2 : 1);
function photoSource(key) {
  key = String(key);
  if (/^\d+$/.test(key)) return project.photos[Number(key)];
  if (key === 'beforePhoto') return beforePhoto();
  if (key === 'nowPhoto') return nowPhoto();
  if (key.startsWith('adult')) return project.adults[Number(key.slice(5))].photo;
  return project[key];
}
function ownPhoto(key) { return key.startsWith('adult') ? project.adults[Number(key.slice(5))].photo : project[key]; }
function setPhoto(key, value) {
  key = String(key);
  if (/^\d+$/.test(key)) project.photos[Number(key)] = value;
  else if (key.startsWith('adult')) project.adults[Number(key.slice(5))].photo = value;
  else if (['family', 'beforePhoto', 'nowPhoto'].includes(key)) project[key] = value;
  delete project.facePoints[key];
  if (key === '0' && !project.beforePhoto) delete project.facePoints.beforePhoto;
  if (key === '11' && !project.nowPhoto) delete project.facePoints.nowPhoto;
}

// ---------- 사진 ----------
function imageOf(src) { return src ? imageCache.get(src) || null : null; }
// 지금 작업에 쓰이는 사진만 메모리에 남깁니다.
async function loadImages() {
  const needed = new Set([...project.photos, project.family, project.beforePhoto, project.nowPhoto, ...project.adults.map(a => a.photo)].filter(Boolean));
  for (const src of imageCache.keys()) if (!needed.has(src)) imageCache.delete(src);
  await Promise.all([...needed].map(src => new Promise(res => {
    if (imageCache.has(src)) return res();
    const im = new Image();
    im.onload = () => { imageCache.set(src, im); res(); };
    im.onerror = res;
    im.src = src;
  })));
}

// ---------- 영상 (선택) ----------
function videoAsset(key) { return key === 'introVideo' ? project.introVideo : project.adults[Number(key.slice(5))].video; }
function setVideo(key, value) { if (key === 'introVideo') project.introVideo = value; else project.adults[Number(key.slice(5))].video = value; }
function videoEntries() { return [['introVideo', project.introVideo], ...project.adults.map((a, i) => ['adult' + i, a.video])]; }
function pruneVideos() {
  const keep = new Set(videoEntries().map(([, v]) => v?.data).filter(Boolean));
  for (const [key, item] of videoCache) {
    if (keep.has(key)) continue;
    item.video.pause(); item.video.removeAttribute('src'); item.video.load(); URL.revokeObjectURL(item.url); videoCache.delete(key);
  }
}
async function mediaFromAsset(asset) {
  if (videoCache.has(asset.data)) return videoCache.get(asset.data);
  const blob = await (await fetch(asset.data)).blob(), url = URL.createObjectURL(blob), v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  try {
    await new Promise((res, rej) => {
      const timer = setTimeout(() => rej(Error('영상 읽기가 오래 걸려요. 더 작은 MP4 파일을 사용해 주세요.')), 15000);
      v.onloadeddata = () => { clearTimeout(timer); res(); };
      v.onerror = () => { clearTimeout(timer); rej(Error('이 영상을 재생할 수 없어요. MP4(H.264) 또는 WebM 파일로 골라주세요.')); };
    });
    if (!Number.isFinite(v.duration) || v.duration < 2 || v.duration > 120) throw Error('영상은 2초~2분 길이의 파일로 골라주세요.');
    const item = {video:v, url};
    v.onseeked = () => { if (!playing && !exporting) draw(); };
    videoCache.set(asset.data, item);
    return item;
  } catch (e) {
    v.pause(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url);
    throw e;
  }
}
async function prepareVideos() {
  pruneVideos();
  if (project.introMode === 'flow' && project.introVideo) await mediaFromAsset(project.introVideo);
  if (project.includeFamily && project.familyMode === 'flow') for (const a of activeAdults()) if (a.video) await mediaFromAsset(a.video);
}
function pauseVideos() { for (const {video} of videoCache.values()) video.pause(); }
function clipAt(t) {
  if (project.introMode === 'flow' && project.introVideo && t >= 2 && t < project.introDuration - 2) return {asset:project.introVideo, start:2, end:project.introDuration - 2};
  if (project.includeFamily && project.familyMode === 'flow' && t >= composition.familyStart && t < composition.letterStart) {
    const n = activeAdults().length, span = project.familyDuration / n, i = Math.min(n - 1, Math.floor((t - composition.familyStart) / span));
    const start = composition.familyStart + i * span + 2, end = composition.familyStart + (i + 1) * span - (i === n - 1 ? 2 : 0), asset = project.adults[i].video;
    if (asset && t >= start && t < end) return {asset, start, end};
  }
  return null;
}
function syncVideos(t, moving) {
  const clip = clipAt(t);
  for (const [data, {video:v}] of videoCache) {
    if (!clip || data !== clip.asset.data) { v.pause(); continue; }
    const target = Math.min(Math.max(0, t - clip.start), Math.max(0, v.duration - .06));
    if (Math.abs(v.currentTime - target) > .3 && !v.seeking) v.currentTime = target;
    if (moving && target < v.duration - .08) { if (v.paused) v.play().catch(() => {}); }
    else { v.pause(); if (Math.abs(v.currentTime - target) > .03 && !v.seeking) v.currentTime = target; }
  }
}

// ---------- 소리 ----------
function sceneAudioSlots() { return Direction.voiceSlots(project, composition); }
async function decodeNarration(decode, offset) {
  const slots = sceneAudioSlots().filter(s => s.end > offset);
  const results = await Promise.all(slots.map(async slot => {
    const asset = slot.key === 'letter' ? project.voice : project.sceneVoices?.[slot.key];
    if (!asset) return null;
    const buffer = await decode(asset);
    return {...slot, buffer, end:Math.min(slot.end, slot.start + buffer.duration)};
  }));
  return results.filter(Boolean);
}
function scheduleNarration(tracks, offset, ac, zero, voiceGain, sources) {
  for (const track of tracks) {
    const begin = Math.max(offset, track.start);
    if (begin >= track.end) continue;
    const source = ac.createBufferSource(); source.buffer = track.buffer; source.connect(voiceGain);
    source.start(zero + begin - offset, begin - track.start, track.end - begin);
    sources.push(source);
  }
}
// 편지 장면에서는 음악을 낮춰 목소리와 글이 잘 들리게 합니다.
function memoryMusicLevel(t) {
  const intoLetter = Direction.ease((t - composition.letterStart + 1.5) / 1.5);
  const outOfLetter = Direction.ease((t - composition.endingStart) / 1.8);
  return 1 - .45 * intoLetter * (1 - outOfLetter);
}
const BELL_MELODY = [60,64,67,72,67,64,62,65,69,74,69,65,59,62,67,71,67,62,60,64,67,76,72,67];
async function createSound(offset, destination = null) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ac = new AC(); await ac.resume();
  const master = ac.createGain(); master.connect(destination ? destination(ac) : ac.destination);
  const musicGain = ac.createGain(), voiceGain = ac.createGain(); musicGain.connect(master); voiceGain.connect(master);
  const sources = [];
  const decode = async a => ac.decodeAudioData(await (await fetch(a.data)).arrayBuffer());
  let bg, voices;
  const bgAsset = async () => project.music === 'upload' && project.bgm ? project.bgm : BUILTIN_MUSIC[project.music] ? {data:await loadBuiltinMusic(project.music)} : null;
  try { [bg, voices] = await Promise.all([bgAsset().then(a => a && decode(a)), decodeNarration(decode, offset)]); }
  catch { await ac.close(); throw Error(BUILTIN_MUSIC[project.music] && !musicData[project.music] ? '배경음악을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.' : '음성 파일을 읽지 못했어요. MP3·WAV 파일로 다시 넣어주세요.'); }
  const zero = ac.currentTime + .12;
  if (bg) {
    const s = ac.createBufferSource(); s.buffer = bg; s.loop = true; s.connect(musicGain);
    s.start(zero, (project.musicOffset + offset) % bg.duration); sources.push(s);
  } else if (project.music === 'piano') {
    for (let i = Math.ceil(offset / 1.25); i < Math.ceil(total / 1.25); i++) {
      const when = zero + i * 1.25 - offset, o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = 440 * 2 ** ((BELL_MELODY[i % BELL_MELODY.length] - 69) / 12);
      o.connect(g); g.connect(musicGain);
      g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(.3, when + .015); g.gain.exponentialRampToValueAtTime(.001, when + 2.4);
      o.start(when); o.stop(when + 2.5); sources.push(o);
    }
  }
  scheduleNarration(voices, offset, ac, zero, voiceGain, sources);
  const session = {
    ac, clock:() => Math.max(0, ac.currentTime - zero), rawClock:() => ac.currentTime - zero,
    update(t) {
      const speaking = voices.some(v => t >= v.start && t < v.end);
      const bridge = project.directed && project.includeFamily && t >= composition.familyStart - 3 && t < composition.familyStart + 1;
      const scoreLevel = project.transition === 'sequence' ? memoryMusicLevel(t) : 1;
      const duck = Math.min(scoreLevel, speaking ? .24 : bridge ? .48 : 1);
      const fade = Math.min(1, Math.max(0, (total - t) / (project.directed ? project.tailSeconds : 3)), Math.max(.05, t / 2));
      musicGain.gain.setTargetAtTime(project.volume * duck * fade, ac.currentTime, .1);
      voiceGain.gain.setTargetAtTime(project.voiceVolume, ac.currentTime, .1);
    },
    stop() { sources.forEach(s => { try { s.stop(); } catch {} }); ac.close().catch(() => {}); }
  };
  session.update(offset);
  return session;
}

// ---------- 재생 ----------
function seek(t) {
  time = Math.max(0, Math.min(total, t));
  $('#scrub').value = time; $('#clock').textContent = fmt(time);
  syncVideos(time, playing || exporting);
  draw();
  const current = chapterAt(time);
  $$('.chapter').forEach((b, i) => b.classList.toggle('active', i === current));
}
async function play() {
  if (playing || exporting) return;
  if (typeof stopSongPreview === 'function') stopSongPreview();
  if (time >= total) seek(0);
  const generation = ++playGeneration;
  playing = true; $('#playBtn').textContent = 'Ⅱ'; $('#playBtn').setAttribute('aria-label', '미리보기 일시정지');
  let session;
  try { await ensureFonts(); await prepareVideos(); session = await createSound(time); } catch (e) { toast(e.message); }
  if (generation !== playGeneration || !playing) { session?.stop(); return; }
  soundSession = session; baseTime = time; playStarted = performance.now(); tick();
}
function tick() {
  if (!playing) return;
  seek(baseTime + (soundSession?.clock ? soundSession.clock() : (performance.now() - playStarted) / 1000));
  soundSession?.update(time);
  if (time >= total) { pause(); return; }
  raf = requestAnimationFrame(tick);
}
function pause() {
  playGeneration++; playing = false; pauseVideos(); cancelAnimationFrame(raf);
  soundSession?.stop(); soundSession = null;
  $('#playBtn').textContent = '▶'; $('#playBtn').setAttribute('aria-label', '미리보기 재생');
}

// ---------- 녹음 ----------
async function toggleRecord() {
  if (recording()) { recorder.stop(); return; }
  pause();
  try {
    recordStream = await navigator.mediaDevices.getUserMedia({audio:true});
    recorder = new MediaRecorder(recordStream); recordChunks = [];
    recorder.ondataavailable = e => { if (e.data.size) recordChunks.push(e.data); };
    recorder.onstop = async () => {
      clearInterval(recordInterval); recordStream.getTracks().forEach(t => t.stop());
      const blob = new Blob(recordChunks, {type:recorder.mimeType});
      project.voice = {data:await dataURL(blob), name:'내가 읽은 편지', duration:recordSeconds};
      save(); renderEditor(); toast('내 목소리를 담았어요. 편지 장면에서 들어보세요.');
    };
    recorder.start(); recordSeconds = 0;
    const b = $('#recordBtn'); b.classList.add('recording'); b.textContent = '■ 녹음 종료 0:00';
    recordInterval = setInterval(() => {
      recordSeconds++; b.textContent = '■ 녹음 종료 ' + fmt(recordSeconds);
      if (recordSeconds >= project.letterDuration && recording()) recorder.stop();
    }, 1000);
  } catch { toast('마이크 권한을 허용하거나 녹음한 음성 파일을 넣어주세요.'); }
}

// ---------- 영상 저장 ----------
// H.264 영상을 먼저 고르고, 안 되는 기기에서는 WebM으로 저장합니다.
function exportMime() {
  const level = project.resolution === '1080' ? '28' : '1F';
  // Windows의 Chrome·Edge에서 MP4(H.264) 녹화는 그래픽 드라이버에 따라 탭이 통째로 꺼지는
  // 문제(STATUS_BREAKPOINT)가 있어, WebM을 지원하면 WebM으로 먼저 저장합니다.
  // WebM 녹화를 못 하는 Safari에서만 MP4를 씁니다.
  return ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm',
    'video/mp4;codecs=avc1.42E0' + level + ',mp4a.40.2', 'video/mp4;codecs=avc1.42E0' + level + ',opus', 'video/mp4;codecs=avc1', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t));
}
async function exportVideo(sample = false) {
  if (typeof stopSongPreview === 'function') stopSongPreview();
  const short = sample === true, length = short ? project.introDuration : total;
  if (!window.MediaRecorder || !canvas.captureStream) return toast('이 브라우저는 영상 저장을 지원하지 않아요. 최신 Chrome, Edge 또는 Safari에서 열어주세요.');
  if (!short && (photoCount() < 12 || !project.letter) && !confirm('아직 빈 사진이나 편지가 있어요. 기본 그림과 안내 문구를 포함해 저장할까요?')) return;
  pause(); exporting = true; exportCancelled = false;
  $('#exportProgress').max = length; $('#exportProgress').value = 0;
  $('#exportTime').textContent = '0:00 / ' + fmt(length); $('#exportDuration').textContent = durText(length);
  $('#exportDialog').showModal();
  const size = {'1080':[1920, 1080], '480':[854, 480]}[project.resolution] || [1280, 720];
  let stream, session, chunks = [];
  try {
    await ensureFonts(); await loadImages(); await prepareVideos();
    [canvas.width, canvas.height] = size;
    seek(0);
    stream = canvas.captureStream(project.resolution === '480' ? 20 : 30);
    session = await createSound(0, ac => { const dest = ac.createMediaStreamDestination(); dest.stream.getAudioTracks().forEach(t => stream.addTrack(t)); return dest; });
    const fps = project.resolution === '480' ? 20 : 30, bitrate = {'480':1500000, '1080':7500000}[project.resolution] || 5000000;
    // 1순위: 소프트웨어 인코더로 MP4 직접 만들기 (Chrome·Edge에서 탭이 꺼지지 않음)
    const mp4 = window.Mp4Export ? await Mp4Export.create({canvas, audioTrack:stream.getAudioTracks()[0], sampleRate:session?.ac.sampleRate || 48000, fps, bitrate, clock:() => session ? session.rawClock() : 0}).catch(() => null) : null;
    if (mp4) {
      exportRecorder = {state:'recording', stop() { this.state = 'inactive'; }};
      const begin = performance.now();
      try {
        await new Promise((res, rej) => {
          function frame() {
            if (exportCancelled) return res();
            const t = Math.min(length, session?.clock ? session.clock() : (performance.now() - begin) / 1000);
            seek(t); session?.update(t);
            try { mp4.frame(t); } catch (e) { return rej(e); }
            $('#exportProgress').value = t; $('#exportTime').textContent = fmt(t) + ' / ' + fmt(length);
            if (t >= length) return res();
            requestAnimationFrame(frame);
          }
          frame();
        });
        if (exportCancelled) { mp4.cancel(); return; }
        $('#exportTime').textContent = '영상 파일을 마무리하고 있어요…';
        download(await mp4.finish(), fileName() + (short ? '_첫장면_시험' : '') + '.mp4');
        toast('졸업영화가 완성됐어요. 다운로드한 영상을 확인해 주세요.');
      } catch (e) { mp4.cancel(); console.error('MP4 저장 실패', e); throw Error('영상 저장에 문제가 생겼어요. 다시 시도해 주세요. (' + (e && (e.name + ': ' + e.message)) + ')'); }
      return;
    }
    // 2순위: 브라우저 기본 녹화 (Safari는 MP4, Chrome·Edge는 WebM)
    const mime = exportMime();
    if (!mime) throw Error('지원하는 영상 형식이 없어요. Chrome, Edge 또는 Safari를 사용해 주세요.');
    exportRecorder = new MediaRecorder(stream, {mimeType:mime, videoBitsPerSecond:{'480':1500000, '1080':7500000}[project.resolution] || 5000000});
    const stopped = new Promise(res => exportRecorder.onstop = res);
    exportRecorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    exportRecorder.onerror = () => { exportCancelled = true; toast('영상 저장에 문제가 생겼어요. 다시 시도해 주세요.'); };
    exportRecorder.start(1000);
    const begin = performance.now();
    await new Promise(res => {
      function frame() {
        if (exportCancelled || exportRecorder.state === 'inactive') return res();
        const t = Math.min(length, session?.clock ? session.clock() : (performance.now() - begin) / 1000);
        seek(t); session?.update(t);
        $('#exportProgress').value = t; $('#exportTime').textContent = fmt(t) + ' / ' + fmt(length);
        if (t >= length) return res();
        requestAnimationFrame(frame);
      }
      frame();
    });
    if (exportRecorder.state !== 'inactive') exportRecorder.stop();
    await stopped;
    if (!exportCancelled) {
      download(await fixRecordedDuration(new Blob(chunks, {type:mime}), length), fileName() + (short ? '_첫장면_시험' : '') + (mime.startsWith('video/mp4') ? '.mp4' : '.webm'));
      toast('졸업영화가 완성됐어요. 다운로드한 영상을 확인해 주세요.');
    }
  } catch (e) { toast(e.message || '영상 저장에 실패했어요. 다시 시도해 주세요.'); }
  finally {
    pauseVideos(); session?.stop(); stream?.getTracks().forEach(t => t.stop());
    exportRecorder = null; exporting = false; $('#exportDialog').close();
    canvas.width = 1280; canvas.height = 720; updateTiming(); seek(0);
  }
}

// ---------- 기기 저장 (선택) ----------
let localSaving = false, privacyDB = null, saveQueue = Promise.resolve(), saveTimer = 0, revision = 0, dirty = false;
function storageStatus() { $('#saveStatus').textContent = localSaving ? '이 기기에 저장 · 서버 전송 없음' : '임시 작업 · 서버 전송 없음'; }
async function openLocalDB() {
  if (privacyDB) return privacyDB;
  privacyDB = await new Promise((res, rej) => {
    const r = indexedDB.open('six-springs-studio', 2);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('work')) r.result.createObjectStore('work'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    r.onblocked = () => rej(Error('다른 탭을 닫은 뒤 다시 시도해 주세요.'));
  });
  privacyDB.onversionchange = () => { privacyDB.close(); privacyDB = null; };
  return privacyDB;
}
async function persistLocal() {
  if (!localSaving) return;
  const rev = revision;
  saveQueue = saveQueue.catch(() => {}).then(async () => {
    if (!localSaving) return;
    const d = await openLocalDB();
    // put()이 그 순간의 작업을 복사하므로 따로 복사본을 만들지 않습니다.
    await new Promise((res, rej) => { const tx = d.transaction('work', 'readwrite'); tx.objectStore('work').put(project, 'current'); tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
    if (revision === rev) dirty = false;
    storageStatus();
  });
  try { await saveQueue; }
  catch { $('#saveStatus').textContent = '기기 저장 실패 · 작업 파일을 저장해 주세요'; toast('저장 공간이 부족하거나 기기 저장이 제한됐어요. 작업 파일 저장을 눌러주세요.'); }
}
// 글자를 입력할 때마다 저장하지 않고, 입력이 멈춘 뒤 한 번에 저장합니다.
function save() {
  dirty = true; revision++; clearTimeout(saveTimer);
  if (localSaving) { $('#saveStatus').textContent = '이 기기에 저장 중…'; saveTimer = setTimeout(persistLocal, 1500); }
  else storageStatus();
}
async function readLocal() {
  const database = await openLocalDB();
  return new Promise((res, rej) => { const r = database.transaction('work').objectStore('work').get('current'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function deleteLocal() {
  localSaving = false; clearTimeout(saveTimer); await saveQueue.catch(() => {});
  privacyDB?.close(); privacyDB = null;
  await new Promise((res, rej) => { const r = indexedDB.deleteDatabase('six-springs-studio'); r.onsuccess = res; r.onerror = rej; r.onblocked = () => rej(Error()); });
}
