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

  const tick = now => {
    const delta = Math.min(now - last, 120);
    last = now;
    if (syncPosition && !touching && now >= holdUntil) {
      position = target = stage.scrollLeft;
      syncPosition = false;
    }
    if (!touching && !syncPosition) {
      if (!reduced.matches && now >= holdUntil && !document.body.classList.contains('paused') && width) {
        target += width / duration * delta;
      }
      // Ease toward the target so wheel steps and automatic motion are visually continuous.
      position += (target - position) * (1 - Math.exp(-delta / 85));
      if (Math.abs(target - position) < 0.002) position = target;
      stage.scrollLeft = wrap(position);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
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
    repeat.inert = true;
    track.append(repeat);
  }
  stage.append(track);
  marquee.append(stage);
  block.append(marquee);
  return { stage, group, count: members.length };
}

function renderCard(card, position) {
  const block = element('article');
  block.id = 'card-' + (position + 1);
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
  if (card.body) block.append(element('p', card.body));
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
    block.append(link);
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
  const memberScroll = card.__component === 'call.members' ? renderMembers(card, block) : null;
  $('#cards').append(block);
  if (memberScroll) setupMemberScroll(memberScroll.stage, memberScroll.group, memberScroll.count);
  if (position < 3 && card.title.length <= 8) {
    const jump = element('a', card.title);
    jump.href = '#' + block.id;
    $('nav').append(jump);
  }
}

function renderCover(page) {
  document.title = page.title;
  const title = $('h1');
  title.textContent = page.title;
  const length = Array.from(page.title).length;
  if (length > 4) title.style.fontSize = (96 / Math.min(length, 8)) + 'cqw';
  if (safeUrl(page.logo?.url)) {
    const logo = new Image();
    logo.alt = page.title;
    logo.onload = () => title.replaceChildren(logo);
    logo.src = safeUrl(page.logo.url);
  }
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
    renderCover(page);
    $('#stage').textContent = page.stage || '';
    $('#stage').hidden = !page.stage;
    page.cards.forEach(renderCard);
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
showLoading(main());
