// Things › Items & shops, all the items (the owner's request, 2026-12-08): every item of the game on one board, by its
// icon, in bands by the bag's pockets (as each game numbers them); the Items pocket in groups: medicine, in battle,
// evolution stones, held by Pokémon and the rest. Pointing at an item shows it closer: its price, what it does and where
// it comes from (the shops that sell it, the maps it lies on, the scripts that give it). A click opens its card.
// Highlight lights up the items sold, lying on a map, given in the story, or none of these. Nothing is edited here.
'use strict';

const ItemsBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const A = () => ItemsTab._api, R = () => App.rom, G = () => App.game, L = () => App.getLists();
  const ltr = s => '⁦' + s + '⁩';
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';
  const GROUPS = [['med', 'Medicine'], ['boost', 'In battle'], ['stone', 'Evolution stones'], ['held', 'Held by Pokémon'], ['other', 'Other items']];
  const LIGHT = [['sold', 'Sold in shops'], ['found', 'Lying on the maps'], ['given', 'Given in the story'], ['none', 'None of these']];
  const MAX_NAMES = 60;                      // more lit items than this: no names under them (the callout has them)
  const FIRST_TM = 289, TMS = 58;            // TM01 is item 289 in both games, then the HMs

  const P = Board.keeper();
  let B = null, nav = null, box = null, call = null, count = null, items = [], hl = null, query = '';
  const unused = s => !s || /^\?+$/.test(s.trim());
  const secOf = (g, n) => Game.mapName(R(), G(), R().u8[G().mapGroups[g][n] + 20]) || T('Map') + ' ' + ltr(g + '.' + n);
  const uniq = list => [...new Set(list)];

  // the group of an item of the Items pocket, from what it does
  function kindOf(i, it) {
    const e = ItemFx.readEffect(i);
    if (ItemFx.isStone(e)) return 'stone';
    if (ItemFx.isMedicine(e)) return 'med';
    if (ItemFx.isBattleBoost(e)) return 'boost';
    return it.hold ? 'held' : 'other';
  }
  function collect() {
    const a = A(), N = G().itemsCount, src = a.sources(), out = [];
    for (let i = 1; i < N; i++) {
      const it = a.info(i); if (unused(it.name)) continue;
      out.push({ i, name: it.name, pocket: it.pocket, kind: kindOf(i, it), sold: src.sold.get(i) || [], found: src.found.get(i) || [], given: src.given.get(i) || [] });
    }
    return out;
  }

  // ---------- drawing ----------
  const many = (n, one, more) => n === 1 ? T(one) : Tf(more, { n });
  function tile(x) { return h('div', { class: 'bd-tt bd-itt', 'data-it': x.i }, A().icon(x.i, 1.5)); }
  function build(width) {
    box = h('div', { class: 'bd-all bd-trs bd-its', style: { width: width + 'px' } });
    const names = A().pockets(), bands = [];
    names.forEach((name, p) => { if (!p) return; const list = items.filter(x => x.pocket === p); if (list.length) bands.push({ name, list }); });
    const odd = items.filter(x => !(x.pocket >= 1 && x.pocket < names.length));
    if (odd.length) bands.push({ name: 'No pocket', list: odd });
    for (const b of bands) {
      const gs = b.name === 'Items' ? GROUPS.map(([k, l]) => ({ k, l, list: b.list.filter(x => x.kind === k) })).filter(gr => gr.list.length) : [{ k: '', l: '', list: b.list }];
      box.append(h('div', { class: 'bd-ab', 'data-pocket': b.name }, h('div', { class: 'bd-abh' }, h('b', {}, T(b.name)), h('span', {}, txt(many(b.list.length, '1 item', '{n} items')))),
        h('div', { class: 'bd-abf' }, ...gs.map(gr => h('div', { class: 'bd-tg', 'data-kind': gr.k },
          gr.l ? h('div', { class: 'bd-tgh' }, T(gr.l), txt(' · ' + gr.list.length)) : '',
          h('div', { class: 'bd-tgf', style: gs.length > 1 ? { maxWidth: Math.min(gr.list.length, 10) * 46 - 4 + 'px' } : {} }, ...gr.list.map(tile)))))));
    }
    box.append(call = h('div', { class: 'bd-acall bd-tcall bd-icall', hidden: true }));
    return box;
  }

  // ---------- the callout: an item closer (also for the board of all the shops). foot: what a click does ----------
  function fill(el, i, foot) {
    const a = A(), it = a.info(i), names = a.pockets(), src = a.sources(), pk = names[it.pocket];
    const kind = pk === 'Items' ? GROUPS.find(gr => gr[0] === kindOf(i, it))[1] : '';
    let desc = ''; try { if (it.desc >= 0) desc = Charmap.decode(R().u8, it.desc, 200).text.replace(/\s*\n\s*|\\n/g, ' ').trim(); } catch (e) { desc = ''; }
    const says = a.sayWhat(i, it, true).slice(0, 2);
    if (pk === 'TMs & HMs' && G().offsets.tmMoves >= 0 && i >= FIRST_TM && i < FIRST_TM + TMS) {
      const mv = R().r16(G().offsets.tmMoves + (i - FIRST_TM) * 2), nm = L().moves[mv];
      if (nm) says.unshift(Tf('Teaches {move}', { move: nm }));
    }
    // the towns that sell it, in the order of the board of all the shops
    const rk = ShopsBoard.rank(), at = s => s.where[0];
    const sold = uniq((src.sold.get(i) || []).slice().sort((x, y) => rk.get(x) - rk.get(y)).map(k => a.townName(at(a.shops()[k]).g, at(a.shops()[k]).n)));
    const found = src.found.get(i) || [], given = src.given.get(i) || [];
    const hidden = found.filter(f => f.hidden).length;
    // up to four places (game text, kept apart from the words around it), then "and 3 more" and what else there is to say
    const row = (lab, list, extra) => h('div', { class: 'bd-icw' }, h('span', { class: 'lab' }, T(lab)), h('span', { class: 'v' },
      ...list.slice(0, 4).flatMap((x, j) => [j ? txt(' · ') : '', h('bdi', { dir: 'auto' }, txt(x))]),
      list.length > 4 ? txt(' · ' + Tf('and {n} more', { n: list.length - 4 })) : '', extra ? txt(' ' + extra) : ''));
    const where = [];
    if (sold.length) where.push(row('Sold in', sold));
    if (found.length) where.push(row('Lying on', uniq(found.map(f => secOf(f.g, f.n))), hidden ? '(' + many(hidden, '1 hidden', '{n} hidden') + ')' : ''));
    if (given.length) where.push(row('Given on', uniq(given.map(f => secOf(f.g, f.n)))));
    if (!where.length) where.push(h('div', { class: 'bd-icw none' }, T('Not in a shop, not lying on a map, and no script the program can read gives it')));
    const ic = a.icon(i, 2);
    el.replaceChildren(
      h('div', { class: 'bd-tch' }, h('div', { class: 'gr' }, ic), h('div', { class: 'tx' },
        h('small', { class: 'c' }, txt(T(pk || 'No pocket') + (kind ? ' · ' + T(kind) : ''))),
        h('bdi', { class: 'g', dir: 'auto' }, txt(it.name)),
        h('small', { class: 'w' }, txt((it.price ? T('Price') + ' ' + ltr(it.price) : T('No price')) + ' · ' + ltr('#' + i))))),
      desc ? h('div', { class: 'bd-icd' }, h('bdi', { dir: 'auto' }, txt(desc))) : '',
      says.length ? h('div', { class: 'bd-ics' }, ...says.map(s => h('div', {}, txt(s)))) : '',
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
      const any = x.sold.length || x.found.length || x.given.length;
      if (hl === 'sold' && !x.sold.length || hl === 'found' && !x.found.length || hl === 'given' && !x.given.length || hl === 'none' && any) continue;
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
      list.sort((x, y) => B.rtl ? y.r.right - x.r.right : x.r.left - y.r.left);
      let edge = null;
      for (const { el, r } of list) {
        if (edge != null && (B.rtl ? r.right > edge - 4 : r.left < edge + 4)) { el.remove(); continue; }
        edge = B.rtl ? r.left : r.right;
      }
    }
    if (count) count.textContent = !on ? '' : many(n, '1 item', '{n} items');
    return on;
  }
  function pill() {
    const a = A();
    const hb = h('button', { class: 'dd' + (hl ? ' on' : ''), title: 'Light up some items, dim the rest' }, T(hl ? LIGHT.find(x => x[0] === hl)[1] : 'Highlight'), svg(DOWN));
    hb.onclick = () => Board.menu(hb, [{ label: 'Nothing', on: !hl, go: () => { hl = null; pill(); filter(); } },
      ...LIGHT.map(([k, l]) => ({ label: l, on: hl === k, go: () => { hl = k; pill(); filter(); } }))]);
    const find = DataTable.find(query, v => { query = v; filter(); });
    find.placeholder = T('Name or #…');
    find.title = T('Find an item: its name or number (Enter opens the first)');
    find.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const te = box && box.querySelector('.bd-itt.hit'); if (te) nav.item(+te.dataset.it); });
    count = h('span', { class: 'cnt' });
    const more = h('button', { class: 'ic', title: 'More' }, '⋯');
    more.onclick = () => Board.menu(more, [
      { label: 'Full editor', sub: T('every item in a list'), go: () => nav.card() },
      ...(a.canAdd() ? [{ sep: true }, ...a.TEMPLATES.map(([t, l]) => ({ label: l, sub: T('New item…'), go: () => nav.newItem(t) }))] : [])]);
    Frame.context([...DataTable.viewSwitch('items', { card: 'Board', icon: 'board' }), DataTable.dv(),
      DataTable.lab('Show'), h('button', { class: 'on' }, T('Items')), h('button', { onclick: () => nav.places('shops') }, T('Shops')),
      a.hasBadges() ? h('button', { onclick: () => nav.places('badges') }, T('Gym badges')) : '', DataTable.dv(),
      hb, DataTable.dv(), find, count, DataTable.dv(), more]);
  }

  // draw all the items in root. n: { item(i), card(), all(), places(v), newItem(t) }
  function render(root, n) {
    nav = n;
    Board.closeMenu();
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, 'all');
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
      nav.item(+te.dataset.it);
    });
    box.addEventListener('pointerover', e => {
      if (B.view.classList.contains('panning')) return;
      const te = e.target.closest('.bd-itt');
      if (te) showCall(te); else hideCall();
    });
    box.addEventListener('pointerleave', hideCall);
    B.view.append(Board.ladder([
      { name: 'Game', go: () => App.show('home') },
      { name: 'All items', on: true },
      { name: 'Item', title: T('The item you opened last'), go: () => n.card() }], B));
    // the first time: from the top, at their own size; then where you left it
    if (B.kept) Board.show(B);
    else { B.setState({ x: Math.max(16, (B.view.clientWidth - width) / 2), y: Board.pad().t + 18, z: 1 }); Board.drawn(B.world); }
  }
  // the ladder under an item's card (no board under it, so no − and +)
  const fixedLadder = n => h('div', { class: 'bd-ladder-fixed' }, Board.ladder([
    { name: 'Game', go: () => App.show('home') }, { name: 'All items', title: T('Every item of the game, by pocket'), go: () => n.all() }, { name: 'Item', on: true }], null));

  return { render, fixedLadder, fill, kindOf, get on() { return !!(box && box.isConnected); }, get board() { return B; }, get items() { return items; } };
})();
