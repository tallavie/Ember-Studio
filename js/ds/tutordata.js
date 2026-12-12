// Ember Studio DS: the move tutors, read only. Each game keeps its tutors' moves in its field overlay, as one table:
//   Platinum: overlay 5, rows of 12 bytes: u16 move, u8 x4 the shards it costs (in the order of the shard items, Red,
//             Blue, Yellow, Green: assumed, not seen in the game), u16 0, u32 which tutor teaches it (0, 1, 2).
//             Who can learn each move follows the table: ceil(n/8) bytes a Pokémon (one bit a move), from #1.
//   HeartGold / SoulSilver: overlay 1 (packed), rows of 4 bytes: u16 move, u8 its cost in Battle Points, u8 which
//             tutor (3 is the Headbutt tutor, free). Who can learn them: fielddata/wazaoshie/waza_oshie.bin, 8 bytes a
//             Pokémon from #1.
// The table is found by its shape (the longest run of such rows), not by its address or its moves, so a hack that
// moved it or changed its moves is still read. Only Pokémon #1-#493 (the rows past them, eggs and forms, are not
// mapped yet). Nothing here writes.
'use strict';

const DSTutors = (() => {
  const u16 = (a, o) => a[o] | a[o + 1] << 8;
  const u32 = (a, o) => (a[o] | a[o + 1] << 8 | a[o + 2] << 16 | a[o + 3] << 24) >>> 0;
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
        if (f && L.per * 8 >= n && f.length >= SPECIES * L.per) learn = { u8: f, at: 0, per: L.per };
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
    const L = t.learn; return !!((L.u8[L.at + (sp - 1) * L.per + (k >> 3)] >> (k & 7)) & 1);
  }
  const upto = g => Math.min(SPECIES, (g.monCount || SPECIES + 1) - 1);
  function learners(g, k) { const out = []; for (let s = 1; s <= upto(g); s++) if (canLearn(g, s, k)) out.push(s); return out; }
  function ofMon(g, sp) { const t = locate(g); if (!t) return []; const out = []; for (let k = 0; k < t.n; k++) if (canLearn(g, sp, k)) out.push(k); return out; }
  const tutors = g => [...new Set(moves(g).map(m => m.tutor))].sort((a, b) => a - b);
  const hasLearners = g => { const t = locate(g); return !!(t && t.learn); };

  return { SHARDS, locate, ok, moves, canLearn, learners, ofMon, tutors, hasLearners, layout: g => LAYOUT[g.key] || null };
})();
if (typeof module !== 'undefined') module.exports = DSTutors;
