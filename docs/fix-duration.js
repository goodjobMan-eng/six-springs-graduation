'use strict';
// 브라우저 녹화 기능(MediaRecorder)은 녹화가 끝나기 전에 파일 머리말을 써 버려서
// 영상 길이가 0초나 몇 초로 잘못 기록됩니다. 저장이 끝난 뒤 이 기기 안에서
// 실제 영상 길이를 계산해 머리말을 고칩니다. 영상과 소리 데이터는 건드리지 않습니다.
(function (root) {
  const u32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
  const u64 = (b, o) => u32(b, o) * 4294967296 + u32(b, o + 4);
  const type = (b, o) => String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
  function put32(b, o, v) { b[o] = (v >>> 24) & 255; b[o + 1] = (v >>> 16) & 255; b[o + 2] = (v >>> 8) & 255; b[o + 3] = v & 255; }
  function put64(b, o, v) { put32(b, o, Math.floor(v / 4294967296)); put32(b, o + 4, v % 4294967296); }
  function boxes(b, start, end) {
    const list = [];
    for (let o = start; o + 8 <= end;) {
      let size = u32(b, o), header = 8;
      if (size === 1) { size = u64(b, o + 8); header = 16; }
      else if (size === 0) size = end - o;
      if (size < header || o + size > end) break;
      list.push({o, size, header, type:type(b, o)});
      o += size;
    }
    return list;
  }
  const child = (b, box, name) => boxes(b, box.o + box.header, box.o + box.size).find(x => x.type === name);

  // ---------- MP4 (조각으로 나뉜 MP4) ----------
  function fixMp4(input) {
    const b = new Uint8Array(input), top = boxes(b, 0, b.length);
    const moov = top.find(x => x.type === 'moov');
    if (!moov || !top.some(x => x.type === 'moof')) return null;
    const mvex = child(b, moov, 'mvex'), defaults = {};
    if (mvex) for (const trex of boxes(b, mvex.o + 8, mvex.o + mvex.size).filter(x => x.type === 'trex')) defaults[u32(b, trex.o + 12)] = u32(b, trex.o + 20);
    // 조각마다 시작 시각 + 샘플 길이를 더해 트랙의 실제 끝 시각을 구합니다.
    const ends = {};
    for (const moof of top.filter(x => x.type === 'moof')) {
      for (const traf of boxes(b, moof.o + 8, moof.o + moof.size).filter(x => x.type === 'traf')) {
        const inner = boxes(b, traf.o + 8, traf.o + traf.size), tfhd = inner.find(x => x.type === 'tfhd');
        if (!tfhd) continue;
        const flags = u32(b, tfhd.o + 8) & 0xffffff, track = u32(b, tfhd.o + 12);
        let p = tfhd.o + 16, fallback = defaults[track] || 0;
        if (flags & 1) p += 8; if (flags & 2) p += 4;
        if (flags & 8) fallback = u32(b, p);
        const tfdt = inner.find(x => x.type === 'tfdt');
        let t = tfdt ? (b[tfdt.o + 8] === 1 ? u64(b, tfdt.o + 12) : u32(b, tfdt.o + 12)) : (ends[track] || 0);
        for (const trun of inner.filter(x => x.type === 'trun')) {
          const tf = u32(b, trun.o + 8) & 0xffffff, n = u32(b, trun.o + 12);
          let q = trun.o + 16; if (tf & 1) q += 4; if (tf & 4) q += 4;
          const per = (tf & 0x100 ? 4 : 0) + (tf & 0x200 ? 4 : 0) + (tf & 0x400 ? 4 : 0) + (tf & 0x800 ? 4 : 0);
          for (let i = 0; i < n; i++, q += per) t += tf & 0x100 ? u32(b, q) : fallback;
        }
        ends[track] = Math.max(ends[track] || 0, t);
      }
    }
    const mvhd = child(b, moov, 'mvhd');
    if (!mvhd) return null;
    const v1 = b[mvhd.o + 8] === 1, movieScale = u32(b, mvhd.o + (v1 ? 28 : 20));
    let movieDuration = 0;
    const traks = boxes(b, moov.o + 8, moov.o + moov.size).filter(x => x.type === 'trak');
    for (const trak of traks) {
      const tkhd = child(b, trak, 'tkhd'), mdia = child(b, trak, 'mdia'), mdhd = mdia && child(b, mdia, 'mdhd');
      if (!tkhd || !mdhd) continue;
      const tv1 = b[tkhd.o + 8] === 1, id = u32(b, tkhd.o + (tv1 ? 28 : 20)), mv1 = b[mdhd.o + 8] === 1;
      const scale = u32(b, mdhd.o + (mv1 ? 28 : 20)), mediaDur = ends[id] || 0, inMovie = Math.round(mediaDur / scale * movieScale);
      if (!mediaDur || !scale) continue;
      movieDuration = Math.max(movieDuration, inMovie);
      if (mv1) put64(b, mdhd.o + 32, mediaDur); else put32(b, mdhd.o + 24, Math.min(mediaDur, 4294967295));
      if (tv1) put64(b, tkhd.o + 36, inMovie); else put32(b, tkhd.o + 28, inMovie);
    }
    if (!movieDuration) return null;
    if (v1) put64(b, mvhd.o + 32, movieDuration); else put32(b, mvhd.o + 24, movieDuration);
    // 조각 MP4 전체 길이(mehd)를 넣거나 고칩니다. 조각 위치는 각 조각 기준이라 바뀌지 않습니다.
    if (!mvex) return b;
    const mehd = child(b, mvex, 'mehd');
    if (mehd) { if (b[mehd.o + 8] === 1) put64(b, mehd.o + 12, movieDuration); else put32(b, mehd.o + 12, movieDuration); return b; }
    const add = new Uint8Array(20);
    put32(add, 0, 20); add.set([109, 101, 104, 100], 4); add[8] = 1; put64(add, 12, movieDuration);
    const out = new Uint8Array(b.length + 20), at = mvex.o + 8;
    out.set(b.subarray(0, at)); out.set(add, at); out.set(b.subarray(at), at + 20);
    put32(out, moov.o, moov.size + 20); put32(out, mvex.o, mvex.size + 20);
    return out;
  }

  // ---------- WebM ----------
  function vint(b, o) {
    let len = 1, mask = 0x80;
    while (len <= 8 && !(b[o] & mask)) { len++; mask >>= 1; }
    if (len > 8) return null;
    let value = b[o] & (mask - 1), unknown = value === mask - 1;
    for (let i = 1; i < len; i++) { value = value * 256 + b[o + i]; if (b[o + i] !== 255) unknown = false; }
    return {len, value, unknown};
  }
  function idLen(b, o) { let len = 1, mask = 0x80; while (len <= 4 && !(b[o] & mask)) { len++; mask >>= 1; } return len; }
  function readId(b, o) { const n = idLen(b, o); let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[o + i]; return {id:v, len:n}; }
  function fixWebm(input, ms) {
    const b = new Uint8Array(input);
    let o = 0, head = readId(b, o);
    if (head.id !== 0x1A45DFA3) return null;
    const headSize = vint(b, head.len); o = head.len + headSize.len + headSize.value;
    const seg = readId(b, o);
    if (seg.id !== 0x18538067) return null;
    const segSize = vint(b, o + seg.len), segStart = o + seg.len + segSize.len;
    for (let p = segStart; p < b.length;) {
      const el = readId(b, p), sz = vint(b, p + el.len);
      if (!sz) return null;
      const body = p + el.len + sz.len;
      if (el.id === 0x1549A966) {
        // Segment 크기가 정해진 파일은 고치지 않습니다. 녹화 파일은 보통 '크기 모름'입니다.
        if (!segSize.unknown) return null;
        // Info 안에 Duration(밀리초 단위 실수)이 없으면 넣고, 있으면 고칩니다.
        let scale = 1000000;
        for (let q = body; q < body + sz.value;) {
          const c = readId(b, q), cs = vint(b, q + c.len), cb = q + c.len + cs.len;
          if (c.id === 0x2AD7B1) { scale = 0; for (let i = 0; i < cs.value; i++) scale = scale * 256 + b[cb + i]; if (!scale) scale = 1000000; }
          if (c.id === 0x4489) {
            const view = new DataView(b.buffer, b.byteOffset + cb, cs.value);
            if (cs.value === 8) view.setFloat64(0, ms * 1e6 / scale); else if (cs.value === 4) view.setFloat32(0, ms * 1e6 / scale);
            return b;
          }
          q = cb + cs.value;
        }
        const dur = new Uint8Array(11); dur.set([0x44, 0x89, 0x88]);
        new DataView(dur.buffer).setFloat64(3, ms * 1e6 / scale);
        const newSize = sz.value + 11, sizeBytes = new Uint8Array(8);
        sizeBytes[0] = 1; for (let i = 7, v = newSize; i >= 1; i--, v = Math.floor(v / 256)) sizeBytes[i] = v & 255;
        const end = body + sz.value;
        const out = new Uint8Array(b.length - sz.len + 8 + 11);
        out.set(b.subarray(0, p + el.len), 0);
        out.set(sizeBytes, p + el.len);
        out.set(b.subarray(body, end), p + el.len + 8);
        out.set(dur, p + el.len + 8 + sz.value);
        out.set(b.subarray(end), p + el.len + 8 + sz.value + 11);
        return out;
      }
      if (sz.unknown) return null;
      p = body + sz.value;
    }
    return null;
  }

  // 고칠 수 없는 파일이면 원래 파일을 그대로 돌려줍니다.
  async function fixRecordedDuration(blob, seconds) {
    try {
      const buffer = await blob.arrayBuffer();
      const fixed = blob.type.startsWith('video/webm') ? fixWebm(buffer, seconds * 1000) : fixMp4(buffer);
      return fixed ? new Blob([fixed], {type:blob.type}) : blob;
    } catch { return blob; }
  }
  const api = {fixMp4, fixWebm, fixRecordedDuration};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window === 'object' ? window : globalThis);
