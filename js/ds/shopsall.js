// Ember Studio DS: Things › Items › Shops, all the shops on one board (0.7's js/shopsboard.js): every shop of the game
// in groups by town, the Poké Mart (every mart's first clerk) first. The towns go in the story's order where the game is
// known (by their place names), otherwise from the cheapest shelf to the dearest. A shop is its seller and its
// shelf, the items in the order the shop shows them. Pointing at an item shows it closer; a click on a shop opens its
// board (js/ds/shops.js). Find lights up the shops of a town or the shops that sell an item. Nothing is edited here.
'use strict';

const DSShopsAll = (() => {
  const U = () => DSShopsUI, I = DSItems, G = () => DS.g;
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const ltr = s => '⁦' + s + '⁩';
  // Platinum's towns in the story's order, by their place name (msg bank 433, the same order in every language):
  // Twinleaf, Sandgem, Jubilife, Oreburgh, Floaroma, Eterna, Hearthome, Solaceon, Veilstone (and its Department Store),
  // Pastoria, Celestic, Canalave, Snowpoint, Sunyshore, the Pokémon League, then the Battle Zone's Fight, Survival and
  // Resort Areas
  const PT_TOWNS = [1, 2, 6, 8, 3, 9, 10, 4, 12, 101, 11, 5, 7, 14, 13, 15, 81, 82, 83];
  // HeartGold / SoulSilver (msg bank 279): New Bark, Cherrygrove, Violet, Azalea, Goldenrod (and its Underground),
  // Ecruteak, Olivine, Cianwood, the Safari Zone Gate, the Frontier Access, Mahogany, Blackthorn, the League; then
  // Kanto as the ship brings you: Vermilion, Saffron, Celadon, Cerulean, Lavender, Fuchsia, Pewter, Mt. Moon, Viridian
  const HGSS_TOWNS = [126, 127, 128, 129, 131, 215, 133, 132, 130, 227, 229, 134, 136, 15, 143, 148, 144, 141, 142, 145, 140, 198, 139];
  const ORDER = { pt: PT_TOWNS, hg: HGSS_TOWNS, ss: HGSS_TOWNS };

  const P = Board.keeper();
  let B = null, nav = null, box = null, call = null, count = null, query = '';
  const itName = i => G().itemNames[i] || '#' + i;
  const price = i => I.used(G(), i) ? I.item(G(), i).price : 0;

  // the towns: their shops, in the story's order (or by the price of their shelves); the Poké Mart on its own first
  function towns(all) {
    const byTown = new Map(), first = [];
    all.forEach((s, k) => {
      if (s.kind === 'common') { first.push({ name: T('Every Poké Mart'), loc: -2, ks: [k], common: true }); return; }
      const w = s.where[0], name = w ? w.label : T('Not found on a map'), loc = w && w.loc != null ? w.loc : -1;
      if (!byTown.has(name)) byTown.set(name, { name, loc, ks: [] });
      byTown.get(name).ks.push(k);
    });
    let list = [...byTown.values()];
    // no list has a place (HeartGold / SoulSilver: who sells which list is not read yet): one group, by number
    if (list.length && list.every(t => t.loc < 0 && !all[t.ks[0]].where.length)) {
      const ks = list.flatMap(t => t.ks).sort((x, y) => all[x].n - all[y].n);
      return { list: first.concat([{ name: T('Shop lists, by number'), loc: -1, ks, unplaced: true }]), story: false, unplaced: true };
    }
    const dear = k => Math.max(0, ...all[k].items.map(price));
    for (const t of list) { const d = t.ks.map(dear).sort((x, y) => x - y); t.price = d[(d.length - 1) >> 1]; t.at = (ORDER[G().key] || []).indexOf(t.loc); }
    const story = list.length > 0 && list.filter(t => t.at >= 0).length * 2 >= list.length;
    if (story) {
      // a town the order does not know comes after the last known town whose shelves are as cheap or cheaper
      const known = list.filter(t => t.at >= 0);
      for (const t of list) { t.x = t.at; if (t.at < 0) { const w = known.filter(k => k.price <= t.price); t.x = w.length ? Math.max(...w.map(k => k.at)) + 0.5 : -1; } }
      list.sort((x, y) => x.x - y.x || x.price - y.price);
    } else list.sort((x, y) => x.price - y.price || x.ks[0] - y.ks[0]);
    return { list: first.concat(list), story };
  }

  // ---------- drawing ----------
  // a shop: its seller, its name (when its town has more than one; the town's name is over them) and its shelf
  function shopCard(k, s, one) {
    return h('div', { class: 'bd-shc', 'data-shop': k },
      h('div', { class: 'hd' }, h('span', { class: 'sl' }, U().seller(s)),
        h('div', { class: 'tx' }, one ? '' : h('bdi', { dir: 'auto', class: 'g' }, txt(s.title)), h('small', {}, txt(s.items.length === 1 ? T('1 item') : Tf('{n} items', { n: s.items.length }))))),
      h('div', { class: 'sf' }, ...s.items.map(i => h('span', { class: 'bd-shi', 'data-it': i }, U().icon(i)))));
  }
  function build(width, all, t) {
    box = h('div', { class: 'bd-all bd-trs bd-shs ds-shs', style: { width: width + 'px' } });
    const places = t.list.filter(x => !x.common && !x.unplaced).length;
    box.append(h('div', { class: 'bd-ab' },
      h('div', { class: 'bd-abh' }, h('b', {}, T(t.unplaced ? 'Where each list is sold is not known yet' : t.story ? 'In the order of the story' : 'From the cheapest shelf to the dearest')),
        h('span', {}, txt(t.unplaced ? Tf('{n} shops', { n: all.length }) : Tf('{t} places · {n} shops', { t: places, n: all.length })))),
      h('div', { class: 'bd-abf' }, ...t.list.map(tw => h('div', { class: 'bd-tg' + (tw.common ? ' ds-tg-common' : ''), 'data-loc': tw.loc },
        h('div', { class: 'bd-tgh' }, h('bdi', { dir: 'auto' }, txt(tw.name)), tw.common && all[tw.ks[0]].where.length ? h('span', { class: 'ds-tgn' }, txt(' · ' + Tf('{n} places', { n: all[tw.ks[0]].where.length }))) : ''),
        h('div', { class: 'bd-tgf' }, ...tw.ks.map(k => shopCard(k, all[k], tw.ks.length === 1 && !tw.common))))))));
    box.append(call = h('div', { class: 'bd-acall bd-icall', hidden: true }));
    return box;
  }

  // the places that sell item i, in the board's order (also for the board of all the items, js/ds/itemsboard.js)
  const soldIn = (i, all, order) => [...new Set(order.filter(j => all[j].items.includes(i)).flatMap(j => all[j].kind === 'common' ? [T('Every Poké Mart')] : all[j].where.length ? all[j].where.map(w => w.label) : [all[j].title]))];

  // ---------- the callout: an item closer, the places that sell it (in the board's order) ----------
  function fill(el, i, all, order) {
    const g = G(), it = I.used(g, i) ? I.item(g, i) : null, pk = it ? I.POCKETS[it.pocket] : '';
    let desc = ''; try { desc = (I.desc(g, i) || '').replace(/\s*\n\s*/g, ' ').trim(); } catch (e) { desc = ''; }
    const k = I.tmOfItem(i), says = k >= 0 ? [Tf('Teaches {move}', { move: g.moveNames[I.tmMove(g, k)] || '?' })] : [];
    const sold = soldIn(i, all, order);
    const ic = I.iconCanvas(g, i);
    el.replaceChildren(
      h('div', { class: 'bd-tch' }, h('div', { class: 'gr' }, ic || ''), h('div', { class: 'tx' },
        h('small', { class: 'c' }, txt(T(pk || 'No pocket'))),
        h('bdi', { class: 'g', dir: 'auto' }, txt(itName(i))),
        h('small', { class: 'w' }, txt((it && it.price ? T('Price') + ' ' + ltr(it.price) : T('No price')) + ' · ' + ltr('#' + i))))),
      desc ? h('div', { class: 'bd-icd' }, h('bdi', { dir: 'auto' }, txt(desc))) : '',
      says.length ? h('div', { class: 'bd-ics' }, ...says.map(s => h('div', {}, txt(s)))) : '',
      h('div', { class: 'bd-icws' }, h('div', { class: 'bd-icw' }, h('span', { class: 'lab' }, T('Sold in')), h('span', { class: 'v' },
        ...sold.slice(0, 4).flatMap((x, j) => [j ? txt(' · ') : '', h('bdi', { dir: 'auto' }, txt(x))]),
        sold.length > 4 ? txt(' · ' + Tf('and {n} more', { n: sold.length - 4 })) : ''))),
      h('div', { class: 'ft' }, h('span', { class: 'k' }, T('Click to open the shop'))));
  }

  // ---------- pointing: the shop is ringed, an item on its shelf shown closer ----------
  let order = [], shopsNow = [];
  function point(sc, ie) {
    box.querySelectorAll('.bd-shc.on, .bd-shi.on').forEach(x => x !== sc && x !== ie && x.classList.remove('on'));
    if (sc) sc.classList.add('on');
    if (!ie) { hideCall(true); return; }
    ie.classList.add('on');
    if (call._t === ie && !call.hidden) return;
    call._t = ie; fill(call, +ie.dataset.it, shopsNow, order); call.hidden = false;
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
      const s = shopsNow[+sc.dataset.shop];
      const town = !!q && (s.title.toLowerCase().includes(q) || s.where.some(w => w.label.toLowerCase().includes(q)));
      const its = q && !town ? s.items.filter(i => itName(i).toLowerCase().includes(q) || String(i) === q.replace(/^#/, '')) : [];
      const hit = town || its.length > 0;
      sc.classList.toggle('hit', hit);
      sc.querySelectorAll('.bd-shi').forEach(ie => ie.classList.toggle('dimi', hit && its.length > 0 && !its.includes(+ie.dataset.it)));
      if (hit) n++;
    }
    box.querySelectorAll('.bd-tg').forEach(g => g.classList.toggle('hit', !!g.querySelector('.bd-shc.hit')));
    if (count) count.textContent = !q ? '' : n === 1 ? T('1 shop') : Tf('{n} shops', { n });
  }
  function pill(all) {
    const find = DataTable.find(query, v => { query = v; filter(); });
    find.placeholder = T('Town or item…');
    find.title = T('Find the shops of a town, or the shops that sell an item (Enter opens the first)');
    find.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const sc = box && box.querySelector('.bd-shc.hit'); if (sc) nav.go(all[+sc.dataset.shop].key); });
    count = h('span', { class: 'cnt' });
    DSFrame.context([...U().showSeg(), DataTable.dv(), find, count]);
  }

  // draw all the shops in root. n: { go(key), board(), items() }
  function render(root, n) {
    nav = n;
    Board.closeMenu();
    const g = G(), all = U().shops(g), t = towns(all);
    shopsNow = all; order = t.list.flatMap(x => x.ks);
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, g.name + ':shops');
    const width = Math.max(760, Math.min(1400, B.view.clientWidth - 96));
    B.put(build(width, all, t), 0, 0);
    pill(all); filter();
    // a click on a shop (not the end of a drag) opens its board
    let down = null;
    box.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; hideCall(); });
    box.addEventListener('click', e => {
      const sc = e.target.closest('.bd-shc');
      if (!sc || !down || Math.abs(e.clientX - down[0]) + Math.abs(e.clientY - down[1]) > 4) return;
      nav.go(all[+sc.dataset.shop].key);
    });
    box.addEventListener('pointerover', e => {
      if (B.view.classList.contains('panning')) return;
      const sc = e.target.closest('.bd-shc');
      if (sc) point(sc, e.target.closest('.bd-shi')); else hideCall();
    });
    box.addEventListener('pointerleave', () => hideCall());
    B.view.append(Board.ladder([
      { name: 'Game', go: () => DS.show('home') },
      { name: 'All shops', on: true },
      { name: 'Shop', title: T('The shop you opened last'), go: () => n.board() },
      { name: 'Items', title: T('Every item of the game'), go: () => n.items() }], B));
    if (B.kept) Board.show(B);
    else { B.setState({ x: Math.max(16, (B.view.clientWidth - width) / 2), y: Board.pad().t + 18, z: 1 }); Board.drawn(B.world); }
  }
  return { render, towns, soldIn, get board() { return B; }, get box() { return box; } };
})();
