// node tests/ds/items.js <rom.nds>... : items, TMs and HMs (js/ds/itemdata.js) and the game code they live in
// (js/ds/blz.js, the arm9 in js/ds/nds.js).
// 1) BLZ: the packed arm9 unpacks (in a copy of the game's own routine, in place) and packs again to exactly its old
//    size, unpacking the same; an unchanged arm9 is never packed again.
// 2) every item record, the TM table and the TM bits written back from what was read = the same bytes; build() = the
//    original image.
// icons: every item's picture reads; a TM disc is one picture in its type's colour.
// 3) edits change only the bytes they should: a price (the item file), a TM's move (the arm9 in place: its table and
//    the disc colour), a Pokémon learning a TM (the personal file); Undo brings the image back; the built game reads
//    back with the edits.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..', 'js', 'ds');
const BLZ = require(path.join(root, 'blz.js')); global.BLZ = BLZ;
const NDS = require(path.join(root, 'nds.js')), DSText = require(path.join(root, 'text.js'));
global.NDS = NDS; global.DSText = DSText;
const DSGame = require(path.join(root, 'game.js'));
const I = require(path.join(root, 'itemdata.js'));

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('  FAIL ' + what); } return ok; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const u32 = (a, o) => (a[o] | a[o + 1] << 8 | a[o + 2] << 16 | a[o + 3] << 24) >>> 0;

// the game's unpacking routine (arm9+0x970, the same in the three games), step by step, in ONE buffer: the packed
// module at its start, the unpacked one growing over it from the end. Fails if it would overwrite bytes not read yet.
function crt0(file, N) {
  const buf = new Uint8Array(N + 64); buf.set(file);
  const r0 = file.length; if (r0 & 3) return 'not a whole number of words';
  const w1 = u32(buf, r0 - 8), w2 = u32(buf, r0 - 4);
  let r2 = r0 + w2, r3 = r0 - (w1 >>> 24); const r1 = r0 - (w1 & 0xFFFFFF), end = r2;
  buf.fill(0xA5, r0, N + 64);                          // junk where the output goes: a bad back-reference shows
  while (r3 > r1) {
    let flags = buf[--r3];
    for (let b = 0; b < 8; b++) {
      if (!(flags & 0x80)) buf[--r2] = buf[--r3];
      else {
        const hi = buf[--r3], lo = buf[--r3], d = ((hi & 15) << 8 | lo) + 3;
        for (let n = (hi >> 4) + 3; n > 0; n--) { if (r2 + d - 1 >= end) return 'reads past the end'; buf[r2 - 1] = buf[r2 - 1 + d]; r2--; if (r2 < r3) return 'overwrites unread input'; }
      }
      if (r2 < r3) return 'overwrites unread input';
      flags = (flags << 1) & 255;
      if (!(r3 > r1)) break;
    }
  }
  return r2 === r1 ? buf.subarray(0, N) : 'stops at the wrong place';
}

for (const f of process.argv.slice(2)) {
  const img = new NDS.Image(fs.readFileSync(f), path.basename(f));
  const g = DSGame.detect(img), t0 = Date.now();
  const L = I.locate(g);
  console.log(`== ${g.name} (${img.code}): arm9 ${img.codePacked ? 'packed' : 'not packed'}, item map arm9+0x${L ? L.map.toString(16) : '?'}, TMs arm9+0x${L ? L.tm.toString(16) : '?'}`);
  if (!check(!!L, 'the item map and TM table should be found')) continue;
  const code0 = img.originalArm9Code(), a9 = img.u8.subarray(img.arm9.off, img.arm9.off + img.arm9.size);

  // ---------- 1) BLZ ----------
  if (img.codePacked) {
    const sim = crt0(a9, code0.length);
    check(typeof sim !== 'string' && same(sim, code0), 'the game\'s routine unpacks the arm9 the same as BLZ.decode: ' + (typeof sim === 'string' ? sim : 'different'));
    const p = BLZ.encode(code0, { keep: 0x4000, size: a9.length });
    check(p.length === a9.length, 'packed again: same size');
    check(same(p.subarray(0, 0x4000), a9.subarray(0, 0x4000)), 'packed again: the first 0x4000 bytes (secure area) are the same');
    const hdr = p[p.length - 5]; check(hdr >= 8 && hdr <= 11, 'footer length 8..11 (other tools): ' + hdr);
    const back = crt0(p, code0.length);
    check(typeof back !== 'string' && same(back, code0), 'packed again: unpacks in place to the same code: ' + (typeof back === 'string' ? back : 'different'));
    const short = BLZ.encode(code0, { keep: 0x4000 });
    console.log(`  BLZ: the game's ${a9.length} bytes, ours ${short.length} at the shortest (${a9.length - short.length} bytes of room)`);
  }

  // ---------- 2) written back the same ----------
  const before = new Map(img.overrides);
  DSGame.packedCode = true;                           // the tests write the packed code too (the screens do not yet)
  let n = 0;
  for (let d = 0; d < g.t.items.length; d++) {
    const a = g.t.items.get(d), b = a.slice();
    for (const fl of I.FIELDS) I.putF(b, fl, I.getF(a, fl));
    if (!same(a, b)) n++;
  }
  check(n === 0, 'item records rebuilt from their fields differ: ' + n);
  for (const i of I.ids(g)) for (const k of ['price', 'pocket', 'hold', 'ngType', 'battlePocket', 'hpN', 'evHpN']) I.setItem(g, i, k, I.item(g, i)[k]);
  const moves = I.tmMoves(g);
  g.editArm9(c => { for (let k = 0; k < I.TMS; k++) NDS.w16(c, L.tm + k * 2, moves[k]); });
  check(!img.overrides.has('arm9'), 'the TM table written back the same leaves no arm9 change');
  const all = []; for (let sp = 1; sp < g.t.personal.length; sp++) for (let k = 0; k < I.TMS; k++) all.push([sp, k, I.canLearn(g, sp, k)]);
  I.setLearn(g, all);
  for (const i of I.ids(g).slice(0, 60)) I.setName(g, i, I.name(g, i));
  check(same(img.build().u8, img.u8), 'the ROM built after writing items, TMs and TM bits back is not the same');
  img.overrides = before; g.reload();

  // ---------- icons: every item has a picture, a TM disc is one picture in the colour of its type ----------
  let noIcon = 0, blank = 0;
  for (const i of I.ids(g)) { const ic = I.icon(g, i); if (!ic) noIcon++; else if (!ic.px.some(v => v)) blank++; }
  check(noIcon === 0, 'items without an icon: ' + noIcon);
  check(blank === 0, 'items with an empty icon: ' + blank);
  const d0 = I.icon(g, I.tmItem(0)), d34 = I.icon(g, I.tmItem(34));
  check(d0 && d34 && same(d0.px, d34.px) && JSON.stringify(d0.pal) !== JSON.stringify(d34.pal), 'TM01 and TM35: the same disc in two colours');

  // ---------- 3) edits ----------
  const potion = g.itemNames.indexOf('Potion'), tm = 0, mv = g.moveNames.indexOf('Flamethrower');
  const pal0 = I.palOf(g, I.tmItem(tm)), fire = I.typePalettes(g).get(10);
  check(I.item(g, potion).price === 300, 'Potion costs 300');
  check(g.moveNames[I.tmMove(g, 0)] === 'Focus Punch' && g.moveNames[I.tmMove(g, 92)] === 'Cut', 'TM01 Focus Punch, HM01 Cut');
  check(I.desc(g, potion).startsWith('A spray-type medicine'), 'Potion\'s description');
  const sp = g.species.indexOf('CHARMANDER'), had = I.canLearn(g, sp, 1);
  const newDesc = I.wrapForBag(g, I.moveDesc(g, mv));
  check(!!newDesc && newDesc.split('\n').length <= 3, 'Flamethrower\'s description fits the bag');
  g.change('items test', () => {
    I.setItem(g, potion, 'price', 123);
    I.setTmMove(g, tm, mv, newDesc);
    I.setLearn(g, [[sp, 1, !had]]);
  });
  check(I.item(g, potion).price === 123 && I.tmMove(g, tm) === mv && I.canLearn(g, sp, 1) === !had, 'the edits read back');
  check(I.palOf(g, I.tmItem(tm)) === fire && fire !== pal0, 'TM01\'s disc takes the Fire colour');
  const out = img.build(), img1 = new NDS.Image(out.u8);
  check(out.u8.length === img.u8.length && img1.headerCrcOk, 'same size, header CRC');
  // which bytes changed: the item file, the text, the personal file (FAT entries pointing at them), the arm9 in place
  const changed = []; for (let i = 0; i < img.count; i++) if (!same(img1.file(i), img.original(i))) changed.push(img.paths[i] || i);
  check(changed.length === 3 && changed.includes(g.def.files.items) && changed.includes(g.def.files.msg) && changed.includes(g.def.files.personal), 'files changed: ' + changed.join(', '));
  const lo = img.arm9.off + (img.codePacked ? 0x4000 : 0), hi = img.arm9.off + img.arm9.size;
  let outside = 0;
  for (let i = 0; i < img.u8.length; i++) if (out.u8[i] !== img.u8[i]) {
    const inFile = id => { const [s, e] = img1.fat[id]; return i >= s && i < e; };
    const ok = (i >= lo && i < hi) || (i >= img.fatOff && i < img.fatOff + img.fatSize) || (i >= 0x15E && i < 0x160) || [...img.overrides.keys()].some(id => id !== 'arm9' && (inFile(id) || (i >= img.fat[id][0] && i < img.fat[id][1])));
    if (!ok) { outside++; if (outside < 4) console.log('  byte outside the edited parts: 0x' + i.toString(16)); }
  }
  check(outside === 0, 'bytes changed outside the edited parts: ' + outside);
  if (!img.codePacked) { let d = 0; for (let i = lo; i < hi; i++) if (out.u8[i] !== img.u8[i]) d++; check(d <= 4, 'Platinum arm9: only the TM entry and the palette change (' + d + ' bytes)'); }
  else { const p1 = out.u8.subarray(img.arm9.off, hi), sim = crt0(p1, code0.length); check(typeof sim !== 'string' && same(sim, img.arm9Code()), 'the built arm9 unpacks in place to the edited code'); }
  const g1 = DSGame.detect(img1);
  check(I.item(g1, potion).price === 123 && I.tmMove(g1, tm) === mv && I.canLearn(g1, sp, 1) === !had && I.desc(g1, I.tmItem(tm)) === newDesc, 'the built game reads back with the edits');
  g.back();
  check(img.overrides.size === 0 && same(img.build().u8, img.u8), 'Undo brings back the original image');
  DSGame.packedCode = false;
  let refused = false; if (img.codePacked) { try { g.change('x', () => I.setTmMove(g, tm, mv)); } catch (e) { refused = true; } check(refused && !img.overrides.size, 'with packed code switched off, a TM move change is refused and leaves nothing'); }
  console.log(`  ${I.ids(g).length} items, ${g.t.items.length} records; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);
