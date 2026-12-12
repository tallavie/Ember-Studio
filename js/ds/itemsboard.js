// Ember Studio DS: Things › Items, all the items on one board (0.7's js/itemsboard.js): every item of the game by its
// icon, in bands by the bag's pockets (the game's own eight); the Items pocket in groups: evolution stones, held by
// Pokémon and the rest. Pointing at an item shows it closer: its price, what it is, the shops that sell it (in the order
// of the board of all the shops), the wild Pokémon that hold it and the trainers that use it. A click opens its card.
// Highlight lights up the items sold in shops, held by wild Pokémon, used by trainers, lying on the maps (item balls and
// hidden items, read by js/ds/mapitems.js), or none of these. 0.7 also lights the items given in the story: gifts are
// scripts the program does not read yet, so that is not offered. Nothing is edited here.
'use strict';

const DSItemsBoard = (() => {
  const I = DSItems, G = () => DS.g;
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const ltr = s => '⁦' + s + '⁩';
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';
  const GROUPS = [['stone', 'Evolution stones'], ['held', 'Held by Pokémon'], ['other', 'Other items']];
  const LIGHT = [['sold', 'Sold in shops'], ['wild', 'Held by wild Pokémon'], ['trainer', 'Used by trainers'], ['maps', 'Lying on the maps'], ['none', 'None of these']];
  const MAX_NAMES = 60;                      // more lit items than this: no names under them (the callout has them)
  const LAST_MON = 493;                      // the personal records after it are forms

  const P = Board.keeper();
  let B = null, box = null, call = null, count = null, items = [], hl = null, query = '', mode = 'all';
  const itName = i => G().itemNames[i] || '#' + i;
  const many = (n, one, more) => n === 1 ? T(one) : Tf(more, { n });
  const uniq = list => [...new Set(list)];

  // the group of an item of the Items pocket: a stone makes a Pokémon evolve when used on it (the flag means something
  // else on items not used on a Pokémon), a held item has a held effect
  const kindOf = r => r.partyUse && r.evolve ? 'stone' : r.hold ? 'held' : 'other';

  // ---------- where every item comes from, read again after each change (the last step and how many there are) ----------
  const stateKey = g => { const last = g.undo[g.undo.length - 1]; return g.undo.length + ':' + (last ? last.at + last.label : ''); };
  let src = null, srcG = null, srcKey = '';
  function sources() {
    const g = G(), k = stateKey(g);
    if (src && srcG === g && srcKey === k) return src;
    const sold = new Map(), wild = new Map(), trainer = new Map();
    const add = (m, i, x) => { if (!(i > 0)) return; if (!m.has(i)) m.set(i, []); const l = m.get(i); if (!l.includes(x)) l.push(x); };
    // the shops, in the order of the board of all the shops (js/ds/shopsall.js: the towns in the story's order)
    let shops = [], order = [];
    try { if (typeof DSShopsUI !== 'undefined') { shops = DSShopsUI.shops(g); order = typeof DSShopsAll !== 'undefined' ? DSShopsAll.towns(shops).list.flatMap(t => t.ks) : shops.map((s, j) => j); } }
    catch (e) { console.error(e); shops = []; order = []; }
    for (const j of order) for (const i of shops[j].items) add(sold, i, j);
    // wild Pokémon: the two items they may hold (#1 to #493)
    try { for (let sp = 1, n = Math.min(LAST_MON + 1, g.monCount); sp < n; sp++) { const m = g.mon(sp); add(wild, m.item1, sp); add(wild, m.item2, sp); } }
    catch (e) { console.error(e); }
    // trainers: the items they use in battle and the ones their Pokémon hold
    try {
      for (let t = 1; t < g.trainerCount; t++) {
        let tr; try { tr = g.trainer(t); } catch (e) { continue; }
        tr.items.forEach(i => add(trainer, i, t));
        if (tr.held) tr.team.forEach(p => add(trainer, p.item, t));
      }
    } catch (e) { console.error(e); }
    // item balls (a person running item script n) and hidden items (a sign whose number is looked up in the game code)
    const maps = new Map();
    try {
      if (typeof DSMapItems !== 'undefined' && typeof DSMaps !== 'undefined') {
        const M = DSMaps.of(g), U = DSMapItems.users(M), place = f => M.eventUsers(f).map(x => M.placeName(x));
        const put = (it, users, kind) => { if (!(it > 0)) return; for (const u of users) for (const pl of place(u.file)) add(maps, it, pl + kind); };
        for (const users of U.balls.values()) { const u = users[0], b = DSMapItems.ball(M, M.events(u.file).obj[u.i]); if (b) put(b.item, users, ''); }
        for (const users of U.hidden.values()) { const u = users[0], b = DSMapItems.hidden(M, M.events(u.file).bg[u.i]); if (b) put(b.item, users, ' ' + T('(hidden)')); }
      }
    } catch (e) { console.error(e); }
    srcG = g; srcKey = k;
    return src = { sold, wild, trainer, maps, shops, order };
  }

  function collect() {
    const g = G(), s = sources();
    return I.ids(g).map(i => { const r = I.item(g, i); return { i, name: itName(i), pocket: r.pocket, kind: kindOf(r), sold: s.sold.get(i) || [], wild: s.wild.get(i) || [], trainer: s.trainer.get(i) || [], maps: s.maps.get(i) || [] }; });
  }

  // ---------- drawing ----------
  const tile = x => h('div', { class: 'bd-tt bd-itt', 'data-it': x.i }, I.iconCanvas(G(), x.i) || h('span', { class: 'it-ic' }));
  function build(width) {
    box = h('div', { class: 'bd-all bd-trs bd-its ds-its', style: { width: width + 'px' } });
    const bands = [];
    I.POCKETS.forEach((name, p) => { const list = items.filter(x => x.pocket === p); if (list.length) bands.push({ name, list }); });
    const odd = items.filter(x => !(x.pocket >= 0 && x.pocket < I.POCKETS.length));
    if (odd.length) bands.push({ name: 'No pocket', list: odd });
    for (const b of bands) {
      const gs = b.name === 'Items' ? GROUPS.map(([k, l]) => ({ k, l, list: b.list.filter(x => x.kind === k) })).filter(gr => gr.list.length) : [{ k: '', l: '', list: b.list }];
      const grp = gr => h('div', { class: 'bd-tg', 'data-kind': gr.k },
        gr.l ? h('div', { class: 'bd-tgh' }, T(gr.l), txt(' · ' + gr.list.length)) : '',
        h('div', { class: 'bd-tgf', style: gs.length > 1 ? { maxWidth: Math.min(gr.list.length, 10) * 46 - 4 + 'px' } : {} }, ...gr.list.map(tile)));
      // three groups or more: the smaller ones stacked in one column (in their order) beside the biggest (the held
      // items), so the band has no hole beside a tall group
      let parts = gs.map(grp);
      if (gs.length > 2) { const big = gs.reduce((a, x) => x.list.length > a.list.length ? x : a); parts = [h('div', { class: 'ds-tgcol' }, ...gs.filter(x => x !== big).map(grp)), grp(big)]; }
      box.append(h('div', { class: 'bd-ab', 'data-pocket': b.name }, h('div', { class: 'bd-abh' }, h('b', {}, T(b.name)), h('span', {}, txt(many(b.list.length, '1 item', '{n} items')))),
        h('div', { class: 'bd-abf' }, ...parts)));
    }
    box.append(call = h('div', { class: 'bd-acall bd-tcall bd-icall', hidden: true }));
    return box;
  }

  // ---------- the callout: an item closer. foot: what a click does ----------
  function fill(el, i, foot) {
    const g = G(), it = I.used(g, i) ? I.item(g, i) : null, pk = it ? I.POCKETS[it.pocket] : '', s = sources();
    const kind = it && pk === 'Items' ? GROUPS.find(gr => gr[0] === kindOf(it))[1] : '';
    let desc = ''; try { desc = (I.desc(g, i) || '').replace(/\s*\n\s*/g, ' ').trim(); } catch (e) { desc = ''; }
    const k = I.tmOfItem(i), says = k >= 0 ? [Tf('Teaches {move}', { move: g.moveNames[I.tmMove(g, k)] || '?' })] : [];
    const sold = typeof DSShopsAll !== 'undefined' && DSShopsAll.soldIn ? DSShopsAll.soldIn(i, s.shops, s.order) : [];
    const wild = (s.wild.get(i) || []).map(sp => g.species[sp] || '#' + sp);
    const trs = uniq((s.trainer.get(i) || []).map(t => g.trainerName(t) || '#' + t)), lying = uniq(s.maps.get(i) || []);
    // up to four (game text, kept apart from the words around it), then "and 3 more"
    const row = (lab, list) => h('div', { class: 'bd-icw' }, h('span', { class: 'lab' }, T(lab)), h('span', { class: 'v' },
      ...list.slice(0, 4).flatMap((x, j) => [j ? txt(' · ') : '', h('bdi', { dir: 'auto' }, txt(x))]),
      list.length > 4 ? txt(' · ' + Tf('and {n} more', { n: list.length - 4 })) : ''));
    const where = [];
    if (sold.length) where.push(row('Sold in', sold));
    if (wild.length) where.push(row('Held by', wild));
    if (trs.length) where.push(row('Trainers', trs));
    if (lying.length) where.push(row('On the maps', lying));
    if (!where.length) where.push(h('div', { class: 'bd-icw none' }, T('Not in a shop, not held by a wild Pokémon, no trainer uses it, not on the maps (gifts in the story are not read yet)')));
    el.replaceChildren(
      h('div', { class: 'bd-tch' }, h('div', { class: 'gr' }, I.iconCanvas(g, i) || ''), h('div', { class: 'tx' },
        h('small', { class: 'c' }, txt(T(pk || 'No pocket') + (kind ? ' · ' + T(kind) : ''))),
        h('bdi', { class: 'g', dir: 'auto' }, txt(itName(i))),
        h('small', { class: 'w' }, txt((it && it.price ? T('Price') + ' ' + ltr(it.price) : T('No price')) + ' · ' + ltr('#' + i))))),
      desc ? h('div', { class: 'bd-icd' }, h('bdi', { dir: 'auto' }, txt(desc))) : '',
      says.length ? h('div', { class: 'bd-ics' }, ...says.map(x => h('div', {}, txt(x)))) : '',
      h('div', { class: 'bd-icws' }, ...where),
      h('div', { class: 'ft' }, h('span', { class: 'k' }, T(foot))));
  }
  function showCall(te) {
    if (call._t === te && !call.hidden) return;
    box.querySelectorAll('.bd-itt.on').forEach(x => x !== te && x.classList.remove('on'));
    te.classList.add('on'); call._t = te;
    fill(call, +te.dataset.it, 'Click to open it'); call.hidden = false;
    Board.callAt(B, box, call, te);
  }
  function hideCall() {
    if (!call) return;
    call.hidden = true; call._t = null;
    box.querySelectorAll('.bd-itt.on').forEach(x => x.classList.remove('on'));
  }

  // ---------- Highlight and Find: the rest dims, names appear under a few ----------
  function lit() {
    const q = query.trim().toLowerCase().replace(/^#/, '');
    if (!hl && !q) return null;
    const on = new Set();
    for (const x of items) {
      const any = x.sold.length || x.wild.length || x.trainer.length || x.maps.length;
      if (hl === 'sold' && !x.sold.length || hl === 'wild' && !x.wild.length || hl === 'trainer' && !x.trainer.length || hl === 'maps' && !x.maps.length || hl === 'none' && any) continue;
      if (q && String(x.i) !== q && !x.name.toLowerCase().includes(q)) continue;
      on.add(x.i);
    }
    return on;
  }
  function filter() {
    const on = lit();
    box.classList.toggle('dim', !!on);
    box.querySelectorAll('.bd-tnm').forEach(x => x.remove());
    const named = on && on.size <= MAX_NAMES, byI = new Map(items.map(x => [x.i, x]));
    let n = 0;
    for (const te of box.querySelectorAll('.bd-itt')) {
      const hit = !!on && on.has(+te.dataset.it);
      te.classList.toggle('hit', hit);
      if (!hit) continue;
      n++;
      if (named) te.append(h('span', { class: 'bd-tnm' }, h('bdi', { dir: 'auto' }, txt(byI.get(+te.dataset.it).name))));
    }
    box.querySelectorAll('.bd-tg').forEach(g => g.classList.toggle('hit', !!g.querySelector('.bd-itt.hit')));
    // a name that would run into the one before it on the same row is left out (the callout still has it)
    const rows = new Map();
    for (const el of box.querySelectorAll('.bd-tnm')) { const r = el.getBoundingClientRect(), k = Math.round(r.top); if (!rows.has(k)) rows.set(k, []); rows.get(k).push({ el, r }); }
    for (const list of rows.values()) {
      list.sort((x, y) => x.r.left - y.r.left);
      let edge = null;
      for (const { el, r } of list) { if (edge != null && r.left < edge + 4) { el.remove(); continue; } edge = r.right; }
    }
    if (count) count.textContent = !on ? '' : many(n, '1 item', '{n} items');
    return on;
  }
  function pill() {
    const hb = h('button', { class: 'dd' + (hl ? ' on' : ''), title: 'Light up some items, dim the rest' }, T(hl ? LIGHT.find(x => x[0] === hl)[1] : 'Highlight'), svg(DOWN));
    hb.onclick = () => Board.menu(hb, [{ label: 'Nothing', on: !hl, go: () => { hl = null; pill(); filter(); } },
      ...LIGHT.map(([k, l]) => ({ label: l, on: hl === k, go: () => { hl = k; pill(); filter(); } }))]);
    const find = DataTable.find(query, v => { query = v; filter(); });
    find.placeholder = T('Name or #…');
    find.title = T('Find an item: its name or number (Enter opens the first)');
    find.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const te = box && box.querySelector('.bd-itt.hit'); if (te) item(+te.dataset.it); });
    count = h('span', { class: 'cnt' });
    const more = h('button', { class: 'ic', title: 'More' }, '⋯');
    more.onclick = () => Board.menu(more, [
      { label: 'Full editor', sub: T('every item in a list'), go: () => goMode('card') },
      ...(typeof DSShopsUI !== 'undefined' && DSShopsUI.nav.all ? [{ label: 'All shops', sub: T('every shop of the game, by town'), go: () => DSShopsUI.nav.all() }] : []),
      { label: 'TMs & HMs', sub: T('the move each one teaches'), go: () => DS.show('tms') }]);
    const show = typeof DSShopsUI !== 'undefined' ? [...DSShopsUI.showSeg(), DataTable.dv()] : [];
    DSFrame.context([...show, ...viewSeg(), DataTable.dv(), hb, DataTable.dv(), find, count, DataTable.dv(), more]);
  }

  // ---------- the ladder: Game · All items · Item ----------
  function goMode(m) { mode = m; DS.view('items'); DS.views.items = 'card'; delete DS.peekView.items; DS.show('items'); }
  function item(i) { DS.sel.items = i; goMode('card'); }
  const steps = on => [
    { name: 'Game', go: () => DS.show('home') },
    { name: 'All items', on: on === 'all', title: on === 'all' ? '' : T('Every item of the game, by pocket'), go: () => goMode('all') },
    { name: 'Item', on: on === 'card', title: on === 'card' ? '' : T('The item you opened last'), go: () => goMode('card') }];
  // under an item's card (no board under it, so no − and +)
  const fixedLadder = () => h('div', { class: 'bd-ladder-fixed' }, Board.ladder(steps('card'), null));
  // View: Board (all the items, one item's card) · Table
  function viewSeg() {
    const v = DS.view('items'), set = to => {
      delete DS.peekView.items; DS.views.items = to; if (to === 'card') mode = 'all';
      try { localStorage.setItem(VIEWS_KEY, JSON.stringify(DS.views)); } catch (e) { /* private mode */ }
      DS.show('items');
    };
    return [h('span', { class: 'lab' }, T('View')), h('div', { class: 'seg' },
      h('button', { class: v === 'card' ? 'on' : '', title: 'All the items by pocket, one item with everything about it', onclick: () => set('card') }, Frame.icon('board'), T('Board')),
      h('button', { class: v === 'table' ? 'on' : '', title: 'All of them in rows: compare, sort, change many at once', onclick: () => set('table') }, Frame.icon('table'), T('Table')))];
  }

  // draw all the items in root
  function render(root) {
    Board.closeMenu();
    const g = G(), host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, g.name + ':items');
    items = collect();
    const width = Math.max(760, Math.min(1400, B.view.clientWidth - 96));
    B.put(build(width), 0, 0);
    pill(); filter();
    // a click on an item (not the end of a drag) opens its card; pointing at one shows it closer
    let down = null;
    box.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; hideCall(); });
    box.addEventListener('click', e => {
      const te = e.target.closest('.bd-itt');
      if (!te || !down || Math.abs(e.clientX - down[0]) + Math.abs(e.clientY - down[1]) > 4) return;
      item(+te.dataset.it);
    });
    box.addEventListener('pointerover', e => {
      if (B.view.classList.contains('panning')) return;
      const te = e.target.closest('.bd-itt');
      if (te) showCall(te); else hideCall();
    });
    box.addEventListener('pointerleave', hideCall);
    B.view.append(Board.ladder(steps('all'), B));
    // the first time: from the top, at their own size; then where you left it
    if (B.kept) Board.show(B);
    else { B.setState({ x: Math.max(16, (B.view.clientWidth - width) / 2), y: Board.pad().t + 18, z: 1 }); Board.drawn(B.world); }
  }

  // ---------- into Things › Items (loaded after js/ds/items.js, js/ds/shops.js and js/ds/shopsall.js) ----------
  const old = DS.screens.items, oldSwitch = DS.viewSwitch, oldOpen = DS.open, oldView = DS.view;
  // the items open on the board, as 0.7 (until Table is picked)
  DS.view = function (p) { const v = oldView.call(this, p); return p === 'items' && !this.peekView.items && !(this.views && this.views.items) ? 'card' : v; };
  DS.screens.items = function (root) {
    if (typeof DSShopsUI !== 'undefined' && DSShopsUI.showing === 'shops') { old.call(this, root); return; }
    if (!DSItems.ok(this.g) || this.view('items') === 'table') { old.call(this, root); return; }
    if (mode === 'card' || this.peekView.items) { old.call(this, root); root.append(fixedLadder()); return; }
    render(root);
  };
  DS.viewSwitch = function (p) { return p === 'items' ? viewSeg() : oldSwitch.call(this, p); };
  // an item opened from elsewhere (a table name, Search, a shop's shelf) opens on its card
  DS.open = function (place, id) { if (place === 'items') mode = 'card'; return oldOpen.call(this, place, id); };

  return { render, fill, home: () => { mode = 'all'; }, get board() { return B; }, get mode() { return mode; }, get box() { return box; } };
})();
