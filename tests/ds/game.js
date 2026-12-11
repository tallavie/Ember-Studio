// node tests/ds/game.js <rom.nds>... : the tables are where game.js says, read and written back the same,
// and an edit changes only the bytes it should.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..', 'js', 'ds');
const NDS = require(path.join(root, 'nds.js')), DSText = require(path.join(root, 'text.js'));
global.NDS = NDS; global.DSText = DSText;
const DSGame = require(path.join(root, 'game.js'));

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('  FAIL ' + what); } return ok; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

for (const f of process.argv.slice(2)) {
  const img = new NDS.Image(fs.readFileSync(f), path.basename(f));
  const g = DSGame.detect(img);
  console.log(`== ${g.name} (${img.code}): ${g.monCount} Pokémon, ${g.moveCount} moves, ${g.trainerCount} trainers, ${g.encCount} wild areas, ${g.banksCount} text banks` + (g.changedFromOriginal.length ? ' notes: ' + g.changedFromOriginal : ''));
  check(!g.changedFromOriginal.length, 'the original game should match: ' + g.changedFromOriginal);
  check(g.itemNames[1] === 'Master Ball', 'item names: ' + g.itemNames[1]);
  check(/^stench$/i.test(g.abilities[1]), 'abilities: ' + g.abilities[1]);
  check(g.types[10] === 'FIRE' || g.types[10] === 'Fire', 'types: ' + g.types[10]);

  // every table written back from what was read = the same bytes (the layouts are right for every record)
  const before = new Map(img.overrides);
  let n = 0;
  for (let i = 0; i < g.t.learn.length; i++) { const a = g.t.learn.get(i).slice(); g.setLearnset(i, g.learnset(i)); if (!same(g.t.learn.get(i), a)) n++; }
  check(n === 0, 'learnsets written back differ: ' + n);
  n = 0;
  for (let i = 0; i < g.t.evo.length; i++) { const a = g.t.evo.get(i).slice(); g.setEvolutions(i, g.evolutions(i)); if (!same(g.t.evo.get(i), a)) n++; }
  check(n === 0, 'evolutions written back differ: ' + n);
  n = 0; const bad = [];
  for (let i = 0; i < g.trainerCount; i++) {
    const a = g.t.trdata.get(i).slice(), b = g.t.trpoke.get(i).slice();
    g.setTrainer(i, g.trainer(i));
    if (!same(g.t.trdata.get(i), a) || !same(g.t.trpoke.get(i), b)) { n++; if (bad.length < 5) bad.push(i); }
  }
  check(n === 0, 'trainers written back differ: ' + n + ' e.g. ' + bad);
  n = 0;
  for (const b of [g.def.banks.species, g.def.banks.moves]) {
    const a = g.t.msg.get(b).slice(), L = g.lines(b);
    // a packed line comes back unpacked, so only check the unpacked banks byte for byte
    const packed = g.bank(b).lines.some(cs => cs[0] === DSText.COMP);
    for (let i = 0; i < L.length; i++) g.setLine(b, i, L[i]);
    if (!packed && !same(g.t.msg.get(b), a)) n++;
    if (packed) { const L2 = g.lines(b); if (L2.some((x, i) => x !== L[i])) n++; }
  }
  check(n === 0, 'text banks written back differ: ' + n);
  const out0 = img.build().u8;
  check(same(out0, img.u8), 'the ROM built after writing everything back is not the same');
  // trainer names are packed (9 bits a letter): written back packed, byte for byte
  { const b = g.def.banks.trNames, a = g.t.msg.get(b).slice(), L = g.lines(b); for (let i = 0; i < L.length; i++) g.setLine(b, i, L[i]);
    check(same(g.t.msg.get(b), a), 'trainer names written back (packed) are not the same bytes');
    const out1 = img.build().u8; check(same(out1, img.u8), 'the ROM after writing the trainer names back is not the same'); }
  img.overrides = before; g.reload();

  // the wild tables: HeartGold has Growlithe, SoulSilver Vulpix (their own files)
  const all = new Set(); for (let i = 0; i < g.encCount; i++) for (const gr of g.encounters(i).groups) for (const s of gr.slots) all.add(s.species);
  if (g.key === 'hg') check(all.has(58) && !all.has(37), 'HeartGold wild table should have Growlithe, not Vulpix');
  if (g.key === 'ss') check(all.has(37) && !all.has(58), 'SoulSilver wild table should have Vulpix, not Growlithe');
  check([...all].every(s => s < 494 || s === 0), 'wild species out of range: ' + [...all].filter(s => s >= 494).slice(0, 5));
  let lv = 0; for (let i = 0; i < g.encCount; i++) for (const gr of g.encounters(i).groups) for (const s of gr.slots) if (s.max != null && s.species && !(s.min <= s.max && s.max <= 100)) lv++;
  check(lv === 0, 'water slots with min > max: ' + lv);

  // one edit: Bulbasaur's HP 45 -> 50, one text line; Undo brings the image back
  g.change('test', () => { g.setMon(1, 'hp', 50); g.setLine(g.def.banks.species, 1, 'BULBA'); });
  check(g.mon(1).hp === 50 && g.species[1] === 'BULBA', 'the edit reads back');
  const out = img.build(), img1 = new NDS.Image(out.u8);
  // only the two files the edit touched differ (and the FAT / header CRC that point at them)
  const changed = []; for (let i = 0; i < img.count; i++) if (!same(img1.file(i), img.original(i))) changed.push(img.paths[i] || i);
  console.log(`  edit: files changed in the built ROM: ${changed.join(', ')}; moved ${out.moved.length}, grew ${out.grew}`);
  check(changed.length === 2 && changed.includes(g.def.files.personal) && changed.includes(g.def.files.msg), 'an edit of HP + one name should change exactly 2 files');
  let outside = 0; const inFile = new Set(); for (const id of img.overrides.keys()) inFile.add(id);
  for (let i = 0; i < img.u8.length; i++) if (out.u8[i] !== img.u8[i]) {
    let id = img1.fat.findIndex(([s, e]) => i >= s && i < e); if (!inFile.has(id)) id = img.fat.findIndex(([s, e]) => i >= s && i < e);   // a file that got shorter leaves 0xFF in its old room
    if (!(inFile.has(id) || (i >= img.fatOff && i < img.fatOff + img.fatSize) || (i >= 0x15E && i < 0x160) || (id < 0 && out.moved.length))) { outside++; if (outside < 3) console.log('  byte outside the edited files: 0x' + i.toString(16)); }
  }
  check(outside === 0, 'bytes changed outside the edited files: ' + outside);
  const img2 = new NDS.Image(out.u8), g2 = DSGame.detect(img2);
  check(g2.mon(1).hp === 50 && g2.species[1] === 'BULBA' && g2.species[4] === 'CHARMANDER', 'the built ROM reads back with the edit');
  check(img2.headerCrcOk, 'header CRC of the built ROM');
  g.back();
  check(g.mon(1).hp === 45 && g.species[1] === 'BULBASAUR' && !img.dirty, 'Undo brings it back');
  g.forward(); check(g.mon(1).hp === 50, 'Redo'); g.back();

  // a file that grows past its room moves to the free space; the game still reads it there
  g.change('grow', () => { for (let i = 1; i < 60; i++) g.setLine(g.def.banks.species, i, 'AVERYLONGNAMEFORATEST' + i); });
  const o3 = img.build(), g3 = DSGame.detect(new NDS.Image(o3.u8));
  console.log(`  grow: moved ${o3.moved.length} file(s), +${o3.grew} bytes`);
  check(g3.species[5] === 'AVERYLONGNAMEFORATEST5' && g3.species[200] === g.species[200], 'a moved message file reads back');
  g.back();

  // History: three steps, then straight to any of them (goTo) and back to the game as it was opened
  g.undo.length = 0; g.redo.length = 0;
  g.change('a', () => g.setMon(1, 'hp', 60), { tab: 'pokemon' }); g.change('b', () => g.setMon(1, 'atk', 70)); g.change('c', () => g.setMove(1, 'power', 99));
  check(g.steps().length === 3 && g.undo[0].tab === 'pokemon' && typeof g.undo[0].at === 'number', 'History keeps each step with its place and time');
  g.goTo(1); check(g.mon(1).hp === 60 && g.mon(1).atk === 49 && g.move(1).power === 40 && g.redo.length === 2, 'History: back to step 1');
  g.goTo(3); check(g.mon(1).atk === 70 && g.move(1).power === 99 && g.undo.length === 3, 'History: forward to step 3');
  g.goTo(2); g.change('d', () => g.setMon(1, 'def', 77)); check(g.steps().length === 3 && g.move(1).power === 40 && g.mon(1).def === 77, 'a new step deletes the greyed ones');
  g.goTo(0); check(g.mon(1).hp === 45 && g.mon(1).def === 49 && !img.dirty, 'History: the game as it was opened');
  console.log('  ok so far: ' + (fails ? fails + ' failures' : 'all good'));
}
process.exit(fails ? 1 : 0);
