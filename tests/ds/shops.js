// node tests/ds/shops.js <rom.nds>... : the Poké Mart lists (js/ds/shopdata.js) in the game code.
// 1) found on every game: the common mart (19 items with their tier), the specialty lists, who sells them (Platinum).
// 2) written back as read = no change; the ROM built from it = the original.
// 3) edits (Platinum): an item and a tier of the common mart, a list made longer and shorter (the lists' block written
//    again whole, with its pointers): only the lists' bytes change, the other lists read the same, the built game
//    reads back with the edits, Undo brings the image back. HeartGold / SoulSilver: writing is refused.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..', 'js', 'ds');
global.BLZ = require(path.join(root, 'blz.js'));
const NDS = require(path.join(root, 'nds.js')), DSText = require(path.join(root, 'text.js'));
global.NDS = NDS; global.DSText = DSText;
const DSGame = require(path.join(root, 'game.js'));
const S = require(path.join(root, 'shopdata.js'));

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('  FAIL ' + what); } return ok; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const eqLists = (a, b) => a.length === b.length && a.every((l, k) => same(l, b[k]));

for (const file of process.argv.slice(2)) {
  const t0 = Date.now(), img = new NDS.Image(new Uint8Array(fs.readFileSync(file))), g = DSGame.detect(img);
  const L = S.locate(g);
  console.log(`== ${g.def.name} (${g.code}): common mart arm9+0x${L ? L.common.toString(16) : '?'}, ${L ? L.count : 0} lists at +0x${L ? L.table.toString(16) : '?'}`);
  if (!check(!!L && L.table >= 0, 'the mart tables are found')) continue;

  // ---------- 1) found ----------
  const com = S.common(g), lists0 = S.lists(g), pt = g.key === 'pt';
  check(com.length === 19 && com[0].item === g.itemNames.indexOf('Poké Ball') && com.every(e => e.badges >= 1 && e.badges <= 6), 'the common mart: 19 items, the Poké Ball first, tiers 1..6');
  check(same(S.commonWith(g, 1), com.filter(e => e.badges <= 1).map(e => e.item)) && S.commonWith(g, 6).length === 19, 'what it sells at a tier');
  check(lists0.length === (pt ? 20 : 30) && lists0.every(l => l.length > 0), 'specialty lists: ' + lists0.length);
  if (pt) {
    const nm = n => lists0[n].map(i => g.itemNames[i]);
    check(nm(1).includes('Tunnel Mail') && nm(2).includes('Bloom Mail') && nm(4).includes('Revival Herb'), 'Oreburgh sells Tunnel Mail, Floaroma Bloom Mail, Eterna\'s herb shop Revival Herb');
    check(L.span.count === 29 && L.table - L.span.start === 36, 'the decoration marts\' 9 lists are kept with them');
  }
  check(S.room(g) === (pt ? 0 : -1), 'room in the lists\' block: ' + S.room(g));
  const who = S.sellers(g);
  if (pt) {
    check(who.length === 41, 'mart calls in the scripts: ' + who.length);
    check(who.filter(w => w.kind === 'common').length === 19 && who.every(w => w.script > 0 && (w.kind === 'common' || w.list < lists0.length)), 'common-mart calls 19, every list number known');
  } else {
    // HeartGold / SoulSilver: the clerks set 0x8004 and call standard scripts 2048 (common) / 2052 (list n)
    const used = new Set(who.filter(w => w.kind === 'list').map(w => w.list));
    check(who.filter(w => w.kind === 'common').length === 14 && who.filter(w => w.kind === 'list').length === 33, 'clerk calls: 14 common, 33 lists: ' + who.length);
    check(used.size === 30 && who.every(w => w.script > 0 && (w.kind === 'common' || w.list < lists0.length)), 'every one of the 30 lists has a clerk');
  }

  // ---------- 2) written back as read ----------
  if (pt) {
    g.change('shops back', () => { S.setCommon(g, com); for (let n = 0; n < lists0.length; n++) S.setList(g, n, lists0[n]); });
    check(!img.overrides.size || same(img.build().u8, img.u8), 'written back as read: the ROM is the same');
    g.back();
  }

  // ---------- 3) edits ----------
  if (pt) {
    const potion = g.itemNames.indexOf('Potion'), tm01 = 328, n0 = lists0.findIndex(l => l.length >= 3), n1 = lists0.findIndex((l, k) => k !== n0 && l.length >= 2);
    g.change('shops test', () => {
      S.setCommon(g, com.map((e, k) => k === 3 ? { item: tm01, badges: 1 } : k === 0 ? { item: e.item, badges: S.HIDDEN } : e));   // TM01 in Potion's place, the Poké Ball hidden
      S.setList(g, n0, lists0[n0].slice(0, -1));                                // one item shorter…
      S.setList(g, n1, [...lists0[n1], potion]);                               // …and one longer
    });
    const c1 = S.common(g), l1 = S.lists(g);
    check(c1[3].item === tm01 && c1[0].badges === 7 && !S.commonWith(g, 6).includes(com[0].item), 'common mart edits read back');
    check(same(l1[n0], lists0[n0].slice(0, -1)) && same(l1[n1], [...lists0[n1], potion]) && l1.every((l, k) => k === n0 || k === n1 || same(l, lists0[k])), 'list edits read back, the other lists the same');
    check(S.room(g) === 0, 'room after one shorter and one longer: 0');
    let full = false; try { g.change('too long', () => S.setList(g, n1, [...l1[n1], potion])); } catch (e) { full = true; }
    check(full && same(S.lists(g)[n1], l1[n1]), 'a list longer than the room is refused and leaves nothing');
    let empty = false; try { g.change('none from the start', () => S.setCommon(g, c1.map(e => ({ item: e.item, badges: Math.max(2, e.badges) })))); } catch (e) { empty = true; }
    check(empty && S.common(g)[3].item === tm01, 'a common mart with nothing from the start is refused');
    // the lists are kept in their own order in the block (not by number): the first one kept did not move
    const o0 = img.originalArm9Code(), first = [...Array(L.span.count).keys()].sort((x, y) => NDS.u32(o0, L.span.start + x * 4) - NDS.u32(o0, L.span.start + y * 4))[0];
    check(NDS.u32(g.arm9(), L.span.start + first * 4) === NDS.u32(o0, L.span.start + first * 4), 'the first list in the block stays where it was');
    // the decoration lists read the same (moved or not)
    const dec = (c, k) => { const o = NDS.u32(c, L.span.start + k * 4) - 0x02000000, l = []; for (let j = 0; NDS.u16(c, o + j * 2) !== 0xFFFF; j++) l.push(NDS.u16(c, o + j * 2)); return l.join(); };
    let decSame = true; for (let k = 0; k < 9; k++) if (dec(g.arm9(), k) !== dec(o0, k)) decSame = false;
    check(decSame, 'the decoration marts\' lists read the same');
    const out = img.build(), img1 = new NDS.Image(out.u8);
    let d = 0, outside = 0; const a9 = img.arm9.off, blk = L.block;
    for (let i = 0; i < img.u8.length; i++) if (out.u8[i] !== img.u8[i]) {
      d++;
      const o = i - a9, inside = (o >= L.common && o < L.common + 76) || (o >= blk.start && o < blk.end) || (o >= L.table && o < L.table + L.count * 4) || (i >= 0x15E && i < 0x160);
      if (!inside) outside++;
    }
    check(d > 0 && outside === 0, 'bytes changed outside the mart tables: ' + outside);
    const g1 = DSGame.detect(img1);
    check(S.common(g1)[3].item === tm01 && same(S.lists(g1)[n1], [...lists0[n1], potion]), 'the built game reads back with the edits');
    g.back();
    check(!img.overrides.size && same(img.build().u8, img.u8), 'Undo brings back the original image');
  } else {
    let refused = false; try { g.change('x', () => S.setCommon(g, com)); } catch (e) { refused = true; }
    check(refused && !img.overrides.size, 'HeartGold / SoulSilver: a mart change is refused and leaves nothing');
  }
  console.log(`  ${com.length} in the common mart, ${lists0.length} lists, ${who.length} mart calls; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
console.log(fails ? fails + ' failed' : 'all good');
process.exit(fails ? 1 : 0);
