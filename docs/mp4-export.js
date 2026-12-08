'use strict';
// Chrome·Edge의 기본 녹화(MediaRecorder)로 MP4를 만들면 일부 Windows 컴퓨터에서
// 그래픽 드라이버의 H.264 인코더 때문에 탭이 꺼집니다(STATUS_BREAKPOINT).
// 그래서 브라우저 내장 인코더(WebCodecs)를 '소프트웨어 방식'으로 지정해 MP4를 직접 만듭니다.
// 영상·소리는 이 기기 안에서만 처리되고, 파일 머리말에 실제 길이가 바로 기록됩니다.
(function (root) {
  const US = 1e6;
  const avcCodec = h => h > 720 ? 'avc1.640028' : 'avc1.42E01F';

  async function videoConfig(width, height, fps, bitrate) {
    if (!root.VideoEncoder) return null;
    const base = {codec:avcCodec(height), width, height, bitrate, framerate:fps, avc:{format:'avc'}, hardwareAcceleration:'prefer-software'};
    for (const codec of [base.codec, 'avc1.4D0028', 'avc1.42E028']) {
      const cfg = {...base, codec};
      try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch {}
    }
    return null;
  }
  async function audioConfig(sampleRate, numberOfChannels) {
    if (!root.AudioEncoder) return null;
    for (const [codec, kind] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
      const cfg = {codec, sampleRate, numberOfChannels, bitrate:128000};
      try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return {cfg, kind}; } catch {}
    }
    return null;
  }

  // 반환: {frame(t), finish(length) → Blob, cancel()} 또는 null(이 방식을 못 쓰는 브라우저)
  async function create({canvas, audioTrack, sampleRate, fps, bitrate, clock}) {
    if (!root.Mp4Muxer || !root.VideoFrame) return null;
    const {width, height} = canvas;
    const vcfg = await videoConfig(width, height, fps, bitrate);
    if (!vcfg) return null;
    const channels = audioTrack?.getSettings?.().channelCount || 2;
    const acfg = audioTrack && root.MediaStreamTrackProcessor ? await audioConfig(sampleRate, channels) : null;
    if (audioTrack && !acfg) return null; // 소리 없는 MP4보다는 기존 방식으로 저장합니다.

    const target = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({
      target, fastStart:'in-memory', firstTimestampBehavior:'cross-track-offset',
      video:{codec:'avc', width, height, frameRate:fps},
      audio:acfg ? {codec:acfg.kind, sampleRate, numberOfChannels:channels} : undefined
    });
    let failure = null;
    const fail = e => { failure = failure || e || Error('encode'); };
    // Windows의 Chrome 소프트웨어 인코더는 조각 길이(duration)를 비워 보내는 경우가 있어 직접 채웁니다.
    const bytes = chunk => { const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); return b; };
    const frameUs = Math.round(US / fps);
    const venc = new VideoEncoder({output:(chunk, meta) => {
      try { muxer.addVideoChunkRaw(bytes(chunk), chunk.type, chunk.timestamp, chunk.duration > 0 ? chunk.duration : frameUs, meta); } catch (e) { fail(e); }
    }, error:fail});
    venc.configure(vcfg);

    let aenc = null, reader = null, audioBase = null, pumping = null;
    if (acfg) {
      aenc = new AudioEncoder({output:(chunk, meta) => {
        // 소리 조각의 시각을 영상과 같은 시계(장면 시계)로 맞춥니다. 시작 전 조각은 버립니다.
        const ts = chunk.timestamp - audioBase.capture + audioBase.scene;
        if (ts < 0) return;
        const dur = chunk.duration > 0 ? chunk.duration : Math.round((acfg.kind === 'aac' ? 1024 : 960) * US / sampleRate);
        try { muxer.addAudioChunkRaw(bytes(chunk), chunk.type, ts, dur, meta); } catch (e) { fail(e); }
      }, error:fail});
      aenc.configure(acfg.cfg);
      reader = new MediaStreamTrackProcessor({track:audioTrack}).readable.getReader();
      pumping = (async () => {
        for (;;) {
          const {value, done} = await reader.read();
          if (done) break;
          if (!audioBase) audioBase = {capture:value.timestamp, scene:Math.round(clock() * US)};
          try { if (aenc.state === 'configured') aenc.encode(value); } finally { value.close(); }
        }
      })().catch(() => {});
    }

    let last = -1, count = 0;
    return {
      frame(t) {
        if (failure) throw failure;
        // 프레임 칸(1/fps초)에 맞춰 시각을 정합니다. 같은 칸에 두 장이 들어가지 않게 합니다.
        const k = Math.round(t * fps);
        if (k <= last) return;
        const ts = Math.round(k * US / fps);
        // 소프트웨어 인코더가 밀리면 그 장면은 건너뛰어 탭이 멈추지 않게 합니다.
        if (venc.encodeQueueSize > 6) return;
        const f = new VideoFrame(canvas, {timestamp:ts});
        try { venc.encode(f, {keyFrame:count % (fps * 2) === 0}); } finally { f.close(); }
        last = k; count++;
      },
      async finish() {
        try { await reader?.cancel(); } catch {}
        await pumping;
        await venc.flush(); if (aenc) await aenc.flush();
        if (failure) throw failure;
        muxer.finalize();
        venc.close(); aenc?.close();
        return new Blob([target.buffer], {type:'video/mp4'});
      },
      cancel() {
        try { reader?.cancel(); } catch {}
        try { venc.close(); } catch {} try { aenc?.close(); } catch {}
      }
    };
  }
  root.Mp4Export = {create};
})(typeof window !== 'undefined' ? window : globalThis);
