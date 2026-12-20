function setupBackground(savedTheme) {
  const params = new URLSearchParams(location.search);
  const backdrop = document.getElementById('backdrop');
  const picker = document.getElementById('theme');
  const compare = document.getElementById('compare');
  const themes = Array.from(picker.options, option => option.value);
  const defaultTheme = themes.includes(savedTheme) ? savedTheme : 'dots';
  const info = document.getElementById('info');
  const sectionThemes = ['checker', 'mosaic', 'diamond', 'grid'];
  const sectionTheme = params.get('sectionbg');
  if (info && sectionThemes.includes(sectionTheme)) info.dataset.sectionbg = sectionTheme;

  function setTheme(name) {
    const theme = themes.includes(name) ? name : defaultTheme;
    picker.value = theme;
    backdrop.dataset.theme = theme;
    backdrop.replaceChildren();
    if (theme === 'tracks') {
      const score = [
        [0, 4, 9], [1, 14, 4], [1, 20, 3], [2, 24, 7], [3, 32, 5],
        [1, 39, 8], [0, 49, 11], [2, 64, 4], [2, 69, 4], [3, 74, 8],
        [4, 84, 4], [2, 90, 5], [1, 96, 3]
      ];
      for (const side of ['top', 'bottom']) {
        const lane = document.createElement('div');
        lane.className = 'lane ' + side;
        for (const [row, offset, duration] of score) {
          const note = document.createElement('i');
          note.style.left = offset + '%';
          note.style.top = row * 20 + '%';
          note.style.width = duration + '%';
          lane.append(note);
        }
        backdrop.append(lane);
      }
    } else if (theme === 'coast') {
      for (const layer of ['clouds', 'sea', 'gulls']) {
        const strip = document.createElement('div');
        strip.className = layer;
        backdrop.append(strip);
      }
    }
  }

  setTheme(params.get('compare'));
  compare.hidden = !params.has('compare');
  picker.addEventListener('change', () => {
    setTheme(picker.value);
    const url = new URL(location.href);
    url.searchParams.set('compare', picker.value);
    if (url.protocol !== 'file:') history.replaceState(null, '', url);
  });
  document.getElementById('exit-preview').addEventListener('click', () => {
    compare.hidden = true;
    document.getElementById('motion').focus();
  });
}
