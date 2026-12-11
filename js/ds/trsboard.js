// Ember Studio DS: Cast › Trainers, all of them on one board (the 0.7 design, the GBA js/trsboard.js). One tile per
// person (Platinum: a trainer and their Vs. Seeker rematches are one person, with how many times you battle them), in
// groups by the place of their first battle (js/ds/trainers.js where()). The bands close at the gym leaders, by level
// (the DS games keep no story order the editor can read): a place goes with the first leader stronger than its
// trainers. Then the trainers no map was seen starting, and the free slots (no name or no team). Pointing at a trainer
// shows them closer (picture, team, place); a click opens their board. Nothing is edited here.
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
  const kindOf = c => /elite four|champion/i.test(c) ? 'elite' : /leader/i.test(c) ? 'leader' : /rival/i.test(c) ? 'rival' : 'other';
  function persons() {
    const g = G(), w = X.where(g), rem = X.rematches(g), cls = g.trClasses.map(X.shown), out = [], frees = [], seen = new Set();
    for (let i = 1; i < g.trainerCount; i++) {
      const r = rem && rem.of.get(i), id = r ? r.e.ids[0] : i;          // a rematch stage: its person is the first battle
      if (seen.has(id)) continue;
      const t = g.trainer(id), name = g.trainerName(id) || '';
      seen.add(id);
      if (!name.trim() || !t.team.length) { frees.push(id); continue; }
      const slots = r ? r.e.ids.filter(v => v && v !== 0xFFFF) : [id];
      slots.forEach(s => seen.add(s));
      const at = slots.map(s => (w && w.get(s)) || []).find(a => a.length) || [];
      const c = cls[t.cls] || '';
      out.push({ first: id, slots, n: slots.length, last: slots[slots.length - 1], cls: t.cls, kind: kindOf(c), name,
        label: (c + ' ' + name).trim(), lvl: Math.max(...t.team.map(m => m.level)), place: at.length ? at[0].place || T('Map') + ' ' + at[0].map : null, script: !!at.length && at.every(a => a.kind === 'script') });
    }
    out.forEach((p, i) => { p.i = i; });
    return { out, frees };
  }

  // ---------- the bands: each closes at a gym leader (their first battle), by level ----------
  function bands() {
    const byPlace = new Map();
    for (const p of people) if (p.place) { if (!byPlace.has(p.place)) byPlace.set(p.place, { place: p.place, ps: [] }); byPlace.get(p.place).ps.push(p); }
    const groups = [...byPlace.values()];
    for (const gr of groups) { gr.ps.sort((x, y) => x.lvl - y.lvl || x.first - y.first); const l = gr.ps.map(p => p.lvl); gr.lvl = l[(l.length - 1) >> 1]; }
    // each leader once, at their weakest battle on a map
    const first = new Map();
    for (const p of people) if (p.kind === 'leader' && p.place && (!first.has(p.name) || p.lvl < first.get(p.name).lvl)) first.set(p.name, p);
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
  let thumbs = new Map(), thumbG = null;
  function thumb(cls) {
    if (thumbG !== G()) { thumbs = new Map(); thumbG = G(); }
    if (!thumbs.has(cls)) { const cv = picOf('trainerPic', cls); thumbs.set(cls, cv ? cv.toDataURL() : ''); }
    return thumbs.get(cls);
  }
  const initials = s => s.split(/[\s&]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('');
  function tile(p) {
    const u = thumb(p.cls), c = X.className(G(), p.cls);
    const el = h('div', { class: 'bd-tt' + (p.kind !== 'other' ? ' k-' + p.kind : ''), 'data-p': p.i, 'data-tr': p.first },
      u ? h('img', { src: u, alt: '', draggable: 'false' }) : h('span', { class: 'ds-tt-l' }, txt(initials(c))));
    if (p.n > 1) el.append(h('span', { class: 'bd-ttn' }, txt(p.n)));
    return el;
  }
  const places = (p, n) => (p === 1 ? T('1 place') : Tf('{n} places', { n: p })) + ' · ' + (n === 1 ? T('1 trainer') : Tf('{n} trainers', { n }));
  function build(width) {
    box = h('div', { class: 'bd-all bd-trs', style: { width: width + 'px' } });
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
    if (p.n > 1) rows.push(h('div', { class: 'bd-tcr' }, h('span', { class: 'lab' }, T('Last rematch')), teamRow(g.trainer(p.last))));
    call.replaceChildren(
      h('div', { class: 'bd-tch' }, h('div', { class: 'gr' }, pic), h('div', { class: 'tx' },
        h('small', { class: 'c' }, h('bdi', { dir: 'auto' }, txt(cls))),
        h('bdi', { class: 'g', dir: 'auto' }, txt(p.name)),
        h('small', { class: 'w' }, h('bdi', { dir: 'auto' }, txt(p.place ? p.place + (p.script ? ' (' + T('in a script') + ')' : '') : T('Not on any map'))), txt(' · ' + ltr('#' + p.first))),
        p.n > 1 ? h('small', { class: 'n' }, txt(Tf('{n} battles', { n: p.n }) + ' · ' + T('Vs. Seeker'))) : '')),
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
  function lit() {
    const q = query.trim().toLowerCase().replace(/^#/, '');
    if (!q) return null;
    const on = new Set();
    for (const p of people) if (p.slots.some(s => String(s) === q) || (p.label + ' ' + (p.place || '')).toLowerCase().includes(q)) on.add('p' + p.i);
    for (const id of free) if (String(id) === q) on.add('f' + id);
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
    DSFrame.context([...nav.viewSeg(), DataTable.dv(), find, count]);
  }

  // draw all the trainers in root. n: { go(id), steps(on), viewSeg() }
  function render(root, n) {
    const g = G();
    nav = n;
    Board.closeMenu();
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, 'all:' + g.name);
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
    if (B.kept) Board.show(B);
    else { B.setState({ x: Math.max(16, (B.view.clientWidth - width) / 2), y: Board.pad().t + 18, z: 1 }); Board.drawn(B.world); }
  }
  return { render, persons, bands: () => bands(), get people() { return people; }, get board() { return B; } };
})();
