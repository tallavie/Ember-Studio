// Ember Studio DS: items, TMs and HMs, without the page (also runs in node for the tests: tests/ds/items.js).
//
//   item data   one 34-byte record per data number (Platinum itemtool/itemdata/pl_item_data.narc, HGSS a/0/1/7):
//               0 price (u16) · 2 hold effect · 3 its strength · 4 Pluck effect · 5 Fling effect · 6 Fling power ·
//               7 Natural Gift power · 8 (u16) Natural Gift type 0-4 (31 = none), cannot be thrown away 5, can be
//               registered to Select 6, bag pocket 7-10, battle bag 11-15 · 10 use in the field · 11 use in battle ·
//               12 used on a Pokémon (0/1) · 14..33 what it does to a Pokémon (FIELDS below)
//   item map    in the game code (arm9), 8 bytes an item number: data number, icon, icon palette, Gen 3 number.
//               Found by its shape (data numbers 1..112 in a row), not by a fixed place.
//   TMs, HMs    100 moves (u16) right before the item map: TM01..TM92, HM01..HM08 = items 328..427. The TM icon's
//               palette is the colour of the move's type (HMs and TMs alike), so it changes with the move.
//               Which Pokémon can learn each: bits 0..99 at byte 28 of the Pokémon's personal record.
//   text        the item names bank (DSGame banks.items), its descriptions just before it, then "a [name]" and the
//               plural just after it. A TM's description is its own text (wider lines than a move's).
// Every edit goes through DSGame (one History step is made by the screen around it).
'use strict';

const DSItems = (() => {
  const N = typeof NDS !== 'undefined' ? NDS : require('./nds.js');
  const { u16, w16 } = N;

  const ICONS = { pt: 'itemtool/itemdata/item_icon.narc', hg: 'a/0/1/8', ss: 'a/0/1/8' };
  const POCKETS = ['Items', 'Medicine', 'Poké Balls', 'TMs & HMs', 'Berries', 'Mail', 'Battle Items', 'Key Items'];
  const BATTLE = [[1, 'Poké Balls'], [2, 'Battle items'], [4, 'HP restore'], [8, 'Status restore'], [16, 'PP restore']];
  const FIRST_TM = 328, TMS = 100, HMS = 92;            // TM01 is item 328; HM01 is TM slot 92 (item 420)

  // [key, byte, first bit, bits, signed]; bytes 0 and 8 are 16-bit words
  const FIELDS = [
    ['price', 0, 0, 16], ['hold', 2, 0, 8], ['holdParam', 3, 0, 8], ['pluck', 4, 0, 8], ['fling', 5, 0, 8], ['flingPower', 6, 0, 8], ['ngPower', 7, 0, 8],
    ['ngType', 8, 0, 5], ['noToss', 8, 5, 1], ['registrable', 8, 6, 1], ['pocket', 8, 7, 4], ['battlePocket', 8, 11, 5],
    ['fieldUse', 10, 0, 8], ['battleUse', 11, 0, 8], ['partyUse', 12, 0, 8],
    // what it does to a Pokémon, each checked on the items that do it (both games): Awakening, Antidote, Burn Heal,
    // Ice Heal, Parlyz Heal, Persim Berry, Red Flute (attraction), Guard Spec., Revive (HP 254 = half), Max Revive
    // (255 = all), Sacred Ash, Rare Candy, Fire Stone, the X items and Dire Hit, PP Up, PP Max, Ether / Elixir (PP 127 =
    // all), HP Up … Zinc (+10), Pomeg … Tamato Berry (−10). Friendship 1 / 2 / 3: the change when it is low / middle / high
    ['sleep', 14, 0, 1], ['poison', 14, 1, 1], ['burn', 14, 2, 1], ['freeze', 14, 3, 1], ['paralysis', 14, 4, 1], ['confusion', 14, 5, 1], ['attraction', 14, 6, 1], ['guardSpec', 14, 7, 1],
    ['revive', 15, 0, 1], ['reviveAll', 15, 1, 1], ['levelUp', 15, 2, 1], ['evolve', 15, 3, 1], ['atkStages', 15, 4, 4, true],
    ['defStages', 16, 0, 4, true], ['spaStages', 16, 4, 4, true], ['spdStages', 17, 0, 4, true], ['speStages', 17, 4, 4, true],
    ['accStages', 18, 0, 4, true], ['critStages', 18, 4, 2], ['ppUp', 18, 6, 1], ['ppMax', 18, 7, 1],
    ['ppRestore', 19, 0, 1], ['ppRestoreAll', 19, 1, 1], ['hpRestore', 19, 2, 1], ['evHp', 19, 3, 1], ['evAtk', 19, 4, 1], ['evDef', 19, 5, 1], ['evSpe', 19, 6, 1], ['evSpa', 19, 7, 1],
    ['evSpd', 20, 0, 1], ['friend1', 20, 1, 1], ['friend2', 20, 2, 1], ['friend3', 20, 3, 1],
    ['evHpN', 21, 0, 8, true], ['evAtkN', 22, 0, 8, true], ['evDefN', 23, 0, 8, true], ['evSpeN', 24, 0, 8, true], ['evSpaN', 25, 0, 8, true], ['evSpdN', 26, 0, 8, true],
    ['hpN', 27, 0, 8], ['ppN', 28, 0, 8], ['friend1N', 29, 0, 8, true], ['friend2N', 30, 0, 8, true], ['friend3N', 31, 0, 8, true],
    // an item not used on a Pokémon (balls, mail, rods) has its number among its kind in byte 14 instead
    ['kindNo', 14, 0, 8],
  ];
  const FIELD = Object.fromEntries(FIELDS.map(f => [f[0], f]));
  const word = f => f[1] === 0 || f[1] === 8;
  function getF(a, f) {
    const [, o, s, n, signed] = f, w = word(f) ? u16(a, o) : a[o], m = (1 << n) - 1;
    let v = (w >> s) & m; if (signed && v > m >> 1) v -= m + 1; return v;
  }
  function putF(a, f, v) {
    const [, o, s, n] = f, m = (1 << n) - 1, x = (v | 0) & m;
    if (word(f)) w16(a, o, (u16(a, o) & ~(m << s)) | x << s); else a[o] = (a[o] & ~(m << s)) | x << s;
  }

  // ---------- where the tables are (per game object, found once) ----------
  const where = new WeakMap();
  function locate(g) {
    if (where.has(g)) return where.get(g);
    let loc = null;
    try {
      const c = g.arm9(), n = g.itemNames.length, data = g.t.items.length;
      for (let p = 0; p + n * 8 <= c.length && !loc; p += 4) {
        if (u16(c, p) !== 0 || u16(c, p + 8) !== 1) continue;
        let k = 2; while (k <= 112 && u16(c, p + k * 8) === k) k++;
        if (k <= 112) continue;
        let ok = p >= TMS * 2;
        for (let i = 0; ok && i < n; i++) if (u16(c, p + i * 8) >= data) ok = false;
        for (let t = 0; ok && t < TMS; t++) { const mv = u16(c, p - TMS * 2 + t * 2); if (!(mv > 0 && mv < g.moveCount)) ok = false; }
        if (ok) loc = { map: p, tm: p - TMS * 2, n };
      }
    } catch (e) { loc = null; }
    where.set(g, loc);
    return loc;
  }
  const ok = g => !!locate(g);
  const count = g => locate(g).n;
  const dataOf = (g, i) => u16(g.arm9(), locate(g).map + i * 8);
  const iconOf = (g, i) => u16(g.arm9(), locate(g).map + i * 8 + 2);
  const palOf = (g, i) => u16(g.arm9(), locate(g).map + i * 8 + 4);
  const unusedName = s => !s || /^\?+$/.test(s.trim());
  // an item the game has: a name, and its own record (the unused numbers all point at record 0, the "None" item)
  const used = (g, i) => i > 0 && i < count(g) && dataOf(g, i) > 0 && !unusedName(g.itemNames[i]);
  function ids(g) { const out = []; for (let i = 1; i < count(g); i++) if (used(g, i)) out.push(i); return out; }

  // ---------- icons: 32×32, 4 bits a pixel in 8×8 tiles (NCGR) and 16 colours in BGR555 (NCLR, colour 0 clear) ----------
  // The item map names each item's picture and palette in the icon archive (ICONS). Read only: nothing is kept.
  // The archive is read again after it changes (an icon written, its Undo): kept per game and per state of the file (the
  // edited copy is a new object; the original is null)
  const iconArcs = new WeakMap();
  const iconsId = g => g.img.id(ICONS[g.key]);
  const iconState = g => g.img.overrides.get(iconsId(g)) || null;
  function iconFiles(g) {
    let c = iconArcs.get(g); const st = iconState(g);
    if (!c || c.st !== st) { c = { st }; try { c.files = N.NARC.parse(g.img.file(ICONS[g.key])).files; } catch (e) { c.files = null; } iconArcs.set(g, c); }
    return c.files;
  }
  const magic = (a, s) => a && a.length > 16 && String.fromCharCode(a[0], a[1], a[2], a[3]) === s;
  // where the dots of an NCGR and the colours of an NCLR start
  const picAt = a => { const s = u16(a, 12); return s + 8 + N.u32(a, s + 28); };
  const palAt = a => { const p = u16(a, 12); return p + 8 + N.u32(a, p + 20); };
  // the 16 colours of a palette file, BGR555 (as the pixel editor keeps them)
  function rawPal(a) { const at = palAt(a), out = []; for (let k = 0; k < 16; k++) out.push(u16(a, at + k * 2) & 0x7FFF); return out; }
  // { w, h, px: Uint8Array (a colour number a pixel, 0 = clear), pal: [[r, g, b] × 16], raw: [BGR555 × 16] } or null
  function icon(g, i) {
    if (!ok(g) || !(i >= 0 && i < count(g))) return null;
    const c = { files: iconFiles(g) };
    if (!c.files) return null;
    const chr = c.files[iconOf(g, i)], pl = c.files[palOf(g, i)];
    if (!magic(chr, 'RGCN') || !magic(pl, 'RLCN')) return null;
    try {
      const s = u16(chr, 12), p = u16(pl, 12), data = s + 8 + N.u32(chr, s + 28), cols = p + 8 + N.u32(pl, p + 20);
      if (data + 512 > chr.length || cols + 32 > pl.length) return null;
      const px = new Uint8Array(1024), pal = [];
      for (let t = 0; t < 16; t++) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const b = chr[data + t * 32 + y * 4 + (x >> 1)];
        px[((t >> 2) * 8 + y) * 32 + (t & 3) * 8 + x] = x & 1 ? b >> 4 : b & 15;
      }
      for (let k = 0; k < 16; k++) { const v = u16(pl, cols + k * 2); pal.push([(v & 31) * 255 / 31 | 0, (v >> 5 & 31) * 255 / 31 | 0, (v >> 10 & 31) * 255 / 31 | 0]); }
      return { w: 32, h: 32, px, pal, raw: rawPal(pl) };
    } catch (e) { return null; }
  }

  // ---------- writing an icon ----------
  // who uses an item's picture and its palette: several items share one (Potion, Super Potion and Hyper Potion one
  // picture in three palettes; the TMs of a type one palette) → { pic, pal, picUsers, palUsers } (the item itself first)
  function iconUsers(g, i) {
    const pic = iconOf(g, i), pal = palOf(g, i), picUsers = [i], palUsers = [i];
    for (const k of ids(g)) { if (k === i) continue; if (iconOf(g, k) === pic) picUsers.push(k); if (palOf(g, k) === pal) palUsers.push(k); }
    return { pic, pal, picUsers, palUsers };
  }
  // what a new icon would change: { dots, colours } (each true when it differs from the game's)
  function iconDiff(g, i, px, pal) {
    const cur = icon(g, i); if (!cur) return { dots: false, colours: false };
    return { dots: px.some((v, k) => (v & 15) !== cur.px[k]), colours: pal.some((v, k) => (v & 0x7FFF) !== cur.raw[k]) };
  }
  // iconWrite(g, i, px (32 × 32, a colour number a dot), pal (16 BGR555), own): the dots into the item's picture file, the
  // colours into its palette file, each only when it changed. A file other items share is written for all of them, or
  // with own (Platinum: the item map is in the game code, which HeartGold and SoulSilver keep packed) copied to the end
  // of the archive for this item alone, the item map pointing at the copy: the others keep theirs (0.7 does this too).
  // Call inside a History step (the archive and the game code are one step). → { dots, colours, own } what was done
  function iconWrite(g, i, px, pal, own) {
    const id = iconsId(g); if (id < 0) throw new Error('The item icons were not found in this game');
    const files = iconFiles(g); if (!files) throw new Error('The item icons could not be read');
    const U = iconUsers(g, i), d = iconDiff(g, i, px, pal), list = [], to = {};
    let next = files.length;
    const copyNeeded = users => own && users.length > 1;
    if ((d.dots && copyNeeded(U.picUsers)) || (d.colours && copyNeeded(U.palUsers))) {
      if (!g.arm9Writable) throw new Error('HeartGold and SoulSilver keep the item map in their packed game code: a shared icon can only be changed for every item that uses it');
    }
    if (d.dots) {
      const b = files[U.pic].slice(), at = picAt(b);
      if (at + 512 > b.length) throw new Error('This icon is shorter than 32 × 32');
      for (let t = 0; t < 16; t++) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x += 2) {   // the inverse of icon()
        const o = ((t >> 2) * 8 + y) * 32 + (t & 3) * 8 + x;
        b[at + t * 32 + y * 4 + (x >> 1)] = (px[o] & 15) | (px[o + 1] & 15) << 4;
      }
      if (copyNeeded(U.picUsers)) { list.push([next, b]); to.pic = next++; } else list.push([U.pic, b]);
    }
    if (d.colours) {
      const b = files[U.pal].slice(), at = palAt(b);
      if (at + 32 > b.length) throw new Error('This palette is shorter than 16 colours');
      for (let k = 0; k < 16; k++) w16(b, at + k * 2, pal[k] & 0x7FFF);
      if (copyNeeded(U.palUsers)) { list.push([next, b]); to.pal = next++; } else list.push([U.pal, b]);
    }
    if (!list.length) return { dots: false, colours: false, own: false };
    // in place when every file keeps its place and size, else the archive built again (a copy is a file more: only an
    // archive without file names, as every game's item icons are, can take one)
    const cur = g.img.file(id), n = N.NARC.parse(cur);
    if (list.some(([k]) => k >= n.files.length) && n.fnt.length !== 8) throw new Error('The item icon archive has file names: a copy cannot be added to it');
    if (list.every(([k, b]) => n.files[k] && n.files[k].length === b.length)) {
      const out = cur.slice();
      for (const [k, b] of list) out.set(b, n.files[k].byteOffset - cur.byteOffset);
      g.img.set(id, out);
    } else {
      const all = n.files.slice(); for (const [k, b] of list) all[k] = b;
      g.img.set(id, N.NARC.build(all, { fnt: n.fnt, pad: n.pad, flags: n.flags }));
    }
    if (to.pic != null || to.pal != null) {
      const L = locate(g);
      g.editArm9(c => { if (to.pic != null) w16(c, L.map + i * 8 + 2, to.pic); if (to.pal != null) w16(c, L.map + i * 8 + 4, to.pal); });
    }
    return { dots: d.dots, colours: d.colours, own: to.pic != null || to.pal != null };
  }
  // in the page: the icon as a canvas (class "pixel ds-pic ds-iticon", the game's size: CSS sets the size shown), an
  // image address (cached per picture and palette, for <img>), or an <img> (an empty box when there is none)
  const drawn = new WeakMap();
  function iconData(g, i) {
    if (!ok(g) || !(i > 0 && i < count(g))) return null;
    let s = drawn.get(g); const st = iconState(g);
    if (!s || s.st !== st) drawn.set(g, s = { st, map: new Map() });   // the archive changed: draw again
    const c = s.map, key = iconOf(g, i) + ':' + palOf(g, i);
    if (!c.has(key)) {
      const ic = icon(g, i); let im = null;
      if (ic) {
        im = new ImageData(32, 32);
        for (let k = 0; k < 1024; k++) { const v = ic.px[k]; if (!v) continue; const [r, gr, b] = ic.pal[v]; im.data.set([r, gr, b, 255], k * 4); }
      }
      c.set(key, { im, url: null });
    }
    return c.get(key);
  }
  function iconCanvas(g, i) {
    const d = iconData(g, i); if (!d || !d.im) return null;
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; cv.className = 'pixel ds-pic ds-iticon';
    cv.getContext('2d').putImageData(d.im, 0, 0);
    return cv;
  }
  function iconURL(g, i) {
    const d = iconData(g, i); if (!d || !d.im) return '';
    if (d.url == null) d.url = iconCanvas(g, i).toDataURL();
    return d.url;
  }
  function iconImg(g, i) {
    const u = iconURL(g, i);
    return u ? h('img', { class: 'ds-iticon', src: u, alt: '', draggable: 'false' }) : h('span', { class: 'ds-iticon' });
  }

  // ---------- the record ----------
  function item(g, i) {
    const a = g.t.items.get(dataOf(g, i)), r = { i, data: dataOf(g, i) };
    for (const f of FIELDS) r[f[0]] = getF(a, f);
    return r;
  }
  function setItem(g, i, key, v) {
    const f = FIELD[key]; if (!f) throw new Error('No item field ' + key);
    if (!used(g, i)) throw new Error('This item number is not used by the game');
    g.t.items.edit(dataOf(g, i), a => putF(a, f, v));
    for (const k of Object.keys(g.cache)) if (k.startsWith('itemsShare')) delete g.cache[k];
  }
  // the items that have the same value as item i in a field (to name an effect number by what uses it)
  function sharers(g, key) {
    const k = 'itemsShare' + key; if (g.cache[k]) return g.cache[k];
    const m = new Map();
    for (const i of ids(g)) { const v = item(g, i)[key]; if (!m.has(v)) m.set(v, []); m.get(v).push(i); }
    return (g.cache[k] = m);
  }

  // ---------- text ----------
  const banks = g => { const b = g.def.banks.items; return { name: b, desc: b - 1, article: b + 1, plural: b + 2 }; };
  const name = (g, i) => g.itemNames[i] || '';
  const desc = (g, i) => g.line(banks(g).desc, i);
  // a new name: also in the "a …" line and the plural, where they hold the old name
  function setName(g, i, v) {
    const B = banks(g), old = name(g, i);
    if (v === old) return;
    g.setLine(B.name, i, v);
    for (const b of [B.article, B.plural]) {
      const s = g.line(b, i);
      if (old && s.includes(old)) g.setLine(b, i, s.split(old).join(v));
    }
  }
  const setDesc = (g, i, v) => g.setLine(banks(g).desc, i, v);

  // ---------- TMs and HMs ----------
  const tmName = k => k < HMS ? 'TM' + String(k + 1).padStart(2, '0') : 'HM' + String(k - HMS + 1).padStart(2, '0');
  const tmItem = k => FIRST_TM + k;
  const tmOfItem = i => i >= FIRST_TM && i < FIRST_TM + TMS ? i - FIRST_TM : -1;
  const isHM = k => k >= HMS;
  const tmMove = (g, k) => u16(g.arm9(), locate(g).tm + k * 2);
  function tmMoves(g) { const c = g.arm9(), t = locate(g).tm, out = []; for (let k = 0; k < TMS; k++) out.push(u16(c, t + k * 2)); return out; }
  // the palette of each type's TM disc, from the game as it came (the commonest one a type uses; ??? and types
  // without a TM: Normal's)
  function typePalettes(g) {
    if (g.cache.itemsTypePal) return g.cache.itemsTypePal;
    const c = g.img.originalArm9Code(), L = locate(g), count = new Map();
    for (let k = 0; k < TMS; k++) {
      const t = g.move(u16(c, L.tm + k * 2)).type, p = u16(c, L.map + tmItem(k) * 8 + 4), key = t + ':' + p;
      count.set(key, (count.get(key) || 0) + 1);
    }
    const best = new Map();
    for (const [key, n] of count) { const [t, p] = key.split(':').map(Number); if (!best.has(t) || n > best.get(t)[1]) best.set(t, [p, n]); }
    const out = new Map([...best].map(([t, [p]]) => [t, p]));
    return (g.cache.itemsTypePal = out);
  }
  // a TM teaches another move: the table in the game code, the disc's colour (its type) and, when given, the bag
  // description (one step is made by the caller)
  function setTmMove(g, k, mv, newDesc) {
    if (!(mv > 0 && mv < g.moveCount)) throw new Error('No such move');
    const L = locate(g), pals = typePalettes(g), t = g.move(mv).type;
    const pal = pals.get(t) != null ? pals.get(t) : pals.get(0);
    g.editArm9(c => { w16(c, L.tm + k * 2, mv); if (pal != null) w16(c, L.map + tmItem(k) * 8 + 4, pal); });
    if (newDesc != null) setDesc(g, tmItem(k), newDesc);
  }
  // the move's description, wrapped for the bag (3 lines, no wider than the widest line a TM came with), or null
  // when it does not fit
  function bagWidth(g) {
    if (g.cache.itemsBagW) return g.cache.itemsBagW;
    const d = g.def.banks.items - 1, id = g.t.msg.arc.id, X = typeof DSText !== 'undefined' ? DSText : require('./text.js');
    const lines = X.decode(N.NARC.parse(g.img.original(id)).files[d]).lines;
    let w = 0;
    for (let k = 0; k < TMS; k++) { const s = X.toText(lines[tmItem(k)] || []); for (const l of s.split('\n')) w = Math.max(w, l.length); }
    return (g.cache.itemsBagW = w || 36);
  }
  function wrapForBag(g, text) {
    const max = bagWidth(g), words = text.replace(/\s+/g, ' ').trim().split(' '), out = [];
    let cur = '';
    for (const w of words) {
      if (!cur) cur = w;
      else if ((cur + ' ' + w).length <= max) cur += ' ' + w;
      else { out.push(cur); cur = w; }
    }
    if (cur) out.push(cur);
    return out.length <= 3 && out.every(l => l.length <= max) ? out.join('\n') : null;
  }
  const moveDesc = (g, mv) => g.line(g.def.banks.moves - 1, mv);

  // who can learn TM k: the bit in the personal record
  const canLearn = (g, sp, k) => !!(g.t.personal.get(sp)[28 + (k >> 3)] >> (k & 7) & 1);
  function learners(g, k, upto) { const out = []; for (let sp = 1; sp < upto; sp++) if (canLearn(g, sp, k)) out.push(sp); return out; }
  // set the bit for many Pokémon at once (one archive write): list of [species, tm, on]
  function setLearn(g, list) {
    const arc = g.t.personal.arc, copies = new Map();
    for (const [sp, k, on] of list) {
      if (!(k >= 0 && k < TMS)) throw new Error('No such TM');
      let a = copies.get(sp); if (!a) copies.set(sp, a = arc.get(sp).slice());
      const o = 28 + (k >> 3), b = 1 << (k & 7);
      a[o] = on ? a[o] | b : a[o] & ~b;
    }
    for (const [sp, a] of copies) arc.put(sp, a);
    arc.save();
  }

  return { ICONS, POCKETS, BATTLE, FIELDS, FIELD, FIRST_TM, TMS, HMS, locate, ok, count, dataOf, iconOf, palOf, used, ids, icon, iconUsers, iconDiff, iconWrite, iconCanvas, iconURL, iconImg, item, setItem, sharers,
    banks, name, desc, setName, setDesc, tmName, tmItem, tmOfItem, isHM, tmMove, tmMoves, typePalettes, setTmMove, wrapForBag, moveDesc,
    canLearn, learners, setLearn, getF, putF };
})();

if (typeof module !== 'undefined') module.exports = DSItems;
