// Ember Studio DS: which map owns each cell of the region (the header table of matrix 0); also runs in node
// (tests/ds/maps.js).
//   The game reads that table at the player's cell on every step: stepping into a cell of another map loads that map's
//   events, wild Pokémon, music, weather and scripts (pokeplatinum FieldMap_ChangeZone). Only one map's events exist at
//   a time, so a cell that changes hands keeps none of the old map's people, doors, signs or triggers working: a cell is
//   given only when the old map has none in it (the filler between places, map 0, has none). The camera kind must match
//   (the game asserts it when walking from map to map). Area data (textures, buildings) is loaded once when the field
//   is entered, not per cell, so neighbours already draw each other's chunks. The cells the game changes while it runs
//   (Spring Path, Seabreak Path; Mahogany Town, Lake of Rage) change only their chunk and height, never their map.
'use strict';

const DSMapCells = (() => {
  const SIDES = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  const xy = (mx, c) => [c % mx.w, (c / mx.w) | 0];

  // what map a's events have in cell c of the region (they use the region's tiles): [{ k, i }]
  function eventsIn(M, a, c) {
    const hd = M.header(a); if (!hd || hd.events >= M.eventCount) return [];
    const mx = M.matrix(0), [cx, cz] = xy(mx, c), X = cx * 32, Z = cz * 32, E = M.events(hd.events), out = [];
    const at = (x, z) => x >= X && x < X + 32 && z >= Z && z < Z + 32;
    E.obj.forEach((o, i) => { if (at(o.x, o.z)) out.push({ k: 'obj', i }); });
    E.warp.forEach((o, i) => { if (at(o.x, o.z)) out.push({ k: 'warp', i }); });
    E.bg.forEach((o, i) => { if (at(o.x, o.z)) out.push({ k: 'bg', i }); });
    E.trig.forEach((o, i) => { if (o.x < X + 32 && o.x + Math.max(o.w, 1) > X && o.z < Z + 32 && o.z + Math.max(o.l, 1) > Z) out.push({ k: 'trig', i }); });
    return out;
  }
  const beside = (mx, c, b) => {
    const [cx, cz] = xy(mx, c);
    return SIDES.some(([dx, dz]) => { const x = cx + dx, z = cz + dz, d = z * mx.w + x; return x >= 0 && z >= 0 && x < mx.w && z < mx.h && mx.land[d] !== 0xFFFF && mx.headers[d] === b; });
  };
  // why map b cannot take cell c (a sentence), or '' when it can
  function why(M, b, c) {
    const hb = M.header(b), mx = M.matrix(0);
    if (!hb || hb.matrix !== 0 || !b) return 'This map is not on the region.';
    if (!mx.headers) return 'This region has no table of which map owns each cell.';
    if (!(c >= 0 && c < mx.w * mx.h) || mx.land[c] === 0xFFFF) return 'There is no ground here.';
    const a = mx.headers[c];
    if (a === b) return 'It is part of this map already.';
    if (!beside(mx, c, b)) return 'A map takes only a cell beside one of its own.';
    const ha = a ? M.header(a) : null;
    if (ha) {
      if (M.cells(a).length < 2) return 'It is all of ' + M.placeName(a) + '.';
      if (ha.camera !== hb.camera) return 'The two maps show the player from different cameras.';
      const n = eventsIn(M, a, c).length;
      if (n) return M.placeName(a) + ' has ' + (n === 1 ? 'a person, door, sign or trigger' : n + ' people, doors, signs or triggers') + ' here: they would stop working. Move or delete them first.';
    }
    return '';
  }
  // every cell beside map b that is not its own: [{ c, from, why }]
  function around(M, b) {
    const mx = M.matrix(0), out = [], seen = new Set();
    if (!mx.headers || !M.header(b) || M.header(b).matrix !== 0) return out;
    for (const c0 of M.cells(b)) {
      const [cx, cz] = xy(mx, c0);
      for (const [dx, dz] of SIDES) {
        const x = cx + dx, z = cz + dz, c = z * mx.w + x;
        if (x < 0 || z < 0 || x >= mx.w || z >= mx.h || seen.has(c) || mx.land[c] === 0xFFFF || mx.headers[c] === b) continue;
        seen.add(c); out.push({ c, from: mx.headers[c], why: why(M, b, c) });
      }
    }
    return out;
  }
  // map b takes cell c (call inside a History step) -> the map it was part of
  function take(M, b, c) {
    const w = why(M, b, c); if (w) throw new Error(w);
    const mx = M.matrix(0), from = mx.headers[c], m2 = Object.assign({}, mx, { headers: mx.headers.slice() });
    m2.headers[c] = b; M.setMatrix(0, m2);
    return from;
  }

  return { eventsIn, why, around, take };
})();

if (typeof module !== 'undefined') module.exports = DSMapCells;
