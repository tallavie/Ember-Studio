// Things › Items & shops: a shop as a board (spec 5.1, b7). The seller is the node; a coloured line runs to every item on
// the shelf, in the order the shop shows them, each with its icon, how many shops sell it and its price typed in place
// (a price belongs to the item, so it changes in every shop that sells it). Where the shop stands is on the start side,
// the other shops under it. Every change is one History step named after the shop. All the shops are the ladder's stop
// over it (js/shopsboard.js); the list of every shop with its seller buttons stays in the full editor, the last stop.
'use strict';

const ShopBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const A = () => ItemsTab._api, R = () => App.rom, G = () => App.game, L = () => App.getLists();
  const ltr = s => '⁦' + s + '⁩';
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const CHEV = '<svg class="i" viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';
  const UP = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 9.5 3.5-3.5 3.5 3.5"/></svg>';
  const COIN = '<svg class="i bd-coin" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5"/><path d="M8 5.3v5.4"/></svg>';

  const P = Board.keeper();
  let B = null, nav = null, cur = 0;
  const shop = k => A().shops()[k];
  const town = s => s ? A().townName(s.where[0].g, s.where[0].n) : '';
  // the shop as the player knows it: the town, and a number when the town has more than one ("CELADON CITY 3")
  function title(k) {
    const list = A().shops(), s = list[k]; if (!s) return '';
    const t = town(s), same = list.filter(x => town(x) === t);
    return same.length > 1 ? t + ' ' + (same.indexOf(s) + 1) : t;
  }
  const prefix = k => 'Items & shops · ' + title(k);
  const itName = i => L().items[i] || '#' + i;
  function edit(what, fn) {
    try { History.step(prefix(cur) + ': ' + what, fn); } catch (e) { toast(e.message, 'err'); }
    nav.rerender();
  }
  // a change to the shelf: fn changes a copy of the list; the shop's scripts follow it when it has to move
  function shelf(what, fn) { edit(what, () => { const s = shop(cur), items = s.items.slice(); fn(items); A().writeShop(s, items); }); }
  const warnBox = list => list.length ? h('div', { class: 'bd-warn' }, Frame.icon('warn'), h('span', {}, ...list.map(w => h('div', {}, txt(w))))) : '';
  // the person who sells: their sprite on the map, facing you
  function seller(s, scale) {
    try {
      const w = s.where[0], r = R(), evs = MapsTab.api.readEvents(r.ptr(G().mapGroups[w.g][w.n] + 4)), e = evs.obj[w.i];
      const cv = e && Objects.sprite(r.u8[e.off + 1], 'down');
      if (cv) { const c = h('canvas', { width: cv.width, height: cv.height, class: 'pixel' }); c.getContext('2d').drawImage(cv, 0, 0); c.style.width = cv.width * scale + 'px'; c.style.height = cv.height * scale + 'px'; return c; }
    } catch (e) { /* no sprite */ }
    return s.items[0] ? A().icon(s.items[0], scale * 0.7) : h('span');
  }
  function pickItem(el, go) {
    const items = L().items;
    Board.menu(el, items.map((x, i) => i && x && !/^\?+$/.test(x.trim()) ? { label: x, game: true, pic: A().icon(i), end: R().r16(A().base(i) + 16), go: () => go(i) } : null).filter(Boolean), { find: true });
  }

  // ---------- the node: the seller, the town, what it is ----------
  function node(k, s) {
    const more = h('button', { class: 'bd-btn sq', type: 'button', title: 'More' }, '⋯');
    more.onclick = () => Board.menu(more, [
      { label: 'Full editor', sub: T('every shop in a list'), go: () => nav.editor() },
      ...s.where.map(w => ({ label: Tf('Show the seller on {map}', { map: A().mapLabel(w.g, w.n) }), go: () => MapsTab.api.open(w.g, w.n, { kind: 'obj', i: w.i }) })),
    ]);
    const all = A().shops();
    return h('div', { class: 'bd-node bd-shop', 'data-shop': k },
      h('div', { class: 'bd-tile' }, seller(s, 7)),
      h('div', { class: 'bd-nmrow' }, h('bdi', { dir: 'auto', class: 'bd-name g' }, txt(title(k)))),
      h('div', { class: 'bd-idrow' },
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The one before', onclick: () => nav.go((k - 1 + all.length) % all.length) }, svg(CHEV)),
        h('span', { class: 'bd-dex' }, txt(Tf('{n} things on the shelf', { n: s.items.length }))),
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The next one', onclick: () => nav.go((k + 1) % all.length) }, svg(CHEV))),
      h('div', { class: 'bd-acts' },
        h('button', { class: 'bd-btn', type: 'button', onclick: () => Frame.historyOf(prefix(k), title(k)) }, Frame.icon('hist'), T('History of this shop')),
        more));
  }

  // ---------- Where it stands: the maps of its sellers ----------
  function whereCard(s) {
    const pin = () => App.navIcon ? h('span', { class: 'nav-ic' }, App.navIcon('maps')) : '';
    return Board.card('Where it stands', s.where.length > 1 ? Tf('{n} sellers', { n: s.where.length }) : '',
      h('div', { class: 'bd-chips' }, ...s.where.map(w => Board.chip(A().mapLabel(w.g, w.n), () => MapsTab.api.open(w.g, w.n, { kind: 'obj', i: w.i }), pin()))),
      h('div', { class: 'bd-say', style: { marginTop: '10px', marginBottom: 0 } }, T('A price belongs to the item: changing it here changes it in every shop that sells it. Players sell things back for half.')));
  }

  // ---------- the shelf: one card per item, in the shop's order ----------
  function item(k, s, j, warn) {
    const i = s.items[j], n = s.items.length, all = A().shops(), sold = all.filter(x => x.items.includes(i)).length, b = A().base(i), price = R().r16(b + 16);
    const pr = Board.numEdit('price' + j, price, { min: 0, max: 65535, cls: 'bd-price', title: sold > 1 ? Tf('The price of {item} in all {n} shops that sell it', { item: itName(i), n: sold }) : 'The price',
      set: (c, o) => edit(itName(i) + ' ' + T('price') + ' ' + ltr(o + ' → ' + c), () => R().w16(b + 16, c)), next: back => 'price' + ((j + (back ? n - 1 : 1)) % n) });
    const move = d => () => shelf(T('Order') + ': ' + itName(i) + ' ' + ltr((j + 1) + ' → ' + (j + 1 + d)), items => { items.splice(j + d, 0, items.splice(j, 1)[0]); });
    const nm = h('button', { class: 'bd-txt g bd-si-nm', type: 'button', 'data-pick': 'it' + j, title: 'Change the item' }, h('bdi', { dir: 'auto' }, txt(itName(i))), svg(DOWN));
    nm.onclick = () => pickItem(nm, v => v !== i && shelf(ltr(itName(i) + ' → ' + itName(v)), items => { items[j] = v; }));
    return h('div', { class: 'bd-card bd-si' + (warn.length ? ' warned' : ''), 'data-slot': j, title: warn.join('\n') },
      h('span', { class: 'bd-si-no' }, txt(j + 1)),
      h('button', { class: 'bd-si-ic', type: 'button', title: 'Open the item', onclick: () => nav.item(i) }, A().icon(i, 2)),
      h('div', { class: 'bd-si-b' }, nm,
        h('button', { class: 'bd-si-sold', type: 'button', onclick: () => nav.item(i) }, txt(Tf('sold in {n} of the {all} shops', { n: sold, all: all.length })), svg(CHEV))),
      h('span', { class: 'bd-si-ord' },
        j > 0 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'up' + j, title: 'Move up', onclick: move(-1) }, svg(UP)) : '',
        j < n - 1 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'down' + j, title: 'Move down', onclick: move(1) }, svg(DOWN)) : '',
        n > 1 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'x' + j, title: 'Remove', onclick: () => shelf(Tf('{move} removed', { move: itName(i) }), items => { items.splice(j, 1); }) }, Frame.icon('x')) : ''),
      h('span', { class: 'bd-si-pr' + (price ? '' : ' free') }, svg(COIN), pr));
  }
  function addTile(s) {
    if (s.items.length >= 60) return null;
    const el = h('button', { class: 'bd-add dashed bd-si-add', type: 'button' }, Frame.icon('plus'), T('Add an item'));
    el.onclick = () => pickItem(el, v => {
      if (s.items.includes(v)) { toast(Tf('{item} is already on the shelf', { item: itName(v) }), 'err'); return; }
      shelf(Tf('{move} added', { move: itName(v) }), items => { items.push(v); });
    });
    return el;
  }

  // ---------- the other shops, under it ----------
  // the dearest thing on a shelf: what tells one shop from another (every clerk looks the same)
  const dearest = s => s.items.reduce((a, i) => R().r16(A().base(i) + 16) > R().r16(A().base(a) + 16) ? i : a, s.items[0]);
  function others(k) {
    const all = A().shops(), show = [];
    for (let d = 1; d < all.length && show.length < 6; d++) show.push((k + d) % all.length);
    const tile = x => h('button', { class: 'bd-osh', type: 'button', 'data-shop': x, onclick: () => nav.go(x) },
      h('span', { class: 'bx' }, all[x].items.length ? A().icon(dearest(all[x]), 1.5) : ''), h('bdi', { dir: 'auto', class: 'g' }, txt(title(x))), h('small', {}, txt(Tf('{n} items', { n: all[x].items.length }))));
    const rest = all.length - 1 - show.length;
    const moreBtn = rest > 0 ? h('button', { class: 'bd-add', type: 'button' }, txt(Tf('and {n} more', { n: rest }))) : null;
    if (moreBtn) moreBtn.onclick = () => Board.menu(moreBtn, all.map((x, j) => j === k ? null : { label: title(j), game: true, end: x.items.length, go: () => nav.go(j) }).filter(Boolean), { find: true });
    return Board.card('The other shops', '', h('div', { class: 'bd-osh-grid' }, ...show.map(tile)), moreBtn ? h('div', { class: 'bd-foot' }, moreBtn) : '');
  }

  // ---------- the context pill: Shops · Items · Gym badges, and a find that knows towns and items ----------
  function finder() {
    let first = -1;
    const inp = DataTable.find('', q => {
      q = q.trim().toLowerCase(); first = -1;
      if (!q) { Board.closeMenu(); return; }
      const all = A().shops(), hits = [];
      all.forEach((s, j) => {
        const sells = s.items.find(i => itName(i).toLowerCase().includes(q));
        if (title(j).toLowerCase().includes(q) || sells) hits.push({ j, sells: sells && !title(j).toLowerCase().includes(q) ? sells : 0 });
      });
      first = hits.length ? hits[0].j : -1;
      Board.menu(inp, hits.slice(0, 14).map(x => ({ label: title(x.j), game: true, sub: x.sells ? Tf('sells {item}', { item: itName(x.sells) }) : '', end: all[x.j].items.length, go: () => nav.go(x.j) })), { focus: false });
    });
    inp.placeholder = T('Town or item…');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && first >= 0) { e.preventDefault(); Board.closeMenu(); nav.go(first); } });
    return inp;
  }

  // draw the board of shop k in root. n: { go(k), rerender(), editor(), board(), item(i), places(view) }
  function render(root, k, n) {
    nav = n; cur = k;
    Board.closeMenu();
    Frame.context([DataTable.lab('Show'), h('button', { class: 'on' }, T('Shops')), h('button', { onclick: () => n.places('items') }, T('Items')),
      A().hasBadges() ? h('button', { onclick: () => n.places('badges') }, T('Gym badges')) : '', DataTable.dv(), finder()]);
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, k);
    const s = shop(k);
    const nd = node(k, s); B.put(nd, 0, 0);
    const box = { x: 0, y: 0, w: nd.offsetWidth, h: nd.offsetHeight };
    // warnings sit on the item that causes them
    const seen = new Set(), warns = s.items.map(i => { const w = []; if (!R().r16(A().base(i) + 16)) w.push(T('Price 0: the shop gives it away.')); if (seen.has(i)) w.push(T('This item is on the shelf twice.')); seen.add(i); return w; });
    const cWhere = whereCard(s);
    const shelfEls = s.items.map((i, j) => item(k, s, j, warns[j])), add = addTile(s);
    const head = h('div', { class: 'bd-tm-head' }, h('div', { class: 'bd-tm-ht' }, h('b', {}, T('On the shelf')), h('small', {}, T('in the order the shop shows them'))),
      warnBox([...new Set(warns.flat())]));
    const end = [head, ...shelfEls, add].filter(Boolean);
    const tall = (els, gap) => els.reduce((a, el) => { B.world.append(el); return a + el.offsetHeight + gap; }, -gap);
    const cOthers = others(k), start = [cWhere, cOthers];
    const he = tall(end, 10), hs = tall(start, 18);
    B.column('end', end, box, 10, Math.min(0, (box.h - he) / 2));
    B.column('start', start, box, 18, Math.min(0, (box.h - hs) / 2));
    B.link(cWhere, nd);
    for (const c of shelfEls) B.link(c, nd, 'relation', 'var(--blue, #5B8DEF)');
    B.view.append(Board.ladder([
      { name: 'Game', go: () => App.show('home') },
      { name: 'All shops', title: T('Every shop of the game, by town'), go: () => n.shops() },
      { name: 'Shop', on: true },
      { name: 'Editor', title: T('Every shop in a list'), go: () => n.editor() }], B));
    Board.show(B);
  }
  const fixedLadder = n => h('div', { class: 'bd-ladder-fixed' }, Board.ladder([
    { name: 'Game', go: () => App.show('home') }, { name: 'All shops', title: T('Every shop of the game, by town'), go: () => n.shops() },
    { name: 'Shop', go: () => n.board() }, { name: 'Editor', on: true }], null));

  return { render, fixedLadder, title, seller, get board() { return B; } };
})();
