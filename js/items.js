// Items & shops tab: every item (icon, name, price, description, where it is found and sold), every shop of the
// game (the Poké Marts and other sellers found in the maps' scripts) with its list of items, and the pictures of the
// gym badges on the trainer card.
'use strict';

const ItemsTab = (() => {
  const R = () => App.rom, G = () => App.game, O = () => App.game.offsets, L = () => App.getLists();
  // the bag's pockets as each game numbers them (Emerald: Poké Balls 2, TMs & HMs 3, Berries 4, Key items 5)
  const POCKETS_FR = ['', 'Items', 'Key items', 'Poké Balls', 'TMs & HMs', 'Berries'], POCKETS_EM = ['', 'Items', 'Poké Balls', 'TMs & HMs', 'Berries', 'Key items'];
  const pockets = () => G().isEmerald ? POCKETS_EM : POCKETS_FR;
  // view: 'items', 'shops' or 'badges'. itemView: 'all' (js/itemsboard.js, the top of the place) or 'card' (one item, the
  // editor of before). shopView: 'all' (js/shopsboard.js), 'board' (one shop, js/shopboard.js) or 'editor' (the list of before)
  let view = 'items', sel = 13, selShop = 0, query = '', pocket = 0, root = null, openIcon = true, badge = 0, itemView = 'all', shopView = 'all';

  const base = i => O().items + i * 44;
  function info(i) {
    const r = R(), b = base(i);
    return { i, b, name: Charmap.decode(r.u8, b, 14).text, price: r.r16(b + 16), hold: r.u8[b + 18], holdParam: r.u8[b + 19], desc: r.ptr(b + 20), pocket: r.u8[b + 26], type: r.u8[b + 27] };
  }
  let iconCache = new Map(), iconVer = -1;
  function icon(i, scale = 1) {
    if (iconVer !== App.romVersion) { iconCache.clear(); iconVer = App.romVersion; }
    let cv = iconCache.get(i);
    if (cv === undefined) {
      cv = null;
      try {
        const r = R(), g = LZ.decompress(r.u8, r.ptr(O().itemIcons + i * 8)), p = LZ.decompress(r.u8, r.ptr(O().itemIcons + i * 8 + 4));
        if (g && p) { cv = h('canvas', { width: 24, height: 24, class: 'pixel' }); cv.getContext('2d').putImageData(Gfx.toImageData(Gfx.tilesToPixels(g.data, 24, 24), 24, 24, Gfx.readPal(p.data, 0), true), 0, 0); }
      } catch (e) { cv = null; }
      iconCache.set(i, cv);
    }
    if (!cv) return h('span', { class: 'it-ic' });
    const c = h('canvas', { width: 24, height: 24, class: 'pixel it-ic' }); c.getContext('2d').drawImage(cv, 0, 0); c.style.width = 24 * scale + 'px'; return c;
  }

  // ---------- shops: "pokemart <list>" (0x86) in the scripts of every person on every map ----------
  let shopCache = null, shopVer = -1;
  function shops() {
    if (shopCache && shopVer === App.romVersion) return shopCache;
    const r = R(), byList = new Map();
    G().mapGroups.forEach((maps, g) => maps.forEach((hp, n) => {
      const ev = r.ptr(hp + 4); if (ev < 0) return;
      const po = r.ptr(ev + 4);
      for (let i = 0; i < r.u8[ev] && po >= 0; i++) Objects.forEach(r.ptr(po + i * 24 + 16), (op, p) => {
        if (op !== 0x86) return;
        const list = r.ptr(p + 1); if (list < 0) return;
        if (!byList.has(list)) byList.set(list, { list, at: [], where: [] });
        const s = byList.get(list); if (!s.at.includes(p + 1)) s.at.push(p + 1);
        if (!s.where.some(w => w.g === g && w.n === n)) s.where.push({ g, n, i });
      });
    }));
    shopCache = [...byList.values()].map(s => { s.items = []; for (let k = 0; k < 64; k++) { const v = r.r16(s.list + k * 2); if (!v) break; s.items.push(v); } return s; });
    shopVer = App.romVersion; return shopCache;
  }
  function writeShop(s, items) {
    const r = R(), arr = new Uint8Array(items.length * 2 + 2), dv = new DataView(arr.buffer);
    items.forEach((v, k) => dv.setUint16(k * 2, v, true));
    let dest = s.list;
    if (items.length > s.items.length) dest = r.writeNew(arr); else r.write(s.list, arr);
    if (dest !== s.list) for (const a of s.at) r.wptr(a, dest);
  }
  // ---------- where every item comes from, read in one pass (again after a change): on a shelf (the shops' numbers),
  // lying on a map (item balls and hidden items), or given by a script (the item put in 0x8000 then the "you got it"
  // message, callstd 0 or 9; or additem) of a person, a trigger, a sign or the map itself. A map once per item. ----------
  let srcCache = null, srcVer = -1, srcRom = null;
  function sources() {
    if (srcCache && srcVer === App.romVersion && srcRom === R()) return srcCache;
    const r = R(), N = G().itemsCount, sold = new Map(), found = new Map(), given = new Map();
    const add = (m, i, x) => { if (i > 0 && i < N) { if (!m.has(i)) m.set(i, []); m.get(i).push(x); } };
    shops().forEach((s, k) => new Set(s.items).forEach(i => add(sold, i, k)));
    G().mapGroups.forEach((maps, g) => maps.forEach((hp, n) => {
      const seen = new Set(), here = new Set();
      let v8000 = -1, at = null;
      const give = i => { if (!here.has(i)) { here.add(i); add(given, i, Object.assign({ g, n }, at)); } };
      const visit = (op, p) => {
        if ((op === 0x16 || op === 0x1A) && r.r16(p + 1) === 0x8000) v8000 = r.r16(p + 3);
        else if (op === 0x09 && (r.u8[p + 1] === 0 || r.u8[p + 1] === 9) && v8000 > 0) give(v8000);
        else if (op === 0x44) give(r.r16(p + 1));
      };
      const walk = (p, a) => { at = a; v8000 = -1; Objects.forEach(p, visit, seen); };
      const ev = r.ptr(hp + 4);
      if (ev >= 0) {
        const po = r.ptr(ev + 4), pc = r.ptr(ev + 12), pb = r.ptr(ev + 16);
        for (let i = 0; i < r.u8[ev] && po >= 0; i++) {
          const sp = r.ptr(po + i * 24 + 16);
          if (sp >= 0 && r.u8[sp] === 0x1A && r.r16(sp + 1) === 0x8000 && r.u8[sp + 10] === 9) add(found, r.r16(sp + 3), { g, n, kind: 'obj', i, hidden: false });
          else walk(sp, { kind: 'obj', i });
        }
        for (let i = 0; i < r.u8[ev + 2] && pc >= 0; i++) walk(r.ptr(pc + i * 16 + 12), { kind: 'coord', i });
        for (let i = 0; i < r.u8[ev + 3] && pb >= 0; i++) {
          const e = pb + i * 12;
          if (r.u8[e + 5] === 7) add(found, r.r16(e + 8), { g, n, kind: 'bg', i, hidden: true });
          else if (r.u8[e + 5] < 5) walk(r.ptr(e + 8), { kind: 'bg', i });
        }
      }
      const ms = r.ptr(hp + 8);
      if (ms >= 0) for (let i = 0; i < 10 && r.u8[ms + i * 5]; i++) {
        const t = r.u8[ms + i * 5], q0 = r.ptr(ms + i * 5 + 1);
        if ([1, 3, 5, 7].includes(t)) walk(q0, null);
        else for (let q = q0, k = 0; q >= 0 && r.r16(q) && k < 20; q += 8, k++) walk(r.ptr(q + 4), null);
      }
    }));
    srcVer = App.romVersion; srcRom = r;
    return srcCache = { sold, found, given };
  }
  // item balls and hidden items with this item
  const foundAt = item => sources().found.get(item) || [];
  const givenAt = item => sources().given.get(item) || [];
  const mapLabel = (g, n) => Game.mapName(R(), G(), R().u8[G().mapGroups[g][n] + 20]) + ' ' + g + '.' + n;

  // ---------- UI ----------
  function render(el) {
    root = el; el.innerHTML = '';
    if (O().items < 0) { el.append(h('div', { class: 'panel err' }, T('The item table was not found in this ROM.'))); return; }
    if (DataTable.view('items') === 'table') { table(el); return; }
    if (view === 'items' && itemView === 'all' && typeof ItemsBoard !== 'undefined') { ItemsBoard.render(el, nav(el)); return; }
    if (view === 'shops' && shopView === 'all' && typeof ShopsBoard !== 'undefined' && shops().length) { ShopsBoard.render(el, nav(el)); return; }
    if (view === 'shops' && shopView === 'board' && typeof ShopBoard !== 'undefined' && shops().length) { if (selShop >= shops().length) selShop = 0; ShopBoard.render(el, selShop, nav(el)); return; }
    Frame.context(DataTable.viewSwitch('items'));
    // the tabs of before: each goes to the top of its kind (all the items, all the shops)
    el.append(h('div', { class: 'tabs' }, h('button', { class: view === 'items' ? 'sel' : '', onclick: () => { view = 'items'; itemView = 'all'; render(root); } }, '🎒 ' + T('Items')),
      h('button', { class: view === 'shops' ? 'sel' : '', onclick: () => { view = 'shops'; shopView = 'all'; render(root); } }, '🛒 ' + T('Shops')),
      badgeSheet() ? h('button', { class: view === 'badges' ? 'sel' : '', onclick: () => { view = 'badges'; render(root); } }, '🏅 ' + T('Gym badges')) : ''));
    if (view === 'badges' && badgeSheet()) renderBadges(el); else if (view === 'shops') renderShops(el); else renderItems(el);
    if (view === 'shops' && typeof ShopBoard !== 'undefined') el.append(ShopBoard.fixedLadder(nav(el)));
    else if (view === 'items' && typeof ItemsBoard !== 'undefined') el.append(ItemsBoard.fixedLadder(nav(el)));
  }
  // all the items, all the shops, a shop as a board (js/shopboard.js) and the list of every shop of before, the ladder's last stop
  const nav = el => ({
    go: k => { selShop = k; view = 'shops'; shopView = 'board'; render(el); },
    rerender: () => render(el),
    board: () => { view = 'shops'; shopView = 'board'; render(el); },
    editor: () => { view = 'shops'; shopView = 'editor'; render(el); },
    shops: () => { view = 'shops'; shopView = 'all'; render(el); },
    all: () => { DataTable.peek('items', 'card'); view = 'items'; itemView = 'all'; render(el); },
    item: i => { DataTable.peek('items', 'card'); sel = i; view = 'items'; itemView = 'card'; query = ''; pocket = 0; render(el); },
    card: () => { DataTable.peek('items', 'card'); view = 'items'; itemView = 'card'; render(el); },
    newItem: t => { view = 'items'; itemView = 'card'; newItem(t); },
    // the Show switch of the pill: Items and Shops start at all of them
    places: v => { view = v; if (v === 'items') itemView = 'all'; if (v === 'shops') shopView = 'all'; render(el); },
  });
  // ---------- Table view (spec 5.2): every item in rows; the price typed in place or changed for many at once ----------
  function table(el) {
    const r = R, nm = i => info(i).name;
    const ids = []; for (let i = 1; i < G().itemsCount; i++) if (!/^\?+$/.test(nm(i))) ids.push(i);
    const descs = new Map(), desc = i => {
      if (!descs.has(i)) { let t = ''; try { const p = r().ptr(base(i) + 20); if (p >= 0) t = Charmap.decode(r().u8, p, 200).text.replace(/\s*\n\s*|\\n/g, ' '); } catch (e) { t = ''; } descs.set(i, t); }
      return descs.get(i);
    };
    const open = i => { DataTable.peek('items', 'card'); sel = i; view = 'items'; itemView = 'card'; App.show('items'); };
    const go = v => { DataTable.peek('items', 'card'); view = v; if (v === 'shops') shopView = 'all'; App.show('items'); };
    const def = {
      key: 'items', place: 'Items', ids: () => ids, sort: ['no', 1],
      show: i => {
        if (pocket && r().u8[base(i) + 26] !== pocket) return false;
        const q = query.trim().toLowerCase();
        return !q || nm(i).toLowerCase().includes(q) || String(i) === q;
      },
      name: nm,
      what: n => pocket ? Tf('{n} items in {pocket}', { n, pocket: T(pockets()[pocket]) }) : Tf('{n} items', { n }),
      count: (n, all) => Tf('{n} of {all} items', { n, all }),
      cols: [
        { k: 'ic', name: '', head: '', w: 40, cls: 'ic', nosort: true, get: () => '', cell: i => icon(i) },
        { k: 'no', name: '#', w: 52, cls: 'no', get: i => i },
        { k: 'name', name: 'Name', w: 150, get: nm, cell: i => DataTable.nameLink(nm(i), () => open(i)) },
        { k: 'pocket', name: 'Pocket', w: 112, get: i => T(pockets()[r().u8[base(i) + 26]] || '?'), sortv: i => r().u8[base(i) + 26] },
        { k: 'price', name: 'Price', num: true, w: 84, get: i => r().r16(base(i) + 16), set: (i, v) => r().w16(base(i) + 16, v), min: 0, max: 65535, off: i => [base(i) + 16, 2] },
        { k: 'sell', name: 'Sells for', num: true, w: 84, get: i => r().r16(base(i) + 16) >> 1, cell: i => h('span', { class: 'dim' }, document.createTextNode(String(r().r16(base(i) + 16) >> 1))) },
        { k: 'desc', name: 'Description', get: desc, nosort: true, cell: i => h('bdi', { dir: 'auto', class: 'dim' }, document.createTextNode(desc(i))) },
      ],
    };
    const t = DataTable.mount(el, def);
    Frame.context([...DataTable.viewSwitch('items'), DataTable.dv(), DataTable.lab('Pocket'),
      h('select', { onchange: e => { pocket = +e.target.value; render(root); } }, ...pockets().map((p, k) => h('option', { value: k, selected: k === pocket }, k ? T(p) : T('All pockets')))), DataTable.dv(),
      DataTable.find(query, v => { query = v; t.refresh(); }), t.count, DataTable.dv(),
      h('button', { onclick: () => go('shops') }, T('Shops')),
      badgeSheet() ? h('button', { onclick: () => go('badges') }, T('Gym badges')) : '']);
  }
  function renderItems(el) {
    const n = G().itemsCount, listEl = h('div', { class: 'tr-list' });
    const fill = () => {
      listEl.innerHTML = ''; const q = query.trim().toLowerCase();
      for (let i = 1; i < n; i++) {
        const it = info(i);
        if (pocket && it.pocket !== pocket) continue;
        if (q && !it.name.toLowerCase().includes(q) && String(i) !== q) continue;
        if (/^\?+$/.test(it.name)) continue;
        listEl.append(h('button', { class: 'tr-item' + (i === sel ? ' sel' : ''), onclick: () => { sel = i; render(root); } }, icon(i), h('span', { class: 'tr-name', dir: 'auto' }, it.name), h('span', { class: 'muted' }, it.price ? '💰' + it.price : '')));
      }
    };
    fill();
    const left = h('div', { class: 'panel tr-left' },
      h('select', { onchange: e => { pocket = +e.target.value; fill(); } }, ...pockets().map((p, k) => h('option', { value: k, selected: k === pocket }, k ? T(p) : T('All pockets')))),
      h('input', { type: 'search', placeholder: 'Search items…', value: query, oninput: e => { query = e.target.value; fill(); } }),
      ItemFx.FR11() ? h('select', { class: 'it-new', onchange: e => { const t = +e.target.value; e.target.value = ''; if (t) newItem(t); } },
        h('option', { value: '' }, '➕ ' + T('New item…')), ...TEMPLATES.map(([t, l]) => h('option', { value: t }, T(l)))) : '', listEl);
    el.append(h('div', { class: 'cols it-cols' }, left, itemCard(sel)));
  }
  // ---------- the gym badges (FireRed 1.1): the trainer card loads one LZ77 sheet of 128x16, a badge of 16x16 each, with
  // one palette kept twice. The badges use 5 of its colours; the rest of the card uses none of the 16 (checked in mGBA).
  const BADGE_GFX = 0x89544, BADGE_PALS = [0x3CD330, 0x3CD350];
  function badgeSheet() {
    if (G().isEmerald) return null;
    const r = R(), p = r.ptr(BADGE_GFX); if (p < 0) return null;
    const d = LZ.decompress(r.u8, p); if (!d || d.data.length !== 0x400) return null;
    return { px: Gfx.tilesToPixels(d.data, 128, 16), pal: Gfx.readPal(r.u8, BADGE_PALS[1]) };
  }
  const badgePx = (sheet, i) => { const o = new Uint8Array(256); for (let y = 0; y < 16; y++) o.set(sheet.subarray(y * 128 + i * 16, y * 128 + i * 16 + 16), y * 16); return o; };
  // badge i (0-7) as a 16x16 canvas, or null when the game has no sheet we can read (js/badges.js)
  function badgePic(i) {
    const s = badgeSheet(); if (!s) return null;
    const c = h('canvas', { class: 'pixel', width: 16, height: 16 }); c.getContext('2d').putImageData(Gfx.toImageData(badgePx(s.px, i), 16, 16, s.pal, true), 0, 0);
    return c;
  }
  function saveBadge(i, px, pal) {
    const r = R(), s = badgeSheet();
    for (let y = 0; y < 16; y++) s.px.set(px.subarray(y * 16, y * 16 + 16), y * 128 + i * 16);
    r.wptr(BADGE_GFX, r.writeNew(LZ.compress(Gfx.pixelsToTiles(s.px, 128, 16))));
    for (const a of BADGE_PALS) r.write(a, Gfx.palBytes(pal));
  }
  function renderBadges(el) {
    const s = badgeSheet(), ed = PixelEditor({ w: 16, h: 16, px: badgePx(s.px, badge), pal: s.pal, zoom: 20, transparent: true, name: 'badge_' + (badge + 1) });
    const row = h('div', { class: 'row wrap' }, ...Array.from({ length: 8 }, (_, k) => {
      const c = h('canvas', { class: 'pixel', width: 16, height: 16 }); c.getContext('2d').putImageData(Gfx.toImageData(badgePx(s.px, k), 16, 16, s.pal, true), 0, 0); c.style.width = '48px';
      return h('button', { class: k === badge ? 'sel' : '', title: Tf('Badge {n}', { n: k + 1 }), onclick: () => { badge = k; render(root); } }, c, h('div', {}, String(k + 1)));
    }));
    // a picture takes the colours no other badge uses, so the others keep theirs
    const importPic = async () => {
      const f = await ImgTools.pick(); if (!f) return;
      try {
        const cur = badgeSheet(), id = ImgTools.data(ImgTools.fit(ImgTools.removeBackground(await ImgTools.load(f)), 16, 16));
        const others = new Set(); for (let k = 0; k < 8; k++) if (k !== badge) for (const v of badgePx(cur.px, k)) others.add(v);
        const free = []; for (let k = 1; k < 16; k++) if (!others.has(k)) free.push(k);
        const pal = ed.pal.slice(), cols = free.length ? ImgTools.medianCut(id, free.length) : [];
        free.forEach((k, n) => { if (cols[n] != null) pal[k] = cols[n]; });
        ed.px.set(ImgTools.quantize(id, pal, 1)); ed.setPal(pal);
        toast(T('Picture imported: check it, then press Save badge'));
      } catch (x) { toast(x.message, 'err'); }
    };
    el.append(h('div', { class: 'panel' }, h('h3', {}, '🏅 ' + T('Gym badges')),
      h('p', { class: 'muted' }, T('The pictures of the badges on the trainer card, in the order the gyms give them.')), row,
      h('h4', {}, Tf('Badge {n}', { n: badge + 1 }) + ' · 16×16 ' + T('pixels')),
      h('div', { class: 'row wrap', style: { margin: '4px 0' } },
        h('button', { class: 'primary', onclick: () => { saveBadge(badge, ed.px, ed.pal); toast(T('Badge saved')); render(root); } }, '💾 ' + T('Save badge')),
        h('button', { onclick: () => { const o = badgeSheet(); ed.px.set(badgePx(o.px, badge)); ed.setPal(o.pal); } }, '↶ ' + T('Back to the saved badge')),
        h('button', { onclick: importPic }, '🖼 ' + T('Import a picture…'))),
      ed.el,
      h('p', { class: 'muted' }, T('Colour 0 is transparent. All eight badges share these 16 colours, so changing a colour changes it in every badge that uses it. A picture is fitted into 16×16 and takes the colours the other badges do not use.'))));
  }
  // ---------- the item's icon: 24x24, 16 colours of its own (both LZ77) ----------
  function iconData(i) {
    const r = R(), g = LZ.decompress(r.u8, r.ptr(O().itemIcons + i * 8)), p = LZ.decompress(r.u8, r.ptr(O().itemIcons + i * 8 + 4));
    if (!g || !p) return null;
    return { px: Gfx.tilesToPixels(g.data, 24, 24), pal: Gfx.readPal(p.data, 0) };
  }
  // new copies (icons and palettes are shared between items: the others keep theirs)
  function saveIcon(i, px, pal) {
    const r = R();
    r.wptr(O().itemIcons + i * 8, r.writeNew(LZ.compress(Gfx.pixelsToTiles(px, 24, 24))));
    r.wptr(O().itemIcons + i * 8 + 4, r.writeNew(LZ.compress(Gfx.palBytes(pal))));
    iconCache.delete(i);
  }
  function iconSection(i) {
    const d = iconData(i); if (!d) return h('p', { class: 'muted' }, T('This item has no icon.'));
    const ed = PixelEditor({ w: 24, h: 24, px: d.px, pal: d.pal, zoom: 12, transparent: true, name: 'item_' + i });
    const others = h('select', {}, h('option', { value: '' }, T('Copy the icon of another item…')),
      ...Array.from({ length: G().itemsCount - 1 }, (_, k) => k + 1).filter(k => k !== i && !/^\?+$/.test(info(k).name)).map(k => h('option', { value: k }, k + ' · ' + info(k).name)));
    others.onchange = () => { const k = +others.value; if (!k) return; const o = iconData(k); if (o) { ed.px.set(o.px); ed.setPal(o.pal); } others.value = ''; };
    const importPic = async () => {
      const f = await ImgTools.pick(); if (!f) return;
      try {
        const cv = ImgTools.fit(ImgTools.removeBackground(await ImgTools.load(f)), 24, 24), id = ImgTools.data(cv);
        const pal = [d.pal[0], ...ImgTools.medianCut(id, 15)]; while (pal.length < 16) pal.push(0);
        ed.px.set(ImgTools.quantize(id, pal, 1)); ed.setPal(pal);
        toast(T('Picture imported: check it, then press Save icon'));
      } catch (x) { toast(x.message, 'err'); }
    };
    return h('div', {},
      h('div', { class: 'row wrap', style: { margin: '4px 0' } },
        h('button', { class: 'primary', onclick: () => { saveIcon(i, ed.px, ed.pal); App.lists = null; toast(T('Icon saved')); render(root); } }, '💾 ' + T('Save icon')),
        h('button', { onclick: () => { const o = iconData(i); ed.px.set(o.px); ed.setPal(o.pal); } }, '↶ ' + T('Back to the saved icon')),
        h('button', { onclick: importPic }, '🖼 ' + T('Import a picture…')), others),
      ed.el,
      h('p', { class: 'muted' }, T('Colour 0 is transparent. Double-click a colour to change it: the whole icon changes with it. A picture is fitted into 24×24 and gets 15 colours of its own.')));
  }

  // ---------- what the item does ----------
  const FIELD_NUM = (label, val, min, max, set, after) => h('label', { class: 'field' }, label, h('input', { type: 'number', min, max, value: val, style: { width: '80px' }, onchange: e => set(Math.max(min, Math.min(max, +e.target.value || 0))) }), after ? h('span', { class: 'muted' }, ' ' + after) : '');
  // what the item does, in words: for its card and for the callout on all the items
  const isBall = (i, it) => pockets()[it.pocket] === 'Poké Balls' && i >= 1 && i <= 12;
  function sayWhat(i, it, plain) {
    const says = [], e = ItemFx.readEffect(i);
    if (isBall(i, it)) { const bonus = ItemFx.ballBonus(i); if (bonus != null) says.push(Tf('Catch chance ×{x} (a Poké Ball is ×1).', { x: bonus })); else if (ItemFx.BALLS[i]) says.push(T(ItemFx.BALLS[i])); }
    if (e) says.push(...ItemFx.describeEffect(e));
    if (ItemFx.isRepel(i)) says.push(Tf('Keeps weak wild Pokémon away for {n} steps.', { n: it.holdParam }));
    const H = ItemFx.hold(it.hold);
    if (it.hold) says.push(T('When a Pokémon holds it:') + ' ' + T(H[3]) + (H[2] ? ' (' + T(H[2]) + ': ' + it.holdParam + ')' : ''));
    if (!says.length && !plain) says.push(T('This item has no effect of its own when used (for example a key item or something to sell).'));
    return says;
  }
  function effectSection(i, it, rer) {
    const r = R(), box = h('div'), says = sayWhat(i, it);
    const e = ItemFx.readEffect(i);
    // Poké Balls
    if (isBall(i, it)) {
      const bonus = ItemFx.ballBonus(i);
      if (bonus != null) {
        box.append(h('label', { class: 'field' }, T('Catch bonus'), h('span', {}, '×'), h('input', { type: 'number', step: 0.1, min: 0.1, max: 25, value: bonus, style: { width: '70px' }, onchange: ev => { ItemFx.setBallBonus(i, +ev.target.value || 1); rer(); } })),
          h('p', { class: 'muted' }, T('How much easier the ball catches than a plain Poké Ball. ×2 = twice as easy. The real chance also depends on the Pokémon, its HP and its status.')));
      } else {
        box.append(h('p', { class: 'muted' }, T('This ball\'s rule is part of the game\'s code and is shown here as it is.')));
      }
    }
    // medicine / battle items / stones
    if (e) {
      const save = () => { ItemFx.writeEffect(i, e); if (e.par.heal != null && (it.hold === 1 || it.hold === 0) && e.par.heal < 0xFD) r.w8(it.b + 19, e.par.heal); rer(); };
      if (ItemFx.isMedicine(e)) {
        const f = e.f, p = e.par;
        const healOn = !!(f[4] & 0x04), mode = !healOn ? 'none' : p.heal === 0xFF ? 'all' : p.heal === 0xFE ? 'half' : p.heal === 0xFD ? 'level' : 'n';
        const modes = ['none', 'n', 'all', 'half'];
        const cur = modes.indexOf(mode === 'level' ? 'n' : mode);
        const modeSel = h('select', { onchange: ev => {
          const m = modes[+ev.target.value];
          if (m === 'none') { f[4] &= ~0x04; delete p.heal; } else { f[4] |= 0x04; p.heal = m === 'all' ? 0xFF : m === 'half' ? 0xFE : (p.heal && p.heal < 0xFD ? p.heal : 20); }
          save(); } }, ...[T('does not heal HP'), T('heals an amount of HP'), T('heals all HP'), T('heals half the HP')].map((l, k) => h('option', { value: k, selected: k === cur }, l)));
        box.append(h('div', { class: 'fields' }, h('label', { class: 'field' }, T('HP'), modeSel),
          mode === 'n' ? FIELD_NUM(T('How much HP'), p.heal, 1, 252, v => { p.heal = v; save(); }, T('(a Potion heals 20, a Super Potion 50)')) : ''));
        box.append(h('div', { class: 'row wrap' }, h('b', {}, T('Cures') + ':'), ...ItemFx.STATUS.map(([m, n]) => h('label', {}, h('input', { type: 'checkbox', checked: !!(f[3] & m), onchange: ev => { if (ev.target.checked) f[3] |= m; else f[3] &= ~m; save(); } }), ' ' + T(n)))));
        box.append(h('div', { class: 'row wrap' },
          h('label', {}, h('input', { type: 'checkbox', checked: !!(f[4] & 0x40), onchange: ev => { if (ev.target.checked) { f[4] |= 0x44; if (p.heal == null) p.heal = 0xFE; } else f[4] &= ~0x40; save(); } }), ' ' + T('Revives a fainted Pokémon')),
          h('label', {}, h('input', { type: 'checkbox', checked: !!(f[0] & 0x40), onchange: ev => { if (ev.target.checked) f[0] |= 0x40; else f[0] &= ~0x40; save(); } }), ' ' + T('Works on the whole party'))));
        if (f[4] & 0x08) box.append(h('div', { class: 'fields' },
          FIELD_NUM(T('PP restored'), p.pp === 0x7F ? 0 : p.pp, 0, 99, v => { p.pp = v || 0x7F; save(); }, T('(0 = all)')),
          h('label', {}, h('input', { type: 'checkbox', checked: !!(f[4] & 0x10), onchange: ev => { if (ev.target.checked) f[4] |= 0x10; else f[4] &= ~0x10; save(); } }), ' ' + T('only one move (the player chooses)'))));
        for (const [k, n] of ItemFx.EVS) if (p[k] != null) box.append(FIELD_NUM(Tf('Effort points: {stat}', { stat: T(n) }), p[k], 1, 255, v => { p[k] = v; save(); }));
      } else if (ItemFx.isBattleBoost(e)) {
        const f = e.f, stat = [['Attack', 0, 0x0F, 0], ['Defense', 1, 0xF0, 4], ['Speed', 1, 0x0F, 0], ['Accuracy', 2, 0xF0, 4], ['Sp. Atk', 2, 0x0F, 0]];
        box.append(h('div', { class: 'fields' }, ...stat.map(([n, b, m, sh]) => FIELD_NUM(Tf('Raises {stat} by', { stat: T(n) }), (f[b] & m) >> sh, 0, 6, v => { f[b] = (f[b] & ~m) | ((v << sh) & m); save(); }))));
      }
    }
    // evolution stone: who evolves with it
    if (ItemFx.isStone(e)) box.append(stoneSection(i));
    // repel
    if (ItemFx.isRepel(i)) {
      box.append(FIELD_NUM(T('Steps'), it.holdParam, 1, 255, v => { r.w8(it.b + 19, v); rer(); }, T('(Repel 100, Super Repel 200, Max Repel 250)')));
    }
    // held by a Pokémon
    const H = ItemFx.hold(it.hold);
    const holdSel = h('select', { onchange: ev => { r.w8(it.b + 18, +ev.target.value); rer(); } }, ...ItemFx.HOLD.map(([id, n]) => h('option', { value: id, selected: id === it.hold }, T(n))));
    box.append(h('h4', {}, T('When a Pokémon holds it')), h('div', { class: 'fields' }, h('label', { class: 'field' }, T('Effect'), holdSel),
      it.hold && H[2] && !ItemFx.isRepel(i) ? FIELD_NUM(T(H[2]), it.holdParam, 0, 255, v => { r.w8(it.b + 19, v); rer(); }) : ''),
      it.hold ? h('p', { class: 'muted' }, T(H[3])) : '');
    return h('div', {}, h('div', { class: 'it-says' }, ...says.map(t => h('div', {}, '• ' + t))), box);
  }
  // Pokémon that evolve with this item (evolution method 7 = "with the item")
  function stoneSection(i) {
    const r = R(), L0 = L(), ev = O().evolutions, N = G().speciesCount, rows = [];
    if (ev >= 0) for (let s = 1; s < N; s++) for (let k = 0; k < 5; k++) { const e = ev + s * 40 + k * 8; if (r.r16(e) === 7 && r.r16(e + 2) === i) rows.push({ s, k, t: r.r16(e + 4), e }); }
    const spSel = () => h('select', {}, ...Array.from({ length: N - 1 }, (_, k) => k + 1).map(k => h('option', { value: k }, L0.species[k] || k)));
    const from = spSel(), to = spSel();
    const remove = x => { const b = new Uint8Array(40); for (let k = 0, j = 0; k < 5; k++) if (k !== x.k) { b.set(r.u8.slice(ev + x.s * 40 + k * 8, ev + x.s * 40 + k * 8 + 8), j * 8); j++; } r.write(ev + x.s * 40, b); render(root); };
    const add = () => {
      const s = +from.value, t = +to.value; let k = 0; while (k < 5 && r.r16(ev + s * 40 + k * 8)) k++;
      if (k >= 5) { toast(T('That Pokémon already has five ways to evolve'), 'err'); return; }
      const b = new Uint8Array(8), dv = new DataView(b.buffer); dv.setUint16(0, 7, true); dv.setUint16(2, i, true); dv.setUint16(4, t, true); r.write(ev + s * 40 + k * 8, b); render(root);
    };
    return h('div', {}, h('h4', {}, T('Pokémon that evolve with it')),
      rows.length ? h('div', {}, ...rows.map(x => h('div', { class: 'row' }, h('span', { dir: 'auto' }, (L0.species[x.s] || x.s) + ' → ' + (L0.species[x.t] || x.t)),
        h('button', { class: 'mu-x', title: T('Remove'), onclick: () => remove(x) }, '✕')))) : h('p', { class: 'muted' }, T('No Pokémon evolves with it yet.')),
      h('div', { class: 'row wrap' }, from, '→', to, h('button', { onclick: add }, '+ ' + T('Add'))));
  }

  // ---------- a new item: an unused slot ("????????") made from an existing item ----------
  const TEMPLATES = [[13, 'Heals HP (like Potion)'], [23, 'Cures status (like Full Heal)'], [24, 'Revives (like Revive)'], [34, 'Restores PP (like Ether)'],
    [64, 'Raises a stat for good (like Protein)'], [75, 'Raises a stat in battle (like X Attack)'], [95, 'Evolution stone (like Fire Stone)'],
    [215, 'Held item (like Charcoal)'], [86, 'Repel (like Repel)'], [110, 'Something to sell (like Nugget)']];
  function freeSlot(needEffect) {
    for (let k = 1; k < G().itemsCount; k++) {
      if (!/^\?+$/.test(info(k).name)) continue;
      if (needEffect && (k < ItemFx.FIRST || k > ItemFx.LAST)) continue;
      return k;
    }
    return -1;
  }
  function newItem(tpl) {
    const r = R(), te = ItemFx.readEffect(tpl), id = freeSlot(!!te);
    if (id < 0) { toast(T('There is no free item slot left for this kind of item'), 'err'); return; }
    const src = r.u8.slice(base(tpl), base(tpl) + 44);
    const nm = new Uint8Array(14); nm.set(Charmap.encode(T('New item'), { rtl: App.settings.rtl }).slice(0, 13)); src.set(nm, 0);
    new DataView(src.buffer).setUint16(14, id, true);
    r.write(base(id), src);
    const desc = Charmap.encode(T('A new item.'), { rtl: App.settings.rtl }), d = new Uint8Array(desc.length + 1); d.set(desc); d[desc.length] = 0xFF;
    r.wptr(base(id) + 20, r.writeNew(d));
    if (te) ItemFx.writeEffect(id, te);
    r.write(O().itemIcons + id * 8, r.u8.slice(O().itemIcons + tpl * 8, O().itemIcons + tpl * 8 + 8)); iconCache.delete(id);
    App.lists = null; sel = id; view = 'items'; itemView = 'card'; query = ''; pocket = 0;
    toast(Tf('New item #{id} made like {tpl}: give it a name, an icon and a description', { id, tpl: info(tpl).name }));
    render(root);
  }

  function itemCard(i) {
    const r = R(), it = info(i), rer = () => render(root);
    const nameIn = h('input', { value: it.name, dir: 'auto', style: { width: '160px' }, onchange: e => {
      const b = Charmap.encode(e.target.value, { rtl: App.settings.rtl }); if (b.length > 14) { toast(T('The name is too long (up to 13 letters)'), 'err'); return; }
      const a = new Uint8Array(14).fill(0); a.set(b); r.write(it.b, a); App.lists = null; rer(); } });
    const sold = shops().filter(s => s.items.includes(i)), found = foundAt(i), given = givenAt(i), eff = ItemFx.readEffect(i);
    const card = h('div', { class: 'panel tr-card' },
      h('div', { class: 'tr-head' }, h('div', { class: 'tr-pic' }, icon(i, 3)),
        h('div', { class: 'tr-fields' }, h('div', { class: 'card-chip' }, '🎒 ' + T('Item') + ' · #' + i + (pockets()[it.pocket] ? ' · ' + T(pockets()[it.pocket]) : '')), h('div', { class: 'tr-title', dir: 'auto' }, it.name),
          h('label', { class: 'field' }, T('Name'), nameIn),
          h('label', { class: 'field' }, T('Price in shops'), h('input', { type: 'number', min: 0, max: 65535, value: it.price, style: { width: '90px' }, onchange: e => { r.w16(it.b + 16, Math.max(0, Math.min(65535, +e.target.value))); rer(); } })),
          h('div', { class: 'muted' }, T('Players sell it back for half the price.')))),
      h('details', { class: 'hdr tr-sec', open: openIcon, ontoggle: e => { openIcon = e.target.open; } }, h('summary', {}, '🎨 ' + T('How it looks (icon)')), iconSection(i)),
      h('div', { class: 'tr-sec' }, h('h4', {}, '✨ ' + T('What it does')), effectSection(i, it, rer)),
      h('div', { class: 'tr-sec' }, h('h4', {}, T('Description (in the bag)')), it.desc >= 0 ? Objects.textBubble(it.desc, { commit: (l, fn) => { try { fn(); return true; } catch (x) { toast(x.message, 'err'); return false; } }, refresh: rer }) : h('p', { class: 'muted' }, '—')),
      h('div', { class: 'tr-sec' }, h('h4', {}, T('Sold in')), sold.length ? h('div', {}, ...sold.map(s => h('div', { class: 'row' }, h('span', { dir: 'auto' }, s.where.map(w => mapLabel(w.g, w.n)).join(', ')),
        h('button', { onclick: () => { view = 'shops'; shopView = 'board'; selShop = shops().indexOf(s); render(root); } }, T('Open shop'))))) : h('p', { class: 'muted' }, T('Not sold in any shop.'))),
      h('div', { class: 'tr-sec' }, h('h4', {}, T('Found on the maps')), found.length ? h('div', {}, ...found.map(f => h('div', { class: 'row' }, h('span', { dir: 'auto' }, (f.hidden ? '✨ ' + T('hidden') + ' · ' : '● ') + mapLabel(f.g, f.n)),
        h('button', { onclick: () => MapsTab.api.open(f.g, f.n, { kind: f.kind, i: f.i }) }, T('Show on the map'))))) : h('p', { class: 'muted' }, T('Not lying around on any map.'))),
      given.length ? h('div', { class: 'tr-sec' }, h('h4', {}, T('Given in the story')), h('div', {}, ...given.map(f => h('div', { class: 'row' }, h('span', { dir: 'auto' }, '🎁 ' + mapLabel(f.g, f.n)),
        h('button', { onclick: () => MapsTab.api.open(f.g, f.n, f.kind ? { kind: f.kind, i: f.i } : undefined) }, T('Show on the map')))))) : '',
      h('details', { class: 'hdr' }, h('summary', {}, T('Advanced')), h('div', { class: 'fields' },
        h('label', { class: 'field' }, T('Pocket'), makeSelect(pockets().map(p => p || '—'), it.pocket, v => { r.w8(it.b + 26, v); rer(); })),
        h('label', { class: 'field' }, T('Hold effect') + ' (#)', h('input', { type: 'number', value: it.hold, style: { width: '70px' }, onchange: e => { r.w8(it.b + 18, +e.target.value); rer(); } })),
        h('label', { class: 'field' }, T('Hold effect strength') + ' (#)', h('input', { type: 'number', value: it.holdParam, style: { width: '70px' }, onchange: e => { r.w8(it.b + 19, +e.target.value); rer(); } }))),
        eff ? h('div', { class: 'muted', style: { fontFamily: 'monospace', fontSize: '12px' } }, T('Effect data') + ': ' + Array.from(ItemFx.encode(eff)).map(v => v.toString(16).padStart(2, '0')).join(' ')) : ''));
    return card;
  }
  function renderShops(el) {
    const list = shops();
    if (!list.length) { el.append(h('div', { class: 'panel' }, T('No shops were found in the scripts.'))); return; }
    if (selShop >= list.length) selShop = 0;
    const left = h('div', { class: 'panel tr-left' }, h('div', { class: 'tr-list' }, ...list.map((s, k) => h('button', { class: 'tr-item' + (k === selShop ? ' sel' : ''), onclick: () => { selShop = k; render(root); } },
      h('span', { class: 'tr-name', dir: 'auto' }, '🛒 ' + s.where.map(w => mapLabel(w.g, w.n)).join(', ')), h('span', { class: 'muted' }, String(s.items.length))))));
    const s = list[selShop], items = s.items.slice(), rer = () => render(root);
    const save = () => { writeShop(s, items); rer(); };
    const rows = items.map((v, k) => { const it = info(v); return h('div', { class: 'tr-mon' }, icon(v), h('span', { dir: 'auto', style: { minWidth: '140px' } }, it.name), h('span', { class: 'muted' }, '💰' + it.price),
      h('span', { class: 'tr-btns' }, k > 0 ? h('button', { class: 'mu-x', title: T('Move up'), onclick: () => { items.splice(k - 1, 0, items.splice(k, 1)[0]); save(); } }, '↑') : '',
        h('button', { class: 'mu-x', title: T('Item details'), onclick: () => { view = 'items'; itemView = 'card'; sel = v; render(root); } }, '✎'),
        items.length > 1 ? h('button', { class: 'mu-x', title: T('Remove'), onclick: () => { items.splice(k, 1); save(); } }, '✕') : '')); });
    const card = h('div', { class: 'panel tr-card' }, h('h3', { dir: 'auto' }, '🛒 ' + s.where.map(w => mapLabel(w.g, w.n)).join(', ')),
      h('div', { class: 'row wrap' }, ...s.where.map(w => h('button', { onclick: () => MapsTab.api.open(w.g, w.n, { kind: 'obj', i: w.i }) }, T('Show the seller') + ' · ' + mapLabel(w.g, w.n)))),
      h('div', { class: 'tr-sec' }, h('h4', {}, T('What it sells')), ...rows,
        items.length < 60 ? h('div', { class: 'row', style: { marginTop: '6px' } }, T('Add:'), Objects.itemPicker(0, v => { if (v && !items.includes(v)) { items.push(v); save(); } })) : ''),
      h('p', { class: 'muted' }, T('Prices are set per item (Items tab) and are the same in every shop.')));
    el.append(h('div', { class: 'cols it-cols' }, left, card));
  }
  return { render, info, shops, icon, badgePic, get sel() { return view === 'items' && itemView === 'card' && DataTable.view('items') === 'card' ? sel : null; },
    select: i => { sel = i; view = 'items'; itemView = 'card'; query = ''; pocket = 0; DataTable.peek('items', 'card'); },
    selectShop: k => { selShop = k; view = 'shops'; shopView = 'board'; },
    // the areas pill and the Game board open the place at its top: all the items
    top: () => { view = 'items'; itemView = 'all'; },
    get itemView() { return view === 'items' ? itemView : null; },
    get shopView() { return view === 'shops' ? shopView : null; }, get selShop() { return view === 'shops' && shopView !== 'all' ? selShop : null; },
    // for the boards of a shop, all the shops and all the items (js/shopboard.js, js/shopsboard.js, js/itemsboard.js)
    _api: { base, info, shops, writeShop, icon, mapLabel, townName: (g, n) => Game.mapName(R(), G(), R().u8[G().mapGroups[g][n] + 20]), hasBadges: () => !!badgeSheet(),
      pockets, sources, sayWhat, get sel() { return sel; }, get selShop() { return selShop; }, TEMPLATES, canAdd: () => ItemFx.FR11() } };
})();
