// Cast › Trainers, all of them (the owner's request, 2026-12-08): every trainer of the game on one board, one picture per
// person (the rival's battles and versions, a leader's rematches: one person, with how many times you meet them), in
// groups by the place of their first battle. The bands close at the gym leaders: in the story's order of the places
// where the game has one (FireRed, or a project's data/progress.json), otherwise by level (a place goes with the first
// leader stronger than its trainers). Then the trainers no map starts, and the free slots (no name: room for a new
// trainer). Pointing at a trainer shows them closer (picture, team, place); a click opens their board. Nothing is
// edited here.
'use strict';

const TrsBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const A = () => TrainersTab._api, R = () => App.rom, G = () => App.game;
  const ltr = s => '⁦' + s + '⁩';
  const FILTERS = [['map', 'On the maps'], ['leader', 'Leaders & Elite Four'], ['rival', 'Rival'], ['all', 'All'], ['unused', 'Free slots']];
  const MAX_NAMES = 80;                      // more lit trainers than this: no names under them (the callout has them)

  const P = Board.keeper();
  let B = null, nav = null, box = null, call = null, count = null, people = [], free = [], query = '';
  const secName = s => Game.mapName(R(), G(), s);
  // a place as the game names it; a section with no name (Emerald's Trick House) by the number of the map
  const placeName = p => p.sec < 0 ? T('Not on any map') : secName(p.sec) || T('Map') + ' ' + ltr(p.at.g + '.' + p.at.n);

  // ---------- the people: one per person, with every slot (battle, version) they have ----------
  function persons() {
    const a = A(), r = R(), g = G(), out = [], frees = [], seen = new Set();
    const secOf = at => r.u8[g.mapGroups[at.g][at.n] + 20];
    const mapOf = id => a.where(id)[0] || a.battleMaps(id)[0] || null;
    for (let id = 1; id < a.COUNT; id++) {
      if (seen.has(id)) continue;
      const t = a.info(id);
      if (!t.name.trim() || !t.team.length) { frees.push(id); continue; }
      const m = a.meetings(id);
      const p = { slots: [id], first: id, last: id, n: 1, versions: 0, lvl: t.max, at: mapOf(id) };
      if (m) {
        const enc = m.m.enc, v0 = enc[0].slots[0].v, end = enc[enc.length - 1];
        p.slots = enc.flatMap(e => e.slots.map(s => s.id));
        p.first = enc[0].slots[0].id; p.n = enc.length; p.lvl = enc[0].lvl;
        p.last = (end.slots.find(s => s.v === v0) || end.slots[0]).id;
        p.versions = m.m.versions ? enc[0].slots.length : 0;
        // the place: the first battle a map starts (the rival's first is in the lab, a rematch has none)
        p.at = null;
        for (const e of enc) { for (const s of e.slots) if ((p.at = mapOf(s.id))) break; if (p.at) break; }
      }
      p.slots.forEach(s => seen.add(s));
      const ft = p.first === id ? t : a.info(p.first);
      Object.assign(p, { sec: p.at ? secOf(p.at) : -1, kind: a.group(ft), pic: ft.pic, name: ft.name, label: TrainersTab.plain(p.first) });
      out.push(p);
    }
    out.forEach((p, i) => { p.i = i; });
    return { out, frees };
  }

  // ---------- the bands ----------
  // mode: 'story' or 'level' (for the tests); otherwise story when the game's order knows most of the places
  function bands(mode) {
    const ord = A().order(), bySec = new Map();
    for (const p of people) if (p.sec >= 0) { if (!bySec.has(p.sec)) bySec.set(p.sec, { sec: p.sec, ps: [] }); bySec.get(p.sec).ps.push(p); }
    const groups = [...bySec.values()];
    for (const gr of groups) {
      gr.ps.sort((x, y) => x.lvl - y.lvl || x.first - y.first);
      const l = gr.ps.map(p => p.lvl).sort((x, y) => x - y);
      gr.lvl = l[(l.length - 1) >> 1];
      gr.leaders = gr.ps.filter(p => p.kind === 'leader');
      gr.top = gr.leaders.length ? Math.max(...gr.leaders.map(p => p.lvl)) : 0;
      gr.at = ord.indexOf(gr.sec);
    }
    const story = mode ? mode === 'story' : groups.filter(gr => gr.at >= 0).length * 2 >= groups.length;
    // two leaders of the same level: in the story's order (FireRed's Koga and Sabrina)
    const pos = gr => gr.at < 0 ? 1e6 : gr.at;
    const leaders = groups.filter(gr => gr.leaders.length).sort((x, y) => x.top - y.top || pos(x) - pos(y));
    const out = [];
    if (story) {
      // a place the order does not know comes after the last place it knows with trainers as weak or weaker
      const known = groups.filter(gr => gr.at >= 0 && !gr.leaders.length);
      for (const gr of groups) {
        gr.x = gr.at;
        if (gr.at < 0) { const w = known.filter(k => k.lvl <= gr.lvl); gr.x = w.length ? Math.max(...w.map(k => k.at)) + 0.25 : -1; }
      }
      // badges come in level order: a leader whose city comes early but who is fought late (Giovanni in Viridian) comes
      // just after the leader before them, as on the difficulty curve
      for (let i = 1; i < leaders.length; i++) if (leaders[i].x <= leaders[i - 1].x) leaders[i].x = leaders[i - 1].x + 0.5;
      groups.sort((x, y) => x.x - y.x || x.lvl - y.lvl || x.sec - y.sec);
      let cur = [];
      for (const gr of groups) { cur.push(gr); if (gr.leaders.length) { out.push({ gs: cur, leaders: gr.leaders, top: gr.top }); cur = []; } }
      if (cur.length) out.push({ gs: cur, leaders: null });
    } else {
      const ch = leaders.map(gr => ({ gs: [], leaders: gr.leaders, top: gr.top, last: gr })), after = { gs: [], leaders: null };
      for (const gr of groups) {
        if (gr.leaders.length) continue;
        const k = ch.findIndex(c => gr.lvl < c.top);
        (k < 0 ? after : ch[k]).gs.push(gr);
      }
      const byLvl = (x, y) => x.lvl - y.lvl || x.sec - y.sec;
      for (const c of ch) { c.gs.sort(byLvl); c.gs.push(c.last); out.push(c); }
      if (after.gs.length) { after.gs.sort(byLvl); out.push(after); }
    }
    return { out, story, leaders: leaders.length };
  }

  // ---------- drawing ----------
  let thumbs = new Map(), thumbVer = -1, thumbRom = null;
  function thumb(pic) {
    if (thumbVer !== App.romVersion || thumbRom !== R()) { thumbs = new Map(); thumbVer = App.romVersion; thumbRom = R(); }
    if (!thumbs.has(pic)) { let u = ''; try { const cv = A().picCanvas(pic); if (cv) u = cv.toDataURL(); } catch (e) { console.error(e); } thumbs.set(pic, u); }
    return thumbs.get(pic);
  }
  function tile(p) {
    const u = thumb(p.pic);
    const el = h('div', { class: 'bd-tt' + (p.kind !== 'other' ? ' k-' + p.kind : ''), 'data-p': p.i, 'data-tr': p.first }, u ? h('img', { src: u, alt: '', draggable: 'false' }) : '');
    if (p.n > 1) el.append(h('span', { class: 'bd-ttn' }, txt(p.n)));
    return el;
  }
  const places = (p, n) => (p === 1 ? T('1 place') : Tf('{n} places', { n: p })) + ' · ' + (n === 1 ? T('1 trainer') : Tf('{n} trainers', { n }));
  function build(width) {
    box = h('div', { class: 'bd-all bd-trs', style: { width: width + 'px' } });
    const { out, story, leaders } = bands();
    let badge = 0;
    for (const b of out) {
      const n = b.gs.reduce((s, gr) => s + gr.ps.length, 0);
      let title;
      const sub = [txt(places(b.gs.length, n))];
      if (b.leaders) {
        badge += 1;
        title = story ? Tf('Badge {n}', { n: badge }) : Tf('Up to level {n}', { n: b.top });
        sub.unshift(h('bdi', { dir: 'auto' }, txt(b.leaders.map(p => p.label).join(' · '))), txt(' · '));
      } else title = !leaders ? T('On the maps') : story ? T('After the last badge') : Tf('Above level {n}', { n: out[out.length - 2] ? out[out.length - 2].top : 0 });
      box.append(h('div', { class: 'bd-ab' }, h('div', { class: 'bd-abh' }, h('b', {}, title), h('span', {}, ...sub)),
        h('div', { class: 'bd-abf' }, ...b.gs.map(gr => h('div', { class: 'bd-tg', 'data-sec': gr.sec },
          h('div', { class: 'bd-tgh' }, h('bdi', { dir: 'auto' }, txt(placeName(gr.ps[0])))),
          h('div', { class: 'bd-tgf', style: { maxWidth: Math.min(gr.ps.length, 8) * 50 - 6 + 'px' } }, ...gr.ps.map(tile)))))));
    }
    const none = people.filter(p => p.sec < 0);
    if (none.length) box.append(h('div', { class: 'bd-ab' }, h('div', { class: 'bd-abh' }, h('b', {}, T('Not on any map')),
      h('span', {}, T("No map starts their battle, as far as the program can read") + ' · ' + (none.length === 1 ? T('1 trainer') : Tf('{n} trainers', { n: none.length })))),
      h('div', { class: 'bd-abf' }, h('div', { class: 'bd-tg' }, h('div', { class: 'bd-tgf' }, ...none.map(tile))))));
    if (free.length) box.append(h('div', { class: 'bd-ab' }, h('div', { class: 'bd-abh' }, h('b', {}, T('Free slots')),
      h('span', {}, T('No name: room for a new trainer') + ' · ' + free.length)),
      h('div', { class: 'bd-abf' }, h('div', { class: 'bd-tg' }, h('div', { class: 'bd-tgf bd-tff' }, ...free.map(id =>
        h('div', { class: 'bd-tt free', 'data-free': id, 'data-tr': id, title: Tf('Free slot #{n}: click to make a new trainer here', { n: id }) }, txt(id))))))));
    box.append(call = h('div', { class: 'bd-acall bd-tcall', hidden: true }));
    return box;
  }

  // ---------- the callout: the trainer under the pointer, closer ----------
  function teamRow(t) {
    return h('div', { class: 'bd-tct' }, ...t.team.map(m => h('div', { class: 'm' }, PokemonTab.iconCanvas(m.sp, 32), h('small', {}, txt(ltr(T('Lv') + ' ' + m.lvl))))));
  }
  function fillCall(p) {
    const a = A(), t = a.info(p.first), cls = Objects.classNames()[t.cls] || '';
    const pic = a.picCanvas(t.pic), cv = h('canvas', { width: 64, height: 64, class: 'pixel' });
    if (pic) cv.getContext('2d').drawImage(pic, 0, 0);
    const more = p.n > 1 ? Tf('{n} battles', { n: p.n }) + (p.versions ? ' · ' + Tf('{n} versions', { n: p.versions }) : '') : '';
    const rows = [h('div', { class: 'bd-tcr' }, p.n > 1 ? h('span', { class: 'lab' }, T('First battle')) : '', teamRow(t))];
    if (p.n > 1) rows.push(h('div', { class: 'bd-tcr' }, h('span', { class: 'lab' }, T('Last battle')), teamRow(a.info(p.last))));
    call.replaceChildren(
      h('div', { class: 'bd-tch' }, h('div', { class: 'gr' }, cv), h('div', { class: 'tx' },
        h('small', { class: 'c' }, h('bdi', { dir: 'auto' }, txt(cls))),
        h('bdi', { class: 'g', dir: 'auto' }, txt(t.name)),
        h('small', { class: 'w' }, h('bdi', { dir: 'auto' }, txt(placeName(p))), txt(' · ' + ltr('#' + p.first))),
        more ? h('small', { class: 'n' }, txt(more)) : '')),
      ...rows,
      h('div', { class: 'ft' }, h('span', { class: 'k' }, T('Click to open their board'))));
  }
  function showCall(te) {
    if (call._t === te && !call.hidden) return;
    box.querySelectorAll('.bd-tt.on').forEach(x => x !== te && x.classList.remove('on'));
    te.classList.add('on'); call._t = te;
    fillCall(people[+te.dataset.p]); call.hidden = false;
    // under the trainer (over them when the screen ends first), its arrow at the trainer's middle
    const z = B.zoom, ar = box.getBoundingClientRect(), fr = te.getBoundingClientRect(), W = box.offsetWidth, cw = call.offsetWidth, ch = call.offsetHeight;
    const mid = ((fr.left + fr.right) / 2 - ar.left) / z;
    let x = B.rtl ? (fr.right - ar.left) / z + 6 - cw : (fr.left - ar.left) / z - 6;
    x = Math.max(0, Math.min(W - cw, x));
    const below = fr.bottom + (ch + 16) * z < innerHeight - 70;
    const y = below ? (fr.bottom - ar.top) / z + 12 : (fr.top - ar.top) / z - 12 - ch;
    Object.assign(call.style, { left: x + 'px', top: y + 'px' });
    call.classList.toggle('up', !below);
    call.style.setProperty('--tip', Math.max(14, Math.min(cw - 14, mid - x)) - 6 + 'px');
  }
  function hideCall() {
    if (!call) return;
    call.hidden = true; call._t = null;
    box.querySelectorAll('.bd-tt.on').forEach(x => x.classList.remove('on'));
  }

  // ---------- the filters of the pill and Find: the rest dims, names appear under a few ----------
  function lit() {
    const f = A().filter, q = query.trim().toLowerCase().replace(/^#/, '');
    if (f === 'all' && !q) return null;
    const inF = f === 'all' ? null : new Set(A().ids(f));
    const ok = (slots, text) => (!inF || slots.some(s => inF.has(s))) && (!q || slots.some(s => String(s) === q) || text.toLowerCase().includes(q));
    const on = new Set();
    for (const p of people) if (ok(p.slots, p.label + ' ' + (p.sec >= 0 ? placeName(p) : ''))) on.add('p' + p.i);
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
      list.sort((x, y) => B.rtl ? y.r.right - x.r.right : x.r.left - y.r.left);
      let edge = null;
      for (const { el, r } of list) {
        if (edge != null && (B.rtl ? r.right > edge - 4 : r.left < edge + 4)) { el.remove(); continue; }
        edge = B.rtl ? r.left : r.right;
      }
    }
    if (count) count.textContent = !on ? '' : n === 1 ? T('1 trainer') : Tf('{n} trainers', { n });
    return on;
  }
  const open = te => nav.go(+te.dataset.tr);
  function pill() {
    const seg = FILTERS.map(([k, l]) => h('button', { class: A().filter === k ? 'on' : '', 'data-filter': k, onclick: () => { A().setFilter(k); pill(); filter(); } }, l));
    const find = DataTable.find(query, v => { query = v; filter(); });
    find.placeholder = T('Name, class, # or map…');
    find.title = T('Find a trainer: name, class, number or map (Enter opens the first)');
    find.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const te = box && box.querySelector('.bd-tt.hit'); if (te) open(te); });
    count = h('span', { class: 'cnt' });
    Frame.context([...seg, DataTable.dv(), find, count, DataTable.dv(), h('button', { onclick: () => nav.editor({ curve: true }) }, T('Difficulty along the story'))]);
  }

  // draw all the trainers in root. n: { go(id), all(), board(), editor(o), rerender() }
  function render(root, n) {
    nav = n;
    Board.closeMenu();
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, 'all');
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
    B.view.append(Board.ladder([
      { name: 'Game', go: () => App.show('home') },
      { name: 'All trainers', on: true },
      { name: 'Trainer', title: T('The board of the trainer you opened last'), go: () => n.board() },
      { name: 'Editor', title: T('Every field of the trainer you opened last'), go: () => n.editor() }], B));
    // the first time: from the top, at their own size; then where you left it
    if (B.kept) Board.show(B);
    else { B.setState({ x: Math.max(16, (B.view.clientWidth - width) / 2), y: Board.pad().t + 18, z: 1 }); Board.drawn(B.world); }
  }
  return { render, bands: m => bands(m), get people() { return people; }, get on() { return !!(box && box.isConnected); }, get board() { return B; } };
})();
