// node tests/ds/gfx.js <rom.nds>... : every picture of the game reads, with sane sizes and palettes; the pixel
// scramble of each archive is the one js/ds/gfx.js says (checked file by file); the icon palette table is found (also
// without its hint); the packed HGSS code unpacks to the size its footer says; an edited picture file reads again and
// its Undo reads the old one from what was kept. Nothing from the ROM is written anywhere.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..', 'js', 'ds');
const NDS = require(path.join(root, 'nds.js')), DSText = require(path.join(root, 'text.js'));
global.NDS = NDS; global.DSText = DSText;
const DSGame = require(path.join(root, 'game.js')), DSGfx = require(path.join(root, 'gfx.js'));
const { u16, u32 } = NDS;

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('  FAIL ' + what); } return ok; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const painted = p => p.px.reduce((n, v) => n + (v ? 1 : 0), 0);

// the share of 16-bit words that are 0 after unscrambling with mode ('' = as it is)
function zeroShare(data, mode) {
  const d = mode ? DSGfx.unscramble(data, mode) : data, n = d.length >> 1; let z = 0;
  for (let i = 0; i < n; i++) if (!(d[i * 2] | d[i * 2 + 1])) z++;
  return n ? z / n : 0;
}
// scrambling again (only here: this version does not write pictures): the seed is the first (f) or last (b) word of
// the scrambled file, which unscrambles to 0
function scramble(plain, mode, seed) {
  const out = plain.slice(), n = out.length >> 1; let x = seed;
  for (let k = 0; k < n; k++) {
    const i = (mode === 'f' ? k : n - 1 - k) * 2, v = (out[i] | out[i + 1] << 8) ^ (x & 0xFFFF);
    out[i] = v & 255; out[i + 1] = v >> 8; x = (Math.imul(x, 0x41C64E6D) + 0x6073) >>> 0;
  }
  return out;
}

const firstPics = [];
for (const f of process.argv.slice(2)) {
  const t0 = Date.now();
  const img = new NDS.Image(fs.readFileSync(f), path.basename(f)), g = DSGame.detect(img), P = DSGfx.GAMES[g.key];
  console.log(`== ${g.name} (${img.code})`);
  check(P, 'no picture paths for ' + g.key);

  // ---- the scramble of each archive, file by file: the mode of the table wins clearly, the others give noise
  const scr = [['mons', P.mons, i => i >= 6 && i % 6 < 4], ['trainers', P.trainers, i => i % 5 === 4]];
  for (const [k, p, use] of scr) {
    const files = DSGfx.narc(img, p).files; let n = 0, bad = [], low = 1, roundBad = 0;
    files.forEach((a, i) => {
      if (!use(i, a) || !a.length) return;
      const c = DSGfx.ncgr(a), want = P.scramble[k], s = { '': zeroShare(c.data, ''), f: zeroShare(c.data, 'f'), b: zeroShare(c.data, 'b') };
      const best = Object.keys(s).sort((x, y) => s[y] - s[x])[0]; n++;
      low = Math.min(low, s[want]);
      if (best !== want || s[want] < 0.3 || Object.keys(s).some(m => m !== want && s[m] > 0.05)) { if (bad.length < 5) bad.push(i + ':' + best); }
      // unscramble then scramble with the same seed = the same bytes
      const seed = want === 'f' ? u16(c.data, 0) : u16(c.data, c.data.length - 2);
      if (!same(scramble(DSGfx.unscramble(c.data, want), want, seed), c.data)) roundBad++;
    });
    console.log(`  ${k}: ${n} pictures scrambled '${P.scramble[k]}', lowest share of empty words ${low.toFixed(2)}`);
    check(n > 100 && !bad.length, `${k}: files where the scramble is not '${P.scramble[k]}': ${bad.join(' ')}`);
    check(roundBad === 0, `${k}: ${roundBad} files do not come back the same after unscramble + scramble`);
  }

  // ---- battle pictures: 493 Pokémon x front/back x normal/shiny x male/female
  const mons = DSGfx.narc(img, P.mons).files;
  check(mons.length === 494 * 6, 'battle picture files: ' + mons.length);
  let empty = 0; mons.forEach(a => { if (!a.length) empty++; });
  check(empty === 164, 'empty battle picture files (one gender only): ' + empty);
  let pics = 0, badPics = [], fem = 0, pals = 0, still = [];
  for (let sp = 1; sp < 494; sp++) {
    for (const i of [4, 5]) { const c = DSGfx.nclr(mons[sp * 6 + i]); pals++; if (c.length !== 16) badPics.push(sp + ' palette ' + c.length); }
    if (DSGfx.hasFemale(g, sp)) fem++;
    for (const back of [false, true]) for (const shiny of [false, true]) for (const female of [false, true]) {
      const p = DSGfx.mon(g, sp, { back, shiny, female }); pics++;
      if (!p || p.w !== 80 || p.h !== 80 || p.pal.length !== 16 || painted(p) < 60 || p.fallback) { if (badPics.length < 6) badPics.push(sp + (back ? ' back' : ' front') + (shiny ? ' shiny' : '') + (female ? ' female' : '')); }
    }
    // the second frame (the game's animation); a few have none here (their pictures are with the forms)
    const f1 = DSGfx.mon(g, sp, { frame: 1 }); if (!f1) badPics.push(sp + ' frame 1'); else if (!painted(f1)) still.push(sp);
  }
  console.log(`  battle pictures: ${pics} read, ${pals} palettes, ${fem} Pokémon look different as females; no second frame: ${still.join(', ')}`);
  check(still.length <= 3, 'Pokémon without a second frame: ' + still.join(', '));
  check(!badPics.length, 'battle pictures that do not read well: ' + badPics.slice(0, 6).join(', '));
  check(fem >= 89 && fem <= 90, 'Pokémon with their own female pictures: ' + fem);
  // shiny = the same pixels, other colours; female Venusaur is not the male
  { const a = DSGfx.mon(g, 3), b = DSGfx.mon(g, 3, { shiny: true }), c = DSGfx.mon(g, 3, { female: true });
    check(same(a.px, b.px) && !same(a.pal, b.pal), 'a shiny picture should differ only in its colours');
    check(!same(a.px, c.px), 'female Venusaur should not be the male picture'); }
  // one gender only: Nidoran♀ (29) has only female files, asked as male it still shows; Magnemite (81) none: male files
  check(DSGfx.mon(g, 29) && DSGfx.mon(g, 81, { female: true }), 'a Pokémon of one gender (or none) shows the pictures it has');
  check(DSGfx.mon(g, 0) === null && DSGfx.mon(g, 494) === null && DSGfx.mon(g, -1) === null, 'no picture for species 0 or out of range');
  check(DSGfx.mon(g, 25, { form: 1 }).fallback === true, 'a form is not read yet: the base picture says so');

  // ---- the game code and the icon palette table
  const a9 = DSGfx.arm9(img);
  if (g.key === 'pt') check(!a9.packed && a9.u8.length === img.arm9.size, 'Platinum arm9 is not packed');
  else {
    const raw = img.u8.subarray(img.arm9.off, img.arm9.off + img.arm9.size); let end = 0;
    for (let i = 0; i + 8 <= 0x8000; i += 4) if (u32(raw, i) === 0xDEC00621 && u32(raw, i + 4) === 0x2106C0DE) { end = u32(raw, i - 8) - img.arm9.ram; break; }
    check(a9.packed && end > 0 && a9.u8.length === end + u32(raw, end - 4), 'HGSS arm9 unpacks to the size its footer says: ' + a9.u8.length);
    console.log(`  arm9: packed ${img.arm9.size} bytes -> ${a9.u8.length}`);
  }
  const icons = DSGfx.narc(img, P.icons).files, nIcons = icons.length - DSGfx.ICON0, tp = DSGfx.iconPals(g);
  check(nIcons === (g.key === 'pt' ? 540 : 544), 'icons: ' + nIcons);
  check(tp && tp.pals.length === nIcons && tp.pals.every(v => v <= 2), 'icon palette table: one byte 0-2 an icon');
  check(tp && tp.at === P.iconPalAt, 'icon palette table at the known place of the US game');
  check(tp && DSGfx.findIconPals(a9.u8, nIcons, -1) === tp.at && DSGfx.findIconPals(a9.u8, nIcons, tp.at + 1) === tp.at, 'the icon palette table is found without its hint too');
  check(tp && tp.pals[1] === 1 && tp.pals[4] === 0 && tp.pals[25] === 2, 'icon palettes: Bulbasaur 1, Charmander 0, Pikachu 2');
  let badIcons = [];
  for (let n = 1; n < 494; n++) { const p = DSGfx.icon(g, n); if (!p || p.w !== 32 || p.h !== 32 || painted(p) < 20 || p.fallback) badIcons.push(n); }
  for (const sp of [1, 490]) { const p = DSGfx.icon(g, sp, { egg: true }); if (!p || painted(p) < 20) badIcons.push('egg ' + sp); }
  check(!badIcons.length, 'icons that do not read: ' + badIcons.slice(0, 8).join(', '));
  check(DSGfx.icon(g, 0) === null && DSGfx.icon(g, 9999) === null, 'no icon for 0 or out of range');
  check(DSGfx.nclr(icons[0]).length >= 48, 'the icon palette file has the 3 palettes');

  // ---- trainer classes: as many pictures as class names
  const nTr = DSGfx.trainerCount(g); let badTr = [];
  check(nTr === g.trClasses.length, `trainer pictures ${nTr}, class names ${g.trClasses.length}`);
  for (let c = 0; c < nTr; c++) { const p = DSGfx.trainer(g, c); if (!p || p.w !== 80 || painted(p) < 200) badTr.push(c); }
  check(!badTr.length, 'trainer pictures that do not read: ' + badTr.slice(0, 8).join(', '));
  check(DSGfx.trainer(g, nTr) === null, 'no trainer picture past the last class');

  // ---- an edited picture file is read again; Undo / Redo read what was kept (the same objects)
  const before = DSGfx.mon(g, 1);
  check(DSGfx.mon(g, 1) === before, 'a picture is read once');
  const arc = new NDS.Arc(img, P.mons);
  g.change('test: Bulbasaur in its shiny colours', () => { arc.put(1 * 6 + 4, arc.get(1 * 6 + 5)); arc.save(); });
  const edited = DSGfx.mon(g, 1);
  check(edited !== before && same(edited.pal, DSGfx.mon(g, 1, { shiny: true }).pal) && same(edited.px, before.px), 'after the edit the picture reads the new palette');
  g.back();
  check(DSGfx.mon(g, 1) === before, 'Undo shows the picture as it was (what was read is kept)');
  g.forward();
  check(DSGfx.mon(g, 1) === edited, 'Redo shows the edited picture again (kept too)');
  g.back(); img.overrides = new Map(); g.reload();
  firstPics.push({ g, pic: DSGfx.mon(g, 1), icon: DSGfx.icon(g, 1), at: tp && tp.at });
  console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

// ---- two games in one run: each reads its own (nothing kept across ROMs)
if (firstPics.length > 1) {
  for (const x of firstPics) check(DSGfx.mon(x.g, 1) === x.pic && DSGfx.icon(x.g, 1) === x.icon, x.g.name + ': its pictures are its own after another game was read');
  check(firstPics[0].pic !== firstPics[1].pic, 'two games do not share a picture object');
}

console.log(fails ? `${fails} FAILED` : 'all pictures OK');
process.exit(fails ? 1 : 0);
