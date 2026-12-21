function setupPlayer(page = {}) {
  const video = document.getElementById('clip');
  const sound = document.getElementById('sound');
  const motion = document.getElementById('motion');
  const preferredVolume = 0.3;
  const touchDevice = window.matchMedia('(hover: none) and (pointer: coarse)').matches
    || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  let paused = false;
  let playlist = [];
  let fallbackPlaylist = [];
  let order = [];
  let position = 0;
  let errorStreak = 0;
  let retryTimer = null;

  // Keep this purely decorative video inline, including in WeChat/QQ/X5-based browsers.
  video.controls = false;
  video.removeAttribute('controls');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.setAttribute('x5-playsinline', '');
  video.setAttribute('x5-video-player-type', 'h5');
  video.setAttribute('x5-video-player-fullscreen', 'false');
  if ('disablePictureInPicture' in video) video.disablePictureInPicture = true;
  if ('disableRemotePlayback' in video) video.disableRemotePlayback = true;
  function leaveNativeVideo() {
    if (document.pictureInPictureElement === video && typeof document.exitPictureInPicture === 'function') {
      document.exitPictureInPicture().catch(() => {});
    }
    if (document.fullscreenElement === video && typeof document.exitFullscreen === 'function') {
      document.exitFullscreen().catch(() => {});
    }
    if (video.webkitDisplayingFullscreen && typeof video.webkitExitFullscreen === 'function') {
      try { video.webkitExitFullscreen(); } catch {}
    }
  }
  video.addEventListener('enterpictureinpicture', leaveNativeVideo);
  video.addEventListener('webkitbeginfullscreen', leaveNativeVideo);
  document.addEventListener('fullscreenchange', leaveNativeVideo);

  const manifest = Array.isArray(window.KOUBO_BACKGROUND_VIDEOS) ? window.KOUBO_BACKGROUND_VIDEOS : [];
  const manifestSources = manifest.map(safeUrl).filter(Boolean);
  const remoteSources = (Array.isArray(page.backgroundLinks) ? page.backgroundLinks : [])
    .map(safeUrl)
    .filter(Boolean);
  const pageSource = safeUrl(page.backgroundVideo?.url);
  if (remoteSources.length) {
    playlist = remoteSources;
    fallbackPlaylist = manifestSources.length ? manifestSources : (pageSource ? [pageSource] : []);
  } else if (manifestSources.length) {
    playlist = manifestSources;
  } else if (pageSource) {
    playlist = [pageSource];
  } else {
    const sample = video.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"') ? 'sample.mp4' : 'sample.webm';
    playlist = [safeUrl(sample)].filter(Boolean);
  }
  function shuffle(items) {
    for (let index = items.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [items[index], items[swap]] = [items[swap], items[index]];
    }
    return items;
  }
  function shuffleOrder(avoidFirst) {
    order = shuffle(playlist.slice());
    if (avoidFirst && order.length > 1 && order[0] === avoidFirst) {
      const swap = 1 + Math.floor(Math.random() * (order.length - 1));
      [order[0], order[swap]] = [order[swap], order[0]];
    }
    position = 0;
  }

  function label(button, text) {
    button.title = text;
    button.setAttribute('aria-label', text);
  }
  function refresh() {
    document.body.classList.toggle('paused', paused);
    label(motion, paused ? '播放动效' : '暂停动效');
    label(sound, video.muted ? '开启声音' : '静音');
    sound.classList.toggle('audible', !video.muted);
  }
  function startVideo() {
    if (paused || !playlist.length) return;
    video.play().catch(error => {
      if (error.name !== 'NotAllowedError') {
        refresh();
        return;
      }
      // Browsers may block audible autoplay until the user interacts.
      if (!video.muted) {
        video.muted = true;
        refresh();
      }
      video.play().catch(() => refresh());
    });
  }
  function advance() {
    if (!playlist.length) return;
    if (order.length > 1) {
      position += 1;
      if (position >= order.length) shuffleOrder(order[order.length - 1]);
    }
    video.src = order[position];
    if (!paused) startVideo();
  }

  video.addEventListener('play', refresh);
  video.addEventListener('pause', refresh);
  video.addEventListener('volumechange', refresh);
  video.addEventListener('loadeddata', () => video.classList.add('is-ready'));
  video.addEventListener('playing', () => { errorStreak = 0; });
  video.addEventListener('ended', () => {
    if (playlist.length > 1) advance();
  });
  video.addEventListener('error', () => {
    errorStreak += 1;
    video.classList.remove('is-ready');
    if (errorStreak >= Math.max(1, playlist.length)) {
      if (fallbackPlaylist.length) {
        playlist = fallbackPlaylist;
        fallbackPlaylist = [];
        errorStreak = 0;
        shuffleOrder();
        video.loop = playlist.length === 1;
        video.src = order[0];
        if (!paused) startVideo();
      }
      return;
    }
    if (retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      advance();
    }, 250);
  });
  motion.addEventListener('click', () => {
    paused = !paused;
    if (paused) video.pause();
    else startVideo();
    refresh();
  });
  sound.addEventListener('click', () => {
    video.muted = !video.muted;
    if (!video.muted && video.paused && !paused) startVideo();
    refresh();
  });

  video.muted = true;
  video.volume = preferredVolume;
  if (playlist.length) {
    shuffleOrder();
    video.loop = playlist.length === 1;
    video.src = order[0];
  }
  refresh();
  if (!paused) {
    // On phones, start muted so stock/embedded browsers don't hijack the decorative
    // video into their native full-screen player. The sound button still works.
    if (!touchDevice) {
      video.muted = false;
      refresh();
    }
    startVideo();
  }
}
