function setupPlayer(page) {
  const video = document.getElementById('clip');
  const player = document.getElementById('player');
  const seek = document.getElementById('seek');
  const sound = document.getElementById('sound');
  const expand = document.getElementById('expand');
  const motion = document.getElementById('motion');
  const toggle = document.getElementById('toggle');
  const ambient = document.getElementById('ambient');
  const ambientContext = ambient?.getContext('2d');
  const source = safeUrl(page.backgroundVideo?.url);
  const preferredVolume = 0.3;
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let failed = false;
  let ambientEnabled = Boolean(ambient && ambientContext);
  let ambientShown = false;

  function label(button, text) {
    button.title = text;
    button.setAttribute('aria-label',text);
  }
  function refresh() {
    document.body.classList.toggle('paused', paused);
    label(motion, paused ? '播放动效' : '暂停动效');
    toggle.classList.toggle('waiting',video.paused);
    toggle.setAttribute('aria-label',video.paused ? '播放视频' : '暂停视频');
    label(sound,video.muted ? '开启声音' : '静音');
    sound.classList.toggle('audible',!video.muted);
  }
  function play() {
    video.play().catch(() => refresh());
  }
  function paintAmbient() {
    if (!ambientEnabled || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
    const width = ambient.width;
    const height = ambient.height;
    const sourceAspect = video.videoWidth / video.videoHeight;
    const targetAspect = width / height;
    let sx = 0;
    let sy = 0;
    let sw = video.videoWidth;
    let sh = video.videoHeight;
    if (sourceAspect > targetAspect) {
      sw = sh * targetAspect;
      sx = (video.videoWidth - sw) / 2;
    } else {
      sh = sw / targetAspect;
      sy = (video.videoHeight - sh) / 2;
    }
    try {
      ambientContext.drawImage(video, sx, sy, sw, sh, 0, 0, width, height);
      if (ambientShown) ambient.classList.add('is-ready');
    } catch {
      ambientEnabled = false;
      ambient.classList.remove('is-ready');
    }
  }
  function followVideoFrames() {
    if (!ambientEnabled) return;
    if (typeof video.requestVideoFrameCallback === 'function') {
      const follow = () => {
        if (!ambientEnabled) return;
        paintAmbient();
        video.requestVideoFrameCallback(follow);
      };
      video.requestVideoFrameCallback(follow);
    } else {
      let last = 0;
      const tick = now => {
        if (!video.paused && now - last >= 40) {
          paintAmbient();
          last = now;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }
  video.addEventListener('play', () => {
    ambientShown = true;
    paintAmbient();
    refresh();
  });
  video.addEventListener('pause',refresh);
  video.addEventListener('volumechange', refresh);
  video.addEventListener('loadeddata', paintAmbient);
  video.addEventListener('seeked', paintAmbient);
  video.addEventListener('timeupdate', () => {
    const value = video.duration ? Math.round(1000 * video.currentTime / video.duration) : 0;
    seek.value = value;
    seek.style.setProperty('--at', (value / 10) + '%');
    seek.setAttribute('aria-valuetext', Math.round(value / 10) + '%');
  });
  seek.addEventListener('input', () => {
    if (Number.isFinite(video.duration)) video.currentTime = video.duration * seek.value / 1000;
  });
  motion.addEventListener('click', () => {
    paused = !paused;
    if (paused) video.pause();
    else if (!failed) play();
    refresh();
  });
  toggle.addEventListener('click', () => {
    if (video.paused) play();
    else video.pause();
  });
  sound.addEventListener('click', () => {
    video.muted = !video.muted;
    if (!video.muted && video.paused) play();
    refresh();
  });
  function setTheater(on) {
    document.body.classList.toggle('theater', on);
    label(expand, on ? '退出全屏' : '全屏播放');
    if (on) expand.focus();
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') setTheater(false);
  });
  expand.addEventListener('click', async () => {
    try {
      if (document.body.classList.contains('theater')) setTheater(false);
      else if (document.fullscreenElement) await document.exitFullscreen();
      else if (player.requestFullscreen) await player.requestFullscreen();
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
      else setTheater(true);
    } catch {
      setTheater(true);
    }
  });
  document.addEventListener('fullscreenchange', () => {
    label(expand,document.fullscreenElement ? '退出全屏' : '全屏播放');
  });
  video.addEventListener('error', () => {
    failed = true;
    ambientEnabled = false;
    ambient?.classList.remove('is-ready');
    document.getElementById('issue').hidden = false;
    for (const control of [sound,expand,toggle,seek]) control.hidden = true;
  });

  video.muted = true;
  video.volume = preferredVolume;
  if (source) {
    const poster = safeUrl(page.artwork?.url);
    if (poster) video.poster = poster;
    else video.removeAttribute('poster');
    video.src = source;
  } else {
    video.src = video.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"') ? 'sample.mp4' : 'sample.webm';
  }
  followVideoFrames();
  refresh();
  if (!paused) {
    video.muted = false;
    refresh();
    video.play().catch(error => {
      if (error.name !== 'NotAllowedError') {
        refresh();
        return;
      }
      // Browsers may block audible autoplay until the user interacts.
      video.muted = true;
      refresh();
      if (!paused) play();
    });
  }
}
