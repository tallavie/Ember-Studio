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
  console.log(`  ${mv.length} moves, ${Tu.tutors(g).length} tutors, Dive: ${Tu.learners(g, 0).length} Pokémon; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
console.log(fails ? fails + ' FAIL' : 'all good');
process.exit(fails ? 1 : 0);
