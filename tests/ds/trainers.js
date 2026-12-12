// node tests/ds/trainers.js <rom.nds>... : the trainers' battle lines, AI rules, where they are fought and Platinum's
// rematches (js/ds/trainers.js) are read where the games keep them, everything written comes back byte for byte, and
// an edit changes only the file it should.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..', 'js', 'ds');
const NDS = require(path.join(root, 'nds.js')), DSText = require(path.join(root, 'text.js'));
global.NDS = NDS; global.DSText = DSText;
const DSGame = require(path.join(root, 'game.js')), DST = require(path.join(root, 'trainers.js'));

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('  FAIL ' + what); } return ok; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const sameImage = (img) => { const out = img.build().u8; return same(out, img.u8); };
const NEEDS_OK = (L, ks) => { const h = new Set(L.map(l => l.kind)); return ks.every(k => h.has(k)); };

for (const f of process.argv.slice(2)) {
  const img = new NDS.Image(fs.readFileSync(f), path.basename(f));
  const g = DSGame.detect(img), d = DST.DEF[g.key];
  const t0 = Date.now();
  console.log(`== ${g.name} (${img.code})`);

  // ---------- battle lines ----------
  const P = DST.pairs(g), bank = DST.lineBank(g), L = g.lines(bank);
  check(P.list.length === L.length, `pairs (${P.list.length}) = lines of bank ${bank} (${L.length})`);
  let runs = 0, broken = 0;
  for (const [id, ks] of P.runs) { runs++; if (ks.some((k, j) => j && k !== ks[j - 1] + 1)) broken++; }
  check(broken === 0, 'every trainer\'s lines are one run: ' + broken + ' broken');
  // the game finds a run from the offsets file: they must agree with the runs found by id
  const ofs = DST.offsets(g); let agree = 0, disagree = [];
  for (const [id, ks] of P.runs) { if (id < ofs.length && ofs[id] === ks[0] * 4) agree++; else disagree.push(id); }
  check(!disagree.length, 'offsets agree with the runs: ' + agree + ' ok, differ: ' + disagree.slice(0, 8));
  let n = 0; for (let id = 0; id < g.trainerCount; id++) n += DST.lines(g, id).length;
  check(n === L.length, 'every line belongs to a trainer: ' + n + ' of ' + L.length);
  const kinds = new Set(P.list.map(p => p[1]));
  check([...kinds].every(k => DST.KINDS[k]), 'every line kind has a name: ' + [...kinds].filter(k => !DST.KINDS[k]));
  console.log(`  lines: ${L.length} in bank ${bank}, ${runs} trainers with lines, kinds ${[...kinds].sort((a, b) => a - b).join(' ')}`);

  // every line as it reads comes back to the same codes (what setLine writes), and the bank to the same bytes
  const raw = g.bank(bank); let codes = 0;
  const back = raw.lines.map((cs, i) => { const c = DSText.textLine(L[i]); if (c.length !== cs.length || c.some((v, j) => v !== cs[j])) codes++; return c; });
  check(codes === 0, 'every battle line comes back to the same codes: ' + codes + ' differ');
  check(same(DSText.encode({ seed: raw.seed, lines: back }), g.t.msg.get(bank)), 'the battle lines bank comes back byte for byte');
  // and through setLine itself (the lines of the first 40 trainers that have some): the same ROM
  const before = new Map(img.overrides);
  for (const [id, ks] of [...P.runs].slice(0, 40)) for (const i of ks) DST.setLine(g, i, L[i]);
  check(sameImage(img), 'battle lines written back with setLine give the same ROM');
  img.overrides = before; g.reload();

  // one line of trainer #1 changed: only the message file changes, it reads back, Undo brings it back
  const l1 = DST.lines(g, 1);
  check(l1.length > 0, 'trainer #1 has lines');
  if (l1.length) {
    const ln = l1.find(x => x.kind === 0) || l1[0], was = ln.text;
    g.change('line', () => DST.setLine(g, ln.i, 'A new line\\rfor the test.'));
    check(DST.lines(g, 1).find(x => x.i === ln.i).text === 'A new line\\rfor the test.', 'the new line reads back');
    check(img.overrides.size === 1 && img.overrides.has(img.id(g.def.files.msg)), 'a line edit changes only the message file');
    const g2 = DSGame.detect(new NDS.Image(img.build().u8));
    check(DST.lines(g2, 1).find(x => x.i === ln.i).text === 'A new line\\rfor the test.', 'the built ROM has the new line');
    let bad = 0; try { g.change('bad', () => DST.setLine(g, ln.i, 'שלום')); } catch (e) { bad = 1; }
    check(bad && DST.lines(g, 1).find(x => x.i === ln.i).text === 'A new line\\rfor the test.', 'a letter the game does not have is refused and nothing changes');
    g.back();
    check(DST.lines(g, 1).find(x => x.i === ln.i).text === was && !img.dirty, 'Undo brings the line back');
  }

  // ---------- AI ----------
  let aiBad = 0; const masks = DST.aiMasks(g);
  for (let i = 1; i < g.trainerCount; i++) {
    const m = g.trainer(i).ai, rules = DST.aiRules(m);
    let back = (m >>> DST.AI.length) << DST.AI.length; for (const r of rules) if (r.on) back |= 1 << r.bit;
    if ((back >>> 0) !== m) aiBad++;
  }
  check(aiBad === 0, 'AI rules give the mask back: ' + aiBad);
  check(masks.length > 3 && masks.reduce((a, x) => a + x.n, 0) === g.trainerCount - 1, 'AI masks of the game counted');
  console.log('  AI masks: ' + masks.map(x => '0x' + x.mask.toString(16) + '×' + x.n + ' (' + DST.aiName(x.mask) + ')').slice(0, 5).join(', '));
  // one rule turned on through setTrainer: only trdata changes, the other bits stay
  { const t = g.trainer(1), m0 = t.ai;
    g.change('ai', () => { const c = JSON.parse(JSON.stringify(t)); c.ai = (m0 | 1 << 8) >>> 0; g.setTrainer(1, c); });
    check(g.trainer(1).ai === ((m0 | 1 << 8) >>> 0) && img.overrides.size === 1 && img.overrides.has(img.id(g.def.files.trdata)), 'one AI rule changes only trdata');
    g.back(); check(g.trainer(1).ai === m0 && !img.dirty, 'Undo of an AI rule'); }

  // ---------- the game code ----------
  const a9 = DST.arm9(g);
  if (g.key === 'pt') check(a9.length === img.arm9.size, 'Platinum arm9 is not packed');
  else { const src = img.u8.subarray(img.arm9.off, img.arm9.off + img.arm9.size); check(a9.length === src.length + NDS.u32(src, src.length - 4), 'HeartGold / SoulSilver arm9 unpacks to its full size (' + a9.length + ')'); }

  // ---------- where they are fought ----------
  const hs = DST.headers(g);
  check(hs && hs.length === d.maps, 'map headers: ' + (hs && hs.length) + ' (expected ' + d.maps + ')');
  const W = DST.where(g);
  check(W && W.size > 380, 'trainers placed on maps: ' + (W && W.size));
  if (W) {
    let persons = 0, scripts = 0; for (const L2 of W.values()) for (const x of L2) x.kind === 'person' ? persons++ : scripts++;
    console.log(`  where: ${W.size} trainers, ${persons} people on maps, ${scripts} battles in scripts`);
    const at = (id, re, kind) => (W.get(id) || []).some(x => re.test(x.place) && (!kind || x.kind === kind));
    if (g.key === 'pt') {
      check(at(1, /^Route 202$/, 'person'), 'Youngster Tristan (#1) stands on Route 202');
      const roark = [...Array(g.trainerCount).keys()].find(i => g.trainerName(i) === 'Roark');
      check(at(roark, /^Oreburgh City$/, 'script'), 'Roark is fought in a script in Oreburgh City');
      // Barry's first battle: one trainer per starter, started by command 0x0125 in Route 201's script
      check([850, 851, 852].every(i => g.trainer(i).team.length === 1 && g.trainer(i).team[0].level === 5 && at(i, /^Route 201$/, 'script')),
        'Barry\'s first battle (850-852) is fought in a script on Route 201: ' + [850, 851, 852].map(i => JSON.stringify(W.get(i) || null)));
    } else {
      const joey = [...Array(g.trainerCount).keys()].find(i => g.trainerName(i) === 'Joey');
      check(at(joey, /^Route 30$/, 'person'), 'Youngster Joey stands on Route 30');
      const falkner = [...Array(g.trainerCount).keys()].find(i => g.trainerName(i) === 'Falkner');
      check(at(falkner, /^Violet City$/, 'script'), 'Falkner is fought in a script in Violet City');
    }
    // a second person of a double battle is a trainer that also has the first person
    let lone = 0; for (const L2 of W.values()) if (L2.some(x => x.second) && !L2.some(x => x.kind === 'person' && !x.second)) lone++;
    check(lone === 0, 'every second person of a double battle has a first: ' + lone);
  }

  // ---------- rematches (Platinum) ----------
  const R = DST.rematches(g);
  if (g.key === 'pt') {
    check(R && R.list.length === 240, 'Vs. Seeker table: ' + (R && R.list.length) + ' entries');
    const e1 = R && R.of.get(1);
    check(e1 && e1.stage === 0 && e1.e.ids.join(',') === '1,765,766,767,0,0', 'Tristan\'s rematches: ' + (e1 && e1.e.ids));
    check(R && [...R.of.keys()].every(id => g.trainerName(id) === g.trainerName(R.of.get(id).e.ids[0])), 'every rematch stage has the name of its trainer');
  } else check(R === null, 'no Vs. Seeker table outside Platinum');

  // ---------- every time you meet them ----------
  const M = DST.meetings(g), sameM = (a, b) => M.get(a) && M.get(b) && M.get(a).m === M.get(b).m;
  const ppl = new Set([...M.values()].map(x => x.m));
  console.log(`  meetings: ${ppl.size} people met more than once, ${[...ppl].filter(m => m.versions).length} in versions`);
  check([...ppl].every(m => m.enc.length >= 2 && m.enc.length <= 12), 'every person has 2 to 12 meetings');
  if (g.key === 'pt') {
    const b = M.get(850);
    check(b && b.m.versions && b.i === 0 && b.m.enc[0].slots.map(x => x.id).join(',') === '850,851,852' && sameM(850, 247) && M.get(247).i === 1,
      'Barry: one person, versions by starter, Route 201 then Route 203: ' + (b && b.m.enc.map(e => e.slots.map(x => x.id).join('/')).join(' > ')));
    check(M.get(1) && M.get(1).m.enc.map(e => e.slots[0].id).join(',') === '1,765,766,767' && M.get(1).m.enc[1].seeker, 'Tristan\'s meetings are his Vs. Seeker stages');
    check(!M.get(613), 'Lucas (a partner of the same starters) is not joined to Barry');
  } else {
    const silver = [...Array(g.trainerCount).keys()].find(i => g.trainerName(i) === 'Silver' && g.trainer(i).team.length === 3);
    const pb = [...Array(g.trainerCount).keys()].find(i => g.trainer(i).team.length === 1 && g.trainer(i).team[0].level === 5 && (W.get(i) || []).some(x => /^Cherrygrove City$/.test(x.place)));
    check(silver && pb && sameM(silver, pb) && M.get(silver).m.versions, 'the rival is one person with versions, the Cherrygrove battle included: ' + silver + ' ' + pb);
  }

  // ---------- one trainer in brief (for the map bench) ----------
  const br = DST.brief(g, 1);
  check(br && br.label === DST.className(g, g.trainer(1).cls) + ' ' + g.trainerName(1) && br.n === g.trainer(1).team.length && !/\\[rnf]|\n/.test(br.line) && br.line.length > 5,
    'brief(1): ' + JSON.stringify(br));
  check(DST.brief(g, 0) === null && DST.brief(g, g.trainerCount) === null, 'brief of a number out of range is null');

  // ---------- what a trainer on a map needs (ds-map's rules): the game's own trainers all have it ----------
  {
    let onMap = 0, dbl = 0; const off = [];
    for (let id = 1; id < g.trainerCount; id++) {
      const s = DST.standing(g, id); if (!s.maps.length) continue;
      onMap++; if (s.double) dbl++;
      if (s.alone.length || s.extra.length || s.missing.length) off.push(id + ' ' + JSON.stringify({ alone: s.alone.map(m => m.map), extra: s.extra.map(m => m.map), missing: s.missing }));
    }
    check(!off.length, `every trainer the game stands on a map has its people and lines (${onMap} on maps, ${dbl} double battles): ` + off.slice(0, 5).join('; '));
    check(dbl > 0, 'some trainers on maps are double battles');
  }

  // ---------- adding lines: the trainer's run is copied to the end with the new lines; nothing else moves ----------
  {
    const bk = DST.lineBank(g), tbl = gg => NDS.NARC.parse(gg.img.file(DST.DEF[gg.key].trtbl)).files[0];
    const raw = gg => gg.bank(bk).lines.map(l => Array.from(l).join(','));
    // the game's two loops (trainer_data.c): the text from the trainer's offset to the end of the table; whether a line
    // exists, stopping at another trainer's row. -> for every trainer the offsets cover, kinds 0-19: text or - / +
    const game = gg => {
      const P = DST.pairs(gg), ofs = DST.offsets(gg), L = gg.lines(bk), out = new Map();
      for (let id = 1; id < ofs.length; id++) {
        const r = [];
        for (let k = 0; k < 20; k++) {
          let txt = null, has = false;
          for (let o = ofs[id] / 4; o < P.list.length; o++) if (P.list[o][0] === id && P.list[o][1] === k) { txt = L[o]; break; }
          for (let o = ofs[id] / 4; o < P.list.length; o++) { if (P.list[o][0] === id && P.list[o][1] === k) { has = true; break; } if (P.list[o][0] !== id) break; }
          r.push((has ? '+' : '-') + (txt == null ? '' : txt));
        }
        out.set(id, r.join('|'));
      }
      return out;
    };
    // nothing before the end moves: the table's rows, the bank's lines (as bytes) and every offset but the trainer's
    const kept = (gg, ids) => {
      const t0 = tbl0, t1 = tbl(gg), r0 = raw0, r1 = raw(gg), o1 = DST.offsets(gg);
      return t0.every((v, i) => v === t1[i]) && r0.every((v, i) => v === r1[i]) && ofs0.every((v, i) => ids.includes(i) || v === o1[i]);
    };
    const ofs0 = DST.offsets(g), P0 = DST.pairs(g), tbl0 = tbl(g), raw0 = raw(g), seen0 = game(g), n0 = P0.list.length;
    // a single battle on a map with lines, whose run is not the last; and a trainer with no lines the offsets cover
    let one = 0; for (let id = 1; id < g.trainerCount && !one; id++) { const s = DST.standing(g, id), r = P0.runs.get(id); if (s.maps.length && !s.double && r && r[r.length - 1] + 1 < n0) one = id; }
    let none = 0; for (let id = 1; id < Math.min(ofs0.length, g.trainerCount) && !none; id++) if (!P0.runs.get(id) && g.trainer(id).team.length) none = id;
    const before = DST.lines(g, one), add = DST.linesFor(g, one, true);
    check(add.map(x => x.kind).join() === '3,4,5,6,7,8,9,10' && add[0].text === before.find(l => l.kind === 0).text, 'a double battle\'s lines start from what the trainer says alone');
    let got = 0; g.change('add', () => { got = DST.addLines(g, one, add); });
    const mine = DST.lines(g, one), m = before.length;
    check(got === 8 && mine.length === m + 8 && DST.offsets(g)[one] === n0 * 4 && DST.pairs(g).list.length === n0 + m + 8,
      `trainer #${one}: its ${m} lines and the 8 new ones, from the end of the table: ` + mine.map(l => l.kind));
    check(mine.slice(0, m).every((l, k) => l.kind === before[k].kind && l.text === before[k].text), 'its own lines are copied as they were');
    check(kept(g, [one]), 'nothing before the end moved: the rows, the bank lines (bytes) and every other offset');
    { const seen = game(g), diff = [...seen].filter(([id, s]) => id !== one && s !== seen0.get(id)).map(([id]) => id), mg = seen.get(one).split('|');
      check(!diff.length, 'as the game reads them, every other trainer finds the same lines: ' + diff.slice(0, 5));
      check([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every(k => mg[k][0] === '+' && mg[k].length > 1), 'as the game reads them, #' + one + ' has lines 0 to 10'); }
    // the old rows stay: from the old offset the text loop still finds the trainer's own lines
    { const L = g.lines(bk), o = ofs0[one] / 4; check(before.every((l, k) => DST.pairs(g).list[o + k][0] === one && L[o + k] === l.text), 'the old rows stay as they were'); }
    check(DST.addLines(g, one, add) === 0, 'adding them again adds nothing');
    const g2 = DSGame.detect(new NDS.Image(img.build().u8));
    check(DST.lines(g2, one).map(l => l.kind + ':' + l.text).join('|') === mine.map(l => l.kind + ':' + l.text).join('|'), 'the built game reads the new lines back');
    // a second add to a run already at the end: it only grows
    g.change('add more', () => DST.addLines(g, one, [{ kind: 13, text: 'In battle, from the test.' }]));
    check(DST.pairs(g).list.length === n0 + m + 9 && DST.offsets(g)[one] === n0 * 4 && DST.lines(g, one).slice(-1)[0].kind === 13, 'a run at the end only grows');
    g.back();
    if (none) {
      const n1 = DST.pairs(g).list.length;
      g.change('add2', () => DST.addLines(g, none, [{ kind: 0, text: 'Hello from the test.' }, { kind: 1, text: 'I lost.' }, { kind: 2, text: 'Bye.' }]));
      const L = DST.lines(g, none);
      check(L.map(l => l.kind).join() === '0,1,2' && L[0].text === 'Hello from the test.' && DST.offsets(g)[none] === n1 * 4 && kept(g, [one, none]), 'trainer #' + none + ' with no lines gets a run at the end, and nothing else moves');
      const seen = game(g), diff = [...seen].filter(([id, s]) => id !== one && id !== none && s !== seen0.get(id)).map(([id]) => id);
      check(!diff.length && seen.get(none).startsWith('+Hello from the test.|+I lost.|+Bye.|-'), 'as the game reads them: #' + none + ' finds its 3 lines, the others as they were: ' + diff.slice(0, 5));
      g.back();
    }
    g.back();
    check(!img.dirty && sameImage(img) && DST.offsets(g).join() === ofs0.join() && DST.lines(g, one).length === m, 'Undo gives the game back byte for byte');
    let refused = 0; try { DST.addLines(g, g.trainerCount - 1 >= ofs0.length ? g.trainerCount - 1 : 0, [{ kind: 0, text: 'x' }]); } catch (e) { refused = 1; }
    check(refused, 'a trainer the offsets do not cover (or no trainer) is refused');
    console.log(`  add lines: #${one} (${m} lines, moved to row ${n0}), #${none} (no lines), table ${n0} rows`);
  }


  // ---------- moves at a level ----------
  const mv = DST.movesAt(g, 1, 10);
  check(mv.length === 4 && mv.every(x => x >= 0) && mv.includes(33), 'Bulbasaur at 10 knows Tackle: ' + mv.map(x => g.moveNames[x]));

  // ---------- class names as shown: the game's PKMN glyphs as letters, nothing else changed ----------
  const cn = g.trClasses.map((c, i) => DST.className(g, i));
  check(cn.includes('PKMN Trainer') && !cn.some(c => c.includes('\\x01E')), 'class names show "PKMN": ' + cn.filter(c => c.startsWith('PKMN')).length);
  check(cn.every((c, i) => c === g.trClasses[i] || g.trClasses[i].includes('\\x01E0')), 'other class names stay as the game has them');

  // nothing above may have left an edit behind
  check(!img.dirty && sameImage(img), 'the game is as it was opened');
  console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)} s: ` + (fails ? fails + ' failures so far' : 'all good'));
}
process.exit(fails ? 1 : 0);
