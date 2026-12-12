// Ember Studio DS: Things › Items › Shops, the Poké Mart lists as a board in the 0.7 design (js/board.js, the GBA
// js/shopboard.js). One shop is a node (the shop's picture, its name, how many things it sells); "Where it stands" and
// "The other shops" on the start side; "On the shelf" on the end side, one card per item in the order the shop shows
// them: its icon, its name (click to sell another), how many shops sell it, its price typed in place (a price belongs
// to the item: it changes in every shop that sells it), order buttons; "Add an item". The common mart (every Poké
// Mart's first clerk) is one shop of 19 places, each with the badges it needs. Every change is one History step named
// after the shop. The data is js/ds/shopdata.js (DSShops): the lists are written in Platinum only.
// Where a shop stands comes from the map headers and people (js/ds/mapdata.js, DSMaps) when they are loaded.
'use strict';

const DSShopsUI = (() => {
  const S = DSShops, I = DSItems, G = () => DS.g;
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const ltr = s => '⁦' + s + '⁩';
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const CHEV = '<svg class="i" viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';
  const UP = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 9.5 3.5-3.5 3.5 3.5"/></svg>';
  const COIN = '<svg class="i bd-coin" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5"/><path d="M8 5.3v5.4"/></svg>';
  const BADGE = '<svg class="i" viewBox="0 0 16 16"><path d="M8 1.8 13 4.6v6.8L8 14.2 3 11.4V4.6z"/><path d="M8 5.2v5.6"/></svg>';
  // the common mart's tiers (the game turns the badges into one: 0 = 1, 1-2 = 2, 3-4 = 3, 5-6 = 4, 7 = 5, 8 = 6)
  const TIER = ['From the start', 'After 1 badge', 'After 3 badges', 'After 5 badges', 'After 7 badges', 'After 8 badges'];
  const TIER_SHORT = ['Start', '1 badge', '3 badges', '5 badges', '7 badges', '8 badges'];
  const tierOf = b => Math.max(1, Math.min(6, b)) - 1;

  // ---------- the shops of the game ----------
  // where a seller stands: the maps whose header names the script file, and the person there whose script it is
  function mapsOf(g) { try { return typeof DSMaps !== 'undefined' ? DSMaps.of(g) : null; } catch (e) { return null; } }
  function places(g, sellers, clerks) {
    const M = mapsOf(g), out = [], byFile = M ? null : S.scriptPlaces(g);
    for (const s of sellers) {
      if (!M) {
        const at = byFile && byFile.get(s.file);
        if (at) { for (const p of at) if (!out.some(x => x.header === p.header)) out.push({ header: p.header, label: p.place || Tf('Map {n}', { n: p.header }), loc: p.loc, gfx: -1, ev: -1, ro: true }); }
        else out.push({ header: -1, label: Tf('Script file {n}', { n: s.file }), loc: -1, gfx: -1, ev: -1 });
        continue;
      }
      for (const hd of M.headers()) {
        if (hd.script !== s.file) continue;
        let ev = -1, obj = null; try { const O = M.events(hd.events).obj; ev = O.findIndex(o => o.script === s.script); obj = ev >= 0 ? O[ev] : null; } catch (e) { ev = -1; }
        if (out.some(p => p.header === hd.i)) continue;
        out.push({ header: hd.i, label: M.placeName(hd.i), loc: hd.loc, id: hd.id, gfx: obj ? obj.gfx : -1, ev, obj });
      }
    }
    // one chip a place (two maps of one building have one name); a script file no map names is shown only when
    // nothing else is known (the scripts every map can call)
    const named = out.filter(p => p.header >= 0), keep = named.length ? named : out, seen = new Set();
    // a list sold in more than one place is named after a place where a Poké Mart clerk sells it (HeartGold's
    // vitamins: Goldenrod's store before the Safari Zone Gate's counter)
    if (clerks) keep.sort((a, b) => (clerks.has(b.gfx) ? 1 : 0) - (clerks.has(a.gfx) ? 1 : 0));
    return keep.filter(p => !seen.has(p.label) && seen.add(p.label));
  }
  // [{ key, kind: 'common' | 'list', n, items, slots (common: the places shown, in order), where, title }]: the common
  // mart first, then the lists in the order of the maps they stand on. A list no script opens (Platinum 20-28) is left
  // out; without who-sells-what (HeartGold / SoulSilver) every list is shown by its number.
  function shops(g) {
    if (!S.ok(g)) return [];
    const com = S.common(g), lists = S.lists(g), who = S.sellers(g), known = who.length > 0;
    const slots = com.map((e, k) => k).filter(k => com[k].badges <= 6);
    const out = [{ key: 'common', kind: 'common', n: -1, slots, items: slots.map(k => com[k].item), where: places(g, who.filter(w => w.kind === 'common')), title: T('Poké Mart') }];
    // what a clerk looks like: the people who run the Poké Mart
    const clerks = new Set(out[0].where.map(p => p.gfx).filter(x => x >= 0));
    const rest = [];
    lists.forEach((l, n) => {
      const sel = who.filter(w => w.kind === 'list' && w.list === n);
      if (known && !sel.length) return;
      rest.push({ key: 'list' + n, kind: 'list', n, items: l, where: places(g, sel, clerks) });
    });
    // in the order of the maps they stand on; the shops of one place together (the Veilstone Department Store)
    const head = sh => sh.where.length && sh.where[0].header >= 0 ? sh.where[0].header : 1e6 + sh.n, lab = sh => sh.where.length ? sh.where[0].label : '';
    const firstOf = new Map(); for (const sh of rest) { const l = lab(sh); if (l) firstOf.set(l, Math.min(firstOf.has(l) ? firstOf.get(l) : 1e9, head(sh))); }
    const first = sh => lab(sh) ? firstOf.get(lab(sh)) : head(sh);
    rest.sort((a, b) => first(a) - first(b) || a.n - b.n);
    // a name: the place of its seller (a number when the place has more than one), or the list's number
    const byPlace = new Map();
    for (const sh of rest) { const p = sh.where.length ? sh.where[0].label : ''; if (!byPlace.has(p)) byPlace.set(p, []); byPlace.get(p).push(sh); }
    for (const [p, l] of byPlace) l.forEach((sh, k) => { sh.title = p ? (l.length > 1 ? p + ' ' + (k + 1) : p) : Tf('Shop list {n}', { n: sh.n }); });
    return out.concat(rest);
  }

  // ---------- state ----------
  const P = Board.keeper();
  let B = null, cur = 'common', view = 'all';
  const writable = g => g.arm9Writable && S.locate(g).block && S.locate(g).block.tight;
  const itName = i => G().itemNames[i] || '#' + i;
  const price = i => I.used(G(), i) ? I.item(G(), i).price : 0;
  const icon = (i, cls) => { const c = I.iconCanvas(G(), i); if (c && cls) c.classList.add(cls); return c || h('span', { class: 'ds-iticon' }); };
  const prefix = sh => T('Shops') + ' · ' + sh.title;
  const edit = (sh, what, fn) => DS.step(prefix(sh) + ': ' + what, fn, true);
  // a change to the shelf: fn changes a copy; the common mart keeps its 19 places (one taken off goes to the end, never
  // shown), a list is written again (and may move the lists after it)
  function shelf(sh, what, fn) {
    edit(sh, what, () => {
      const g = G();
      if (sh.kind === 'common') {
        const com = S.common(g), shown = sh.slots.map(k => com[k]), hidden = com.filter(e => e.badges > 6);
        const next = shown.map(e => ({ item: e.item, badges: e.badges }));
        fn(next, hidden);
        S.setCommon(g, next.concat(hidden).slice(0, S.COMMON));
      } else { const items = sh.items.slice(); fn(items); S.setList(g, sh.n, items); }
    });
  }
  // the menu of every item, with its icon and price
  function pickItem(el, go, on) {
    const g = G();
    Board.menu(el, I.ids(g).map(i => ({ label: itName(i), game: true, on: i === on, pic: icon(i), end: price(i), go: () => go(i) })), { find: true });
  }

  // ---------- the node: the shop's picture, its name, what it is ----------
  function node(sh, all, k) {
    const g = G(), go = d => { cur = all[(k + d + all.length) % all.length].key; DS.show('items'); };
    const more = h('button', { class: 'bd-btn sq', type: 'button', title: 'More' }, '⋯');
    const M = mapsOf(g);
    more.onclick = () => Board.menu(more, [
      ...sh.where.filter(w => w.header >= 0 && M && typeof DSMapsUI !== 'undefined').map(w => ({ label: Tf('Show the seller on {map}', { map: w.label }), go: () => openMap(w) })),
      { label: 'Items', sub: T('every item in a list'), go: () => showItems() }]);
    // History of this shop: the steps named after it (a click goes back to one), as 0.7's historyOf and the DS trainer board
    const hist = h('button', { class: 'bd-btn', type: 'button', 'data-hist': sh.key, title: T('The changes to this shop: click one to go back to it') }, Frame.icon('hist'), T('History of this shop'));
    hist.onclick = () => {
      const steps = g.steps(), now = g.undo.length, pre = prefix(sh) + ': ';
      const mine = steps.map((s, i) => ({ s, i })).filter(x => x.s.label.startsWith(pre));
      Board.menu(hist, [...(mine.length ? mine.map(({ s, i }) => ({ label: s.label.slice(pre.length), game: true, sub: i >= now ? T('greyed: not in the game you see now') : '',
        end: new Date(s.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), on: i === now - 1, go: () => DS.goTo(i + 1) }))
        : [{ label: 'No changes to this shop yet', go: () => {} }]), { sep: true }, { label: 'The whole History', go: () => DSFrame.openSide('history') }]);
    };
    const pic = seller(sh);
    return h('div', { class: 'bd-node bd-shop', 'data-shop': sh.key },
      h('div', { class: 'bd-tile ds-shtile' }, pic),
      h('div', { class: 'bd-nmrow' }, h('bdi', { dir: 'auto', class: 'bd-name g' }, txt(sh.title))),
      h('div', { class: 'bd-idrow' },
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The one before', onclick: () => go(-1) }, svg(CHEV)),
        h('span', { class: 'bd-dex' }, txt(Tf('{n} things on the shelf', { n: sh.items.length }))),
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The next one', onclick: () => go(1) }, svg(CHEV))),
      h('div', { class: 'bd-acts' },
        hist, more));
  }
  // a shop's picture: the Poké Mart's first item (the Poké Ball), another shop's dearest
  const dearest = sh => sh.kind === 'common' ? sh.items[0] : sh.items.reduce((a, i) => price(i) > price(a) ? i : a, sh.items[0]);
  // the seller's picture: the clerk as the game draws him on the map (DSGfx.overworldPic, js/ds/gfx.js), else the dearest item's icon
  function seller(sh) {
    const w = sh.where.find(p => p.gfx >= 0);
    let src = null;
    if (w && typeof DSGfx !== 'undefined' && DSGfx.overworldPic) { try { src = DSGfx.overworldPic(G(), w.gfx, { dir: 1 }); } catch (e) { src = null; } }
    if (src) {
      const c = h('canvas', { class: 'pixel ds-pic ds-clerk', width: src.width, height: src.height });
      c.getContext('2d').drawImage(src, 0, 0);
      return c;
    }
    return sh.items.length ? icon(dearest(sh)) : h('span');
  }
  // the map, its editor open on the seller (ds-map's DSMapsUI.openAt when it has it)
  // ds-map's openAt (3c5ad27) shows the maps screen itself and selects the clerk (People & doors) on the bench
  function openMap(w) {
    const i = w.header, U = typeof DSMapsUI !== 'undefined' ? DSMapsUI : null;
    DS.sel.maps = i;
    if (U && U.openAt && w.ev >= 0) { U.openAt(i, { k: 'obj', i: w.ev }); return; }
    DS.show('maps');
    if (U && U.openBench) U.openBench(i);
  }

  // ---------- Where it stands ----------
  function whereCard(sh) {
    const g = G(), M = mapsOf(g), canOpen = M && typeof DSMapsUI !== 'undefined';
    const chips = sh.where.map(w => canOpen && w.header >= 0 ? Board.chip(w.label, () => openMap(w), h('span', { class: 'nav-ic' }, DSFrame.icon('maps'))) : h('span', { class: 'bd-chip ds-chip-off' }, h('bdi', { dir: 'auto' }, txt(w.label))));
    const say = sh.kind === 'common'
      ? T('Every Poké Mart\'s first clerk sells this list. More of it comes with more badges. A price belongs to the item: changing it here changes it in every shop that sells it. Players sell things back for half.')
      : T('A price belongs to the item: changing it here changes it in every shop that sells it. Players sell things back for half.');
    const note = !sh.where.length ? T('not found on a map') : sh.where.length > 1 ? Tf('{n} places', { n: sh.where.length }) : '';
    return Board.card('Where it stands', note, chips.length ? h('div', { class: 'bd-chips ds-shchips bd-scroll' }, ...chips) : '',
      h('div', { class: 'bd-say', style: { marginTop: chips.length ? '10px' : 0, marginBottom: 0 } }, say));
  }

  // ---------- the shelf: one card per item, in the shop's order ----------
  function itemCard(sh, j, all, warn, can) {
    const g = G(), i = sh.items[j], n = sh.items.length, sold = all.filter(x => x.items.includes(i)).length, pr = price(i);
    const prEl = I.used(g, i) ? Board.numEdit('price' + j, pr, { min: 0, max: 65535, cls: 'bd-price', title: sold > 2 ? Tf('The price of {item} in all {n} shops that sell it', { item: itName(i), n: sold }) : sold === 2 ? Tf('The price of {item} in both shops that sell it', { item: itName(i) }) : 'The price',
      set: (c, o) => edit(sh, itName(i) + ' ' + T('price') + ' ' + ltr(o + ' → ' + c), () => I.setItem(g, i, 'price', c)), next: back => 'price' + ((j + (back ? n - 1 : 1)) % n) }) : txt('—');
    const move = d => () => shelf(sh, T('Order') + ': ' + itName(i) + ' ' + ltr((j + 1) + ' → ' + (j + 1 + d)), items => { items.splice(j + d, 0, items.splice(j, 1)[0]); });
    const nm = can ? h('button', { class: 'bd-txt g bd-si-nm', type: 'button', 'data-pick': 'it' + j, title: 'Sell another item here' }, h('bdi', { dir: 'auto' }, txt(itName(i))), svg(DOWN))
      : h('span', { class: 'bd-txt g bd-si-nm' }, h('bdi', { dir: 'auto' }, txt(itName(i))));
    if (can) nm.onclick = () => pickItem(nm, v => v !== i && shelf(sh, ltr(itName(i) + ' → ' + itName(v)), items => { if (sh.kind === 'common') items[j].item = v; else items[j] = v; }), i);
    // the common mart: the badges it needs
    let tier = null;
    if (sh.kind === 'common') {
      const t = tierOf(S.common(g)[sh.slots[j]].badges);
      tier = h('button', { class: 'ds-tier' + (t ? '' : ' start'), type: 'button', disabled: !can, title: T(TIER[t]) }, svg(BADGE), T(TIER_SHORT[t]));
      if (can) tier.onclick = () => Board.menu(tier, TIER.map((l, k) => ({ label: l, on: k === t, go: () => k !== t && shelf(sh, itName(i) + ': ' + T(l), items => { items[j].badges = k + 1; }) })));
    }
    return h('div', { class: 'bd-card bd-si' + (warn.length ? ' warned' : '') + (tier ? ' ds-si-tier' : ''), 'data-slot': j, title: warn.join('\n') },
      h('span', { class: 'bd-si-no' }, txt(j + 1)),
      h('button', { class: 'bd-si-ic', type: 'button', title: 'Open the item', onclick: () => openItem(i) }, icon(i)),
      h('div', { class: 'bd-si-b' }, nm,
        h('button', { class: 'bd-si-sold', type: 'button', onclick: () => openItem(i) }, txt(Tf('sold in {n} of the {all} shops', { n: sold, all: all.length })), svg(CHEV))),
      tier || '',
      h('span', { class: 'bd-si-ord' }, ...(can ? [
        j > 0 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'up' + j, title: 'Move up', onclick: move(-1) }, svg(UP)) : '',
        j < n - 1 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'down' + j, title: 'Move down', onclick: move(1) }, svg(DOWN)) : '',
        n > 1 ? h('button', { class: 'bd-x', type: 'button', 'data-ord': 'x' + j, title: 'Take it off the shelf', onclick: () => shelf(sh, Tf('{move} removed', { move: itName(i) }), (items, hidden) => {
          const [e] = items.splice(j, 1); if (sh.kind === 'common') hidden.push({ item: e.item, badges: S.HIDDEN });
        }) }, Frame.icon('x')) : ''] : [])),
      h('span', { class: 'bd-si-pr' + (pr ? '' : ' free') }, svg(COIN), prEl));
  }
  function addTile(sh, can) {
    const g = G();
    if (!can) return null;
    const room = sh.kind === 'common' ? S.COMMON - sh.items.length : S.room(g);
    if (room <= 0) return h('div', { class: 'bd-add dashed bd-si-add ds-noroom' }, T(sh.kind === 'common' ? 'All 19 places of the Poké Mart are used: take one off to add another' : 'No room in the game code: take an item off a shop first'));
    const el = h('button', { class: 'bd-add dashed bd-si-add', type: 'button' }, Frame.icon('plus'), T('Add an item'));
    el.onclick = () => pickItem(el, v => {
      if (sh.items.includes(v)) { toast(Tf('{item} is already on the shelf', { item: itName(v) }), 'err'); return; }
      shelf(sh, Tf('{move} added', { move: itName(v) }), (items, hidden) => {
        if (sh.kind === 'common') { hidden.shift(); items.push({ item: v, badges: 1 }); } else items.push(v);
      });
    });
    return el;
  }
  const openItem = i => { showItems(); DS.open('items', i); };

  // ---------- the other shops, under it ----------
  function others(sh, all, k) {
    const show = []; for (let d = 1; d < all.length && show.length < 6; d++) show.push((k + d) % all.length);
    const tile = x => h('button', { class: 'bd-osh', type: 'button', 'data-shop': all[x].key, onclick: () => { cur = all[x].key; DS.show('items'); } },
      h('span', { class: 'bx' }, all[x].items.length ? icon(dearest(all[x])) : ''), h('bdi', { dir: 'auto', class: 'g' }, txt(all[x].title)), h('small', {}, txt(Tf('{n} items', { n: all[x].items.length }))));
    const rest = all.length - 1 - show.length;
    const moreBtn = rest > 0 ? h('button', { class: 'bd-add', type: 'button' }, txt(Tf('and {n} more', { n: rest }))) : null;
    if (moreBtn) moreBtn.onclick = () => Board.menu(moreBtn, all.map((x, j) => j === k ? null : { label: x.title, game: true, pic: x.items.length ? icon(dearest(x)) : '', end: x.items.length, go: () => { cur = x.key; DS.show('items'); } }).filter(Boolean), { find: true });
    return Board.card('The other shops', '', h('div', { class: 'bd-osh-grid' }, ...show.map(tile)), moreBtn ? h('div', { class: 'bd-foot' }, moreBtn) : '');
  }

  // ---------- the context pill: Show Items · Shops, and a find that knows places and items ----------
  let showing = 'items';
  const showItems = () => { showing = 'items'; };
  function showSeg() {
    const go = v => { showing = v; if (v === 'shops') view = 'all'; else toItems(); DS.show('items'); };
    return [h('span', { class: 'lab' }, T('Show')), h('div', { class: 'seg' },
      h('button', { class: showing === 'shops' ? 'on' : '', onclick: () => go('shops') }, T('Shops')),
      h('button', { class: showing !== 'shops' ? 'on' : '', onclick: () => go('items') }, T('Items')))];
  }
  function finder(all) {
    let first = -1;
    const inp = DataTable.find('', q => {
      q = q.trim().toLowerCase(); first = -1;
      if (!q) { Board.closeMenu(); return; }
      const hits = [];
      all.forEach((s, j) => {
        const sells = s.items.find(i => itName(i).toLowerCase().includes(q)), at = s.title.toLowerCase().includes(q) || s.where.some(w => w.label.toLowerCase().includes(q));
        if (at || sells) hits.push({ j, sells: sells && !at ? sells : 0 });
      });
      first = hits.length ? hits[0].j : -1;
      Board.menu(inp, hits.slice(0, 14).map(x => ({ label: all[x.j].title, game: true, sub: x.sells ? Tf('sells {item}', { item: itName(x.sells) }) : '', end: all[x.j].items.length, go: () => { cur = all[x.j].key; DS.show('items'); } })), { focus: false });
    });
    inp.placeholder = T('Town or item…');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && first >= 0) { e.preventDefault(); Board.closeMenu(); cur = all[first].key; DS.show('items'); } });
    return inp;
  }

  // ---------- the board of one shop (or of them all: js/ds/shopsall.js) ----------
  const nav = {
    go: key => { cur = key; view = 'board'; showing = 'shops'; DS.show('items'); },
    board: () => { view = 'board'; DS.show('items'); },
    items: () => { showing = 'items'; toItems(); DS.show('items'); },
    all: () => { showing = 'shops'; view = 'all'; DS.show('items'); },
  };
  // Show: Items and the ladder's Items start at all the items (js/ds/itemsboard.js), as 0.7
  function toItems() { if (typeof DSItemsBoard !== 'undefined') DSItemsBoard.home(); }
  function render(root) {
    const g = G(), all = shops(g);
    if (view === 'all' && all.length && typeof DSShopsAll !== 'undefined') { DSShopsAll.render(root, nav); return; }
    Board.closeMenu();
    if (!all.length) { DSFrame.context([...showSeg()]); root.append(h('div', { class: 'panel err' }, T('The shop lists were not found in this game\'s code (a hack that moved them?).'))); return; }
    let k = all.findIndex(s => s.key === cur); if (k < 0) { k = 0; cur = all[0].key; }
    const sh = all[k], can = writable(g);
    DSFrame.context([...showSeg(), DataTable.dv(), finder(all), h('span', { class: 'cnt' }, Tf('{n} shops', { n: all.length })),
      !can ? h('span', { class: 'lab ds-hint' }, T('HeartGold / SoulSilver: the shop lists are read only for now')) : null]);
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, g.name + ':shop:' + sh.key);
    const nd = node(sh, all, k); B.put(nd, 0, 0);
    const box = { x: 0, y: 0, w: nd.offsetWidth, h: nd.offsetHeight };
    // warnings sit on the item that causes them
    const seen = new Set(), warns = sh.items.map(i => { const w = []; if (!price(i)) w.push(T('Price 0: the shop gives it away.')); if (seen.has(i)) w.push(T('This item is on the shelf twice.')); seen.add(i); return w; });
    const cWhere = whereCard(sh);
    const shelfEls = sh.items.map((i, j) => itemCard(sh, j, all, warns[j], can)), add = addTile(sh, can);
    const free = can && sh.kind !== 'common' ? S.room(g) : 0;
    const room = sh.kind === 'common' ? Tf('{n} of 19 places used', { n: sh.items.length }) : !can ? '' : free > 0 ? Tf('room for {n} more in the game code', { n: free }) : T('the game code has no room for more');
    const head = h('div', { class: 'bd-tm-head' }, h('div', { class: 'bd-tm-ht' }, h('b', {}, T('On the shelf')), h('small', {}, T('in the order the shop shows them') + (room ? ' · ' + room : ''))),
      !can ? h('div', { class: 'bd-say ds-shro' }, T('HeartGold and SoulSilver keep their shop lists in their packed game code: what a shop sells is read only until a game with a change is tested in melonDS. Prices can be changed: they belong to the item.')) : '');
    const end = [head, ...shelfEls, add].filter(Boolean);
    const tall = (els, gap) => els.reduce((a, el) => { B.world.append(el); return a + el.offsetHeight + gap; }, -gap);
    const cOthers = others(sh, all, k), start = [cWhere, cOthers];
    const he = tall(end, 10), hs = tall(start, 18);
    B.column('end', end, box, 10, Math.min(0, (box.h - he) / 2));
    B.column('start', start, box, 18, Math.min(0, (box.h - hs) / 2));
    B.link(cWhere, nd);
    for (const c of shelfEls) B.link(c, nd, 'relation', 'var(--blue, #5B8DEF)');
    B.view.append(Board.ladder([
      { name: 'Game', go: () => DS.show('home') },
      { name: 'All shops', title: T('Every shop of the game, by town'), go: () => { view = 'all'; DS.show('items'); } },
      { name: 'Shop', on: true },
      { name: 'Items', title: T('Every item of the game'), go: () => nav.items() }], B));
    Board.show(B);
  }

  // ---------- into Things › Items (loaded after js/ds/items.js) ----------
  const old = DS.screens.items;
  DS.screens.items = function (root) { if (showing === 'shops') { render(root); return; } old.call(this, root); };
  const oldOpen = DS.open;
  DS.open = function (place, id) { if (place === 'items') showing = 'items'; return oldOpen.call(this, place, id); };
  // the shops of an item (for its card): [{ title, go }]
  function sellersOf(g, i) { return shops(g).filter(s => s.items.includes(i)).map(s => ({ title: s.title, go: () => nav.go(s.key) })); }

  return { shops, render, showSeg, sellersOf, seller, icon, nav, get board() { return B; }, get showing() { return showing; }, get view() { return view; } };
})();
