// Search, sortable and filterable tables, the skill calculator and the theme button.
(() => {
  const root = document.documentElement.dataset.root || '';
  const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];

  // ---------- Search ----------
  const q = $('#q'), hits = $('#hits');
  let index, on = -1;
  const load = () => {
    if (index) return;
    index = [];
    const s = document.createElement('script');
    s.src = root + 'search.js';
    s.onload = () => { index = SEARCH.map(e => [...e, e[0].toLowerCase()]); show(); };
    document.head.append(s);
  };
  const score = (name, text) => name === text ? 0 : name.startsWith(text) ? 1 : name.includes(' ' + text) ? 2 : name.includes(text) ? 3 : 9;
  function show() {
    const text = q.value.trim().toLowerCase(), words = text.split(/\s+/);
    on = -1;
    hits.replaceChildren();
    hits.hidden = !text;
    if (!text) return;
    const found = index.filter(e => words.every(w => e[5].includes(w) || e[2].toLowerCase().includes(w) || e[4].toLowerCase().includes(w)))
      .map(e => [score(e[5], text), e]).sort((a, b) => a[0] - b[0] || a[1][5].length - b[1][5].length).slice(0, 12);
    for (const [, [name, url, kind, icon]] of found) {
      const li = document.createElement('li'), a = document.createElement('a'), k = document.createElement('span');
      a.href = root + url;
      if (icon) { const i = new Image(24, 24); i.src = root + icon; i.alt = ''; i.onload = () => { if (i.naturalWidth < 64) i.style.imageRendering = 'pixelated'; }; i.style.objectFit = 'contain'; a.append(i); }
      k.textContent = kind;
      a.append(name, k); li.append(a); hits.append(li);
    }
    if (!found.length) { const p = document.createElement('p'); p.textContent = index.length ? `Nothing called "${q.value.trim()}".` : 'Loading...'; hits.append(p); }
  }
  q.addEventListener('focus', load);
  q.addEventListener('input', () => { load(); show(); });
  q.addEventListener('keydown', e => {
    const all = $$('a', hits);
    if (e.key === 'Escape') { q.value = ''; show(); }
    if (e.key === 'Enter' && all.length) { e.preventDefault(); all[Math.max(0, on)].click(); }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && all.length) {
      e.preventDefault();
      on = (on + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length;
      all.forEach((a, i) => a.classList.toggle('on', i === on));
      all[on].scrollIntoView({ block: 'nearest' });
    }
  });
  document.addEventListener('click', e => { if (!e.target.closest('.search')) hits.hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); } });

  // ---------- Tables ----------
  const value = td => td.dataset.v !== undefined ? +td.dataset.v : td.classList.contains('num') ? +td.textContent.replace(/[^\d.-]/g, '') : td.textContent.trim().toLowerCase();
  for (const table of $$('table.sort')) {
    if (table.tBodies[0].rows.length < 2) continue;
    $$('th', table).forEach((th, i) => {
      th.tabIndex = 0;
      const sort = () => {
        // Numbers go biggest first, words A to Z; again turns it round.
        const rows = [...table.tBodies[0].rows], numbers = typeof value(rows[0].cells[i]) === 'number';
        const was = th.getAttribute('aria-sort'), down = was ? was === 'ascending' : numbers;
        $$('th', table).forEach(o => o.removeAttribute('aria-sort'));
        th.setAttribute('aria-sort', down ? 'descending' : 'ascending');
        rows.map(r => [value(r.cells[i]), r])
          .sort(([a], [b]) => (typeof a === typeof b ? (a < b ? -1 : a > b ? 1 : 0) : typeof a === 'number' ? -1 : 1) * (down ? -1 : 1))
          .forEach(([, r]) => table.tBodies[0].append(r));
      };
      th.addEventListener('click', sort);
      th.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sort(); } });
    });
  }
  for (const input of $$('[data-filter]')) {
    const id = input.dataset.filter, rows = [...document.getElementById(id).tBodies[0].rows], kind = $(`[data-filter-kind=${id}]`), count = $(`[data-count=${id}]`);
    const apply = () => {
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      let n = 0;
      for (const r of rows) {
        const text = r.cells[0].textContent.toLowerCase();
        r.hidden = !(words.every(w => text.includes(w)) && (!kind?.value || r.cells[1].textContent === kind.value));
        n += !r.hidden;
      }
      count.textContent = `${n} shown`;
    };
    input.addEventListener('input', apply);
    kind?.addEventListener('change', apply);
    apply();
  }

  // ---------- Skill calculator (the curve in Skills.BuildTable) ----------
  const calc = $('.calc');
  if (calc) {
    const xpFor = l => Math.trunc(10 * (l - 1) ** 2.4 + 60 * (l - 1));
    const update = () => {
      const from = +$('[data-from]').value || 1, typed = $('[data-xp]').value, to = Math.min(99, +$('[data-to]').value || 1);
      const need = Math.max(0, xpFor(to) - (typed === '' ? xpFor(from) : +typed));
      $('output', calc).textContent = need ? `${need.toLocaleString('en')} experience to level ${to}` : `You already have level ${to}.`;
      for (const r of $$('table[data-calc] tbody tr')) {
        const n = Math.ceil(need / +r.cells[2].dataset.v);
        $('[data-need]', r).textContent = n.toLocaleString('en');
        r.cells[3].dataset.v = n;
      }
    };
    calc.addEventListener('input', update);
    update();
  }

  // ---------- Theme ----------
  $('#theme').addEventListener('click', () => {
    const d = document.documentElement, dark = d.dataset.theme ? d.dataset.theme === 'dark' : !matchMedia('(prefers-color-scheme:light)').matches;
    d.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', d.dataset.theme); } catch { /* private browsing */ }
  });
})();
