// Things › Items & shops, all the shops (the owner's request, 2026-12-08): every shop of the game on one board, in
// groups by town. The towns go in the story's order where the game has one (FireRed, Emerald's towns, or a project's
// data/progress.json), otherwise from the cheapest shelf to the dearest. A shop is its seller and its shelf, the items
// in the order the shop shows them. Pointing at an item shows it closer; a click on a shop opens its board. Find lights
// up the shops of a town or the shops that sell an item. Nothing is edited here.
'use strict';

const ShopsBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const A = () => ItemsTab._api, R = () => App.rom, G = () => App.game, L = () => App.getLists();

  // Emerald's towns in the story's order (their map sections), then the Battle Frontier and Trainer Hill after the league
  const EM_TOWNS = [0x00, 0x01, 0x07, 0x0A, 0x02, 0x08, 0x09, 0x05, 0x04, 0x03, 0x0B, 0x0C, 0x0D, 0x0E, 0x06, 0x0F, 0x3A, 0xD4];

  const P = Board.keeper();
  let B = null, nav = null, box = null, call = null, count = null, query = '', story = false, rankOf = null;
  const itName = i => L().items[i] || '#' + i;
  const price = i => R().r16(A().base(i) + 16);

  // the towns: their shops, in the story's order (or by the price of their shelves)
  function towns() {
    const a = A(), all = a.shops(), byTown = new Map();
    all.forEach((s, k) => {
      const w = s.where[0], t = a.townName(w.g, w.n), sec = R().u8[G().mapGroups[w.g][w.n] + 20];
      if (!byTown.has(t)) byTown.set(t, { name: t, sec, ks: [] });
      byTown.get(t).ks.push(k);
    });
    const list = [...byTown.values()];
    const dear = k => Math.max(0, ...all[k].items.map(price));
    // the story's order: the game's (FireRed or the project's own), else Emerald's towns; the first that knows most towns
    const knows = o => list.filter(t => o.includes(t.sec)).length * 2 >= list.length;
    const ords = [typeof TrainersTab !== 'undefined' ? TrainersTab._api.order() : [], G().isEmerald ? EM_TOWNS : []];
    const ord = ords.find(knows) || [];
    for (const t of list) { t.at = ord.indexOf(t.sec); const d = t.ks.map(dear).sort((x, y) => x - y); t.price = d[(d.length - 1) >> 1]; }
    const byStory = ord.length > 0;
    if (byStory) {
      // a town the order does not know comes after the last known town whose shelves are as cheap or cheaper
      const known = list.filter(t => t.at >= 0);
      for (const t of list) { t.x = t.at; if (t.at < 0) { const w = known.filter(k => k.price <= t.price); t.x = w.length ? Math.max(...w.map(k => k.at)) + 0.5 : -1; } }
      list.sort((x, y) => x.x - y.x || x.price - y.price || x.sec - y.sec);
    } else list.sort((x, y) => x.price - y.price || x.sec - y.sec);
    return { list, story: byStory };
  }

  // where each shop is on the board (for the callout of an item: the towns that sell it, in the same order)
  let rankVer = -1, rankRom = null;
  function rank() {
    if (!rankOf || rankVer !== App.romVersion || rankRom !== R()) {
      rankOf = new Map(); let j = 0;
      for (const t of towns().list) for (const k of t.ks) rankOf.set(k, j++);
      rankVer = App.romVersion; rankRom = R();
    }
    return rankOf;
  }

  // ---------- drawing ----------
  // a shop: its seller, its name (when its town has more than one; the town's name is over them) and its shelf
  function shopCard(k, s, one) {
    return h('div', { class: 'bd-shc', 'data-shop': k },
      h('div', { class: 'hd' }, h('span', { class: 'sl' }, ShopBoard.seller(s, 1)),
        h('div', { class: 'tx' }, one ? '' : h('bdi', { dir: 'auto', class: 'g' }, txt(ShopBoard.title(k))), h('small', {}, txt(s.items.length === 1 ? T('1 item') : Tf('{n} items', { n: s.items.length }))))),
      h('div', { class: 'sf' }, ...s.items.map(i => h('span', { class: 'bd-shi', 'data-it': i }, A().icon(i)))));
  }
  function build(width) {
    box = h('div', { class: 'bd-all bd-trs bd-shs', style: { width: width + 'px' } });
    const t = towns(), all = A().shops();
    story = t.story;
    box.append(h('div', { class: 'bd-ab' },
      h('div', { class: 'bd-abh' }, h('b', {}, T(story ? 'In the order of the story' : 'From the cheapest shelf to the dearest')),
        h('span', {}, txt(Tf('{t} places · {n} shops', { t: t.list.length, n: all.length })))),
      h('div', { class: 'bd-abf' }, ...t.list.map(tw => h('div', { class: 'bd-tg', 'data-sec': tw.sec },
        h('div', { class: 'bd-tgh' }, h('bdi', { dir: 'auto' }, txt(tw.name))),
        h('div', { class: 'bd-tgf' }, ...tw.ks.map(k => shopCard(k, all[k], tw.ks.length === 1))))))));
    box.append(call = h('div', { class: 'bd-acall bd-tcall bd-icall', hidden: true }));
    return box;
  }

  // ---------- pointing: the shop is ringed, an item on its shelf shown closer ----------
  function point(sc, ie) {
    box.querySelectorAll('.bd-shc.on, .bd-shi.on').forEach(x => x !== sc && x !== ie && x.classList.remove('on'));
    if (sc) sc.classList.add('on');
    if (!ie) { hideCall(true); return; }
    ie.classList.add('on');
    if (call._t === ie && !call.hidden) return;
    call._t = ie; ItemsBoard.fill(call, +ie.dataset.it, 'Click to open the shop'); call.hidden = false;
    Board.callAt(B, box, call, ie);
  }
  function hideCall(keepShop) {
    if (!call) return;
    call.hidden = true; call._t = null;
    box.querySelectorAll(keepShop ? '.bd-shi.on' : '.bd-shc.on, .bd-shi.on').forEach(x => x.classList.remove('on'));
  }

  // ---------- Find: a town (its shops) or an item (the shops that sell it, the item lit on their shelves) ----------
  function filter() {
    const q = query.trim().toLowerCase();
    box.classList.toggle('dim', !!q);
    let n = 0;
    for (const sc of box.querySelectorAll('.bd-shc')) {
      const k = +sc.dataset.shop, s = A().shops()[k];
      const town = !!q && ShopBoard.title(k).toLowerCase().includes(q);
      const its = q && !town ? s.items.filter(i => itName(i).toLowerCase().includes(q) || String(i) === q.replace(/^#/, '')) : [];
      const hit = town || its.length > 0;
      sc.classList.toggle('hit', hit);
      sc.querySelectorAll('.bd-shi').forEach(ie => ie.classList.toggle('dimi', hit && its.length > 0 && !its.includes(+ie.dataset.it)));
      if (hit) n++;
    }
    box.querySelectorAll('.bd-tg').forEach(g => g.classList.toggle('hit', !!g.querySelector('.bd-shc.hit')));
    if (count) count.textContent = !q ? '' : n === 1 ? T('1 shop') : Tf('{n} shops', { n });
  }
  function pill() {
    const a = A();
    const find = DataTable.find(query, v => { query = v; filter(); });
    find.placeholder = T('Town or item…');
    find.title = T('Find the shops of a town, or the shops that sell an item (Enter opens the first)');
    find.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const sc = box && box.querySelector('.bd-shc.hit'); if (sc) nav.go(+sc.dataset.shop); });
    count = h('span', { class: 'cnt' });
    const more = h('button', { class: 'ic', title: 'More' }, '⋯');
    more.onclick = () => Board.menu(more, [{ label: 'Full editor', sub: T('every shop in a list'), go: () => nav.editor() }]);
    Frame.context([DataTable.lab('Show'), h('button', { onclick: () => nav.places('items') }, T('Items')), h('button', { class: 'on' }, T('Shops')),
      a.hasBadges() ? h('button', { onclick: () => nav.places('badges') }, T('Gym badges')) : '', DataTable.dv(), find, count, DataTable.dv(), more]);
  }

  // draw all the shops in root. n: { go(k), board(), editor(), places(v) }
  function render(root, n) {
    nav = n;
    Board.closeMenu();
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, 'all');
    const width = Math.max(760, Math.min(1400, B.view.clientWidth - 96));
    B.put(build(width), 0, 0);
    pill(); filter();
    // a click on a shop (not the end of a drag) opens its board
    let down = null;
    box.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; hideCall(); });
    box.addEventListener('click', e => {
      const sc = e.target.closest('.bd-shc');
      if (!sc || !down || Math.abs(e.clientX - down[0]) + Math.abs(e.clientY - down[1]) > 4) return;
      nav.go(+sc.dataset.shop);
    });
    box.addEventListener('pointerover', e => {
      if (B.view.classList.contains('panning')) return;
      const sc = e.target.closest('.bd-shc');
      if (sc) point(sc, e.target.closest('.bd-shi')); else hideCall();
    });
    box.addEventListener('pointerleave', () => hideCall());
    B.view.append(Board.ladder([
      { name: 'Game', go: () => App.show('home') },
      { name: 'All shops', on: true },
      { name: 'Shop', title: T('The shop you opened last'), go: () => n.board() },
      { name: 'Editor', title: T('Every shop in a list'), go: () => n.editor() }], B));
    if (B.kept) Board.show(B);
    else { B.setState({ x: Math.max(16, (B.view.clientWidth - width) / 2), y: Board.pad().t + 18, z: 1 }); Board.drawn(B.world); }
  }
  return { render, towns: () => towns(), rank, get on() { return !!(box && box.isConnected); }, get board() { return B; } };
})();
