// node tests/ds/gifts.js <rom.nds>... : the Pokémon the game gives and the ones standing in the world (js/ds/gifts.js)
// are found in the scripts and the code: each known one is there, at its place and level, and none of the byte runs
// that only look like a command (tables, a species set for something else) is.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..', 'js', 'ds');
const NDS = require(path.join(root, 'nds.js')), DSText = require(path.join(root, 'text.js'));
global.NDS = NDS; global.DSText = DSText;
try { global.BLZ = require(path.join(root, 'blz.js')); } catch (e) { /* HGSS's code is packed */ }
const DSGame = require(path.join(root, 'game.js'));
global.DSMaps = require(path.join(root, 'mapdata.js')); global.DSGfx = require(path.join(root, 'gfx.js'));
const DSGifts = require(path.join(root, 'gifts.js'));

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('  FAIL ' + what); } return ok; };

// species, kind, place, levels
const PT = {
  gifts: [[387, 'starter', '', [5]], [390, 'starter', '', [5]], [393, 'starter', '', [5]], [133, 'gift', 'Hearthome City', [20]],
    [137, 'gift', 'Veilstone City', [25]], [175, 'egg', 'Eterna City', []], [447, 'egg', 'Iron Island', []]],
  legends: [[487, 'battle', 'Turnback Cave', [47]], [485, 'battle', 'Stark Mountain', [50]], [483, 'battle', 'Spear Pillar', [70]],
    [493, 'battle', 'Hall of Origin', [80]], [486, 'battle', 'Snowpoint Temple', [1]], [479, 'battle', 'Old Chateau', [20]],
    [442, 'battle', 'Route 209', [25]], [425, 'battle', 'Valley Windworks', [15]], [491, 'battle', 'Newmoon Island', [50]]],
  not: [27, 100, 255, 53, 97, 427, 390 /* a Chimchar egg in a table */],
};
const HG = {
  gifts: [[152, 'starter', '', [5]], [155, 'starter', '', [5]], [158, 'starter', '', [5]], [236, 'gift', 'Mt. Mortar', [10]],
    [147, 'gift', "Dragon's Den", [15]], [133, 'gift', 'Goldenrod City', [5]], [1, 'gift', 'Pallet Town', [5]], [4, 'gift', 'Pallet Town', [5]],
    [7, 'gift', 'Pallet Town', [5]], [255, 'gift', 'Saffron City', [5]], [179, 'egg', 'Violet City', []]],
  legends: [[249, 'battle', 'Whirl Islands', [70, 45]], [250, 'battle', 'Bell Tower', [45, 70]], [150, 'battle', 'Cerulean Cave', [70]],
    [130, 'battle', 'Lake of Rage', [30]], [185, 'battle', 'Route 36', [20]], [380, 'battle', 'Pewter City', [40]], [381, 'battle', 'Pewter City', [40]]],
  not: [27, 100, 53, 97, 427 /* Buneary: 0x8004 = 427, 0x8005 = 1, then a standard script (0x14 0x07F1): an argument, not a gift */],
};

for (const f of process.argv.slice(2)) {
  const img = new NDS.Image(fs.readFileSync(f), path.basename(f));
  const g = DSGame.detect(img), E = g.key === 'pt' ? PT : HG;
  console.log(`== ${g.name} (${img.code})`);
  const t = Date.now(), r = DSGifts.scan(g), ms = Date.now() - t;
  for (const which of ['gifts', 'legends']) {
    for (const [sp, kind, place, lv] of E[which]) {
      const e = r[which].find(x => x.species === sp && x.kind === kind && x.place === place);
      if (!check(e, `${which}: ${g.species[sp]} (${kind}) at ${place || 'the start'}`)) continue;
      check(e.levels.slice().sort().join() === lv.slice().sort().join(), `${g.species[sp]}'s levels: ${e.levels} (wanted ${lv})`);
      check(kind === 'starter' || e.maps.length > 0, `${g.species[sp]} has its maps`);
    }
  }
  const all = [...r.gifts, ...r.legends];
  for (const sp of E.not) check(!all.some(x => x.species === sp && (sp !== 390 || x.kind === 'egg')), `${g.species[sp]} is not a gift or a legend`);
  check(all.every(x => x.species >= 1 && x.species <= 493), 'every species is a Pokémon');
  check(r.legends.every(x => x.levels.length > 0) && all.every(x => x.kind === 'egg' || x.levels.length > 0 || x.level === null), 'every battle has its level');
  check(DSGifts.scan(g) === r, 'read once');
  const hs = DSGifts.species(g, 'legends'); check(hs.has(E.legends[0][0]) && !hs.has(E.gifts[3][0]), 'species(): the legends set');
  console.log(`  ${r.gifts.length} given, ${r.legends.length} in the world (${ms} ms)`);
}
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);
