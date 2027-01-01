// The maps. <div data-map="..."> shows: "all" (the full map, with layers to switch), "places", "place:id", "zone:id" or
// "npc:5+6". The full map also takes ?at=map,x,y and ?show=Layer. The data is in map/maps.js (Pages.World.cs, MapData).
(() => {
  const root = document.documentElement.dataset.root || '', M = MAPS;
  const colours = { Bosses: '#ff4d4d', Monsters: '#ff9d5c', Shops: '#ffd14d', 'Quest starts': '#5cc8ff', People: '#ffffff', Banks: '#ffe58a', Entrances: '#c79bff' };
  // Everything else gets a hue a golden angle from the last, so neighbours in the list look different.
  let hue = 0;
  const colour = name => colours[name] ??= `hsl(${(hue += 137.5) % 360} 80% 65%)`;

  /** Every mark, by layer: { x, y, map, text, url }. */
  const layers = {};
  const mark = (layer, map, x, y, text, url) => (layers[layer] ??= []).push({ layer, map, x, y, text, url });
  for (const l of ['Banks', 'Shops', 'Quest starts', 'People', 'Entrances', 'Bosses', 'Monsters']) layers[l] = [];
  for (const [name, url, level, layer, spots] of Object.values(M.npcs)) for (const [z, x, y] of spots) mark(layer, z, x, y, name + (level ? ` (level ${level})` : ''), url);
  for (const [z, x, y, id, name] of M.ways) mark('Entrances', z, x, y, 'Way into ' + name, `places/${id}.html`);
  for (const [name, spots] of Object.entries(M.things)) for (const [z, x, y] of spots) mark(name, z, x, y, name);

  function start(box) {
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), images = {}, what = box.dataset.map, full = what === 'all';
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Map. Use the arrow keys to move and + and - to zoom.');
    box.append(canvas);
    let map = 0, cx = 0, cy = 0, zoom = 4, marks = [], picked = null, on = new Set(), frame;
    const query = new URLSearchParams(full ? location.search : '');

    const image = i => images[i] ??= (() => { const im = new Image(); im.onload = draw; im.src = `${root}map/${M.maps[i].id}.png`; return im; })();
    const size = () => [box.clientWidth, box.clientHeight];
    const sx = x => (x - cx) * zoom + size()[0] / 2, sy = y => (y - cy) * zoom + size()[1] / 2;
    const limits = () => { const m = M.maps[map], [w, h] = size(); return [Math.min(w / m.w, h / m.h, 4) * .7, 40]; };
    const clamp = () => {
      const m = M.maps[map], [lo, hi] = limits();
      zoom = Math.min(hi, Math.max(lo, zoom));
      cx = Math.min(m.x + m.w, Math.max(m.x, cx)); cy = Math.min(m.y + m.h, Math.max(m.y, cy));
    };
    const draw = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); };

    function label(text, x, y, px, fill) {
      g.font = `${px >= 15 ? 'italic ' : '600 '}${px}px Georgia, serif`;
      g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#000c'; g.fillStyle = fill;
      g.strokeText(text, x, y); g.fillText(text, x, y);
    }
    function paint() {
      const [w, h] = size(), dpr = devicePixelRatio || 1, m = M.maps[map], im = image(map);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      clamp();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = map ? '#0c0b0a' : '#335c9e';
      g.fillRect(0, 0, w, h);
      g.imageSmoothingEnabled = zoom < m.s;
      if (im.complete && im.naturalWidth) {
        // Only the part in view: some browsers won't stretch the whole world this far.
        const x0 = Math.max(m.x, Math.floor(cx - w / 2 / zoom)), y0 = Math.max(m.y, Math.floor(cy - h / 2 / zoom));
        const x1 = Math.min(m.x + m.w, Math.ceil(cx + w / 2 / zoom)), y1 = Math.min(m.y + m.h, Math.ceil(cy + h / 2 / zoom));
        if (x1 > x0 && y1 > y0) g.drawImage(im, (x0 - m.x) * m.s, (y0 - m.y) * m.s, (x1 - x0) * m.s, (y1 - y0) * m.s, sx(x0), sy(y0), (x1 - x0) * zoom, (y1 - y0) * zoom);
      }
      const r = Math.max(3, Math.min(7, zoom * .7));
      for (const k of marks) {
        const x = sx(k.x + .5), y = sy(k.y + .5);
        if (k.map !== map || x < -9 || y < -9 || x > w + 9 || y > h + 9) continue;
        g.beginPath(); g.arc(x, y, k === picked ? r + 2 : r, 0, 7);
        g.fillStyle = colour(k.layer); g.fill();
        g.lineWidth = k === picked ? 3 : 1.5; g.strokeStyle = k === picked ? '#fff' : '#000'; g.stroke();
      }
      if (map) return;
      // Names, biggest places first; one that would cover another waits for a closer look.
      const drawn = [];
      for (const [, name, x, y, pw, ph, region] of M.places) {
        if (region ? zoom > 9 : zoom < 1.4) continue;
        const px = region ? 17 : 13, X = sx(x + pw / 2), Y = region ? sy(y + ph / 2) : sy(y) - 3, half = name.length * px * .27;
        if (X < -half || Y < 0 || X > w + half || Y > h + 20 || drawn.some(o => Math.abs(o[0] - X) < o[2] + half && Math.abs(o[1] - Y) < 17)) continue;
        drawn.push([X, Y, half]);
        label(name, X, Y, px, region ? '#fff3cf' : '#ffd98a');
      }
    }

    /** Shows a box of tiles, with room round it. */
    const frameUp = (x0, y0, x1, y1, most = 14) => {
      const [w, h] = size();
      cx = (x0 + x1) / 2; cy = (y0 + y1) / 2;
      zoom = Math.min(w / (x1 - x0 + 8), h / (y1 - y0 + 8), most);
      draw();
    };
    const whole = () => {
      const m = M.maps[map], panel = box.querySelector('details.layers[open]'), [w] = size();
      // Fit it beside the layers panel, not under it.
      const under = panel && w > 700 ? (panel.offsetWidth + 16) / w : 0;
      frameUp(m.x - m.w * under / (1 - under), m.y, m.x + m.w, m.y + m.h);
    };

    const tip = document.createElement('div');
    tip.className = 'tip'; tip.hidden = true; tip.setAttribute('aria-live', 'polite');
    box.append(tip);
    function pick(k) {
      picked = k;
      tip.hidden = !k;
      if (k) {
        tip.replaceChildren(k.text);
        if (k.url) { const a = document.createElement('a'); a.href = root + k.url; a.textContent = k.text; tip.replaceChildren(a); }
        if (full) { const p = document.createElement('span'); p.className = 'dim'; p.textContent = ` at ${k.x}, ${k.y}`; tip.append(p); }
      }
      draw();
    }
    const near = (px, py) => {
      let best = null, d = 13 ** 2;
      for (const k of marks) if (k.map === map) { const e = (sx(k.x + .5) - px) ** 2 + (sy(k.y + .5) - py) ** 2; if (e < d) [best, d] = [k, e]; }
      return best;
    };

    // ---------- Moving about ----------
    const zoomAt = (f, px, py) => {
      const [w, h] = size(), wx = cx + (px - w / 2) / zoom, wy = cy + (py - h / 2) / zoom, [lo, hi] = limits();
      zoom = Math.min(hi, Math.max(lo, zoom * f));
      cx = wx - (px - w / 2) / zoom; cy = wy - (py - h / 2) / zoom;
      draw();
    };
    const fingers = new Map();
    let moved = 0;
    const at = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, at(e)); if (fingers.size === 1) moved = 0; canvas.classList.add('drag'); });
    canvas.addEventListener('pointermove', e => {
      const now = at(e), was = fingers.get(e.pointerId);
      if (!was) { canvas.style.cursor = near(...now) ? 'pointer' : ''; return; }
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        moved = 99;
        zoomAt(Math.hypot(now[0] - other[0], now[1] - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
      } else {
        moved += Math.abs(now[0] - was[0]) + Math.abs(now[1] - was[1]);
        cx -= (now[0] - was[0]) / zoom; cy -= (now[1] - was[1]) / zoom;
        draw();
      }
      fingers.set(e.pointerId, now);
    });
    const up = e => { if (fingers.delete(e.pointerId) && e.type === 'pointerup' && moved < 6) pick(near(...at(e))); if (!fingers.size) canvas.classList.remove('drag'); };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    // On a page with other things to read, the wheel scrolls the page until the map has been clicked.
    canvas.addEventListener('wheel', e => { if (!full && document.activeElement !== canvas) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0015)), ...at(e)); }, { passive: false });
    canvas.addEventListener('keydown', e => {
      const step = 60 / zoom, [w, h] = size();
      const go = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (go) { cx += go[0]; cy += go[1]; draw(); } else if (e.key === '+' || e.key === '=') zoomAt(1.4, w / 2, h / 2); else if (e.key === '-') zoomAt(1 / 1.4, w / 2, h / 2); else return;
      e.preventDefault();
    });
    const buttons = document.createElement('div');
    buttons.className = 'zoom';
    for (const [t, l, f] of [['+', 'Zoom in', 1.5], ['\u2212', 'Zoom out', 1 / 1.5]]) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = t; b.setAttribute('aria-label', l);
      b.onclick = () => zoomAt(f, size()[0] / 2, size()[1] / 2);
      buttons.append(b);
    }
    box.append(buttons);
    new ResizeObserver(draw).observe(box);

    // ---------- What it shows ----------
    const mapIndex = id => Math.max(0, M.maps.findIndex(m => m.id === id));
    const show = names => { on = new Set(names); marks = [...on].flatMap(n => layers[n] || []); };
    const everyday = ['Banks', 'Shops', 'Quest starts', 'People', 'Entrances', 'Bosses', 'Monsters'];
    const [kind, id] = what.split(':');

    if (kind === 'npc') {
      const ids = id.split('+').map(i => M.npcs[i]).filter(Boolean), names = new Set(ids.map(n => n[1]));
      marks = everyday.flatMap(l => layers[l]).filter(k => names.has(k.url));
      if (!marks.length) { box.parentElement.remove(); return; }
      // Open on the map most of them are on, with a way to the others.
      const by = Map.groupBy ? Map.groupBy(marks, k => k.map) : marks.reduce((m, k) => m.set(k.map, [...(m.get(k.map) || []), k]), new Map());
      const open = i => { map = i; pick(null); const s = by.get(i); frameUp(Math.min(...s.map(k => k.x)), Math.min(...s.map(k => k.y)), Math.max(...s.map(k => k.x)), Math.max(...s.map(k => k.y))); };
      const maps = [...by].sort((a, b) => b[1].length - a[1].length).map(([i]) => i);
      if (maps.length > 1) box.append(chooser(maps, open));
      open(maps[0]);
    } else if (kind === 'place') {
      const [, , x, y, w, h] = M.places.find(p => p[0] === id);
      show(everyday); frameUp(x, y, x + w, y + h);
    } else if (kind === 'zone') { map = mapIndex(id); show(everyday); whole(); }
    else if (kind === 'places') { show(['Entrances']); whole(); }
    else full && fullMap();

    function chooser(maps, open) {
      const div = document.createElement('div'), s = document.createElement('select');
      div.className = 'layers';
      s.setAttribute('aria-label', 'Map');
      for (const i of maps) s.append(new Option(M.maps[i].name, i));
      s.onchange = () => open(+s.value);
      div.append(s);
      return div;
    }
    function fullMap() {
      const names = Object.keys(layers), wanted = query.get('show'), spot = query.get('at')?.split(',');
      show(wanted && layers[wanted] ? [wanted] : ['Banks', 'Shops', 'Quest starts', 'Entrances', 'Bosses']);
      const panel = document.createElement('details');
      panel.className = 'layers'; panel.open = innerWidth > 700;
      panel.innerHTML = '<summary>Show</summary>';
      const pickMap = chooser(M.maps.map((_, i) => i), i => { map = i; pick(null); whole(); }).firstChild;
      panel.append(pickMap);
      const group = (title, list) => {
        const b = document.createElement('b'); b.textContent = title; panel.append(b);
        for (const n of list) {
          const l = document.createElement('label'), c = document.createElement('input'), i = document.createElement('i');
          c.type = 'checkbox'; c.checked = on.has(n); i.style.background = colour(n);
          c.onchange = () => { c.checked ? on.add(n) : on.delete(n); show(on); pick(null); };
          l.append(c, i, n); panel.append(l);
        }
      };
      const gather = names.filter(n => M.resources.includes(n));
      group('People and places', everyday.filter(n => n !== 'Monsters').concat('Monsters'));
      group('Resources', gather);
      group('Stations', names.filter(n => !everyday.includes(n) && !gather.includes(n)));
      box.append(panel);
      if (spot?.length === 3) {
        map = mapIndex(spot[0]); pickMap.value = map;
        const [x, y] = [+spot[1], +spot[2]], k = { layer: 'Here', map, x, y, text: 'Here' };
        colours.Here = '#ff3df2';
        layers.Here = [k]; on.add('Here'); show(on);
        frameUp(x - 20, y - 20, x + 20, y + 20);
        pick(k);
      } else {
        // Something only found underground: open the cave with most of it.
        const count = {};
        for (const k of marks) count[k.map] = (count[k.map] || 0) + 1;
        if (wanted && marks.length && !count[0]) pickMap.value = map = +Object.keys(count).sort((a, b) => count[b] - count[a])[0];
        whole();
      }
    }
  }
  document.querySelectorAll('[data-map]').forEach(start);
})();
