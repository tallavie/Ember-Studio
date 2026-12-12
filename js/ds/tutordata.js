// Ember Studio DS: the move tutors, read only. Each game keeps its tutors' moves in its field overlay, as one table:
//   Platinum: overlay 5, rows of 12 bytes: u16 move, u8 x4 the shards it costs (in the order of the shard items, Red,
//             Blue, Yellow, Green: assumed, not seen in the game), u16 0, u32 which tutor teaches it (0, 1, 2).
//             Who can learn each move follows the table: ceil(n/8) bytes a Pokémon (one bit a move), from #1.
//   HeartGold / SoulSilver: overlay 1 (packed), rows of 4 bytes: u16 move, u8 its cost in Battle Points, u8 which
//             tutor (3 is the Headbutt tutor, free). Who can learn them: fielddata/wazaoshie/waza_oshie.bin, 8 bytes a
//             Pokémon from #1.
// The table is found by its shape (the longest run of such rows), not by its address or its moves, so a hack that
// moved it or changed its moves is still read. Only Pokémon #1-#493 (the rows past them, eggs and forms, are not
// mapped yet).
// Writing: Platinum keeps overlay 5 unpacked, so a tutor's move and who can learn it are written there (setMove, setLearn).
// HeartGold / SoulSilver keep the moves in packed overlay 1: read only; who can learn them is a file of its own (setLearn).
'use strict';

const DSTutors = (() => {
  const u16 = (a, o) => a[o] | a[o + 1] << 8;
  const u32 = (a, o) => (a[o] | a[o + 1] << 8 | a[o + 2] << 16 | a[o + 3] << 24) >>> 0;
  const w16 = (a, o, v) => { a[o] = v & 255; a[o + 1] = v >> 8 & 255; };
  const SPECIES = 493, MIN = 8;
  const LAYOUT = {
    pt: { ov: 5, row: 12, shards: true },
    hg: { ov: 1, row: 4, file: 'fielddata/wazaoshie/waza_oshie.bin', per: 8 },
  };
  LAYOUT.ss = LAYOUT.hg;
  // a shard item's number: its icon shows the colour (Red, Blue, Yellow, Green Shard)
  const SHARDS = [72, 73, 74, 75];
  const seen = new WeakMap();

  const ovl = (g, n) => { try { return typeof DSGfx !== 'undefined' && DSGfx.overlay ? DSGfx.overlay(g.img, n) : null; } catch (e) { return null; } };
  function rowOk(L, d, o, nMoves) {
    const m = u16(d, o); if (m < 1 || m >= nMoves) return false;
    if (L.shards) return d[o + 2] <= 64 && d[o + 3] <= 64 && d[o + 4] <= 64 && d[o + 5] <= 64 && u16(d, o + 6) === 0 && u32(d, o + 8) < 8;
    return d[o + 2] <= 250 && d[o + 3] < 8 && u16(d, o + 2) !== 0;   // a cost or a tutor (Headbutt: 0 BP, tutor 3); the zeros before it are not tutors
  }
  // { L, d (the overlay), at, n, learn: { u8, at, per } } or null
  function locate(g) {
    const L = LAYOUT[g.key]; if (!L) return null;
    const ov = ovl(g, L.ov); if (!ov || !ov.u8) return null;
    const d = ov.u8;
    if (seen.has(d)) return seen.get(d);
    const nMoves = (g.moveNames || []).length;
    let at = -1, n = 0;
    for (let o = 0; o + L.row * MIN <= d.length; o += 2) {
      let k = 0; while (o + (k + 1) * L.row <= d.length && rowOk(L, d, o + k * L.row, nMoves)) k++;
      if (k > n) { n = k; at = o; }
      if (k > 1) o += (k - 1) * L.row;
    }
    let out = null;
    if (n >= MIN) {
      let learn = null;
      if (L.shards) learn = { u8: d, at: at + n * L.row, per: Math.ceil(n / 8) };
      else {
        const id = g.img.id(L.file), f = id >= 0 ? g.img.file(id) : null;
        if (f && L.per * 8 >= n && f.length >= SPECIES * L.per) learn = { u8: f, at: 0, per: L.per, id };   // read again each time: it can be edited
      }
      if (learn && learn.at + SPECIES * learn.per > learn.u8.length) learn = null;
      out = { L, d, at, n, learn };
    }
    seen.set(d, out);
    return out;
  }
  const ok = g => !!locate(g);

  // [{ k, move, tutor, cost: [red, blue, yellow, green] (Platinum) | bp (HeartGold / SoulSilver) }]
  function moves(g) {
    const t = locate(g); if (!t) return [];
    const out = [];
    for (let k = 0; k < t.n; k++) {
      const o = t.at + k * t.L.row, d = t.d;
      out.push(t.L.shards ? { k, move: u16(d, o), tutor: u32(d, o + 8), cost: [d[o + 2], d[o + 3], d[o + 4], d[o + 5]] }
        : { k, move: u16(d, o), tutor: d[o + 3], bp: d[o + 2] });
    }
    return out;
  }
  // can Pokémon sp (1-493) learn tutor move k
  function canLearn(g, sp, k) {
    const t = locate(g); if (!t || !t.learn || sp < 1 || sp > SPECIES || k < 0 || k >= t.n) return false;
    const L = t.learn, u8 = L.id != null ? g.img.file(L.id) : L.u8;
    return !!((u8[L.at + (sp - 1) * L.per + (k >> 3)] >> (k & 7)) & 1);
  }

  // ---------- writing (call inside a History step) ----------
  // overlay n's file and whether it is stored packed
  function ovFile(g, n) {
    const a = g.img.u8, t = g.img.ovt9; if (!t || !t.size) return null;
    for (let o = t.off; o + 32 <= t.off + t.size; o += 32) if (u32(a, o) === n) return { id: u32(a, o + 0x18), packed: a[o + 0x1F] & 1 };
    return null;
  }
  // the tutors' moves can be changed (Platinum: its overlay is unpacked); who can learn them (both, when found)
  const movesWritable = g => { const t = locate(g), f = t && ovFile(g, t.L.ov); return !!(f && !f.packed && t.L.shards); };
  const learnWritable = g => { const t = locate(g); return !!(t && t.learn && (t.learn.id != null || movesWritable(g))); };
  // tutor move k teaches another move
  function setMove(g, k, move) {
    const t = locate(g);
    if (!movesWritable(g)) throw new Error('HeartGold and SoulSilver keep the tutors\' moves in their packed field overlay: read only');
    if (!(k >= 0 && k < t.n) || !(move > 0 && move < (g.moveNames || []).length)) throw new Error('No such tutor move or move');
    const f = ovFile(g, t.L.ov), b = g.img.file(f.id).slice();
    w16(b, t.at + k * t.L.row, move); g.img.set(f.id, b);
  }
  // [[species, tutor move k, can learn]]: who can learn them
  function setLearn(g, list) {
    const t = locate(g); if (!learnWritable(g)) throw new Error('Who can learn the tutor moves was not found in this game');
    const L = t.learn, id = L.id != null ? L.id : ovFile(g, t.L.ov).id, b = g.img.file(id).slice();
    for (const [sp, k, on] of list) {
      if (!(sp >= 1 && sp <= SPECIES && k >= 0 && k < t.n)) continue;
      const o = L.at + (sp - 1) * L.per + (k >> 3), bit = 1 << (k & 7);
      b[o] = on ? b[o] | bit : b[o] & ~bit;
    }
    g.img.set(id, b);
  }
  const upto = g => Math.min(SPECIES, (g.monCount || SPECIES + 1) - 1);
  function learners(g, k) { const out = []; for (let s = 1; s <= upto(g); s++) if (canLearn(g, s, k)) out.push(s); return out; }
  function ofMon(g, sp) { const t = locate(g); if (!t) return []; const out = []; for (let k = 0; k < t.n; k++) if (canLearn(g, sp, k)) out.push(k); return out; }
  const tutors = g => [...new Set(moves(g).map(m => m.tutor))].sort((a, b) => a - b);
  const hasLearners = g => { const t = locate(g); return !!(t && t.learn); };

  return { SHARDS, locate, ok, moves, canLearn, learners, ofMon, tutors, hasLearners, movesWritable, learnWritable, setMove, setLearn, layout: g => LAYOUT[g.key] || null };
})();
if (typeof module !== 'undefined') module.exports = DSTutors;
