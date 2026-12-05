// Kachol-Lavan: the four new starters in Zelekha's lab, and the rival's four teams for the whole game.
// The rival takes the Pokémon that is strong against yours (normal -> ghost -> steel -> electric -> normal):
//   you: גוריון (dog, ball x 8)    -> rival שקיתון (bag)  variant 0
//   you: שקיתון (bag, x 9)         -> rival שקלון (coin)  variant 1
//   you: שקלון (coin, x 10)        -> rival שממיתון (gecko) variant 2
//   you: שממיתון (gecko, x 11)     -> rival גוריון (dog)  variant 3 (new)
// VAR 0x4031 picks the rival's variant everywhere. Variants 0-2 already exist (FireRed's three); variant 3 is new:
//   - every rival trainer of variant 0 gets a copy (an unused trainer slot) for variant 3;
//   - in every rival team the old starter line (Wooper / Gastly / Sandshrew) becomes the new one, at the stage the
//     level allows (custom moves of those Pokémon are replaced by what they learn by that level);
//   - each script that picks the trainer by VAR 0x4031 gets a "variant 3" branch: the first compare + call_if/goto_if
//     (11 bytes) becomes call/goto to a new piece that tries the old case and variant 3, then goes on;
//   - the lab's four ball scripts are rebuilt (as tools/kl/lab.py makes them) with the new Pokémon.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/rival4.js')); rival4()
window.rival4 = function () {
  const r = App.rom, O = App.game.offsets, A = PokemonTab._api, C = Script.C, L = Gifts.LEN, TL = Gifts.TRAINER_LEN, out = [];
  const OLD = [[194, 195], [92, 93, 94], [27, 28]];                                   // variants 0, 1, 2 before
  const LINE = { bag: [[361, 0], [362, 16], [378, 36]], coin: [[382, 0], [383, 16], [384, 36]], gecko: [[277, 0], [278, 16], [279, 36]], dog: [[370, 0], [371, 16], [372, 36]] };
  const NEW = [LINE.bag, LINE.coin, LINE.gecko, LINE.dog];                           // the rival's line per variant
  const stageAt = (line, lvl) => line.filter(([, at]) => lvl >= at).pop()[0];
  const lastMoves = (sp, lvl) => { const l = A.learnset(sp).filter(m => m.lvl <= lvl).map(m => m.move); const u = [...new Set(l.reverse())].slice(0, 4).reverse(); while (u.length < 4) u.push(0); return u; };
  // ---------- 1. trainers ----------
  // the places that pick the rival by VAR 0x4031: compare 2 / call_if L2, compare 1 / call_if L1, compare 0 / call_if L0
  const SITES = [0x1609C8, 0x161A98, 0x162CE7, 0x162D09, 0x16335C, 0x166569, 0x16836B, 0x1684CE];
  const FLAGSITE = 0x162B74;                                                         // checktrainerflag per variant
  const LAB = 0x1693B0;                                                              // the lab battle: compare 0 / goto_if L0 ...
  const tbattle = p => r.u8[p] === 0x5C ? r.r16(p + 2) : null;
  const triples = [];
  for (const s of SITES) {
    const l2 = r.ptr(s + 7), l1 = r.ptr(s + 18), l0 = r.ptr(s + 29);
    triples.push({ site: s, ids: [tbattle(l0), tbattle(l1), tbattle(l2)], l0 });
  }
  triples.push({ site: LAB, ids: [0x148, 0x147, 0x146], lab: true });
  const clone = new Map();                                                           // variant-0 trainer -> its variant-3 copy
  const T = id => O.trainers + id * 40;
  const fixParty = (id, v) => {
    const e = T(id), n = r.u8[e + 32], p = r.ptr(e + 36), size = (r.u8[e] & 1) ? 16 : 8, oldLine = OLD[v === 3 ? 0 : v];
    for (let k = 0; k < n; k++) {
      const m = p + k * size, sp = r.r16(m + 4), lvl = r.r16(m + 2);
      if (!oldLine.includes(sp)) continue;
      const ns = stageAt(NEW[v], lvl); r.w16(m + 4, ns);
      if (size === 16) lastMoves(ns, lvl).forEach((mv, j) => r.w16(m + 8 + j * 2, mv));
    }
  };
  for (const t of triples) {
    const [t0, t1, t2] = t.ids;
    if (t0 == null) { out.push('site ' + t.site.toString(16) + ': no trainers'); continue; }
    if (!clone.has(t0)) {
      const id = Objects._freeTrainer(), e = T(t0), n = r.u8[e + 32], size = (r.u8[e] & 1) ? 16 : 8;
      r.write(T(id), r.u8.slice(e, e + 40));
      r.wptr(T(id) + 36, r.writeNew(r.u8.slice(r.ptr(e + 36), r.ptr(e + 36) + n * size)));
      clone.set(t0, id);
    }
    fixParty(t0, 0); fixParty(t1, 1); fixParty(t2, 2); fixParty(clone.get(t0), 3);
    t.t3 = clone.get(t0);
    out.push('trainers ' + [t0, t1, t2, t.t3].map(x => x.toString(16)).join('/'));
  }
  // ---------- 2. scripts: a branch for variant 3 ----------
  const copyBranch = (l0, map) => {                                                  // L0 (a trainerbattle / checks, then return) with the trainer ids swapped
    const bytes = []; let p = l0;
    for (let k = 0; k < 40; k++) {
      const op = r.u8[p], len = op === 0x5C ? TL[r.u8[p + 1]] : L[op]; if (!len) break;
      const b = Array.from(r.u8.slice(p, p + len));
      if (op === 0x5C && map.has(r.r16(p + 2))) { const id = map.get(r.r16(p + 2)); b[2] = id & 255; b[3] = id >> 8; }
      if (op === 0x60 && map.has(r.r16(p + 1))) { const id = map.get(r.r16(p + 1)); b[1] = id & 255; b[2] = id >> 8; }
      bytes.push(...b); if (op === 0x02 || op === 0x03) break; p += len;
    }
    return bytes;
  };
  const patchCall = (site, l3bytes) => {                                             // compare 2 / call_if L2  ->  call NEW
    const l2 = r.ptr(site + 7), a = new Script.Asm();
    a.b(0x21).h(0x4031).h(2).b(0x07, 1).ptr(l2);
    a.b(0x21).h(0x4031).h(3).b(0x07, 1).ref('l3'); a.b(0x03);
    a.label('l3').b(...l3bytes);
    const { off } = a.write();
    r.u8[site] = 0x04; r.w32(site + 1, (0x08000000 + off) >>> 0); for (let i = 5; i < 11; i++) r.u8[site + i] = 0x00;
  };
  for (const t of triples) if (!t.lab && t.t3) { patchCall(t.site, copyBranch(t.l0, clone)); }
  { // checktrainerflag site: the same with the flag checks of the copies
    const l0 = r.ptr(FLAGSITE + 29); patchCall(FLAGSITE, copyBranch(l0, clone)); out.push('flag checks ' + FLAGSITE.toString(16));
  }
  { // the lab: compare 0 / goto_if L0  ->  goto NEW; L3 = L0's walk by the player's spot (VAR 0x4002), then the battle with the copy
    const lab = triples.find(t => t.lab), L0 = r.ptr(LAB + 7), a = new Script.Asm();
    a.b(0x21).h(0x4031).h(0).b(0x06, 1).ptr(L0);
    a.b(0x21).h(0x4031).h(3).b(0x06, 1).ref('l3');
    a.b(0x05).ptr(LAB + 11);                                                         // the old compare 1 / 2 go on
    a.label('l3');
    for (let k = 0; k < 3; k++) {                                                   // compare 0x4002 1..3 / goto_if walk k
      const c = L0 + k * 11; a.b(0x21).h(0x4002).h(r.r16(c + 3)).b(0x06, 1).ref('w' + k);
    }
    a.b(0x02);
    for (let k = 0; k < 3; k++) {
      const w = r.ptr(L0 + k * 11 + 7);                                              // applymovement 8 ptr / waitmovement / goto battle
      a.label('w' + k).b(0x4F).h(8).ptr(r.ptr(w + 3)).b(0x51).h(0).b(0x05).ref('battle');
    }
    const w0 = r.ptr(L0 + 7), battle = r.ptr(w0 + 11);                              // trainerbattle 9 0x148 ... / goto after
    const bb = Array.from(r.u8.slice(battle, battle + TL[r.u8[battle + 1]])); bb[2] = lab.t3 & 255; bb[3] = lab.t3 >> 8;
    a.label('battle').b(...bb).b(0x05).ptr(r.ptr(battle + bb.length + 1));
    const { off } = a.write();
    r.u8[LAB] = 0x05; r.w32(LAB + 1, (0x08000000 + off) >>> 0); for (let i = 5; i < 11; i++) r.u8[LAB + i] = 0x00;
    out.push('lab battle ' + off.toString(16));
  }
  // ---------- 3. the lab's balls ----------
  const lab = MapsTab.api.loadMap(4, 3);
  const ball = x => lab.events.obj.find(o => r.r16(o.off + 4) === x && r.r16(o.off + 6) === 4);
  const tmpl = r.ptr(ball(8).off + 16);                                              // lab.py's script: its fixed texts are reused
  const at = (p, op, k = 0) => { for (let q = p, i = 0; q < p + 400; q++) if (r.u8[q] === op) { if (i++ === k) return q; } return -1; };
  const T_NOTYET = r.ptr(tmpl + 0x24), T_GOT = r.ptr(tmpl + 0x57), T_BUF = r.ptr(tmpl + 0x81), T_NICK = r.ptr(tmpl + 0x8C), T_RIVAL = r.ptr(tmpl + 0xB4), T_RBUF = r.ptr(tmpl + 0xC2);
  const ZEL_TURN = r.ptr(tmpl + 0x2F), GOT_CALL = r.ptr(tmpl + 0x5E), NICK_CALL = r.ptr(tmpl + 0xA3), CHOSE = r.ptr(tmpl + 0x13);
  const DOWN = 0x10, UP = 0x11, LEFT = 0x12, RIGHT = 0x13, FACE_UP = 0x01;
  const RIVAL_END = { 0: 10, 1: 8, 2: 9, 3: 10 };
  const IDS = { 8: r.u8[ball(8).off], 9: r.u8[ball(9).off], 10: r.u8[ball(10).off], 11: r.u8[ball(11).off] };
  const path = (px, bx, ex) => {
    const walk = bx < px ? [DOWN, ...Array(bx - 5).fill(RIGHT), FACE_UP] : [DOWN, DOWN, ...Array(bx - 5).fill(RIGHT), UP];
    const after = ex === bx ? [] : [DOWN, ...Array(Math.abs(ex - bx)).fill(ex > bx ? RIGHT : LEFT), UP];
    return [walk, after];
  };
  const BALLS = [
    [8, 370, 'גוריון! גור כלב כנעני, הכלב הלאומי. נאמן, אמיץ ומהיר.\nאז, {PLAYER}, אתה בוחר בפוקימון הרגיל גוריון?', 0, 361, 9],
    [9, 361, 'שקיתון! שקית ניילון שהתעוררה לחיים. היא עפה עם הרוח ומבהילה את כולם.\nאז, {PLAYER}, אתה בוחר בפוקימון הרוח שקיתון?', 1, 382, 10],
    [10, 382, 'שקלון! קיפוד עם קוצים של מטבעות. קשה מאוד לפגוע בו.\nאז, {PLAYER}, אתה בוחר בפוקימון הפלדה שקלון?', 2, 277, 11],
    [11, 277, 'שממיתון! שממית שהזנב שלה מאיר כמו נורה. מהירה וחשמלית.\nאז, {PLAYER}, אתה בוחר בפוקימון החשמל שממיתון?', 3, 370, 8],
  ];
  for (const [x, sp, prompt, v, rsp, rball] of BALLS) {
    const [walk, after] = path(x, rball, RIVAL_END[v]), a = new Script.Asm();
    a.b(0x6A, 0x5A); C.setvar(a, 0x4002, sp); C.setvar(a, 0x4003, rsp);
    C.compare(a, 0x4055, 3); a.b(0x06, 4).ptr(CHOSE);
    C.compare(a, 0x4055, 2); a.b(0x06, 1).ref('choose');
    a.b(0x0F, 0x00).ptr(T_NOTYET).b(0x09, 0x04, 0x6C, 0x02);
    a.label('choose').b(0x4F).h(4).ptr(ZEL_TURN).b(0x51).h(0);
    a.b(0x75).h(sp).b(10, 3);                                                        // showmonpic
    C.msg(a, prompt, 5);
    C.compare(a, 0x800D, 1); a.b(0x06, 1).ref('yes'); a.b(0x76, 0x6C, 0x02);
    a.label('yes').b(0x76).b(0x53).h(0x800F);
    a.b(0x0F, 0x00).ptr(T_GOT).b(0x09, 0x04).b(0x04).ptr(GOT_CALL); C.setflag(a, 0x828); C.setflag(a, 0x291);
    a.b(0x79).h(sp).b(5).h(0).b(0, 0, 0, 0, 0, 0, 0, 0, 0);                         // givemon, level 5
    C.setvar(a, 0x4031, v);
    a.b(0x7D, 0).h(sp).b(0x67).ptr(T_BUF).b(0x66).b(0x31).h(0x13E).b(0x32);
    a.b(0x0F, 0x00).ptr(T_NICK).b(0x09, 0x05); C.compare(a, 0x800D, 1); a.b(0x06, 5).ref('noname');
    C.setvar(a, 0x8004, 0); a.b(0x04).ptr(NICK_CALL);
    a.label('noname').b(0x68);
    a.b(0x4F).h(8).data(Uint8Array.from([...walk, 0xFE])).b(0x51).h(0);
    a.b(0x0F, 0x00).ptr(T_RIVAL).b(0x09, 0x04).b(0x53).h(IDS[rball]);
    a.b(0x7D, 0).h(rsp).b(0x67).ptr(T_RBUF).b(0x66).b(0x31).h(0x13E).b(0x32, 0x68);
    if (after.length) a.b(0x4F).h(8).data(Uint8Array.from([...after, 0xFE])).b(0x51).h(0);
    C.setvar(a, 0x4055, 3); a.b(0x2B).h(0x83E).b(0x06, 1).ref('flag'); a.b(0x6C, 0x02);
    a.label('flag'); C.setvar(a, 0x4070, 1); a.b(0x6C, 0x02);
    const { off } = a.write();
    r.wptr(ball(x).off + 16, off);
    out.push('ball ' + x + ' ' + App.getLists().species[sp] + ' (rival ' + App.getLists().species[rsp] + ') ' + off.toString(16));
  }
  r.dirty = true;
  return out;
};
'rival4 ready';
