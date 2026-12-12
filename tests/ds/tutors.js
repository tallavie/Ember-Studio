// node tests/ds/tutors.js <rom.nds>... : the move tutors (js/ds/tutordata.js), read only.
// Found on every game by its shape: Platinum 38 moves (overlay 5, with who learns them after it), HeartGold /
// SoulSilver 52 (packed overlay 1, who learns them in waza_oshie.bin); every move a real one, the costs small, Mew
// can learn every one, Bulbasaur the ones it should; reading changes nothing and the built ROM is the original.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..', 'js', 'ds');
global.BLZ = require(path.join(root, 'blz.js'));
const NDS = require(path.join(root, 'nds.js')), DSText = require(path.join(root, 'text.js'));
global.NDS = NDS; global.DSText = DSText;
const DSGame = require(path.join(root, 'game.js'));
global.DSGfx = require(path.join(root, 'gfx.js'));
const Tu = require(path.join(root, 'tutordata.js'));

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('  FAIL ' + what); } return ok; };

for (const file of process.argv.slice(2)) {
  const t0 = Date.now(), raw = new Uint8Array(fs.readFileSync(file)), img = new NDS.Image(raw.slice()), g = DSGame.detect(img);
  const t = Tu.locate(g), pt = g.key === 'pt';
  console.log(`== ${g.def.name} (${g.code}): tutors ${t ? 'overlay ' + t.L.ov + ' +0x' + t.at.toString(16) + ', ' + t.n + ' moves' : 'not found'}`);
  if (!check(!!t, 'the tutor table is found')) continue;
  const mv = Tu.moves(g), name = k => g.moveNames[mv[k].move];
  check(mv.length === (pt ? 38 : 52), 'tutor moves: ' + mv.length);
  check(name(0) === 'Dive' && name(1) === 'Mud-Slap' && (pt ? name(37) === 'Uproar' : name(51) === 'Headbutt'), 'the first and last moves');
  check(mv.every(m => m.move > 0 && m.move < g.moveNames.length), 'every move a real one');
  if (pt) {
    check(mv.every(m => m.cost.every(c => c <= 16) && m.cost.some(c => c > 0) && m.tutor <= 2), 'shard costs small, tutors 0-2');
    check(Tu.tutors(g).join() === '0,1,2' && mv.filter(m => m.tutor === 2).length === 8, 'three tutors, the third teaches 8 moves');
  } else {
    check(mv.every(m => m.bp <= 64 && m.tutor <= 3) && mv[51].bp === 0 && mv[51].tutor === 3 && mv.filter(m => m.tutor === 3).length === 1, 'BP costs, tutor 3 = Headbutt for free');
  }
  check(Tu.hasLearners(g), 'who can learn them is found');
  const mew = g.species.findIndex(s => /^mew$/i.test(s));
  check(mew === 151 && Tu.ofMon(g, 151).length === mv.length, 'Mew can learn every one');
  const bulb = Tu.ofMon(g, 1).map(name);
  check(['Mud-Slap', 'Fury Cutter', 'Snore', 'Synthesis', 'Seed Bomb', 'Knock Off'].every(m => bulb.includes(m)) && !bulb.includes('Dive'), 'Bulbasaur: ' + bulb.join(', '));
  check(Tu.learners(g, 0).includes(7) && !Tu.learners(g, 0).includes(1), 'Dive: Squirtle yes, Bulbasaur no');
  check(!Tu.canLearn(g, 494, 0) && !Tu.canLearn(g, 0, 0), 'only #1-#493');
  check(img.overrides.size === 0, 'reading changed nothing');
  const out = img.build().u8;
  check(out.length === raw.length && out.every((v, i) => v === raw[i]), 'the built ROM is the original');
  // writing: Platinum a move and who learns it (overlay 5, unpacked); HGSS who learns it only (waza_oshie.bin)
  const img2 = new NDS.Image(raw.slice()), g2 = DSGame.detect(img2), flame = g2.moveNames.indexOf('Flamethrower');
  check(Tu.movesWritable(g2) === pt && Tu.learnWritable(g2), 'writable: moves ' + Tu.movesWritable(g2) + ', who learns ' + Tu.learnWritable(g2));
  if (pt) {
    g2.change('Dive teaches Flamethrower', () => Tu.setMove(g2, 0, flame));
    const m2 = Tu.moves(g2);
    check(m2[0].move === flame && m2.slice(1).every((m, k) => m.move === mv[k + 1].move && m.tutor === mv[k + 1].tutor), 'tutor move 0 teaches Flamethrower, the others as they were');
    check(m2[0].cost.join() === mv[0].cost.join() && m2[0].tutor === mv[0].tutor, 'its cost and tutor as they were');
  } else {
    let threw = false; try { Tu.setMove(g2, 0, flame); } catch (e) { threw = true; }
    check(threw && img2.overrides.size === 0, 'HGSS: changing a tutor move is refused, nothing changes');
  }
  const before = Tu.ofMon(g2, 1).length;
  g2.change('Bulbasaur learns tutor move 0', () => Tu.setLearn(g2, [[1, 0, true], [7, 0, false]]));
  check(Tu.canLearn(g2, 1, 0) && !Tu.canLearn(g2, 7, 0) && Tu.ofMon(g2, 1).length === before + 1, 'Bulbasaur can learn tutor move 0, Squirtle cannot');
  check(Tu.learners(g2, 1).join() === Tu.learners(g, 1).join() && Tu.ofMon(g2, 4).join() === Tu.ofMon(g, 4).join(), 'the other moves and Pokémon as they were');
  const b2 = new NDS.Image(img2.build().u8), g3 = DSGame.detect(b2);
  check(Tu.canLearn(g3, 1, 0) && !Tu.canLearn(g3, 7, 0) && (!pt || Tu.moves(g3)[0].move === flame), 'the built ROM reads them back');
  g2.back(); g2.back();
  check(img2.overrides.size === 0 && Tu.canLearn(g2, 7, 0) && Tu.moves(g2)[0].move === mv[0].move, 'Undo: as it was');
  console.log(`  ${mv.length} moves, ${Tu.tutors(g).length} tutors, Dive: ${Tu.learners(g, 0).length} Pokémon; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
console.log(fails ? fails + ' FAIL' : 'all good');
process.exit(fails ? 1 : 0);
