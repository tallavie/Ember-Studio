// Stamps (prefabs): whole pieces of a map - a house with its door, a Pokémon Center, a fountain - placed with one click
// in the world view (js/world.js does the placing; doors and the copied inside are done there, inside one undo step).
// Where stamps come from:
//  - the game itself: every outdoor door of a town is followed to the building around it (the blocked cells above the
//    door whose blocks are mostly seen near doors), neighbours that touch are told apart by the buildings found alone,
//    and equal buildings are counted once;
//  - the user: a copied area (right drag on the world) saved with a name; cells can be left out (a mask);
//  - a file: stamps shared between users (.json, the blocks of the base game's tilesets; a stamp whose blocks look
//    different in a map is marked, nothing is guessed).
// Whether a stamp fits a map is decided per block: the block must look the same in that map's tilesets.
'use strict';
const Prefabs = (() => {
  const LS = 'ember-prefabs';
  const R = () => App.rom, G = () => App.game;
  const code = () => { const u = R().u8; return String.fromCharCode(u[0xAC], u[0xAD], u[0xAE], u[0xAF]); };
  const outdoor = hd => [1, 2, 3, 6].includes(R().u8[hd + 23]);
  const town = hd => [1, 2].includes(R().u8[hd + 23]);
  // the Pokémon Center / Mart interiors the editor copies for new cities (js/world.js): a door into a map with the same
  // layout is a Center / a Mart
  const CHAIN = { BPRE: { pc: [5, 4], mart: [6, 3] }, BPGE: { pc: [5, 4], mart: [6, 3] }, BPEE: { pc: [2, 2], mart: [2, 4] } };

  // ---------- how a block looks (for "does this stamp fit that map") ----------
  const looks = new Map(); let looksFor = -1;
  function look(m, id) {
    if (looksFor !== App.romVersion) { looks.clear(); looksFor = App.romVersion; }
    const k = m.prim.off + ':' + m.sec.off + ':' + id;
    if (looks.has(k)) return looks.get(k);
    const d = MapsTab.api.metatileCanvas(m, id).getContext('2d').getImageData(0, 0, 16, 16).data;
    let x = 0x811C9DC5;
    for (let i = 0; i < d.length; i += 4) { x = Math.imul(x ^ (d[i + 3] ? (d[i] << 16 | d[i + 1] << 8 | d[i + 2]) : 0x1000000), 0x01000193) >>> 0; }
    const v = x.toString(36); looks.set(k, v); return v;
  }
  const usedIds = st => [...new Set(st.cells.flat().filter(v => v != null).map(v => v & 0x3FF))];
  function lookOf(st, m) { const o = {}; for (const id of usedIds(st)) o[id] = look(m, id); return o; }
  // how many of the stamp's blocks look different in map m (0 = it fits)
  function misfit(st, m) { let n = 0; for (const id of usedIds(st)) if (st.look && st.look[id] && st.look[id] !== look(m, id)) n++; return n; }

  // ---------- the stamps of the game ----------
  let harvested = null, harvestedFor = -1;
  function readMaps() {
    const r = R(), g = G(), out = [];
    g.mapGroups.forEach((ms, gi) => ms.forEach((hd, mi) => {
      if (!outdoor(hd)) return;
      const lay = r.ptr(hd), ev = r.ptr(hd + 4); if (lay < 0) return;
      const w = r.r32(lay), h = r.r32(lay + 4), bl = r.ptr(lay + 12); if (bl < 0 || w > 255 || h > 255) return;
      const cells = new Array(w * h); for (let i = 0; i < w * h; i++) cells[i] = r.r16(bl + i * 2);
      const doors = [];
      if (ev >= 0) { const nw = r.u8[ev + 1], wp = r.ptr(ev + 8); if (wp >= 0) for (let i = 0; i < nw; i++) { const o = wp + i * 8; doors.push({ x: r.s16(o), y: r.s16(o + 2), elev: r.u8[o + 4], w: r.u8[o + 5], n: r.u8[o + 6], g: r.u8[o + 7], idx: i }); } }
      out.push({ gi, mi, hd, w, h, cells, doors, prim: r.ptr(lay + 16), sec: r.ptr(lay + 20) });
    }));
    return out;
  }
  function harvest() {
    if (harvested && harvestedFor === App.romVersion) return harvested;
    const r = R(), g = G(), P = g.primaryMetatiles, maps = readMaps();
    const K = (m, v) => { const id = v & 0x3FF; return id < P ? id : m.sec + ':' + id; };
    // a block is part of buildings when at least half of its uses are in the area above some door
    const tot = new Map(), near = new Map();
    for (const m of maps) {
      const nd = new Set();
      for (const d of m.doors) for (let y = d.y - 7; y <= d.y; y++) for (let x = d.x - 6; x <= d.x + 6; x++) if (x >= 0 && y >= 0 && x < m.w && y < m.h) nd.add(y * m.w + x);
      m.cells.forEach((v, i) => { const k = K(m, v); tot.set(k, (tot.get(k) || 0) + 1); if (nd.has(i)) near.set(k, (near.get(k) || 0) + 1); });
    }
    const bish = (m, v) => (near.get(K(m, v)) || 0) * 2 >= tot.get(K(m, v));
    const blocked = v => (v >> 10) & 3;
    const regions = [];
    for (const m of maps) {
      if (!town(m.hd)) continue;
      const done = new Set();
      for (const d of m.doors) {
        if (d.x < 0 || d.y < 0 || d.x >= m.w || d.y >= m.h || done.has(d.y * m.w + d.x)) continue;
        const ok = (X, Y) => X >= 0 && Y >= 0 && X < m.w && Y < m.h && Y <= d.y && Math.abs(X - d.x) <= 9 && d.y - Y <= 10;
        const isDoor = (X, Y) => m.doors.some(e => e.x === X && e.y === Y);
        const seen = new Set([d.y * m.w + d.x]), q = [[d.x, d.y]];
        while (q.length) {
          const [x, y] = q.pop();
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
            const X = x + dx, Y = y + dy; if (!ok(X, Y)) continue;
            const i = Y * m.w + X; if (seen.has(i)) continue;
            const v = m.cells[i]; if (!bish(m, v) || !(blocked(v) || isDoor(X, Y))) continue;
            seen.add(i); q.push([X, Y]);
          }
        }
        // the roof's top rows: walkable building blocks right above the blocked part (the player walks behind them)
        for (const i of [...seen]) { const X = i % m.w; let Y = Math.floor(i / m.w) - 1;
          for (let k = 0; k < 2 && ok(X, Y); k++, Y--) { const j = Y * m.w + X; if (seen.has(j)) continue; if (!bish(m, m.cells[j]) || blocked(m.cells[j])) break; seen.add(j); } }
        const doors = m.doors.filter(e => seen.has(e.y * m.w + e.x)); doors.forEach(e => done.add(e.y * m.w + e.x));
        if (seen.size < 6) continue;                                    // a door in a wall, a cave mouth: not a building
        regions.push({ m, seen, doors, targets: new Set(doors.map(e => e.g + '.' + e.n)).size });
      }
    }
    const toStamp = (m, cellSet, doors) => {
      const xs = [...cellSet].map(i => i % m.w), ys = [...cellSet].map(i => Math.floor(i / m.w));
      const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 + 1, h = Math.max(...ys) - y0 + 1;
      const cells = Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => cellSet.has((y0 + j) * m.w + x0 + i) ? m.cells[(y0 + j) * m.w + x0 + i] : null));
      return { w, h, cells, x0, y0, doors: doors.map(e => ({ x: e.x - x0, y: e.y - y0, elev: e.elev, g: e.g, n: e.n, w: e.w, idx: e.idx })), m };
    };
    // two buildings that touch are cut apart along a line where the blocks on the two sides meet only rarely: a wall of a
    // Pokémon Center is next to the same wall in every town, but next to this town's house only here
    const pairH = new Map(), pairV = new Map();
    for (const m of maps) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const a = K(m, m.cells[y * m.w + x]);
      if (x + 1 < m.w) { const k = a + '>' + K(m, m.cells[y * m.w + x + 1]); pairH.set(k, (pairH.get(k) || 0) + 1); }
      if (y + 1 < m.h) { const k = a + 'v' + K(m, m.cells[(y + 1) * m.w + x]); pairV.set(k, (pairV.get(k) || 0) + 1); }
    }
    const loose = (m, a, b, pairs, sep) => { const ka = K(m, a), kb = K(m, b); return (pairs.get(ka + sep + kb) || 0) * 2 < Math.max(tot.get(ka), tot.get(kb)); };
    const parts = [];
    for (const rg of regions) {
      const m = rg.m, d = rg.doors[0], S0 = rg.seen;
      const xs = [...S0].map(i => i % m.w), ys = [...S0].map(i => Math.floor(i / m.w));
      const bx0 = Math.min(...xs), by0 = Math.min(...ys), bx1 = Math.max(...xs), by1 = Math.max(...ys);
      const cutX = new Set(), cutY = new Set();
      for (let c = bx0; c < bx1; c++) { let n = 0, all = true; for (let y = by0; y <= by1; y++) { const i = y * m.w + c; if (S0.has(i) && S0.has(i + 1)) { n++; if (!loose(m, m.cells[i], m.cells[i + 1], pairH, '>')) { all = false; break; } } } if (all && n >= 2) cutX.add(c); }
      for (let r = by0; r < by1; r++) { let n = 0, all = true; for (let x = bx0; x <= bx1; x++) { const i = r * m.w + x; if (S0.has(i) && S0.has(i + m.w)) { n++; if (!loose(m, m.cells[i], m.cells[i + m.w], pairV, 'v')) { all = false; break; } } } if (all && n >= 2 && r < d.y) cutY.add(r); }
      const comp = new Set([d.y * m.w + d.x]), q = [d.y * m.w + d.x];
      while (q.length) {
        const c = q.pop(), x = c % m.w, y = Math.floor(c / m.w);
        const nbs = [[x - 1, y, cutX.has(x - 1)], [x + 1, y, cutX.has(x)], [x, y - 1, cutY.has(y - 1)], [x, y + 1, cutY.has(y)]];
        for (const [X, Y, cut] of nbs) { const j = Y * m.w + X; if (cut || X < 0 || X >= m.w || !S0.has(j) || comp.has(j)) continue; comp.add(j); q.push(j); }
      }
      if (comp.size < 6) continue;
      parts.push(toStamp(m, comp, rg.doors.filter(e => comp.has(e.y * m.w + e.x))));
    }
    // equal buildings are one stamp: equal by how their solid part looks (a Pokémon Center is drawn with each town's own
    // tileset, and the top row of its roof mixes with what is behind it); the most common full picture is shown, and one
    // version per pair of tilesets is kept, so the one whose blocks fit the map it goes on can be used
    const groups = new Map();
    for (const st of parts) {
      const map = MapsTab.api.loadMap(st.m.gi, st.m.mi), L = v => look(map, v & 0x3FF) + '/' + (v >> 10);
      const solid = [], full = [];
      st.cells.forEach((row, j) => row.forEach((v, i) => { if (v == null) return; full.push(i + ',' + j + '=' + L(v)); if ((v >> 10) & 3) solid.push(i + ',' + j + '=' + L(v)); }));
      const sx = Math.min(...solid.map(t => +t.split(',')[0])), sy = Math.min(...solid.map(t => +t.split(',')[1].split('=')[0]));
      const core = solid.map(t => { const [p, rest] = t.split('='), [i, j] = p.split(',').map(Number); return (i - sx) + ',' + (j - sy) + '=' + rest; }).join(' ') + '|' + st.doors.map(e => (e.x - sx) + ',' + (e.y - sy)).join(' ');
      if (!groups.has(core)) groups.set(core, []);
      groups.get(core).push({ st, map, full: st.w + 'x' + st.h + full.join(' ') });
    }
    // a building that is a more common one plus a piece of its neighbour is that building
    const byDoor = list => { const e = list[0], d = e.st.doors[0], o = new Map();
      e.st.cells.forEach((row, j) => row.forEach((v, i) => { if (v != null && (v >> 10) & 3) o.set((i - d.x) + ',' + (j - d.y), look(e.map, v & 0x3FF) + '/' + (v >> 10)); })); return o; };
    const G2 = [...groups.values()].map(list => ({ list, core: byDoor(list) }));
    for (const A of G2) for (const B of G2) {
      if (A === B || A.list.length >= B.list.length || B.core.size >= A.core.size || A.into) continue;
      if ([...B.core].every(([k, v]) => A.core.get(k) === v)) A.into = B;
    }
    for (const A of G2) if (A.into) { let B = A.into; while (B.into) B = B.into; B.extra = (B.extra || 0) + A.list.length; }
    const out = [];
    for (const { list, into, extra } of G2) {
      if (into) continue;
      // the picture shown: the version whose extra cells (the roof's top row...) other copies agree on, with the
      // fewest cells that only it has (a piece of its own town)
      const rel = e => { const d = e.st.doors[0], o = []; e.st.cells.forEach((row, j) => row.forEach((v, i) => { if (v != null && !((v >> 10) & 3)) o.push((i - d.x) + ',' + (j - d.y) + '=' + look(e.map, v & 0x3FF)); })); return o; };
      const agree = new Map(); list.forEach(e => new Set(rel(e)).forEach(t => agree.set(t, (agree.get(t) || 0) + 1)));
      const score = e => rel(e).reduce((a, t) => a + (agree.get(t) >= 2 || list.length === 1 ? 1 : -2), 0);
      const best = list.slice().sort((a, b) => score(b) - score(a))[0];
      const s = finish(best.st, best.map); s.count = list.length + (extra || 0);
      for (const e of list) if (e !== best && !s.variants.some(v => v.m.sec === e.st.m.sec && v.m.prim === e.st.m.prim)) s.variants.push(variant(e.st, e.map));
      out.push(s);
    }
    const rank = k => ({ pc: 0, mart: 1 })[k] ?? 2;
    out.sort((a, b) => rank(a.kind) - rank(b.kind) || b.count - a.count || b.w * b.h - a.w * a.h);
    harvested = out; harvestedFor = App.romVersion;
    return out;
  }
  // one version of a stamp: the cells as they are in one map (its block numbers belong to that map's tilesets)
  function variant(st, map) {
    const v = { k: st.m.gi + '.' + st.m.mi, x: st.x0, y: st.y0, cells: st.cells, doors: st.doors, m: st.m };
    v.look = lookOf(v, map); return v;
  }
  function finish(st, map) {
    const r = R(), g = G(), m = st.m, ch = CHAIN[code()] || CHAIN.BPRE;
    const layId = (gg, nn) => { const hd = (g.mapGroups[gg] || [])[nn]; return hd ? r.r16(hd + 18) : -1; };
    const d0 = st.doors[0];
    const kind = !d0 ? 'piece' : layId(d0.g, d0.n) === layId(...ch.pc) ? 'pc' : layId(d0.g, d0.n) === layId(...ch.mart) ? 'mart' : 'house';
    const place = Game.mapName(r, g, r.u8[m.hd + 20]);
    const v = variant(st, map);
    return { id: 'game:' + v.k + ':' + st.x0 + ',' + st.y0, from: 'game', kind, place, count: 1,
      name: kind === 'pc' ? T('Pokémon Center') : kind === 'mart' ? T('Poké Mart') : Tf('Building in {place}', { place }),
      w: st.w, h: st.h, cells: st.cells, doors: st.doors, src: { k: v.k, x: st.x0, y: st.y0 }, look: v.look, game: code(), variants: [v] };
  }
  // the version of a stamp to use on map m: one whose blocks look right there, else the first
  function forMap(st, m) {
    const vs = st.variants || [{ k: st.src && st.src.k, x: st.src && st.src.x, y: st.src && st.src.y, cells: st.cells, doors: st.doors, look: st.look }];
    const best = vs.map(v => ({ v, bad: misfit(v, m) })).sort((a, b) => a.bad - b.bad)[0];
    return Object.assign({}, st, { cells: best.v.cells, doors: best.v.doors, look: best.v.look, src: { k: best.v.k, x: best.v.x, y: best.v.y }, bad: best.bad });
  }

  // ---------- the user's own stamps ----------
  function mine() { try { return (JSON.parse(localStorage.getItem(LS) || '[]') || []).filter(s => !s.game || s.game.slice(0, 3) === code().slice(0, 3) || s.game === code()); } catch (e) { return []; } }
  function all() { try { return JSON.parse(localStorage.getItem(LS) || '[]') || []; } catch (e) { return []; } }
  function store(list) { localStorage.setItem(LS, JSON.stringify(list)); }
  // a stamp from a brush (js/world.js): cells (null = left out), the doors inside it, the map it came from
  function save(name, cells, doors, srcKey, srcX, srcY) {
    const [gi, mi] = srcKey.split('.').map(Number), map = MapsTab.api.loadMap(gi, mi);
    const s = { id: 'my:' + Date.now().toString(36), from: 'mine', kind: doors && doors.length ? 'house' : 'piece', name: name || T('My stamp'), count: 1,
      w: cells[0].length, h: cells.length, cells, doors: doors || [], src: { k: srcKey, x: srcX, y: srcY }, game: code() };
    s.look = lookOf(s, map);
    const l = all(); l.push(s); store(l); return s;
  }
  function remove(id) { store(all().filter(s => s.id !== id)); }
  function rename(id, name) { const l = all(), s = l.find(q => q.id === id); if (s) { s.name = name; store(l); } }
  function exportFile(list) {
    const data = { format: 'ember-stamps', version: 1, game: code(), stamps: list.map(s => { const c = Object.assign({}, s); delete c.m; return c; }) };
    download(JSON.stringify(data), 'stamps.json', 'application/json');
  }
  async function importFile(file) {
    const d = JSON.parse(await file.text());
    if (!d || d.format !== 'ember-stamps' || !Array.isArray(d.stamps)) throw new Error(T('This is not a stamps file'));
    const l = all(), have = new Set(l.map(s => s.id)); let n = 0;
    for (const s of d.stamps) { if (!s.cells || !s.w || !s.h) continue; const c = Object.assign({}, s, { from: 'mine', game: s.game || d.game }); if (have.has(c.id)) c.id = 'my:' + Date.now().toString(36) + n; l.push(c); n++; }
    store(l); return n;
  }

  // ---------- a small picture of a stamp (drawn with map m's tilesets, or the map it came from) ----------
  function thumb(st, m, scale) {
    let mm = m;
    if (st.from === 'game' && st.src) { const [gi, mi] = st.src.k.split('.').map(Number); if ((G().mapGroups[gi] || [])[mi]) mm = MapsTab.api.loadMap(gi, mi); }
    const s = scale || 1, cv = h('canvas', { class: 'pixel', width: st.w * 16, height: st.h * 16, style: { width: st.w * 16 * s + 'px' } }), c = cv.getContext('2d');
    st.cells.forEach((row, j) => row.forEach((v, i) => { if (v != null) c.drawImage(MapsTab.api.metatileCanvas(mm, v & 0x3FF), i * 16, j * 16); }));
    return cv;
  }

  return { harvest, forMap, mine, save, remove, rename, exportFile, importFile, thumb, misfit, look, lookOf, reset: () => { harvested = null; looks.clear(); } };
})();
