// Ember Studio DS: Cast › Trainers, all of them on one board (the 0.7 design, the GBA js/trsboard.js). One tile per
// person (js/ds/trainers.js meetings(): the rival's battles and versions, Vs. Seeker rematches, a name met again are one
// person, with how many times you battle them), in
// groups by the place of their first battle (js/ds/trainers.js where()). The bands close at the gym leaders, by level
// (the DS games keep no story order the editor can read): a place goes with the first leader stronger than its
// trainers. Then the trainers no map was seen starting, and the free slots (no name or no team). Pointing at a trainer
// shows them closer (picture, team, place); a click opens their board. The pill's filters (0.7's) light some and dim
// the rest; "Difficulty along the story" adds 0.7's curve on top. Nothing is edited here.
'use strict';

const DSTrsBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const ltr = s => '⁦' + s + '⁩';
  const X = DSTrainers, G = () => DS.g;
  // a picture from ds-mons' DSGfx (js/ds/gfx.js: trainerPic, monPic, monIcon), at the game's size for the CSS to
  // size; null when there is none or DSGfx is not loaded, and the screen draws its own placeholder
  const picOf = (kind, ...a) => {
    const Gx = typeof DSGfx !== 'undefined' ? DSGfx : null, g = G();
    if (!Gx || !g || typeof Gx[kind] !== 'function') return null;
    try { const c = Gx[kind](g, ...a); return c && !c.classList.contains('none') ? c : null; } catch (e) { console.error(e); return null; }
  };
  const MAX_NAMES = 80;                      // more lit trainers than this: no names under them (the callout has them)

  const P = Board.keeper();
  let B = null, nav = null, box = null, call = null, count = null, people = [], free = [], query = '';

  // ---------- the people: one per person, with every trainer number they battle you as ----------
  const FILTERS = [['map', 'On the maps'], ['leader', 'Leaders & Elite Four'], ['rival', 'Rival'], ['all', 'All'], ['free', 'Free slots']];
  function persons() {
    const g = G(), w = X.where(g), M = X.meetings(g), cls = g.trClasses.map(X.shown), out = [], frees = [], seen = new Set();
    const placeOf = id => { const L = (w && w.get(id)) || []; return L.length ? { place: L[0].place || T('Map') + ' ' + L[0].map, script: L.every(a => a.kind === 'script') } : null; };
    for (let i = 1; i < g.trainerCount; i++) {
      if (seen.has(i)) continue;
      if (!(g.trainerName(i) || '').trim() || !g.trainer(i).team.length) { seen.add(i); frees.push(i); continue; }
      const mt = M.get(i);
      let slots = [i], first = i, last = i, n = 1, versions = 0, seeker = false;
      if (mt) {
        const enc = mt.m.enc, end = enc[enc.length - 1];
        slots = [...new Set(enc.flatMap(e => e.slots.map(x => x.id)))];
        n = enc.length; versions = mt.m.versions ? enc[0].slots.length : 0; seeker = enc.some(e => e.seeker);
        // the first meeting a map starts (HeartGold's rival: the Cherrygrove battle, not the unused one before it)
        const k0 = enc.findIndex(e => e.slots.some(x => placeOf(x.id))), e0 = enc[Math.max(0, k0)];
        const s0 = e0.slots.find(x => placeOf(x.id)) || e0.slots[0];
        first = s0.id; last = (end.slots.find(x => x.v === s0.v) || end.slots[0]).id;
      }
      slots.forEach(x => seen.add(x));
      const t = g.trainer(first), name = g.trainerName(first) || '', c = cls[t.cls] || '', at = placeOf(first);
      out.push({ first, slots, n, last, versions, seeker, cls: t.cls, kind: X.kindOf(g, first), name,
        label: (c + ' ' + name).trim(), lvl: Math.max(...t.team.map(m => m.level)), place: at ? at.place : null, script: !!at && at.script });
    }
    out.forEach((p, k) => { p.i = k; });
    return { out, frees };
  }

  // ---------- the bands: each closes at a gym leader (their first battle), by level ----------
  function bands(ps = people) {
    const byPlace = new Map();
    for (const p of ps) if (p.place) { if (!byPlace.has(p.place)) byPlace.set(p.place, { place: p.place, ps: [] }); byPlace.get(p.place).ps.push(p); }
    const groups = [...byPlace.values()];
    for (const gr of groups) { gr.ps.sort((x, y) => x.lvl - y.lvl || x.first - y.first); const l = gr.ps.map(p => p.lvl); gr.lvl = l[(l.length - 1) >> 1]; }
    // each leader once, at their weakest battle on a map
    const first = new Map();
    for (const p of ps) if (p.kind === 'leader' && p.place && (!first.has(p.name) || p.lvl < first.get(p.name).lvl)) first.set(p.name, p);
    const ch = [...first.values()].sort((x, y) => x.lvl - y.lvl || x.first - y.first).map(p => ({ top: p.lvl, leaders: [p], gs: [], home: null }));
    const after = { gs: [], leaders: null };
    for (const gr of groups) {
      const k = ch.findIndex(c => gr.ps.includes(c.leaders[0]));
      if (k >= 0) { ch[k].home = gr; continue; }
      const j = ch.findIndex(c => gr.lvl < c.top);
      (j < 0 ? after : ch[j]).gs.push(gr);
    }
    const byLvl = (x, y) => x.lvl - y.lvl || (x.place < y.place ? -1 : 1);
    for (const c of ch) { c.gs.sort(byLvl); if (c.home) c.gs.push(c.home); }
    after.gs.sort(byLvl);
    return { out: [...ch.filter(c => c.gs.length), ...(after.gs.length ? [after] : [])], leaders: ch.length };
  }

  // ---------- drawing ----------
  // as 0.7's thumb(p.pic): every tile is the battle picture (Gen 4: the class's), cut to the figure (its painted pixels),
  // square and standing on the bottom, so the whole person fits the tile as 0.7's 64-pixel pictures do. The figure is
  // kept as a canvas per class (figure(cls)); the tiles use its data URL. The overworld person is on the trainer's
  // board ("On the map"), as 0.7 keeps it in the full editor.
  // kept while the class pictures' file is as it was: a picture drawn on ds-mons' workbench (DSMonPix.openTrainer), or
  // its Undo, writes a new copy of the file, and the figures are cut again
  let figs = new Map(), urls = new Map(), figG = null, figK = null;
  const picFile = () => { const g = G(), d = typeof DSGfx !== 'undefined' && DSGfx.GAMES && DSGfx.GAMES[g.key], i = d && d.trainers ? g.img.id(d.trainers) : -1; return i >= 0 ? g.img.overrides.get(i) || null : null; };
  function figure(cls) {
    const k = picFile();
    if (figG !== G() || figK !== k) { figs = new Map(); urls = new Map(); figG = G(); figK = k; }
    if (!figs.has(cls)) { let c = null; try { c = crop(cls); } catch (e) { console.error(e); } figs.set(cls, c); }
    return figs.get(cls);
  }
  function thumb(cls) {
    const c = figure(cls);
    if (!urls.has(cls)) urls.set(cls, c ? c.toDataURL() : '');
    return urls.get(cls);
  }
  function crop(cls) {
    const cv = picOf('trainerPic', cls); if (!cv) return null;
    const raw = typeof DSGfx.trainer === 'function' ? DSGfx.trainer(G(), cls) : null;
    if (!raw) return cv;
    let x0 = raw.w, y0 = raw.h, x1 = -1, y1 = -1;
    for (let y = 0; y < raw.h; y++) for (let x = 0; x < raw.w; x++) if (raw.px[y * raw.w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return cv;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, side = Math.max(bw, bh) + 2, c = document.createElement('canvas');
    c.width = c.height = side;
    c.getContext('2d').drawImage(cv, x0, y0, bw, bh, Math.floor((side - bw) / 2), side - bh - 1, bw, bh);
    return c;
  }
  // a copy of the figure as a canvas (one canvas can stand in one place only): for menus (Find, the class menu)
  function figCopy(cls) {
    const f = figure(cls); if (!f) return null;
    const c = h('canvas', { width: f.width, height: f.height, class: 'pixel' }); c.getContext('2d').drawImage(f, 0, 0); return c;
  }
  const initials = s => s.split(/[\s&]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('');
  function tile(p) {
    const c = X.className(G(), p.cls), u = thumb(p.cls);
    const el = h('div', { class: 'bd-tt' + (p.kind !== 'other' ? ' k-' + p.kind : ''), 'data-p': p.i, 'data-tr': p.first },
      u ? h('img', { src: u, alt: '', draggable: 'false' }) : h('span', { class: 'ds-tt-l' }, txt(initials(c))));
    if (p.n > 1) el.append(h('span', { class: 'bd-ttn' }, txt(p.n)));
    return el;
  }
  const places = (p, n) => (p === 1 ? T('1 place') : Tf('{n} places', { n: p })) + ' · ' + (n === 1 ? T('1 trainer') : Tf('{n} trainers', { n }));
  function build(width) {
    box = h('div', { class: 'bd-all bd-trs', style: { width: width + 'px' } });
    if (showCurve) box.append(curveBox(width));
    const { out, leaders } = bands();
    out.forEach((b, k) => {
      const n = b.gs.reduce((s, gr) => s + gr.ps.length, 0), sub = [txt(places(b.gs.length, n))];
      let title;
      if (b.leaders) { title = Tf('Up to level {n}', { n: b.top }); sub.unshift(h('bdi', { dir: 'auto' }, txt(b.leaders.map(p => p.label).join(' · '))), txt(' · ')); }
      else title = !leaders ? T('On the maps') : Tf('Above level {n}', { n: out[k - 1] ? out[k - 1].top : 0 });
      box.append(h('div', { class: 'bd-ab' }, h('div', { class: 'bd-abh' }, h('b', {}, title), h('span', {}, ...sub)),
        h('div', { class: 'bd-abf' }, ...b.gs.map(gr => h('div', { class: 'bd-tg', 'data-place': gr.place },
          h('div', { class: 'bd-tgh' }, h('bdi', { dir: 'auto' }, txt(gr.place))),
          h('div', { class: 'bd-tgf', style: { maxWidth: Math.min(gr.ps.length, 8) * 50 - 6 + 'px' } }, ...gr.ps.map(tile)))))));
    });
    const none = people.filter(p => !p.place);
    if (none.length) box.append(h('div', { class: 'bd-ab' }, h('div', { class: 'bd-abh' }, h('b', {}, T('Not on any map')),
      h('span', {}, T('No map was seen starting their battle (a phone rematch, the Battle Tower, a script the program cannot read)') + ' · ' + (none.length === 1 ? T('1 trainer') : Tf('{n} trainers', { n: none.length })))),
      h('div', { class: 'bd-abf' }, h('div', { class: 'bd-tg' }, h('div', { class: 'bd-tgf' }, ...none.map(tile))))));
    if (free.length) box.append(h('div', { class: 'bd-ab' }, h('div', { class: 'bd-abh' }, h('b', {}, T('Free slots')),
      h('span', {}, T('No name or no Pokémon') + ' · ' + free.length)),
      h('div', { class: 'bd-abf' }, h('div', { class: 'bd-tg' }, h('div', { class: 'bd-tgf bd-tff' }, ...free.map(id =>
        h('div', { class: 'bd-tt free', 'data-free': id, 'data-tr': id, title: Tf('Free slot #{n}: click to open it', { n: id }) }, txt(id))))))));
    box.append(call = h('div', { class: 'bd-acall bd-tcall', hidden: true }));
    return box;
  }

  // ---------- the callout: the trainer under the pointer, closer ----------
  function teamRow(t) {
    const g = G();
    return h('div', { class: 'bd-tct' }, ...t.team.map(m => h('div', { class: 'm' },
      picOf('monIcon', m.species, m.form) || h('span', { class: 'ds-tct-n' }, h('bdi', { dir: 'auto' }, txt(g.species[m.species] || '#' + m.species))),
      h('small', {}, txt(ltr(T('Lv') + ' ' + m.level))))));
  }
  function fillCall(p) {
    const g = G(), t = g.trainer(p.first), cls = X.className(g, t.cls);
    const pic = picOf('trainerPic', t.cls) || h('span', { class: 'ds-tt-l' }, txt(initials(cls)));
    const rows = [h('div', { class: 'bd-tcr' }, p.n > 1 ? h('span', { class: 'lab' }, T('First battle')) : '', teamRow(t))];
    if (p.n > 1) rows.push(h('div', { class: 'bd-tcr' }, h('span', { class: 'lab' }, T('Last battle')), teamRow(g.trainer(p.last))));
    call.replaceChildren(
      h('div', { class: 'bd-tch' }, h('div', { class: 'gr' }, pic), h('div', { class: 'tx' },
        h('small', { class: 'c' }, h('bdi', { dir: 'auto' }, txt(cls))),
        h('bdi', { class: 'g', dir: 'auto' }, txt(p.name)),
        h('small', { class: 'w' }, h('bdi', { dir: 'auto' }, txt(p.place ? p.place + (p.script ? ' (' + T('in a script') + ')' : '') : T('Not on any map'))), txt(' · ' + ltr('#' + p.first))),
        p.n > 1 ? h('small', { class: 'n' }, txt(Tf('{n} battles', { n: p.n }) + (p.versions ? ' · ' + Tf('{n} versions', { n: p.versions }) : '') + (p.seeker ? ' · ' + T('Vs. Seeker') : ''))) : '')),
      ...rows,
      h('div', { class: 'ft' }, h('span', { class: 'k' }, T('Click to open their board'))));
  }
  function showCall(te) {
    if (call._t === te && !call.hidden) return;
    box.querySelectorAll('.bd-tt.on').forEach(x => x !== te && x.classList.remove('on'));
    te.classList.add('on'); call._t = te;
    fillCall(people[+te.dataset.p]); call.hidden = false;
    Board.callAt(B, box, call, te);
  }
  function hideCall() {
    if (!call) return;
    call.hidden = true; call._t = null;
    box.querySelectorAll('.bd-tt.on').forEach(x => x.classList.remove('on'));
  }

  // ---------- Find: the rest dims, names appear under a few ----------
  let inF = null;                            // the trainers of the pill's filter (read once a filter)
  function lit() {
    const f = nav.filter, q = query.trim().toLowerCase().replace(/^#/, '');
    if (f === 'all' && !q) return null;
    if (f !== 'all' && (!inF || inF.f !== f)) inF = { f, set: new Set(nav.ids(f)) };
    const ok = (slots, text) => (f === 'all' || slots.some(s => inF.set.has(s))) && (!q || slots.some(s => String(s) === q) || text.toLowerCase().includes(q));
    const on = new Set();
    for (const p of people) if (ok(p.slots, p.label + ' ' + (p.place || ''))) on.add('p' + p.i);
    for (const id of free) if (ok([id], '')) on.add('f' + id);
    return on;
  }
  function filter() {
    const on = lit();
    box.classList.toggle('dim', !!on);
    box.querySelectorAll('.bd-tnm').forEach(x => x.remove());
    let n = 0;
    const named = on && on.size <= MAX_NAMES;
    for (const te of box.querySelectorAll('.bd-tt')) {
      const k = te.dataset.free ? 'f' + te.dataset.free : 'p' + te.dataset.p, hit = !!on && on.has(k);
      te.classList.toggle('hit', hit);
      if (!hit) continue;
      n++;
      if (named && !te.dataset.free) te.append(h('span', { class: 'bd-tnm' }, h('bdi', { dir: 'auto' }, txt(people[+te.dataset.p].name))));
    }
    box.querySelectorAll('.bd-tg').forEach(g => g.classList.toggle('hit', !!g.querySelector('.bd-tt.hit')));
    // a name that would run into the one before it on the same row is left out (the callout still has it)
    const rows = new Map();
    for (const el of box.querySelectorAll('.bd-tnm')) { const r = el.getBoundingClientRect(), k = Math.round(r.top); if (!rows.has(k)) rows.set(k, []); rows.get(k).push({ el, r }); }
    for (const list of rows.values()) {
      list.sort((x, y) => x.r.left - y.r.left);
      let edge = null;
      for (const { el, r } of list) { if (edge != null && r.left < edge + 4) { el.remove(); continue; } edge = r.right; }
    }
    count.textContent = !on ? Tf('{n} trainers', { n: people.length }) : n === 1 ? T('1 trainer') : Tf('{n} trainers', { n });
  }
  const open = te => nav.go(+te.dataset.tr);
  function pill() {
    const find = DataTable.find(query, v => { query = v; filter(); });
    find.placeholder = T('Name, class, # or place…');
    find.title = T('Find a trainer: name, class, number or place (Enter opens the first)');
    find.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const te = box && box.querySelector('.bd-tt.hit'); if (te) open(te); });
    count = h('span', { class: 'cnt' });
    const seg = h('div', { class: 'seg' }, ...FILTERS.map(([k, l]) => h('button', { class: nav.filter === k ? 'on' : '', 'data-filter': k,
      onclick: () => { nav.setFilter(k); pill(); filter(); } }, T(l))));
    const cb = h('button', { class: showCurve ? 'on' : '', 'data-curve': '', title: T('Each trainer\'s strongest Pokémon, place by place, against the gym leaders'),
      onclick: () => setCurve(!showCurve) }, T('Difficulty along the story'));
    DSFrame.context([...nav.viewSeg(), DataTable.dv(), seg, DataTable.dv(), find, count, DataTable.dv(), cb]);
  }

  // ---------- difficulty along the story (0.7's curve): each person's first battle, place by place ----------
  // x: the band (it closes at a gym leader) and the place's position in it; y: the strongest Pokémon of the first battle.
  // The usual level runs from 5 at the start through each leader; a trainer stands out when stronger than the next
  // leader (+3) or much weaker than the last one beaten (0.7's bounds).
  let showCurve = false, jumpTop = false;
  function curve(ps) {
    const { out } = bands(ps), pts = [], leaders = [];
    out.forEach((b, bi) => b.gs.forEach((gr, gi) => gr.ps.forEach((p, pi) => {
      const q = { p, x: bi + (gi + 0.15 + 0.7 * (pi + 0.5) / gr.ps.length) / b.gs.length, y: p.lvl, kind: p.kind };
      pts.push(q); if (b.leaders && b.leaders.includes(p)) leaders.push(q);
    })));
    leaders.sort((a, b) => a.x - b.x);
    const anchors = [{ x: 0, y: 5 }].concat(leaders.map(l => ({ x: l.x, y: l.y })));
    const expect = x => {
      for (let i = 1; i < anchors.length; i++) if (x <= anchors[i].x) { const a = anchors[i - 1], b = anchors[i]; return a.y + (b.y - a.y) * (x - a.x) / Math.max(1e-6, b.x - a.x); }
      const l = anchors[anchors.length - 1]; return l.y + Math.min(15, (x - l.x) * 10);
    };
    for (const q of pts) {
      const prev = [...leaders].reverse().find(l => l.x < q.x), next = leaders.find(l => l.x >= q.x);
      q.lo = Math.round((prev ? prev.y : 5) * 0.6) - 2; q.hi = next ? next.y + 3 : (prev ? prev.y : 5) + 15;
      q.exp = Math.round(expect(q.x)); q.off = q.kind === 'other' && (q.y > q.hi || q.y < q.lo);
    }
    return { pts, leaders, expect, n: out.length };
  }
  // where one trainer sits on the curve (for the warning on their board): read again after every change
  let cc = null;
  function onCurve(id) {
    const g = G(), key = X.meetings(g);        // a new object whenever the trainers, their teams, names or maps change
    if (!cc || cc.g !== g || cc.key !== key) { let c = { pts: [] }; try { c = curve(persons().out); } catch (e) { console.error(e); } cc = { g, key, c }; }
    return cc.c.pts.find(q => q.p.first === id) || null;
  }
  const COL = { leader: '#f2b705', elite: '#9b59b6', rival: '#3b82f6', other: '#9aa1b1' };
  function curveBox(width) {
    const c = curve(people), W = width - 32, H = 280, L = 34, Bm = 40, R = 10, Tm = 10, dpr = window.devicePixelRatio || 1;
    const maxY = Math.max(70, ...c.pts.map(q => q.y)) + 5, maxX = Math.max(1, c.n);
    const X = x => L + (W - L - R) * x / maxX, Y = y => H - Bm - (H - Bm - Tm) * y / maxY;
    const cv = h('canvas', { class: 'ds-curve', width: Math.round(W * dpr), height: Math.round(H * dpr), style: { width: W + 'px', height: H + 'px' } });
    let hover = null;
    const draw = () => {
      const ctx = cv.getContext('2d'), css = getComputedStyle(document.body);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.font = '11px ' + (css.fontFamily || 'sans-serif'); ctx.fillStyle = css.getPropertyValue('--ink3') || '#888'; ctx.strokeStyle = 'rgba(128,128,128,.22)';
      for (let y = 0; y <= maxY; y += 10) { ctx.beginPath(); ctx.moveTo(L, Y(y)); ctx.lineTo(W - R, Y(y)); ctx.stroke(); ctx.fillText(String(y), 6, Y(y) + 4); }
      // the leaders under the axis
      ctx.textAlign = 'center';
      for (const l of c.leaders) { ctx.fillText(l.p.name, X(l.x), H - Bm + 16); ctx.fillText(ltr(T('Lv') + ' ' + l.y), X(l.x), H - Bm + 30); ctx.beginPath(); ctx.moveTo(X(l.x), Tm); ctx.lineTo(X(l.x), H - Bm); ctx.stroke(); }
      ctx.textAlign = 'start';
      ctx.strokeStyle = 'rgba(80,160,255,.8)'; ctx.lineWidth = 2; ctx.beginPath();
      for (let k = 0; k <= 200; k++) { const x = maxX * k / 200, y = c.expect(x); k ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)); }
      ctx.stroke(); ctx.lineWidth = 1;
      for (const q of c.pts) {
        const r = q.kind === 'other' ? 3 : 5;
        ctx.fillStyle = q.off ? '#e03131' : COL[q.kind] || COL.other; ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), r, 0, 7); ctx.fill();
        if (q === hover) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), r + 3, 0, 7); ctx.stroke(); ctx.lineWidth = 1; }
      }
    };
    const near = e => {
      const r = cv.getBoundingClientRect(), z = r.width / W, mx = (e.clientX - r.left) / z, my = (e.clientY - r.top) / z;
      let best = null, d = 64;
      for (const q of c.pts) { const dd = (X(q.x) - mx) ** 2 + (Y(q.y) - my) ** 2; if (dd < d) { d = dd; best = q; } }
      return best;
    };
    cv.addEventListener('pointermove', e => {
      const q = near(e); if (q === hover) return; hover = q; draw();
      cv.style.cursor = q ? 'pointer' : '';
      cv.title = q ? q.p.label + ' · ' + ltr(T('Lv') + ' ' + q.y) + (q.p.place ? ' · ' + q.p.place : '') + (q.off ? ' · ' + Tf('about {e} is usual here', { e: q.exp }) : '') : '';
    });
    cv.addEventListener('pointerleave', () => { hover = null; draw(); });
    cv.addEventListener('click', e => { const q = near(e); if (q) nav.go(q.p.first); });
    cv.addEventListener('pointerdown', e => e.stopPropagation());
    draw();
    const key = (col, label) => h('span', { class: 'ds-ck' }, h('i', { style: { background: col } }), T(label));
    const off = c.pts.filter(q => q.off).length;
    return h('div', { class: 'bd-ab ds-curve-ab' },
      h('div', { class: 'bd-abh' }, h('b', {}, T('Difficulty along the story')),
        h('span', {}, T('The strongest Pokémon of each trainer\'s first battle, place by place; the bands end at the gym leaders') + ' · ' + (off === 1 ? T('1 far off the curve') : Tf('{n} far off the curve', { n: off })))),
      cv,
      h('div', { class: 'ds-ckeys' }, key(COL.leader, 'Leader'), key(COL.elite, 'Elite Four, champion'), key(COL.rival, 'Rival'), key(COL.other, 'Trainer'),
        key('#e03131', 'Far off the curve'), h('span', { class: 'ds-ck' }, h('i', { class: 'ln' }), T('Usual level'))));
  }
  function setCurve(on) { showCurve = on; jumpTop = on; DS.show('trainers'); }

  // draw all the trainers in root. n: { go(id), steps(on), viewSeg(), ids(f), filter, setFilter(f) }
  function render(root, n) {
    const g = G();
    nav = n;
    Board.closeMenu();
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, 'all:' + g.name);
    inF = null;
    ({ out: people, frees: free } = persons());
    const width = Math.max(760, Math.min(1400, B.view.clientWidth - 96));
    B.put(build(width), 0, 0);
    pill(); filter();
    // a click on a trainer (not the end of a drag) opens their board; pointing at one shows them closer
    let down = null;
    box.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; hideCall(); });
    box.addEventListener('click', e => {
      const te = e.target.closest('.bd-tt');
      if (!te || !down || Math.abs(e.clientX - down[0]) + Math.abs(e.clientY - down[1]) > 4) return;
      open(te);
    });
    box.addEventListener('pointerover', e => {
      if (B.view.classList.contains('panning')) return;
      const te = e.target.closest('.bd-tt:not(.free)');
      if (te) showCall(te); else hideCall();
    });
    box.addEventListener('pointerleave', hideCall);
    B.view.append(Board.ladder(n.steps('all'), B));
    // the first time: from the top, at their own size; then where you left it
    if (B.kept && !jumpTop) Board.show(B);
    else { jumpTop = false; B.setState({ x: Math.max(16, (B.view.clientWidth - width) / 2), y: Board.pad().t + 18, z: 1 }); Board.drawn(B.world); }
  }
  return { render, persons, bands: () => bands(), curve: () => curve(people), onCurve, setCurve, figCopy, get people() { return people; }, get board() { return B; } };
})();
