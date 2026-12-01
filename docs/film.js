'use strict';
// 영상 화면을 그립니다. 저장 해상도와 관계없이 1280×720 격자를 기준으로 그립니다.

// ---------- 글꼴 (앱에 포함된 파일만 사용) ----------
const fontPromises = new Map();
function family(id) { return FONT_CATALOG.find(f => f.id === id)?.family || 'Nanum Gothic'; }
function ensureFont(id) {
  if (fontPromises.has(id)) return fontPromises.get(id);
  const f = FONT_CATALOG.find(f => f.id === id);
  if (!f) return Promise.resolve();
  const p = new FontFace(f.family, `url("fonts/${f.file}") format("woff2")`).load().then(face => document.fonts.add(face))
    .catch(() => { fontPromises.delete(id); throw Error('글꼴을 불러오지 못했어요. 페이지를 새로고침한 뒤 다시 눌러주세요.'); });
  fontPromises.set(id, p);
  return p;
}
function ensureFonts() { return Promise.all([...new Set(['nanumgothic', project.titleFont, project.captionFont, project.letterFont])].map(ensureFont)); }

// ---------- 색과 글자 ----------
function palette() {
  if (project.theme === 'cinema') return {bg:'#151b24', ink:'#f3f1e9', muted:'#a7b7c8', paper:'#26303d'};
  if (project.theme === 'documentary') return {bg:'#e9eff4', ink:'#20354d', muted:'#526a80', paper:'#ffffff'};
  return {bg:'#f0ece4', ink:'#423c34', muted:'#817362', paper:'#fffcf5'};
}
function paperColors() {
  if (project.theme === 'cinema') return {paper:'#1c2528', ink:'#fffaec', soft:'#babfb7', accent:'#deae84', mount:'#2a3436'};
  if (project.theme === 'documentary') return {paper:'#edf0ed', ink:'#203237', soft:'#52696c', accent:'#28676a', mount:'#dce4e1'};
  return {paper:'#f6f1e7', ink:'#302c29', soft:'#71695e', accent:'#925444', mount:'#e8dfd0'};
}
// 가운데 정렬 한 줄. 너무 길면 글자를 줄여 맞춥니다.
function write(s, x, y, size = 28, color = palette().ink, font = project.captionFont, max = 1120) {
  ctx.font = `${size}px "${family(font)}",sans-serif`;
  while (size > 13 && ctx.measureText(s).width > max) { size--; ctx.font = `${size}px "${family(font)}",sans-serif`; }
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.fillText(s, x, y);
}
function filmType(copy, x, baseline, size, color, font, width, align = 'left') {
  ctx.save(); ctx.fillStyle = color; ctx.textAlign = align;
  ctx.font = size + 'px "' + family(font) + '", sans-serif';
  ctx.fillText(copy, x, baseline, width);
  ctx.restore();
}
function filmRule(x, y, width, color) { ctx.fillStyle = color; ctx.fillRect(x, y, width, 1.5); }
// 낱말을 지키며 줄을 나눕니다. 한 줄에 다 들어가지 않는 긴 낱말만 글자 단위로 나눕니다.
function wrapWords(copy, width, size, font) {
  ctx.font = size + 'px "' + family(font) + '", sans-serif';
  const result = [];
  for (const paragraph of copy.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      if (!word) continue;
      const candidate = line ? line + ' ' + word : word;
      if (ctx.measureText(candidate).width <= width) { line = candidate; continue; }
      if (line) result.push(line);
      line = '';
      for (const char of word) {
        if (line && ctx.measureText(line + char).width > width) { result.push(line); line = ''; }
        line += char;
      }
    }
    result.push(line);
  }
  return result;
}

// ---------- 사진 ----------
function assetSource(key) { return photoSource(key); }
function illustration(x, y, w, h, n) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = ['#e7e9d8','#e5eadf','#e8dfce','#e8e3d8','#e2e8e4','#e6e2d3'][n % 6]; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#f8edc3'; ctx.beginPath(); ctx.arc(x + w * .78, y + h * .23, w * .10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b9c39d'; ctx.beginPath(); ctx.ellipse(x + w * .3, y + h * 1.1, w * .8, h * .45, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a3b48c'; ctx.beginPath(); ctx.ellipse(x + w * .9, y + h * 1.2, w * .8, h * .45, 0, 0, Math.PI * 2); ctx.fill();
  const sx = x + w * .28, sy = y + h * .42, sw = w * .44, sh = h * .4;
  ctx.fillStyle = '#f8f4e8'; ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = '#b4876d'; ctx.beginPath(); ctx.moveTo(sx - sw * .1, sy); ctx.lineTo(sx + sw * .5, sy - sh * .4); ctx.lineTo(sx + sw * 1.1, sy); ctx.fill();
  ctx.fillStyle = '#9cab97'; for (let i = 0; i < 3; i++) ctx.fillRect(sx + sw * (.12 + i * .29), sy + sh * .17, sw * .15, sh * .2);
  ctx.fillStyle = '#c2ab8a'; ctx.fillRect(sx + sw * .4, sy + sh * .57, sw * .2, sh * .43);
  ctx.restore();
}
function imageIn(key, x, y, w, h, phase = 0, draft = null) {
  const im = imageOf(assetSource(key)), e = draft || project.edits[key] || StudioModel.edit();
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = palette().paper; ctx.fillRect(x, y, w, h);
  if (!im) { illustration(x, y, w, h, Number(key) || 0); write('사진을 넣어 주세요', x + w / 2, y + h * .85, 20, palette().ink); ctx.restore(); return; }
  const rotated = e.rotation % 180 !== 0, iw = rotated ? im.height : im.width, ih = rotated ? im.width : im.height;
  let scale = (e.fit === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih)) * e.zoom;
  if (e.effect === 'zoom') scale *= 1 + .08 * phase;
  ctx.translate(x + w / 2 + e.x * Math.max(w * .25, (iw * scale - w) / 2) + (e.effect === 'pan' ? 20 * (phase - .5) : 0), y + h / 2 + e.y * Math.max(h * .25, (ih * scale - h) / 2));
  ctx.rotate(e.rotation * Math.PI / 180); ctx.scale(scale, scale); ctx.translate(-im.width / 2, -im.height / 2);
  if (e.effect === 'smile') drawSmilingPhoto(im, project.facePoints[key], Direction.ease((phase - .12) / .55));
  else ctx.drawImage(im, 0, 0);
  ctx.restore();
  if (e.sticker) write(e.sticker, x + w - 45, y + 60, 48, '#f5ca6c');
}
function filmImage(key, x, y, width, height) {
  const im = imageOf(assetSource(key)); if (!im) return false;
  const ratio = Math.min(width / im.width, height / im.height), w = im.width * ratio, h = im.height * ratio;
  ctx.drawImage(im, x + (width - w) / 2, y + (height - h) / 2, w, h);
  return true;
}
// 겹칠 사진마다 불투명한 바탕을 깔아 둡니다. 세 점을 찍었으면 눈과 입 위치를 맞춥니다.
const portraitCache = new WeakMap();
function portraitLayer(image, points, paper) {
  const signature = paper + '|' + (points?.flat().join(',') || '');
  const last = portraitCache.get(image);
  if (last?.signature === signature) return last.layer;
  const layer = document.createElement('canvas'); layer.width = 820; layer.height = 480;
  const brush = layer.getContext('2d');
  brush.fillStyle = paper; brush.fillRect(0, 0, 820, 480);
  if (StudioModel.validPoints(points)) {
    const source = points.map(([x, y]) => [x * image.width, y * image.height]);
    brush.setTransform(...StudioModel.affine(source, [[330,165],[490,165],[410,275]]));
    brush.drawImage(image, 0, 0);
  } else {
    const scale = Math.min(820 / image.width, 480 / image.height), w = image.width * scale, h = image.height * scale;
    brush.drawImage(image, (820 - w) / 2, (480 - h) / 2, w, h);
  }
  portraitCache.set(image, {signature, layer});
  return layer;
}
function overlap(keys, phase, customWeights) {
  keys = keys.filter(k => assetSource(k));
  if (!keys.length) { imageIn('nowPhoto', 230, 150, 820, 480); return; }
  const weights = customWeights || StudioModel.weights(keys.length, phase);
  let totalWeight = 0;
  ctx.save();
  for (const [i, key] of keys.entries()) {
    const image = imageOf(assetSource(key)), weight = weights[i];
    if (!image || weight <= 0) continue;
    totalWeight += weight;
    ctx.globalAlpha = weight / totalWeight;
    ctx.drawImage(portraitLayer(image, project.facePoints[key], palette().paper), 230, 150);
  }
  ctx.restore();
}
function drawClip(asset, x, y, w, h) {
  const v = videoCache.get(asset?.data)?.video;
  if (!v || v.readyState < 2) return false;
  ctx.fillStyle = '#fffdf6'; ctx.fillRect(x - 10, y - 10, w + 20, h + 20);
  ctx.fillStyle = '#e7e9db'; ctx.fillRect(x, y, w, h);
  const scale = Math.min(w / v.videoWidth, h / v.videoHeight);
  ctx.drawImage(v, x + (w - v.videoWidth * scale) / 2, y + (h - v.videoHeight * scale) / 2, v.videoWidth * scale, v.videoHeight * scale);
  return true;
}

// ---------- 장면: 처음과 지금 ----------
const schoolPlates = sceneStills.map(src => { const im = new Image(); im.onload = () => { if (composition && !playing && !exporting) draw(); }; im.src = src; return im; });
function drawOpeningSlate() {
  const im = schoolPlates[0];
  ctx.fillStyle = '#302f29'; ctx.fillRect(0, 0, 1280, 720);
  if (im?.naturalWidth) { const h = im.height * 720 / 1280; ctx.drawImage(im, 0, (im.height - h) * .5, im.width, h, 0, 0, 1280, 720); }
  const shade = ctx.createLinearGradient(0, 70, 780, 650);
  shade.addColorStop(0, 'rgba(20,22,18,.68)'); shade.addColorStop(1, 'rgba(22,20,17,.12)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, 1280, 720);
  filmType(project.school || '나의 초등학교 6년', 70, 103, 27, '#f0e9d5', project.captionFont, 720);
  filmType('처음 학교에', 64, 398, 103, '#fff9e9', project.titleFont, 940);
  filmType('온 날', 64, 515, 103, '#fff9e9', project.titleFont, 940);
  filmRule(70, 592, 52, '#e7c396');
  filmType(project.filmTitle, 70, 643, 27, '#fff8e7', project.captionFont, 950);
}
// 어린 나를 먼저 보여 준 뒤 제목을 띄우고, 두 얼굴을 한 바탕에서 겹칩니다.
function drawMemoryOpening(phase) {
  const c = paperColors();
  ctx.fillStyle = c.paper; ctx.fillRect(0, 0, 1280, 720);
  const keys = ['beforePhoto', 'nowPhoto'].filter(key => assetSource(key));
  const blend = Direction.ease((phase - .31) / .38);
  overlap(keys, phase, keys.length === 2 ? [1 - blend, blend] : [1]);
  ctx.save(); ctx.globalAlpha = Direction.ease((phase - .08) / .12);
  filmType(project.filmTitle, 640, 102, 46, c.ink, project.titleFont, 1110, 'center');
  ctx.restore();
  const hasBoth = keys.length === 2, first = hasBoth ? phase < .5 : keys[0] === 'beforePhoto';
  ctx.save(); ctx.globalAlpha = hasBoth ? Direction.ease(Math.abs(phase - .5) / .07) : 1;
  filmType(first ? '처음 학교에 온 날' : '졸업을 앞둔 오늘', 640, 677, 27, c.soft, project.captionFont, 950, 'center');
  ctx.restore();
}

// ---------- 장면: 학년별 사진 ----------
function bridgeLine() {
  const who = activeAdults().map(a => a.label || '소중한 어른').join(', ');
  return project.bridgeText.trim() || (who + ', 내 입학식 날 기억나요?');
}
function drawGrowthPhoto(scene, t) {
  const c = paperColors(), g = scene.index, elapsed = t - scene.start;
  const n = g * 2 + (elapsed < project.photoDurations[g * 2] ? 0 : 1);
  const phase = (t - composition.photoStarts[n]) / project.photoDurations[n];
  ctx.fillStyle = c.paper; ctx.fillRect(0, 0, 1280, 720);
  const pair = project.directed && !project.singleGrowthPhotos && n % 2 === 1 && project.photos[n - 1] && project.photos[n];
  const spreads = project.transition === 'sequence' && (g === 1 || g === 3) && project.photos[g * 2] && project.photos[g * 2 + 1];
  if (spreads && n % 2 === 1) {
    const reveal = Direction.ease((t - composition.photoStarts[n]) / .52);
    imageIn(String(n - 1), 48, 36, 1184 - 604 * reveal, 530, 1);
    if (reveal > 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(1232 - 584 * reveal, 36, 584 * reveal, 530); ctx.clip();
      imageIn(String(n), 648, 36, 584, 530, phase);
      ctx.restore();
    }
  } else if (pair) {
    imageIn(String(n - 1), 48, 50, 553, 506, 1);
    imageIn(String(n), 621, 50, 611, 506, phase);
  } else imageIn(String(n), 48, 36, 1184, 530, phase);
  filmRule(48, 586, 1184, c.soft);
  filmType((g + 1) + '학년', 49, 650, 36, c.ink, project.titleFont, 215);
  const bridge = project.directed && project.includeFamily && g === 5 && t >= composition.familyStart - 3;
  const copy = bridge ? bridgeLine() : (project.photoCaptions[n] || project.captions[g]);
  if (!copy) return;
  // 연한 자막 색에는 어두운 띠를, 진한 색에는 밝은 띠를 깔아 읽기 쉽게 합니다.
  const chosen = project.captionColor;
  const light = parseInt(chosen.slice(1, 3), 16) * .299 + parseInt(chosen.slice(3, 5), 16) * .587 + parseInt(chosen.slice(5), 16) * .114 > 135;
  // 두 줄을 넘으면 글자를 조금씩 줄여 모든 내용이 보이게 합니다.
  let size = project.captionSize, rows = wrapWords(copy, 908, size, project.captionFont).filter(Boolean);
  while (rows.length > 2 && size > 20) { size -= 2; rows = wrapWords(copy, 908, size, project.captionFont).filter(Boolean); }
  rows = rows.slice(0, 2);
  ctx.font = size + 'px "' + family(project.captionFont) + '",sans-serif';
  const width = Math.min(975, Math.max(...rows.map(r => ctx.measureText(r).width)) + 46);
  const lineHeight = Math.max(35, Math.round(size * 1.2)), first = 605 + 8 + size * .95;
  ctx.fillStyle = light ? '#303634' : '#f2efe7'; ctx.fillRect(247, 605, width, (rows.length - 1) * lineHeight + size * 1.25 + 16);
  rows.forEach((r, i) => filmType(r, 270, first + i * lineHeight, size, chosen, project.captionFont, width - 30));
}

// ---------- 장면: 편지 속 사진 한 장 ----------
function directedFamily(phase, t) {
  const p = palette(), keys = activeAdults().map((_, i) => 'adult' + i).filter(k => assetSource(k));
  if (nowPhoto()) keys.push('nowPhoto');
  const weights = Direction.familyWeights(keys.length, phase), clip = clipAt(t);
  if (phase < .18 && !clip) {
    if (nowPhoto()) overlap(['nowPhoto'], 0, [1]);
    write(bridgeLine(), 640, 677, 27, p.ink);
    return;
  }
  write(project.recipient || '마음의 편지', 640, 111, 44, p.ink, project.titleFont);
  if (!clip || !drawClip(clip.asset, 230, 150, 820, 480)) overlap(keys, phase, weights);
  const key = keys[weights.findIndex(w => w > .96)];
  let caption = keys.map(k => k === 'nowPhoto' ? '나' : project.adults[Number(k.slice(5))].label).join(' · ');
  if (key === 'nowPhoto') caption = '';
  else if (key) { const adult = project.adults[Number(key.slice(5))]; caption = adult.memory || (adult.label + ', 이 사진 찍던 날 기억나요?'); }
  write(caption, 640, 677, 27, p.ink);
}
function familyScene(phase, t) {
  const p = palette();
  write('서로 닮은 우리', 640, 111, 44, p.ink, project.titleFont);
  const clip = clipAt(t);
  if (!clip || !drawClip(clip.asset, 230, 150, 820, 480)) overlap([...activeAdults().map((_, i) => 'adult' + i), 'nowPhoto'], phase);
  write(phase > .84 ? '당신의 어린 시절에서, 오늘의 나에게' : activeAdults().map(a => a.label || '소중한 어른').concat('나').join(' · '), 640, 677, 26, p.ink);
}

// ---------- 장면: 마음의 편지 ----------
const LETTER_ROWS_PER_PAGE = 5;
function photoKeyForLetter() {
  if (project.family) return 'family';
  if (nowPhoto()) return 'nowPhoto';
  if (beforePhoto()) return 'beforePhoto';
  const i = project.photos.map(Boolean).lastIndexOf(true);
  return i >= 0 ? String(i) : null;
}
function letterLayout() {
  const photoKey = beforePhoto() ? 'beforePhoto' : photoKeyForLetter();
  const left = photoKey ? 478 : 146, right = 1180;
  const rows = wrapWords(project.letter.trim() || '함께해 주셔서 고맙습니다.', right - left - 10, 32, project.letterFont);
  return {photoKey, left, right, rows, pages:Math.max(1, Math.ceil(rows.length / LETTER_ROWS_PER_PAGE))};
}
function letterPageCount() { return letterLayout().pages; }
function drawLetterPage(phase) {
  const c = paperColors(), {photoKey, left, right, rows, pages} = letterLayout(), lineWidth = right - left;
  ctx.fillStyle = c.paper; ctx.fillRect(0, 0, 1280, 720);
  if (photoKey) {
    ctx.fillStyle = c.mount; ctx.fillRect(0, 0, 392, 720);
    ctx.fillStyle = c.paper; ctx.fillRect(37, 91, 318, 477);
    filmImage(photoKey, 49, 103, 294, 419);
    filmType(photoKey === 'beforePhoto' ? '처음 학교에 온 날' : (project.name || '나') + '의 졸업앨범', 54, 546, 16, c.soft, project.captionFont, 280);
  }
  filmType('마음의 편지', left, 88, 22, c.accent, project.captionFont, lineWidth);
  filmRule(left, 113, lineWidth, c.accent);
  filmType(project.recipient || '소중한 분께', left, 214, 54, c.ink, project.titleFont, lineWidth);
  const page = Math.min(pages - 1, Math.floor(phase * pages));
  ctx.save();
  // 재생할 때만 쪽마다 글이 서서히 나타납니다. 멈춰서 편집할 때는 바로 보입니다.
  if (project.transition === 'sequence' && (playing || exporting)) {
    const secondsOnPage = (phase * pages - page) * project.letterDuration / pages;
    ctx.globalAlpha *= Direction.ease(secondsOnPage / .45);
  }
  rows.slice(page * LETTER_ROWS_PER_PAGE, (page + 1) * LETTER_ROWS_PER_PAGE).forEach((line, i) => filmType(line, left, 293 + i * 51, 32, c.ink, project.letterFont, lineWidth));
  if (page === pages - 1 && project.name) filmType(project.name + ' 올림', right, 604, 26, c.ink, project.letterFont, lineWidth, 'right');
  ctx.restore();
  filmRule(left, 645, lineWidth, c.soft);
  if (project.school) filmType(project.school, left, 678, 17, c.soft, project.captionFont, 450);
  filmType(String(page + 1).padStart(2, '0') + ' / ' + String(pages).padStart(2, '0'), right, 678, 16, c.soft, project.captionFont, 120, 'right');
}

// ---------- 장면: 마지막 인사 ----------
// 마지막 인사는 인쇄된 헌사처럼 두 줄로 고르게 나눕니다.
function endingLines(message, width) {
  const measure = text => ctx.measureText(text).width;
  if (measure(message) <= width) return [message];
  const chars = Array.from(message);
  let best, bestCost = Infinity;
  for (let i = 1; i < chars.length; i++) {
    const left = chars.slice(0, i).join('').trimEnd(), right = chars.slice(i).join('').trimStart();
    const a = measure(left), b = measure(right);
    if (!left || !right || Math.max(a, b) > width) continue;
    const wordBreak = /\s/u.test(chars[i - 1]) || /\s/u.test(chars[i]);
    const cost = Math.abs(a - b) + (wordBreak ? 0 : width);
    if (cost < bestCost) { best = [left, right]; bestCost = cost; }
  }
  return best;
}
function drawFilmEnding(elapsed, duration) {
  const c = paperColors(), key = photoKeyForLetter(), hasPhoto = key != null && imageOf(assetSource(key));
  const hold = Math.min(project.directed ? project.tailSeconds : 3, duration * .44), fade = Math.min(1.4, duration * .13);
  ctx.fillStyle = c.paper; ctx.fillRect(0, 0, 1280, 720);
  // 사진을 종이 속으로 서서히 사라지게 한 뒤 마지막 인사를 보여 줍니다.
  if (hasPhoto && elapsed < hold + fade) {
    ctx.save(); ctx.globalAlpha = 1 - Direction.ease((elapsed - hold) / fade);
    filmImage(key, 44, 30, 1192, 660);
    ctx.restore();
    return;
  }
  const cardStart = hasPhoto ? hold + fade : 0;
  ctx.save();
  ctx.globalAlpha = Direction.ease((elapsed - cardStart) / Math.min(.85, duration * .1));
  const message = (project.ending || '').trim() || '함께해 주셔서 고맙습니다.';
  const signature = [project.school, project.name ? project.name + ' 올림' : ''].filter(Boolean).join('  ·  ');
  const width = 1024;
  let fontSize = 54, rows;
  while (!rows) {
    ctx.font = fontSize + 'px "' + family(project.titleFont) + '", sans-serif';
    rows = endingLines(message, width);
    if (!rows && fontSize <= 32) rows = wrapWords(message, width, fontSize, project.titleFont);
    if (!rows) fontSize -= 2;
  }
  const baseline = (signature ? 350 : 380) - (rows.length - 1) * 39;
  rows.forEach((line, i) => filmType(line, 640, baseline + i * 78, fontSize, c.ink, project.titleFont, width, 'center'));
  if (signature) {
    const bottom = baseline + (rows.length - 1) * 78;
    filmRule(621, bottom + 37, 38, c.accent);
    filmType(signature, 640, bottom + 83, 22, c.soft, project.captionFont, 1000, 'center');
  }
  ctx.restore();
}

// ---------- 장면 전환 ----------
// 사진 사이는 바로 넘기고, 편지 앞에서만 한 박자 쉬어 갑니다. 재생할 때만 적용합니다.
function drawChapterFade(scene, elapsed) {
  if (!playing && !exporting) return;
  let opacity = 0;
  const precedesLetter = scene.kind === 'family' || (scene.kind === 'grade' && scene.index === 5 && !project.includeFamily);
  if (precedesLetter) opacity = Direction.ease((elapsed - scene.duration + .65) / .65);
  if (scene.kind === 'letter') opacity = 1 - Direction.ease(elapsed / .55);
  if (opacity <= 0) return;
  ctx.save(); ctx.globalAlpha = opacity; ctx.fillStyle = paperColors().paper; ctx.fillRect(0, 0, 1280, 720); ctx.restore();
}

function draw(t = time) {
  if (!composition) return;
  ctx.setTransform(canvas.width / 1280, 0, 0, canvas.height / 720, 0, 0);
  const p = palette();
  ctx.fillStyle = p.bg; ctx.fillRect(0, 0, 1280, 720);
  const scene = composition.scenes[chapterAt(t)], elapsed = t - scene.start, phase = Math.min(1, elapsed / scene.duration);
  const moving = playing || exporting;
  ctx.save();
  if (project.transition === 'slide' && moving && elapsed < .35) ctx.translate(90 * (1 - elapsed / .35), 0);
  write(project.school || 'OUR MOMENTS', 640, 42, 16, p.muted);
  if (scene.kind === 'intro' && !beforePhoto() && !nowPhoto() && !clipAt(t)) drawOpeningSlate();
  else if (scene.kind === 'intro' && project.transition === 'sequence' && project.introMode === 'dissolve') drawMemoryOpening(phase);
  else if (scene.kind === 'intro' && project.introMode === 'smile') { write(project.filmTitle, 640, 105, 42, p.ink, project.titleFont); smilingPair(phase); }
  else if (scene.kind === 'intro') {
    write(project.filmTitle, 640, 111, 44, p.ink, project.titleFont);
    const clip = clipAt(t);
    if (!clip || !drawClip(clip.asset, 230, 150, 820, 480)) overlap(['beforePhoto', 'nowPhoto'], phase);
    write(phase < .5 ? '처음 학교에 온 날' : '이만큼 자란 오늘', 640, 677, 26, p.ink);
  }
  else if (scene.kind === 'grade') drawGrowthPhoto(scene, t);
  else if (scene.kind === 'family') project.directed ? directedFamily(phase, t) : familyScene(phase, t);
  else if (scene.kind === 'letter') drawLetterPage(phase);
  else drawFilmEnding(elapsed, scene.duration);
  ctx.restore();
  if (project.transition === 'sequence') drawChapterFade(scene, elapsed);
  if (project.transition === 'fade' && moving && !(project.directed && scene.kind === 'ending' && phase > .5)) {
    const a = Math.max(0, 1 - Math.min(elapsed / .4, (scene.duration - elapsed) / .4));
    ctx.fillStyle = p.bg; ctx.globalAlpha = a * .85; ctx.fillRect(0, 0, 1280, 720); ctx.globalAlpha = 1;
  }
}
