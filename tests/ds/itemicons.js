// node tests/ds/itemicons.js <rom.nds>... : writing an item's icon (js/ds/itemdata.js iconWrite).
// Written back unchanged it changes nothing. An icon of its own is written in place (the archive keeps its size). A
// shared picture (Potion, Super Potion, Hyper Potion) saved "as its own" is a copy at the end of the archive with the
// item map pointing at it (Platinum), the others keeping theirs; HeartGold / SoulSilver refuse that (packed game code)
// and "for all" changes every item that shares it. New colours go into the palette file the same way. Undo is the
// file and the code as they were. The built ROM has the archive with the new files.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..', 'js', 'ds');
global.BLZ = require(path.join(root, 'blz.js'));
const NDS = require(path.join(root, 'nds.js')), DSText = require(path.join(root, 'text.js'));
global.NDS = NDS; global.DSText = DSText;
const DSGame = require(path.join(root, 'game.js'));
const I = require(path.join(root, 'itemdata.js'));

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('  FAIL ' + what); } return ok; };
const same = (a, b) => a.length === b.length && a.every((v, k) => v === b[k]);
const byName = (g, n) => I.ids(g).find(i => g.itemNames[i] === n);

for (const file of process.argv.slice(2)) {
  const raw = new Uint8Array(fs.readFileSync(file)), img = new NDS.Image(raw.slice()), g = DSGame.detect(img);
  const pt = g.key === 'pt', narcId = img.id(I.ICONS[g.key]), count = () => NDS.NARC.parse(img.file(narcId)).files.length;
  console.log(`== ${g.def.name} (${g.code}): ${count()} icon files, the item map ${pt ? 'writable' : 'read only (packed code)'}`);

  // 1. unchanged: nothing
  const potion = byName(g, 'Potion'), sup = byName(g, 'Super Potion'), hyp = byName(g, 'Hyper Potion');
  const p0 = I.icon(g, potion), s0 = I.icon(g, sup), h0 = I.icon(g, hyp);
  const r0 = I.iconWrite(g, potion, p0.px, p0.raw, true);
  check(!r0.dots && !r0.colours && img.overrides.size === 0, 'written back unchanged: nothing changes');
  const U = I.iconUsers(g, potion);
  check(U.picUsers.includes(sup) && U.picUsers.includes(hyp), 'Potion shares its picture with Super Potion and Hyper Potion');

  // 2. a shared picture, as its own (Platinum) or refused (HGSS)
  const px = p0.px.slice(); px[0] = 1; px[1023] = 2; px[16 * 32 + 16] = 3;
  const n0 = count(), arm0 = g.arm9().slice();
  if (pt) {
    g.change('Potion: icon (its own copy)', () => I.iconWrite(g, potion, px, p0.raw, true));
    check(count() === n0 + 1, 'its own copy: one file more (' + n0 + ' → ' + count() + ')');
    check(I.iconOf(g, potion) === n0 && I.palOf(g, potion) === U.pal, 'Potion points at the copy, its palette as it was');
    check(same(I.icon(g, potion).px, px), 'Potion reads back the new dots');
    check(same(I.icon(g, sup).px, s0.px) && same(I.icon(g, hyp).px, h0.px) && I.iconOf(g, sup) === U.pic, 'Super and Hyper Potion keep theirs');
    // Undo: the archive and the game code as they were, in one step
    g.back();
    check(img.overrides.size === 0 && count() === n0 && I.iconOf(g, potion) === U.pic && same(I.icon(g, potion).px, p0.px), 'Undo: the archive and the item map as they were');
    g.forward ? g.forward() : null;
  } else {
    let threw = false; try { I.iconWrite(g, potion, px, p0.raw, true); } catch (e) { threw = true; }
    check(threw && img.overrides.size === 0, 'its own copy is refused (packed game code), nothing changes');
  }
  // 3. a shared picture, for all
  const img2 = new NDS.Image(raw.slice()), g2 = DSGame.detect(img2);
  I.iconWrite(g2, potion, px, p0.raw, false);
  check(NDS.NARC.parse(img2.file(narcId)).files.length === n0, 'for all: no file more');
  check(same(I.icon(g2, potion).px, px) && same(I.icon(g2, sup).px, px) && same(I.icon(g2, hyp).px, px), 'for all: the three potions read the new dots');
  check(same(I.icon(g2, potion).raw, p0.raw) && !same(I.icon(g2, sup).raw, p0.raw), 'for all: each keeps its own colours');
  check(!img2.overrides.has('arm9'), 'for all: the game code is not touched');
  check(img2.file(narcId).length === img2.original(narcId).length, 'for all: written in place (the archive keeps its size)');

  // 4. new colours of a shared palette (a TM's: every TM of its type), for all and (Platinum) as its own
  const tm = I.tmItem(0), tmU = I.iconUsers(g2, tm), t0 = I.icon(g2, tm), pal = t0.raw.slice(); pal[1] = 0x001F; pal[2] = 0x7C00;
  check(tmU.palUsers.length > 1, 'TM01 shares its palette (' + tmU.palUsers.length + ' items)');
  I.iconWrite(g2, tm, t0.px, pal, false);
  check(tmU.palUsers.every(k => same(I.icon(g2, k).raw, pal)), 'for all: every item of that palette reads the new colours');
  if (pt) {
    const img3 = new NDS.Image(raw.slice()), g3 = DSGame.detect(img3), n3 = NDS.NARC.parse(img3.file(narcId)).files.length;
    I.iconWrite(g3, tm, t0.px, pal, true);
    check(I.palOf(g3, tm) === n3 && I.iconOf(g3, tm) === tmU.pic, 'TM01 as its own: a palette of its own, its picture as it was');
    check(tmU.palUsers.slice(1).every(k => same(I.icon(g3, k).raw, t0.raw)), 'the other TMs keep their colours');
    const tp0 = I.typePalettes(g), tp3 = I.typePalettes(g3);
    check([...tp0.keys()].every(t => tp0.get(t) === tp3.get(t)), 'the type palettes (a TM\'s disc colour) are as they were: its own copy is not one of them');
    // the built ROM carries the archive with the new file
    const built = new NDS.Image(img3.build().u8);
    check(NDS.NARC.parse(built.file(narcId)).files.length === n3 + 1, 'the built ROM has the new palette file');
  }

  // 5. an icon of its own: in place
  const own = I.ids(g).find(i => { const u = I.iconUsers(g, i); return u.picUsers.length === 1 && u.palUsers.length === 1; });
  const img4 = new NDS.Image(raw.slice()), g4 = DSGame.detect(img4), o0 = I.icon(g4, own), opx = o0.px.slice(); opx[5] = (opx[5] + 1) & 15;
  const r4 = I.iconWrite(g4, own, opx, o0.raw, true);
  check(r4.dots && !r4.own && img4.file(narcId).length === img4.original(narcId).length && !img4.overrides.has('arm9'), g.itemNames[own] + ' (its own icon): written in place, no copy');
  check(same(I.icon(g4, own).px, opx), g.itemNames[own] + ' reads back the new dots');
  // back to what it was: the original archive again
  I.iconWrite(g4, own, o0.px, o0.raw, true);
  check(!img4.overrides.has(narcId), 'written back: the archive is the original again');
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
