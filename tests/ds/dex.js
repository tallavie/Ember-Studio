// node tests/ds/dex.js <rom.nds>... : the Pokédex page (js/ds/dex.js) is read from the banks the game shows, and an
// edit of the category or the entry changes that line only and comes back with Undo, byte for byte.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..', 'js', 'ds');
const NDS = require(path.join(root, 'nds.js')), DSText = require(path.join(root, 'text.js'));
global.NDS = NDS; global.DSText = DSText;
try { global.BLZ = require(path.join(root, 'blz.js')); } catch (e) { /* only HGSS's packed code needs it, not read here */ }
const DSGame = require(path.join(root, 'game.js')), DSDex = require(path.join(root, 'dex.js'));

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('  FAIL ' + what); } return ok; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const pikachu = {};

for (const f of process.argv.slice(2)) {
  const img = new NDS.Image(fs.readFileSync(f), path.basename(f));
  const g = DSGame.detect(img), s = DSDex.of(g);
  console.log(`== ${g.name} (${img.code})`);
  if (!check(s, 'the Pokédex banks are not where they should be')) continue;
  const b = DSDex.read(g, 1), gi = DSDex.read(g, 487), L = DSDex.limits(g);
  check(b.cat === 'Seed Pokémon' && b.height === "2'04”" && b.weight === '15.2 lbs.' && b.dm === 7 && b.hg === 69, 'Bulbasaur: ' + JSON.stringify(b));
  check(/\n/.test(b.entry) && b.entry.length > 40, 'Bulbasaur has an entry of more than one line');
  check(gi.form === 'Altered Forme' && gi.weight === '1653.5 lbs.' && gi.height === "14'09”" && gi.dm === 45 && gi.hg === 7500, 'Giratina shows its Altered Forme: ' + JSON.stringify(gi));
  check(DSDex.read(g, 0) === null && DSDex.read(g, 494) === null, 'no page for #0 or past 493');
  // the usual archive and the text agree for everyone but Giratina (whose usual archive is its Origin Forme)
  const n0 = DSDex.numbers(g, 0), n1 = DSDex.numbers(g, 1);
  check(n0 && n1 && n0.h[487 * 4] === 69 && n1.h[487 * 4] === 45, 'zukan_data: Origin Forme 6.9 m in the usual archive, Altered 4.5 m in the other');
  let bad = 0; for (let i = 1; i <= 493; i++) if (i !== 487 && (n0.h[i * 4] !== n1.h[i * 4] || n0.w[i * 4] !== n1.w[i * 4])) bad++;
  check(bad === 0, 'the two archives differ outside Giratina: ' + bad);
  check(L.cat >= 12 && L.lines >= 3 && L.width >= 30, 'limits: ' + JSON.stringify(L));
  pikachu[g.key] = DSDex.read(g, 25).entry;

  // an edit: only that line, one Undo step, and back to the same bytes
  const msg = () => img.file(img.id(g.def.files.msg)).slice();
  const before = msg(), was = DSDex.read(g, 4);
  g.change('same', () => DSDex.setEntry(g, 4, was.entry));           // the same text again: the same bytes
  check(same(msg(), before), 'an entry written back as it was gives the same bytes');
  g.change('cat', () => DSDex.setCategory(g, 4, 'Flame Pokémon'));
  check(DSDex.read(g, 4).cat === 'Flame Pokémon' && DSDex.read(g, 5).cat === g.lines(s.cat)[5] && DSDex.read(g, 4).entry === was.entry, 'the category of Charmander changed, nothing else');
  g.change('entry', () => DSDex.setEntry(g, 4, 'A new line one.\nAnd a second one.'));
  const steps = g.undo.length;
  check(DSDex.read(g, 4).entry === 'A new line one.\nAnd a second one.', 'a two-line entry reads back as written');
  let refused = 0;
  for (const [fn, v] of [[DSDex.setCategory, 'x'.repeat(L.cat + 1)], [DSDex.setEntry, 'a\n'.repeat(L.lines) + 'a'], [DSDex.setEntry, 'w'.repeat(L.width + 1)]]) {
    try { g.change('too long', () => fn(g, 4, v)); } catch (e) { refused++; }
  }
  check(refused === 3 && g.undo.length === steps, 'too long a category, too many lines and too wide a line are refused, and leave no step');
  while (g.undo.length) g.back();
  check(same(msg(), before) && DSDex.read(g, 4).cat === was.cat, 'Undo gives the text back byte for byte');
  console.log(`  Bulbasaur "${b.cat}" ${b.height} ${b.weight}; limits: ${L.cat} letters, ${L.lines} lines of ${L.width}`);
}
if (pikachu.hg && pikachu.ss) check(pikachu.hg !== pikachu.ss, 'HeartGold and SoulSilver show their own entries (Pikachu)');
console.log(fails ? fails + ' failures' : 'all good');
process.exit(fails ? 1 : 0);
