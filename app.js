const $ = selector => document.querySelector(selector);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function showLoading(ready) {
  const dialog = $('#opening');
  if (dialog.open) return;
  document.documentElement.classList.add('is-loading');
  dialog.oncancel = event => event.preventDefault();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  dialog.className = '';
  dialog.showModal();
  const fill = dialog.querySelector('.fill');
  // Commit the empty track before starting the transition, including replays.
  fill.getBoundingClientRect();
  dialog.classList.add('filling');
  await Promise.all([delay(reduced ? 250 : 880), Promise.race([ready.catch(error => console.error(error)), delay(4000)])]);
  dialog.classList.add('done');
  document.documentElement.classList.remove('is-loading');
  await delay(reduced ? 100 : 530);
  dialog.close();
}

function firstFrame(video) {
  if (video.readyState >= 2 || video.error) return Promise.resolve();
  return new Promise(resolve => {
    const finish = () => {
      video.removeEventListener('loadeddata', finish);
      video.removeEventListener('error', finish);
      resolve();
    };
    video.addEventListener('loadeddata', finish);
    video.addEventListener('error', finish);
  });
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}
function appendFormattedText(parent, text) {
  const pattern = /\*\*([^*\n]+?)\*\*|\{(green|blue|red)\}([^{\n]*?)\{\/\2\}/g;
  let last = 0;
  let match;
  while ((match = pattern.exec(text))) {
    if (match.index > last) parent.append(document.createTextNode(text.slice(last, match.index)));
    if (match[1] !== undefined) {
      const strong = element('strong');
      appendFormattedText(strong, match[1]);
      parent.append(strong);
    } else {
      const span = element('span');
      span.className = 'note-tone-' + match[2];
      appendFormattedText(span, match[3]);
      parent.append(span);
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) parent.append(document.createTextNode(text.slice(last)));
}
function safeUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value, location.href);
    return (['https:', 'http:'].includes(url.protocol) || (location.protocol === 'file:' && !/^[a-z][a-z0-9+.-]*:/i.test(value) && !value.startsWith('/') && !value.startsWith('//'))) ? url.href : '';
  } catch { return ''; }
}

function memberCard(member, index) {
  const card = element('li');
  card.className = 'member-card';
  const portrait = element('div');
  portrait.className = 'member-portrait';
  const avatar = safeUrl(member.avatar?.url);
  if (avatar) {
    const image = element('img');
    image.src = avatar;
    image.alt = member.avatar.alt || member.name + ' 头像';
    image.loading = 'lazy';
    image.decoding = 'async';
    portrait.append(image);
  } else {
    portrait.classList.add('member-portrait-empty');
    portrait.append(element('span', Array.from(member.name)[0] || '?'));
  }
  const meta = element('div');
  meta.className = 'member-meta';
  const tags = element('div');
  tags.className = 'member-tags';
  if (member.role) {
    const role = element('span', member.role);
    role.className = 'member-role';
    tags.append(role);
  }
  const number = element('span', String(index + 1).padStart(2, '0'));
  number.className = 'member-index';
  number.setAttribute('aria-hidden', 'true');
  tags.append(number);
  meta.append(tags);
  const name = element('h4', member.name);
  name.className = 'member-name';
  meta.append(name);
  if (member.intro) {
    const intro = element('p', member.intro);
    intro.className = 'member-intro';
    meta.append(intro);
  }
  const link = safeUrl(member.link);
  if (link) {
    const anchor = element('a', '访问主页');
    anchor.className = 'member-link';
    anchor.href = link;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.setAttribute('aria-label', '访问' + member.name + '的主页（在新窗口打开）');
    const arrow = element('span', '↗');
    arrow.className = 'member-link-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    anchor.append(arrow);
    meta.append(anchor);
  }
  card.append(portrait, meta);
  return card;
}

function setupMemberScroll(stage, group, count) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = Math.max(12, count * 12) * 1000;
  let width = group.getBoundingClientRect().width;
  let last = performance.now();
  let holdUntil = 0;
  let touching = false;
  let syncPosition = false;
  let position = stage.scrollLeft;
  let target = position;
  let hovering = false;
  let frameId = 0;
  let inView = true;

  const wrap = value => width > 0 ? ((value % width) + width) % width : 0;
  const measure = () => {
    const offset = target - position;
    width = group.getBoundingClientRect().width;
    position = wrap(position);
    target = position + offset;
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(measure).observe(group);
  window.addEventListener('resize', measure);

  stage.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey) return;
    const raw = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!raw || !width) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1;
    event.preventDefault();
    if (syncPosition) {
      position = target = stage.scrollLeft;
      syncPosition = false;
    }
    target += raw * unit;
    holdUntil = performance.now() + 1500;
  }, { passive: false });

  stage.addEventListener('touchstart', () => { touching = true; syncPosition = true; }, { passive: true });
  const releaseTouch = () => {
    touching = false;
    holdUntil = performance.now() + 1500;
    syncPosition = true;
  };
  stage.addEventListener('touchend', releaseTouch, { passive: true });
  stage.addEventListener('touchcancel', releaseTouch, { passive: true });
  stage.addEventListener('focusin', () => {
    position = target = stage.scrollLeft;
    syncPosition = false;
  });
  stage.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch') return;
    hovering = true;
    position = target = stage.scrollLeft;
  });
  stage.addEventListener('pointerleave', event => {
    if (event.pointerType === 'touch') return;
    hovering = false;
  });

  const tick = now => {
    frameId = 0;
    if (!inView || document.hidden) return;
    const delta = Math.min(now - last, 120);
    last = now;
    if (syncPosition && !touching && now >= holdUntil) {
      position = target = stage.scrollLeft;
      syncPosition = false;
    }
    if (!touching && !syncPosition) {
      if (!hovering && !reduced.matches && now >= holdUntil && !document.body.classList.contains('paused') && width) {
        target += width / duration * delta;
      }
      // Ease toward the target so wheel steps and automatic motion are visually continuous.
      position += (target - position) * (1 - Math.exp(-delta / 85));
      if (Math.abs(target - position) < 0.002) position = target;
      stage.scrollLeft = wrap(position);
    }
    if (inView && !document.hidden) frameId = requestAnimationFrame(tick);
  };
  const stopTick = () => {
    if (!frameId) return;
    cancelAnimationFrame(frameId);
    frameId = 0;
  };
  const requestTick = () => {
    if (frameId || !inView || document.hidden) return;
    last = performance.now();
    frameId = requestAnimationFrame(tick);
  };
  if (typeof IntersectionObserver === 'function') {
    const rect = stage.getBoundingClientRect();
    inView = rect.bottom > 0 && rect.top < window.innerHeight;
    new IntersectionObserver(entries => {
      inView = entries.some(entry => entry.isIntersecting);
      if (inView) requestTick(); else stopTick();
    }, { threshold: 0.01 }).observe(stage);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopTick(); else requestTick();
  });
  requestTick();
}

function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = t => ((ax * t + bx) * t + cx) * t;
  const sampleY = t => ((ay * t + by) * t + cy) * t;
  const slopeX = t => (3 * ax * t + 2 * bx) * t + cx;
  return progress => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    let t = progress;
    for (let i = 0; i < 8; i += 1) {
      const x = sampleX(t) - progress;
      if (Math.abs(x) < 1e-6) return sampleY(t);
      const slope = slopeX(t);
      if (Math.abs(slope) < 1e-6) break;
      t = Math.min(1, Math.max(0, t - x / slope));
    }
    let low = 0;
    let high = 1;
    for (let i = 0; i < 20; i += 1) {
      const x = sampleX(t);
      if (Math.abs(x - progress) < 1e-6) break;
      if (x < progress) low = t;
      else high = t;
      t = (low + high) / 2;
    }
    return sampleY(t);
  };
}

function setupPageScroll() {
  const info = document.getElementById('info');
  if (!info) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 800;
  const ease = cubicBezier(0.32, 0.72, 0, 1);
  let running = false;
  let touchStart = null;
  const infoTop = () => info.getBoundingClientRect().top + window.scrollY;
  const busy = () => document.documentElement.classList.contains('is-loading') || Boolean(document.getElementById('opening')?.open);

  function slideTo(target) {
    if (running) return;
    const from = window.scrollY;
    if (Math.abs(target - from) < 1) return;
    const root = document.documentElement;
    const previousBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    running = true;
    let startedAt = null;
    const frame = now => {
      if (startedAt === null) startedAt = now;
      const progress = Math.min((now - startedAt) / duration, 1);
      window.scrollTo(0, from + (target - from) * ease(progress));
      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        window.scrollTo(0, target);
        root.style.scrollBehavior = previousBehavior;
        running = false;
      }
    };
    requestAnimationFrame(frame);
  }

  function onWheel(event) {
    if (reduced.matches || event.ctrlKey || event.metaKey || busy()) return;
    if (running) {
      event.preventDefault();
      return;
    }
    if (event.defaultPrevented) return;
    const top = window.scrollY;
    if (event.deltaY > 0 && top <= 2) {
      event.preventDefault();
      slideTo(infoTop());
    } else if (event.deltaY < 0 && Math.abs(top - infoTop()) <= 2) {
      event.preventDefault();
      slideTo(0);
    }
  }

  function onTouchStart(event) {
    if (event.touches.length !== 1) {
      touchStart = null;
      return;
    }
    touchStart = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY,
      ignore: event.target instanceof Element && Boolean(event.target.closest('.member-stage')),
    };
  }

  function onTouchMove(event) {
    if (reduced.matches || busy()) return;
    if (running) {
      event.preventDefault();
      return;
    }
    if (!touchStart || event.touches.length !== 1) return;
    if (event.defaultPrevented || touchStart.ignore) return;
    const dx = event.touches[0].clientX - touchStart.x;
    const dy = touchStart.y - event.touches[0].clientY;
    if (Math.abs(dy) < 12 || Math.abs(dy) <= Math.abs(dx)) return;
    const top = window.scrollY;
    if (dy > 0 && top <= 2) {
      event.preventDefault();
      touchStart = null;
      slideTo(infoTop());
    } else if (dy < 0 && Math.abs(top - infoTop()) <= 2) {
      event.preventDefault();
      touchStart = null;
      slideTo(0);
    }
  }

  function onTouchEnd() {
    touchStart = null;
  }

  document.querySelector('.jump')?.addEventListener('click', event => {
    if (reduced.matches) return;
    if (busy() || running) {
      event.preventDefault();
      return;
    }
    if (window.scrollY <= 2) {
      event.preventDefault();
      slideTo(infoTop());
    }
  });

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: false });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onTouchEnd, { passive: true });
}

function renderMembers(card, block) {
  const members = Array.isArray(card.members) ? card.members.filter(member => member?.name) : [];
  if (!members.length) return;

  const marquee = element('div');
  marquee.className = 'member-marquee';
  marquee.setAttribute('role', 'group');
  marquee.setAttribute('aria-label', card.title + '成员卡片滚动区');
  const groups = members.length === 1 ? 5 : members.length <= 3 ? 3 : 2;
  const stage = element('div');
  stage.className = 'member-stage';
  const track = element('div');
  track.className = 'member-track';
  const group = element('ul');
  group.className = 'member-group';
  members.forEach((member, index) => group.append(memberCard(member, index)));
  track.append(group);
  for (let copy = 1; copy < groups; copy += 1) {
    const repeat = group.cloneNode(true);
    repeat.classList.add('member-repeat');
    repeat.setAttribute('aria-hidden', 'true');
    // Visual repeats stay clickable for mouse users; keep them out of the tab order instead of making the card inert.
    repeat.querySelectorAll('a, button, input, select, textarea, [tabindex]').forEach(node => {
      node.tabIndex = -1;
    });
    track.append(repeat);
  }
  stage.append(track);
  marquee.append(stage);
  block.append(marquee);
  return { stage, group, count: members.length };
}

function renderRuleWork(work) {
  const url = safeUrl(work.url);
  const cover = safeUrl(work.cover?.url);
  const card = element(url ? 'a' : 'div');
  card.className = 'rule-work' + (url ? '' : ' rule-work-pending');
  if (url) {
    card.href = url;
    card.target = '_blank';
    card.rel = 'noopener noreferrer';
  }
  if (cover) {
    const backdrop = element('img');
    backdrop.className = 'rule-work-bg';
    backdrop.src = cover;
    backdrop.alt = '';
    backdrop.loading = 'lazy';
    backdrop.setAttribute('aria-hidden', 'true');
    const image = element('img');
    image.className = 'rule-work-cover';
    image.src = cover;
    image.alt = (work.title || '参考作品') + ' 封面';
    image.loading = 'lazy';
    card.append(backdrop, image);
  } else {
    const placeholder = element('span', url ? '♪' : '＋');
    placeholder.className = 'rule-work-cover rule-work-cover-empty';
    placeholder.setAttribute('aria-hidden', 'true');
    card.append(placeholder);
  }
  const text = element('span');
  text.className = 'rule-work-text';
  const title = element('span', work.title || '参考作品');
  title.className = 'rule-work-title';
  text.append(title);
  if (url) {
    const link = element('span', work.url);
    link.className = 'rule-work-url';
    text.append(link);
  }
  card.append(text);
  return card;
}

function renderRules(block, card) {
  const parts = Array.isArray(card.parts) ? card.parts : [];
  if (!parts.length) return;
  const colors = ['green', 'blue', 'red'];
  const list = element('div');
  list.className = 'rules-list';
  parts.forEach((part, index) => {
    const color = colors.includes(part.color) ? part.color : 'green';
    const section = element('details');
    section.className = 'rule-part rule-' + color;
    const summary = element('summary');
    summary.className = 'rule-summary';
    const number = element('span', String(index + 1));
    number.className = 'rule-number';
    const main = element('span');
    main.className = 'rule-summary-main';
    const head = element('span');
    head.className = 'rule-head';
    const label = element('span', part.label || '');
    label.className = 'rule-label';
    head.append(label);
    if (part.bpm) {
      const bpm = element('span');
      bpm.className = 'rule-bpm';
      const prefix = element('span', 'BPM');
      prefix.className = 'rule-bpm-prefix';
      bpm.append(prefix, element('strong', part.bpm));
      head.append(bpm);
    }
    main.append(head);
    const facts = element('span');
    facts.className = 'rule-summary-facts';
    const addFact = (labelText, value) => {
      if (!value) return;
      const fact = element('span');
      fact.className = 'rule-fact';
      fact.append(element('span', labelText), element('strong', value));
      facts.append(fact);
    };
    addFact('风格', part.style);
    addFact('作品时长', part.duration);
    if (facts.childElementCount) main.append(facts);
    const hint = element('span');
    hint.className = 'rule-toggle-hint';
    const openLabel = element('span', '展开详情');
    openLabel.className = 'rule-toggle-open';
    const closeLabel = element('span', '收起详情');
    closeLabel.className = 'rule-toggle-close';
    const chevron = element('span');
    chevron.className = 'rule-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    hint.append(openLabel, closeLabel, chevron);
    summary.append(number, main, hint);
    section.append(summary);
    const detail = element('div');
    detail.className = 'rule-detail';
    const addDetail = (headingText, text) => {
      if (!text) return;
      const detailBlock = element('section');
      detailBlock.className = 'rule-detail-block';
      const heading = element('h5', headingText);
      const paragraph = element('p');
      paragraph.className = 'rule-detail-text';
      appendFormattedText(paragraph, text);
      detailBlock.append(heading, paragraph);
      detail.append(detailBlock);
    };
    addDetail('段落简介', part.description);
    addDetail('段落风格', part.styleNote);
    const works = Array.isArray(part.works) ? part.works : [];
    if (works.length) {
      const detailBlock = element('section');
      detailBlock.className = 'rule-detail-block rule-detail-block--works';
      detailBlock.append(element('h5', '参考作品'));
      const worksInner = element('div');
      worksInner.className = 'rule-works-inner';
      const grid = element('div');
      grid.className = 'rule-works';
      for (const item of works) grid.append(renderRuleWork(item));
      worksInner.append(grid);
      detailBlock.append(worksInner);
      detail.append(detailBlock);
    }
    section.append(detail);
    list.append(section);
  });
  block.append(list);
  if (card.note) {
    const note = element('p');
    note.className = 'rules-note';
    appendFormattedText(note, card.note);
    block.append(note);
  }
}

function renderCard(card, position) {
  const block = element('article');
  block.id = 'card-' + (position + 1);
  if (card.__component === 'call.rules') block.classList.add('rules-card');
  const title = element('h3', card.title);
  if (card.__component === 'call.members') {
    block.classList.add('members-card');
    const head = element('div');
    head.className = 'members-head';
    head.append(title);
    block.append(head);
  } else {
    block.append(title);
  }
  if (card.body) {
    const body = element('p');
    appendFormattedText(body, card.body);
    if (card.__component === 'call.rules') body.className = 'rules-lead';
    block.append(body);
  }
  if (card.__component === 'call.schedule') {
    const list = element('dl');
    for (const row of card.rows) {
      const pair = element('div');
      pair.append(element('dt', row.label), element('dd', row.value));
      list.append(pair);
    }
    block.append(list);
  }
  if (card.__component === 'call.action' && safeUrl(card.url)) {
    const link = element('a', card.button || '填写报名表');
    link.href = safeUrl(card.url);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    if (link.href === 'https://docs.qq.com/form/page/DZVdIcVJ6ZkJxRmRy') {
      const row = element('div');
      row.className = 'signup-row';
      const qr = element('a');
      qr.className = 'signup-qr';
      qr.href = link.href;
      qr.target = '_blank';
      qr.rel = 'noopener noreferrer';
      const img = element('img');
      img.src = 'signup-form.webp';
      img.alt = '扫码填写音MAD公开招募合作参加收集表';
      img.loading = 'lazy';
      qr.append(img);
      row.append(link, qr);
      block.append(row);
    } else {
      block.append(link);
    }
  }
  if (card.__component === 'call.media' && safeUrl(card.asset?.url)) {
    const video = card.asset.mime.startsWith('video/');
    const node = element(video ? 'video' : 'img');
    if (video) {
      node.controls = true;
      node.preload = 'metadata';
      node.playsInline = true;
    } else {
      node.loading = 'lazy';
      node.alt = card.asset.alt || card.title;
    }
    node.src = safeUrl(card.asset.url);
    block.append(node);
  }
  if (card.__component === 'call.bilibili' && /^BV[a-z0-9]{10}$/i.test(card.bvid)) {
    const frame = element('iframe');
    frame.title = card.title;
    frame.loading = 'lazy';
    frame.allowFullscreen = true;
    frame.src = 'https://player.bilibili.com/player.html?autoplay=0&bvid=' + card.bvid;
    block.append(frame);
  }
  if (card.__component === 'call.rules') renderRules(block, card);
  const memberScroll = card.__component === 'call.members' ? renderMembers(card, block) : null;
  $('#cards').append(block);
  if (memberScroll) setupMemberScroll(memberScroll.stage, memberScroll.group, memberScroll.count);
}

async function renderCover(page) {
  document.title = page.title;
  const title = $('h1');
  const logoUrl = safeUrl(page.logo?.url);
  if (logoUrl) {
    const logo = new Image();
    logo.alt = page.title;
    logo.src = logoUrl;
    try {
      await logo.decode();
      title.replaceChildren(logo);
      return;
    } catch {
      // Fall back to the text title if the uploaded logo cannot be decoded.
    }
  }
  title.textContent = page.title;
  const length = Array.from(page.title).length;
  if (length > 4) title.style.fontSize = (96 / Math.min(length, 8)) + 'cqw';
}

async function main() {
  let page;
  try {
    const { source, snapshot } = document.documentElement.dataset;
    if (snapshot) {
      page = JSON.parse(decodeURIComponent(snapshot));
    } else {
      const response = await fetch(source, {cache: 'no-store'});
      if (!response.ok) throw new Error(String(response.status));
      page = await response.json();
    }
    await renderCover(page);
    $('#stage').textContent = page.stage || '';
    $('#stage').hidden = !page.stage;
    page.cards.forEach(renderCard);
    // Keep existing fragment links while showing signup before the schedule.
    const schedule = page.cards.findIndex(card => card.__component === 'call.schedule');
    if (schedule >= 0 && page.cards[schedule + 1]?.__component === 'call.action') {
      const cards = $('#cards').children;
      cards[schedule].before(cards[schedule + 1]);
    }
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch (error) {
    $('#stage').hidden = true;
    const message = error.message === '404' ? '公募公告尚未发布。' : '暂时无法加载公告，请刷新页面重试。';
    $('#cards').append(element('p', message));
  } finally {
    setupBackground(page?.background);
    setupPlayer(page || {});
  }
  await firstFrame($('#clip'));
}
$('#replay').addEventListener('click', () => showLoading(Promise.resolve()));
setupPageScroll();
showLoading(main());
