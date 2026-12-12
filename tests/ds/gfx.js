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
// the overworld sprites are decoded by nitro.js of the maps branch: here once merged, else from its worktree beside
const nitroAt = [path.join(root, 'nitro.js'), path.join(__dirname, '..', '..', '..', 'wt-ds-map', 'js', 'ds', 'nitro.js')].find(p => fs.existsSync(p));
if (nitroAt) global.Nitro = require(nitroAt); else console.log('(no js/ds/nitro.js: the overworld sprites are not checked)');
// sprite number -> file of the model archive, as the decomps name them (Platinum: pl_boy01c, doctor, rival, Turtwig;
// HGSS: the player, babyboy1, the heroine, the first and the last following Pokémon)
const OW_KNOWN = { pt: [[0, 90], [97, 91], [99, 94], [140, 119], [148, 127], [220, 383], [4096, 95]],
  hg: [[0, 69], [1, 0], [97, 70], [428, 297], [993, 862]] };
OW_KNOWN.ss = OW_KNOWN.hg;
const followers = [];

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

  // ---- the animation of each picture (as the battle plays it): steps of frame 0 or 1, a tick or more each
  let noAnim = [], badAnim = [], loops = 0;
  const anim = DSGfx.narc(img, P.anim).files[0];
  check(anim && anim.length >= 494 * 89, 'the animation file has 89 bytes a Pokémon: ' + (anim && anim.length));
  for (let sp = 1; sp < 494; sp++) for (const back of [false, true]) {
    const a = DSGfx.animation(g, sp, back);
    for (let i = 0; i < 10; i++) { const f = anim[sp * 89 + (back ? 43 : 0) + 3 + i * 4]; if (f === 0xFF) break; if (f >= 0x80) { loops++; break; } }
    if (!a) { noAnim.push(sp + (back ? ' back' : '')); continue; }
    if (!(a.delay >= 0 && a.steps.length <= 100 && a.steps.every(s => (s.frame === 0 || s.frame === 1) && s.ticks >= 1 && Number.isInteger(s.x)))) badAnim.push(sp + (back ? ' back' : ''));
  }
  console.log(`  animations: ${986 - noAnim.length} of 986, ${loops} with a loop; none: ${noAnim.join(', ')}`);
  check(!badAnim.length, 'animations that do not read well: ' + badAnim.slice(0, 6).join(', '));
  check(noAnim.length <= 2 && loops > 100, 'faces without an animation: ' + noAnim.join(', '));
  // a loop step goes back (its count - 1) times: Platinum's Charmander front is 0, 1, 0, back to the 1 once (count 2)
  const steps = (sp, back) => { const a = DSGfx.animation(g, sp, back); return a ? a.steps.map(s => s.frame + ':' + s.ticks).join(' ') : ''; };
  if (g.key === 'pt') {
    check(steps(4, false) === '0:13 1:7 0:7 1:7 0:7', 'Charmander front, a loop with count 2: ' + steps(4, false));
    check(steps(12, false) === '1:3 0:3 1:3 0:3 1:3 0:3', 'Butterfree front, a loop with count 3: ' + steps(12, false));
    check(steps(10, false) === '1:6 0:6', 'Caterpie front, a loop with count 1 does not go back: ' + steps(10, false));
  }
  check(DSGfx.animation(g, 0) === null && DSGfx.animation(g, 494) === null, 'no animation for species 0 or out of range');
  // the two pictures it swaps both have pixels (a picture never vanishes while it plays): Burmy's empty second frame
  // is its first one again
  let blank = [];
  for (let sp = 1; sp < 494; sp++) for (const back of [false, true]) {
    const fr = DSGfx.animFrames(g, sp, { back });
    if (!fr[0] || !fr[1] || !painted(fr[0]) || !painted(fr[1])) blank.push(sp + (back ? ' back' : ''));
  }
  check(!blank.length, 'animations that would show an empty picture: ' + blank.slice(0, 6).join(', '));
  const empty2 = [...Array(493).keys()].map(i => i + 1).find(sp => { const f = DSGfx.mon(g, sp, { frame: 1 }); return f && !painted(f); });
  check((empty2 == null || DSGfx.animFrames(g, empty2)[1] === DSGfx.mon(g, empty2)) && DSGfx.animFrames(g, 1)[1] === DSGfx.mon(g, 1, { frame: 1 }), `an empty second frame is the first (${empty2 || 'none empty'}); a real one is kept`);

  // ---- writing a battle picture (monRaw / monWrite, the pixel workbench)
  // every picture of the game: its first word unscrambles to 0 and scrambling it again with its own key gives the
  // same bytes (so a picture written back unchanged stays the same file)
  {
    const files = DSGfx.narc(img, P.mons).files; let n = 0, notZero = [], notSame = [];
    for (let i = 6; i < files.length; i++) {
      if (i % 6 >= 4 || !files[i].length) continue;
      const d = DSGfx.ncgr(files[i]).data, plain = DSGfx.unscramble(d, 'f'); n++;
      if (plain[0] || plain[1]) notZero.push(i);
      if (!same(DSGfx.scramble(plain, u16(d, 0), 'f'), d)) notSame.push(i);
    }
    check(!notZero.length && !notSame.length, `pictures scrambled back: ${n}; first word not 0: ${notZero.slice(0, 5)}; not the same bytes: ${notSame.slice(0, 5)}`);
    const id = img.id(P.mons), before = img.overrides.size;
    // Pikachu's front: a line drawn and colour 1 changed -> read back as written; written back as it was -> no change at all
    const r0 = DSGfx.monRaw(g, 25), px = r0.px.slice(), pal = r0.pal.slice();
    check(r0.w === 160 && r0.h === 80 && r0.px.length === 12800 && r0.pal.length === 16 && r0.shinyPal.length === 16, 'monRaw: 160 x 80 and two palettes of 16');
    for (let x = 0; x < 160; x++) px[40 * 160 + x] = 3;
    px[1] = 5; pal[1] = 0x1234;
    let t = Date.now(); DSGfx.monWrite(g, 25, {}, px, pal, false); const ms = Date.now() - t;
    const r1 = DSGfx.monRaw(g, 25);
    check(r1.px[1] === 0 && r1.px.every((v, i) => i < 4 || v === px[i]), 'monWrite: the dots read back as written (the first four stay see-through)');
    check(r1.pal[1] === 0x1234 && same(r1.shinyPal, r0.shinyPal), 'monWrite: the normal palette changed, the shiny one did not');
    check(DSGfx.mon(g, 25).px[40 * 80 + 10] === 3 && DSGfx.mon(g, 25, { frame: 1 }).px[40 * 80 + 10] === 3, 'the picture shown is the new one, both frames');
    check(same(DSGfx.monRaw(g, 25, { back: true }).px, DSGfx.monRaw({ key: g.key, img: new NDS.Image(fs.readFileSync(f), 'x') }, 25, { back: true }).px), 'the back did not change');
    t = Date.now(); DSGfx.monWrite(g, 25, {}, r0.px, r0.pal, false);
    check(img.overrides.size === before && !img.overrides.has(id), 'written back as it was: the archive is the original again');
    // shiny palette only
    const sp2 = r0.shinyPal.slice(); sp2[3] = 0x7C00;
    DSGfx.monWrite(g, 25, { back: true }, DSGfx.monRaw(g, 25, { back: true }).px, sp2, true);
    check(DSGfx.monRaw(g, 25).shinyPal[3] === 0x7C00 && same(DSGfx.monRaw(g, 25).pal, r0.pal), 'the shiny palette alone');
    DSGfx.monWrite(g, 25, { back: true }, DSGfx.monRaw(g, 25, { back: true }).px, r0.shinyPal, true);
    check(!img.overrides.has(id), 'and back');
    // the female file: its own where it differs (Venusaur); written with Front where it is the same picture
    const mons = DSGfx.narc(img, P.mons).files;
    const twinSp = [...Array(493).keys()].map(i => i + 1).find(s => mons[s * 6 + 2].length && mons[s * 6 + 3].length && same(mons[s * 6 + 2], mons[s * 6 + 3]));
    if (twinSp) {
      const r = DSGfx.monRaw(g, twinSp), q = r.px.slice(); q[160 * 70 + 70] = (q[160 * 70 + 70] + 1) & 15;
      DSGfx.monWrite(g, twinSp, {}, q, null);
      const m2 = DSGfx.narc(img, P.mons).files;
      check(same(m2[twinSp * 6 + 2], m2[twinSp * 6 + 3]) && !same(m2[twinSp * 6 + 3], mons[twinSp * 6 + 3]), 'Front of #' + twinSp + ' (the same picture as its female) writes both');
      DSGfx.monWrite(g, twinSp, {}, r.px, null);
    } else check(false, 'no Pokémon with the same female and male picture');
    check(DSGfx.hasFemale(g, 3) && DSGfx.monRaw(g, 3, { female: true }) && !DSGfx.monRaw(g, 1, { female: true }), 'a female picture only where the Pokémon has its own');
    {
      const r = DSGfx.monRaw(g, 3), q = r.px.slice(); q[160 * 60 + 60] = (q[160 * 60 + 60] + 1) & 15;
      DSGfx.monWrite(g, 3, {}, q, null);
      const m2 = DSGfx.narc(img, P.mons).files;
      check(same(m2[3 * 6 + 2], mons[3 * 6 + 2]) && !same(m2[3 * 6 + 3], mons[3 * 6 + 3]), 'Front of Venusaur leaves its female picture as it is');
      DSGfx.monWrite(g, 3, {}, r.px, null);
    }
    check(!img.overrides.has(id), 'every test write undone: the archive is the original');
    // the archive patched in place is what building it again would give
    {
      const r = DSGfx.monRaw(g, 7), q = r.px.slice(); q[160 * 50 + 50] = (q[160 * 50 + 50] + 1) & 15;
      DSGfx.monWrite(g, 7, {}, q, null);
      const cur = img.file(id), n = NDS.NARC.parse(cur);
      check(same(cur, NDS.NARC.build(n.files, { fnt: n.fnt, pad: n.pad, flags: n.flags })), 'the archive patched in place is the same as built again');
      DSGfx.monWrite(g, 7, {}, r.px, null);
    }
    // a Pokémon with only the female files: its Front is that file
    {
      const fo = [...Array(493).keys()].map(i => i + 1).find(s => mons[s * 6 + 2].length && !mons[s * 6 + 3].length);
      if (fo) {
        const r = DSGfx.monRaw(g, fo), q = r.px.slice(); q[160 * 50 + 50] = (q[160 * 50 + 50] + 1) & 15;
        DSGfx.monWrite(g, fo, {}, q, null);
        check(r.file === fo * 6 + 2 && !same(DSGfx.narc(img, P.mons).files[fo * 6 + 2], mons[fo * 6 + 2]), 'Front of #' + fo + ' (only the female files) is its female file');
        DSGfx.monWrite(g, fo, {}, r.px, null);
      } else console.log('  (no Pokémon with only the female files in this game)');
    }
    // Undo of a stroke keeps the bytes it changed, not two copies of the 11.8 MB archive (game.js); back, forward, goTo
    {
      const r = DSGfx.monRaw(g, 4), q = r.px.slice();
      for (let x = 10; x < 70; x++) q[160 * 30 + x] = 2;
      g.change('stroke 1', () => DSGfx.monWrite(g, 4, {}, q, r.pal, false));
      const s1 = g.undo[g.undo.length - 1], v1 = img.file(id);
      check(s1 && s1.runs && s1.runs.length === 1 && s1.runs[0][0] === id && !s1.before.has(id) && !s1.after.has(id), 'a stroke: one step with the changed bytes, no copy of the archive');
      check(s1.runs[0][1].reduce((n, x) => n + x[1].length, 0) < 200, 'a stroke keeps only a few bytes: ' + s1.runs[0][1].reduce((n, x) => n + x[1].length, 0));
      const q2 = q.slice(); for (let x = 10; x < 70; x++) q2[160 * 32 + x] = 3;
      g.change('stroke 2', () => DSGfx.monWrite(g, 4, {}, q2, r.pal, false));
      const v2 = img.file(id), n0 = g.undo.length;
      g.change('nothing', () => DSGfx.monWrite(g, 4, {}, q2, r.pal, false));
      check(g.undo.length === n0, 'a stroke that changes nothing is no step');
      g.back(); check(same(img.file(id), v1), 'Undo: the archive as after stroke 1');
      g.back(); check(!img.overrides.has(id), 'Undo again: the original');
      g.forward(); g.forward(); check(same(img.file(id), v2), 'Redo twice: as after stroke 2');
      g.goTo(0); check(!img.overrides.has(id), 'History: back to the start');
      g.goTo(2); check(same(img.file(id), v2) && same(DSGfx.monRaw(g, 4).px.subarray(160 * 32 + 10, 160 * 32 + 70), q2.subarray(160 * 32 + 10, 160 * 32 + 70)), 'History: to the last step');
      g.goTo(0); g.undo.length = 0; g.redo.length = 0;
      check(!img.overrides.size, 'all undone');
      // strokes with another kind of step between them (a small file, kept whole): every way back and forward
      const pid = img.id(g.t.personal.path), p0 = img.file(pid);
      g.change('stroke A', () => DSGfx.monWrite(g, 4, {}, q, r.pal, false)); const vA = img.file(id);
      g.change('HP', () => g.t.personal.edit(4, c => { c[0] = (c[0] + 1) & 255; })); const pB = img.file(pid);
      g.change('stroke B', () => DSGfx.monWrite(g, 4, {}, q2, r.pal, false)); const vB = img.file(id);
      g.goTo(0); const at0 = !img.overrides.size;
      g.goTo(3); const at3 = same(img.file(id), vB) && same(img.file(pid), pB);
      g.back(); const b1 = same(img.file(id), vA) && same(img.file(pid), pB);
      g.back(); const b2 = same(img.file(id), vA) && same(img.file(pid), p0);
      g.back(); const b3 = !img.overrides.size;
      g.goTo(2); const at2 = same(img.file(id), vA) && same(img.file(pid), pB);
      check(at0 && at3 && b1 && b2 && b3 && at2, `strokes and a stat edit: goTo(0) ${at0}, goTo(3) ${at3}, back ${b1} ${b2} ${b3}, goTo(2) ${at2}`);
      g.goTo(0); g.undo.length = 0; g.redo.length = 0;
    }
    // a female picture side by side: Torchic differs only from behind, Raichu only from the front
    check(DSGfx.monRaw(g, 255, { back: true, female: true }) && !DSGfx.monRaw(g, 255, { female: true }), 'Torchic: a female back, no female front');
    check(DSGfx.monRaw(g, 26, { female: true }) && !DSGfx.monRaw(g, 26, { back: true, female: true }), 'Raichu: a female front, no female back');

    // ---------- writing an overworld sprite ----------
    if (global.Nitro) {
      const O = DSGfx.GAMES[g.key].ow, aid = img.id(O.arc), a0 = img.file(aid), ids = DSGfx.overworldIds(g);
      let bad = 0, none = 0; const seenM = new Set();
      for (const id of ids) {                            // every sprite file writes back as it was
        const r = DSGfx.owRaw(g, id); if (!r) { none++; continue; } if (seenM.has(r.member)) continue; seenM.add(r.member);
        const dots = r.frames.filter(z => z.first).map(z => [z.off, DSGfx.owDots(g, id, z.off)]);
        if (DSGfx.owWrite(g, id, dots, [r.frames[0].pal, r.pals.get(r.frames[0].pal).colours]) !== false) bad++;
      }
      check(!bad && !img.overrides.size && none <= 2, `every sprite file writes back as it was (${seenM.size} files, ${bad} not, ${none} not 16 colours)`);
      // a stroke: the frame reads back, its walking frame too, the archive is kept as runs, Undo
      const hero = ids.find(id => { const r = DSGfx.owRaw(g, id); return r && r.per === 4 && r.w === 32; });
      const r = DSGfx.owRaw(g, hero), fr = r.frames.find(z => z.dir === 1 && z.first), q = DSGfx.owDots(g, hero, fr.off).slice();
      for (let x = 4; x < 28; x++) q[12 * 32 + x] = 1;
      g.change('sprite stroke', () => DSGfx.owWrite(g, hero, [[fr.off, q]], null));
      const st = g.undo[g.undo.length - 1], pic = DSGfx.overworld(g, hero, { dir: 1, frame: fr.k - r.per });
      const kept = st && st.runs ? st.runs.reduce((a2, [, rs]) => a2 + rs.reduce((b, x) => b + x[1].length, 0), 0) : -1;
      check(pic && pic.rgba[12 * 32 + 10] === DSGfx.overworld(g, hero, { dir: 1, frame: fr.k - r.per }).rgba[12 * 32 + 12] && DSGfx.owTable(g) && same(DSGfx.owDots(g, hero, fr.off), q), 'a sprite stroke reads back, the table still found');
      check(st && st.runs && kept > 0 && kept < 100, `a sprite stroke keeps ${kept} bytes`);
      g.back(); check(same(img.file(aid), a0) && !img.overrides.size, 'sprite stroke undone');
      g.undo.length = 0; g.redo.length = 0;
      // a palette of 8: a colour change writes 8 colours and nothing past them
      const short = ids.find(id => { const z = DSGfx.owRaw(g, id); return z && [...z.pals.values()].some(p => p.n < 16); });
      if (short != null) {
        const z = DSGfx.owRaw(g, short), [po, pv] = [...z.pals.entries()].find(([, p]) => p.n < 16), cols = pv.colours.slice();
        cols[3] = 0x1234; cols[12] = 0x4321;
        const f0 = DSGfx.narc(img, O.arc).files[z.member].slice();
        DSGfx.owWrite(g, short, [], [po, cols]);
        const f1 = DSGfx.narc(img, O.arc).files[z.member]; let diff = 0; for (let i = 0; i < f0.length; i++) if (f0[i] !== f1[i]) diff++;
        check(f0.length === f1.length && diff > 0 && diff <= 2 && DSGfx.owRaw(g, short).pals.get(po).colours[3] === 0x1234, `a palette of ${pv.n}: one colour changed ${diff} bytes, colour 12 not written`);
        img.overrides.clear(); g.reload && g.reload();
      } else console.log('  (no sprite with a short palette)');
      // a frame the game shows in two directions: written once, both directions show it
      const shared = ids.map(id => [id, DSGfx.owRaw(g, id)]).find(([, z]) => z && z.per && z.frames.some(f => !f.first && f.dir >= 0 && f.k % z.per === 0 && z.frames.some(e => e.first && e.off === f.off && e.dir >= 0 && e.dir !== f.dir)));
      if (shared) {
        const [sid, z] = shared, f = z.frames.find(f => !f.first && f.dir >= 0 && f.k % z.per === 0 && z.frames.some(e => e.first && e.off === f.off && e.dir !== f.dir));
        const px = DSGfx.owDots(g, sid, f.off).slice(); for (let x = 0; x < z.w; x++) px[(z.h >> 1) * z.w + x] = 1;
        DSGfx.owWrite(g, sid, [[f.off, px]], null);
        const pic = DSGfx.overworld(g, sid, { dir: f.dir }), first = z.frames.find(e => e.first && e.off === f.off), row = (z.h >> 1) * z.w;
        const band = pic && pic.rgba[row] !== 0 && [...pic.rgba.subarray(row, row + z.w)].every(v => v === pic.rgba[row]);
        check(band && same(DSGfx.owDots(g, sid, f.off), px), `sprite ${sid}: a frame drawn under facing ${first.dir} is the one facing ${f.dir} shows first (written once, shown there)`);
        img.overrides.clear(); g.reload && g.reload();
      } else console.log('  (no sprite shows one frame in two directions)');
    }

    // ---------- Pokémon with forms: their own archive, every form ----------
    {
      const fa = DSGfx.narc(img, P.forms), ft = f => f && f.length >= 4 ? String.fromCharCode(f[0], f[1], f[2], f[3]) : '';
      const end = fa.files.findIndex(f => ft(f) === 'RLCN'), used = new Map(); let bad = [], scr = [], n = 0, back = 0;
      check(end === 154 + (g.key === 'pt' ? 0 : 4) && fa.files.slice(0, end).every(f => ft(f) === 'RGCN'), `forms archive: ${end} pictures, then the palettes`);
      const sps = DSGfx.FORM_PICS.map(z => z[0]).filter(x => x > 0).concat(g.key === 'pt' ? [] : [172]);
      for (const sp of sps) for (let form = 0; form < DSGfx.formCount(g, sp); form++) for (const bk of [false, true]) {
        const w = DSGfx.formFiles(g, sp, bk, form);
        for (const [k, want] of [[w.pic, 'RGCN'], [w.pal, 'RLCN'], [w.shinyPal, 'RLCN']]) {
          if (ft(fa.files[k]) !== want) bad.push(sp + '/' + form + ':' + k);
          const o = used.get(k); if (o && o !== sp) bad.push(k + ' in ' + o + ' and ' + sp); used.set(k, sp);
        }
        const d = DSGfx.ncgr(fa.files[w.pic]).data, plain = DSGfx.unscramble(d, 'f'); n++;
        if (plain[0] || plain[1] || !same(DSGfx.scramble(plain, u16(d, 0), 'f'), d)) scr.push(w.pic);
        const r = DSGfx.monRaw(g, sp, { back: bk, form });
        DSGfx.monWrite(g, sp, { back: bk, form }, r.px, r.pal, false); DSGfx.monWrite(g, sp, { back: bk, form }, r.px, r.shinyPal, true); back++;
      }
      check(!bad.length, `forms: every picture and palette is where the game looks, none shared by two species (${bad.slice(0, 5).join(' ')})`);
      check(!scr.length && n === end - 2, `forms: ${n} pictures scrambled forward and back to the same bytes (not: ${scr.slice(0, 5).join(' ')})`);
      check(!img.overrides.size, `forms: ${back} pictures written back unchanged with both palettes`);
      // the first form is the main archive's picture for these (the forms archive is what the battle reads)
      const M = DSGfx.narc(img, P.mons).files, mainPx = i => DSGfx.pixels(DSGfx.unscramble(DSGfx.ncgr(M[i]).data, 'f'), 160, 80, true);
      const eq = [[201, false], [479, false], [386, false], [351, false], [492, true]].filter(([sp, bk]) => !same(DSGfx.monRaw(g, sp, { back: bk }).px, mainPx(sp * 6 + (bk ? 1 : 3))));
      check(!eq.length, `forms: Unown, Rotom, Deoxys, Castform (front) and Shaymin (back), form 1, are the main archive's picture (not: ${eq.map(z => z[0]).join(', ')})`);
      // a stroke on a form goes to the forms archive only
      const fid = img.id(P.forms), mid = img.id(P.mons), f0 = img.file(fid), m0 = img.file(mid), r = DSGfx.monRaw(g, 479, { form: 2 }), q = r.px.slice();
      for (let x = 4; x < 160; x++) q[40 * 160 + x] = 1;
      g.change('form stroke', () => DSGfx.monWrite(g, 479, { form: 2 }, q, null, false));
      check(same(DSGfx.monRaw(g, 479, { form: 2 }).px.subarray(40 * 160, 41 * 160), q.subarray(40 * 160, 41 * 160)) && same(img.file(mid), m0) && !same(DSGfx.monRaw(g, 479, { form: 1 }).px, DSGfx.monRaw(g, 479, { form: 2 }).px),
        'forms: a stroke on Rotom form 3 reads back, leaves the other forms and the main archive');
      g.back(); check(same(img.file(fid), f0) && !img.overrides.size, 'forms: the stroke undone');
      g.undo.length = 0; g.redo.length = 0;
    }

    // ---------- writing a trainer class's picture ----------
    {
      const P = DSGfx.GAMES[g.key], tid = img.id(P.trainers), t0 = img.file(tid), n = DSGfx.trainerCount(g);
      let bad = 0, none = 0, linked = 0, frames = 0; const noBattle = [];
      for (let c = 0; c < n; c++) {                      // every class writes back as it was: each frame, the lists' picture, the colours
        const r = DSGfx.trainerRaw(g, c); if (!r) { none++; continue; }
        if (r.linked) linked++; frames += r.frames.length; if (!r.battle) noBattle.push(c);
        r.frames.forEach((px, k) => { if (DSGfx.trainerWrite(g, c, { frame: k }, px, r.pal) !== false) bad++; });
        if (DSGfx.trainerWrite(g, c, { scan: true }, r.scan, null) !== false) bad++;
      }
      check(!bad && !img.overrides.size && none <= 1, `every trainer picture writes back as it was (${n} classes, ${frames} frames, ${linked} linked, ${bad} not, ${none} unread)`);
      check(noBattle.join() === '102', `the battle frames of every class but 102 are laid out from its cells (not: ${noBattle.join(', ') || 'none'})`);
      if (g.key !== 'pt') { const z = DSGfx.trainerRaw(g, 21); check(z && z.layout.size === 2880 && z.linked, 'HGSS class 21 (narrow blocks, 2880 bytes a frame) is read as the lists show it'); }
      const lc = [...Array(n).keys()].find(c => { const r = DSGfx.trainerRaw(g, c); return r && r.linked; });
      const r = DSGfx.trainerRaw(g, lc), q = r.frames[0].slice(); for (let x = 2; x < 78; x++) q[40 * 80 + x] = 1;
      const pal = r.pal.slice(); pal[1] = 0x1234;
      g.change('trainer stroke', () => DSGfx.trainerWrite(g, lc, { frame: 0 }, q, pal));
      const r2 = DSGfx.trainerRaw(g, lc), shown = DSGfx.trainer(g, lc);
      check(same(r2.frames[0], q) && same(r2.scan, q) && r2.linked && r2.pal[1] === 0x1234 && shown && shown.px[40 * 80 + 10] === 1, 'a trainer stroke: battle frame and the lists picture both read back, colour too');
      const st = g.undo[g.undo.length - 1];
      g.back(); check(same(img.file(tid), t0) && !img.overrides.size, `trainer stroke undone (${st && st.runs ? 'kept as runs' : 'kept whole'})`);
      g.undo.length = 0; g.redo.length = 0;
      const uc = [...Array(n).keys()].find(c => { const z = DSGfx.trainerRaw(g, c); return z && !z.linked; });
      if (uc != null) {
        const z = DSGfx.trainerRaw(g, uc), q2 = z.frames[0].slice(); q2[5000] = (q2[5000] + 1) & 15;
        DSGfx.trainerWrite(g, uc, { frame: 0 }, q2, null);
        check(same(DSGfx.trainerRaw(g, uc).scan, z.scan), `class ${uc} (its own lists picture): a battle stroke leaves the lists picture`);
        img.overrides.clear(); g.reload && g.reload();
      }
    }

    // ---------- writing a menu icon ----------
    {
      let bad = 0;                                       // every icon (forms and eggs too) reads back as the same bytes it was read from
      const icons = DSGfx.narc(img, DSGfx.GAMES[g.key].icons).files.length - DSGfx.ICON0;
      for (let n = 1; n < icons; n++) { const r = DSGfx.iconRaw(g, n); if (!r || DSGfx.iconWrite(g, n, r.px) !== false) bad++; }
      check(!bad && !img.overrides.size && icons > 535, `all ${icons - 1} icons write back as they were (${bad} not)`);
      const n = DSGfx.iconNumber(g, 25, 0), r = DSGfx.iconRaw(g, n), q = r.px.slice(), next = DSGfx.iconRaw(g, n + 1).px;
      for (let x = 4; x < 28; x++) { q[16 * 32 + x] = 1; q[(32 + 16) * 32 + x] = 2; }
      const id = img.id(DSGfx.GAMES[g.key].icons), f0 = img.file(id);
      g.change('icon stroke', () => DSGfx.iconWrite(g, n, q));
      const st = g.undo[g.undo.length - 1], kept = st && st.runs ? st.runs.reduce((a, [, rs]) => a + rs.reduce((b, x) => b + x[1].length, 0), 0) : -1;
      const back = DSGfx.iconRaw(g, n), pic = DSGfx.icon(g, 25, { frame: 1 });
      check(same(back.px, q) && pic && pic.px[16 * 32 + 10] === 2 && same(DSGfx.iconRaw(g, n + 1).px, next), 'Pikachu icon: both frames read back, Raichu\'s unchanged');
      check(st && st.runs && kept > 0 && kept < 200 && !st.after.has(id), `an icon stroke keeps ${kept} bytes, not the ${f0.length}-byte archive`);
      g.back(); check(same(img.file(id), f0) && !img.overrides.size, 'icon stroke undone');
      g.undo.length = 0; g.redo.length = 0;
      // the palette an icon uses (Platinum: a byte in the game code; HGSS keep their code packed)
      const t = DSGfx.iconPals(g), pn = t.pals[n], other = (pn + 1) % 3;
      if (g.arm9Writable) {
        g.change('icon palette', () => DSGfx.iconPalSet(g, n, other));
        check(DSGfx.iconPals(g).pals[n] === other && DSGfx.iconRaw(g, n).pn === other && DSGfx.iconPals(g).pals[n + 1] === t.pals[n + 1], 'icon palette changed for that icon only');
        g.back(); check(DSGfx.iconPals(g).pals[n] === pn && !img.overrides.size, 'icon palette undone');
        g.undo.length = 0; g.redo.length = 0;
      } else {
        let threw = false; try { DSGfx.iconPalSet(g, n, other); } catch (e) { threw = true; }
        check(threw && !img.overrides.size, 'icon palette: refused where the game code is packed');
      }
    }
    console.log(`  writing: ${n} pictures scramble back to the same bytes; one picture written in ${ms} ms (twin #${twinSp})`);
  }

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
  check(DSGfx.findIconPals(new Uint8Array(4096), nIcons, 0) === -1 && DSGfx.findIconPals(a9.u8, nIcons, tp ? tp.at + nIcons : 0) === (tp ? tp.at : -1), 'zeros at the hint are not the table (and the real one is found instead)');
  check(tp && tp.pals[1] === 1 && tp.pals[4] === 0 && tp.pals[25] === 2, 'icon palettes: Bulbasaur 1, Charmander 0, Pikachu 2');
  let badIcons = [];
  for (let n = 1; n < 494; n++) { const p = DSGfx.icon(g, n); if (!p || p.w !== 32 || p.h !== 32 || painted(p) < 20 || p.fallback) badIcons.push(n); }
  for (const sp of [1, 490]) { const p = DSGfx.icon(g, sp, { egg: true }); if (!p || painted(p) < 20) badIcons.push('egg ' + sp); }
  check(!badIcons.length, 'icons that do not read: ' + badIcons.slice(0, 8).join(', '));
  check(DSGfx.icon(g, 0) === null && DSGfx.icon(g, 9999) === null, 'no icon for 0 or out of range');
  check(DSGfx.nclr(icons[0]).length >= 48, 'the icon palette file has the 3 palettes');
  // form icons: each form has its own icon; the last one is the last icon file; a form past the last (or of a Pokémon
  // without form icons) shows the Pokémon's own icon
  const formIcons = Object.assign({}, DSGfx.FORM_ICONS, g.key === 'pt' ? {} : DSGfx.FORM_ICONS_HGSS);
  let badForm = [], lastIcon = 495;
  for (const k in formIcons) {
    const sp = +k, [base, n] = formIcons[k], own = DSGfx.icon(g, sp);
    for (let f = 1; f <= n; f++) {
      const p = DSGfx.icon(g, sp, { form: f }); lastIcon = Math.max(lastIcon, base + f - 1);
      if (!p || p.fallback || painted(p) < 20 || p === own || DSGfx.iconNumber(g, sp, f) !== base + f - 1) badForm.push(sp + '/' + f);
    }
    if (DSGfx.icon(g, sp, { form: n + 1 }) !== own) badForm.push(sp + ' past its last form');
  }
  check(!badForm.length, 'form icons that do not read: ' + badForm.slice(0, 8).join(', '));
  check(lastIcon === nIcons - 1, 'the form icons end at the last icon file: ' + lastIcon);
  check(DSGfx.icon(g, 25, { form: 1 }) === DSGfx.icon(g, 25) && DSGfx.icon(g, 493, { form: 5 }) === DSGfx.icon(g, 493), 'no form icon (Pikachu, Arceus): the Pokémon\'s own icon');
  if (g.key === 'pt') check(DSGfx.icon(g, 351, { form: 1 }) === DSGfx.icon(g, 351), 'Platinum has no Castform form icons');
  const decompPals = { 494: 1, 495: 2, 527: 1, 528: 0, 529: 1, 534: 1, 535: 0, 536: 0, 537: 0, 538: 0, 539: 0 };
  if (g.key !== 'pt') decompPals[543] = 1;
  check(tp && Object.keys(decompPals).every(n => tp.pals[n] === decompPals[n]), 'icon palettes of the eggs and forms as the game sources give them');
  // once the shared arm9 code (ds-items: img.arm9Code(), the edited copy or the original) is merged, the table is read
  // through it, and again when the code changes; here it is played by a function
  if (tp) {
    const code = a9.u8.slice(), edited = code.slice(), oldIcon = DSGfx.icon(g, 4); edited[tp.at + 4] = 2;
    img.arm9Code = () => code;
    check(same(DSGfx.iconPals(g).pals, tp.pals), 'through img.arm9Code() the icon palette table is the same');
    img.arm9Code = () => edited;
    const t2 = DSGfx.iconPals(g), newIcon = DSGfx.icon(g, 4);
    check(t2.pals[4] === 2 && newIcon !== oldIcon && same(newIcon.px, oldIcon.px) && !same(newIcon.pal, oldIcon.pal), 'an edited icon palette table (Charmander on palette 2) is read again');
    img.arm9Code = () => a9.u8; DSGfx.iconPals(g); delete img.arm9Code;
    check(DSGfx.iconPals(g).pals[4] === 0 && DSGfx.arm9(img).u8 === a9.u8, 'back on the ROM\'s own code, its table is read again');
  }

  // ---- trainer classes: as many pictures as class names
  const nTr = DSGfx.trainerCount(g); let badTr = [];
  check(nTr === g.trClasses.length, `trainer pictures ${nTr}, class names ${g.trClasses.length}`);
  for (let c = 0; c < nTr; c++) { const p = DSGfx.trainer(g, c); if (!p || p.w !== 80 || painted(p) < 200) badTr.push(c); }
  check(!badTr.length, 'trainer pictures that do not read: ' + badTr.slice(0, 8).join(', '));
  check(DSGfx.trainer(g, nTr) === null, 'no trainer picture past the last class');

  // ---- the type and move-kind icons (32x16): all read, painted, each its own picture; read once
  const marks = [...Array(18).keys()].map(t => DSGfx.typeIcon(g, t)).concat([0, 1, 2].map(c => DSGfx.kindIcon(g, c)));
  check(marks.every(p => p && p.w === 32 && p.h === 16 && painted(p) > 150), 'type and kind icons that do not read: ' + marks.map((p, i) => p && painted(p) > 150 ? '' : i).filter(String).join(', '));
  check(new Set(marks.map(p => p && p.px.join(''))).size === marks.length, 'every type and kind icon is a picture of its own');
  check(DSGfx.typeIcon(g, 10) === marks[10] && DSGfx.typeIcon(g, 18) === null, 'an icon is read once; no icon past Dark');

  // ---- overworld sprites (with nitro.js): the game's sprite table, every sprite's frames, the following Pokémon
  if (global.Nitro) {
    const t = DSGfx.owTable(g), ids = DSGfx.overworldIds(g);
    check(t && ids.length >= 400, 'the overworld sprite table: ' + (t ? ids.length + ' sprites' : 'not found'));
    for (const [id, m] of OW_KNOWN[g.key]) { const i = DSGfx.overworldInfo(g, id); check(i && i.member === m, `sprite ${id} is file ${m} (read ${i && i.member})`); }
    // the hint is only a hint: a ROM where it is wrong finds the same table by searching the overlay
    const O = P.ow, hint = O.at, g2 = DSGame.detect(new NDS.Image(fs.readFileSync(f), path.basename(f)));
    O.at = 0x10; const t2 = DSGfx.owTable(g2); O.at = hint;
    check(t2 && t2.at === t.at && t2.map.size === t.map.size, 'the sprite table is found without its hint too');
    const bad = [], sizes = new Set();
    for (const id of ids) {
      const p = DSGfx.overworld(g, id);
      if (!p || p.w % 16 || p.h % 16 || !p.rgba.some(v => v >>> 24)) bad.push(id); else sizes.add(p.w + 'x' + p.h);
    }
    check(!bad.length, 'overworld sprites without a picture: ' + bad.slice(0, 10).join(', '));
    const up = DSGfx.overworld(g, 0, { dir: 0 }), down = DSGfx.overworld(g, 0);
    check(up && down && up.perDir === 4 && down.frame === 4 && !same(up.rgba, down.rgba), 'the player: 4 frames a direction, up and down differ');
    check(DSGfx.overworld(g, 0, { frame: 5 }) === DSGfx.overworld(g, 0, { frame: 1 }) && DSGfx.overworld(g, 0, { raw: 20 }).frame === 20, 'the frame within a direction wraps; raw counts in the whole file');
    check(DSGfx.overworld(g, 0) === down, 'an overworld frame is decoded once');
    check(DSGfx.overworld(g, 0xFFF0) === null && DSGfx.overworldPic(g, 0xFFF0) === null, 'an unknown sprite number gives null');
    if (g.key === 'pt') check(DSGfx.followerId(g, 25) === null, 'Platinum has no following Pokémon');
    else {
      const fid = [], none = [];
      for (let s = 1; s <= 493; s++) { const id = DSGfx.followerId(g, s); fid.push(id); if (id == null || !DSGfx.overworld(g, id)) none.push(s); }
      check(!none.length, 'Pokémon without a following picture: ' + none.slice(0, 10).join(', '));
      check(fid[0] === 428 && fid[492] === 976 && DSGfx.followerId(g, 493, { form: 17 }) === 993 && DSGfx.followerId(g, 493, { form: 18 }) === 976, 'followers: Bulbasaur 428, Arceus 976, its forms to 993, a form past the last is the first');
      check(DSGfx.followerId(g, 3, { female: true }) === fid[2] + 1 && DSGfx.followerHasFemale(g, 3) && !DSGfx.followerHasFemale(g, 1), 'a female Venusaur follows in a picture of her own');
      check(DSGfx.followerId(g, 201, { form: 5 }) === fid[200] + 5, 'Unown follows in its form');
      const cz = DSGfx.overworld(g, fid[5]), czs = DSGfx.overworld(g, fid[5], { shiny: true });
      check(cz.perDir === 2 && czs.shiny && !cz.shiny && same(cz.rgba.map(v => v >>> 24), czs.rgba.map(v => v >>> 24)) && !same(cz.rgba, czs.rgba), 'a shiny follower: the same shape in other colours');
      const F = P.follow, keep = Object.assign({}, F); Object.assign(F, { lut: 0, formMax: 0, female: 0 });
      const ft = DSGfx.followTables(g2), f0 = DSGfx.followTables(g); Object.assign(F, keep);
      check(ft && same(ft.lut, f0.lut) && same(ft.formMax, f0.formMax) && same(ft.fem, f0.fem), 'the following Pokémon tables are found without their hints too');
      followers.push({ name: g.name, fid });
    }
    // an edited model file is read again; Undo reads what was kept. Then without nitro.js: null, and nothing kept
    const m0 = DSGfx.overworldInfo(g, 0).member, m1 = DSGfx.overworldInfo(g, 148).member, mm = new NDS.Arc(img, O.arc);
    g.change('test: the player looks like the rival', () => { mm.put(m0, mm.get(m1)); mm.save(); });
    const ed = DSGfx.overworld(g, 0);
    check(ed !== down && same(ed.rgba, DSGfx.overworld(g, 148).rgba), 'an edited model file is read again');
    g.back();
    check(DSGfx.overworld(g, 0) === down, 'Undo shows the sprite as it was (what was read is kept)');
    const N0 = global.Nitro; delete global.Nitro;
    const noN = DSGfx.overworld(g, 1); global.Nitro = N0;
    check(noN === null && DSGfx.overworld(g, 1) !== null, 'without nitro.js: null, and once it is there the sprite reads');
    console.log(`  overworld: ${ids.length} sprites (${[...sizes].join(', ')}), table at overlay ${O.ov} +0x${t.at.toString(16)}`);
  }

  // ---- an edited picture file is read again; Undo reads what was kept (the same object), Redo the same picture
  const before = DSGfx.mon(g, 1);
  check(DSGfx.mon(g, 1) === before, 'a picture is read once');
  const arc = new NDS.Arc(img, P.mons);
  g.change('test: Bulbasaur in its shiny colours', () => { arc.put(1 * 6 + 4, arc.get(1 * 6 + 5)); arc.save(); });
  const edited = DSGfx.mon(g, 1);
  check(edited !== before && same(edited.pal, DSGfx.mon(g, 1, { shiny: true }).pal) && same(edited.px, before.px), 'after the edit the picture reads the new palette');
  g.back();
  check(DSGfx.mon(g, 1) === before, 'Undo shows the picture as it was (what was read is kept)');
  g.forward();
  // Redo of the 11.8 MB archive builds it again from the bytes the step kept (game.js), so it is read again: the same picture
  const redone = DSGfx.mon(g, 1);
  check(redone && same(redone.px, edited.px) && same(redone.pal, edited.pal), 'Redo shows the edited picture again');
  g.back(); img.overrides = new Map(); g.reload();
  firstPics.push({ g, pic: DSGfx.mon(g, 1), icon: DSGfx.icon(g, 1), at: tp && tp.at });
  console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

// ---- two games in one run: each reads its own (nothing kept across ROMs)
if (firstPics.length > 1) {
  for (const x of firstPics) check(DSGfx.mon(x.g, 1) === x.pic && DSGfx.icon(x.g, 1) === x.icon, x.g.name + ': its pictures are its own after another game was read');
  check(firstPics[0].pic !== firstPics[1].pic, 'two games do not share a picture object');
}
// HeartGold and SoulSilver: the same Pokémon follow in the same sprites
for (let k = 1; k < followers.length; k++) check(same(followers[k].fid, followers[0].fid), followers[k].name + ': the following sprites are those of ' + followers[0].name);

console.log(fails ? `${fails} FAILED` : 'all pictures OK');
process.exit(fails ? 1 : 0);
