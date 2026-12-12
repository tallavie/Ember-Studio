// node tests/ds/maprender.js [rom.nds...] : the map pictures (js/ds/nitro.js, js/ds/maprender.js).
// Without a ROM: every texture format decodes a hand-made texture to the right colours, and the rasterizer fills,
// hides and blends as it should. With ROMs: every texture set, every chunk model and every building model of the game
// reads to the end (no command left unknown), every chunk of the region finds all its textures, and the chunks drawn
// cover their 32×32 tiles; every chunk of every map (towns, rooms, caves) finds its textures; every person whose look the
// game's table knows has a sprite. Nothing from a ROM is written anywhere.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..', 'js', 'ds');
const NDS = require(path.join(root, 'nds.js')), DSText = require(path.join(root, 'text.js'));
global.NDS = NDS; global.DSText = DSText;
const DSGame = require(path.join(root, 'game.js'));
const DSMaps = require(path.join(root, 'mapdata.js')); global.DSMaps = DSMaps;
const Nitro = require(path.join(root, 'nitro.js')); global.Nitro = Nitro;
const R = require(path.join(root, 'maprender.js'));
global.BLZ = require(path.join(root, 'blz.js'));
const DSGfx = require(path.join(root, 'gfx.js')), SP = require(path.join(root, 'mapsprites.js'));   // the one overworld reader (ds-mons)

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('  FAIL ' + what); } return ok; };

// ---------- textures, by hand ----------
{
  // a TEX0 laid out by hand: palette (4 colours: clear-ish black, red, green, blue), then the texel data
  const a = new Uint8Array(256), w16 = (o, v) => { a[o] = v & 255; a[o + 1] = v >> 8; };
  const RED = 31, GREEN = 31 << 5, BLUE = 31 << 10;
  [0, RED, GREEN, BLUE].forEach((c, i) => w16(i * 2, c));
  const T = (fmt, c0, data, w = 8, h = 8) => {
    a.fill(0, 64); data.forEach((v, i) => { a[64 + i] = v; });
    const x = { name: 't', off: 0, w, h, fmt, c0 };
    return { a, tex: [x], pal: [{ name: 'p', off: 0 }], data: 64, cdata: 64, cidx: 160, pdata: 0, texBy: new Map([['t', 0]]), palBy: new Map([['p', 0]]) };
  };
  const px = (d, i) => [d.px[i] & 255, (d.px[i] >>> 8) & 255, (d.px[i] >>> 16) & 255, d.px[i] >>> 24];
  const is = (got, want) => got.every((v, i) => Math.abs(v - want[i]) <= 1);
  // 4 colours: 2 bits a texel, the first texel in the low bits; colour 0 clear when asked
  let d = Nitro.decode(T(2, true, [0b11100100]), 0, 0);
  check(is(px(d, 0), [0, 0, 0, 0]) && is(px(d, 1), [255, 0, 0, 255]) && is(px(d, 2), [0, 255, 0, 255]) && is(px(d, 3), [0, 0, 255, 255]) && d.alpha === 'cut', '4-colour texels');
  d = Nitro.decode(T(2, false, [0]), 0, 0); check(is(px(d, 0), [0, 0, 0, 255]) && d.alpha === 'none', '4-colour: colour 0 shown when not marked clear');
  d = Nitro.decode(T(3, false, [0x21, 0x03]), 0, 0); check(is(px(d, 0), [255, 0, 0, 255]) && is(px(d, 1), [0, 255, 0, 255]) && is(px(d, 2), [0, 0, 255, 255]), '16 colours: low nibble first');
  d = Nitro.decode(T(4, false, [2, 3]), 0, 0); check(is(px(d, 0), [0, 255, 0, 255]) && is(px(d, 1), [0, 0, 255, 255]), '256 colours');
  d = Nitro.decode(T(1, false, [1 | (7 << 5), 2 | (3 << 5)]), 0, 0); check(is(px(d, 0), [255, 0, 0, 255]) && is(px(d, 1), [0, 255, 0, Math.round(13 * 255 / 31)]) && d.alpha === 'blend', 'A3I5: alpha 3 bits made 5');
  d = Nitro.decode(T(6, false, [3 | (31 << 3), 1 | (16 << 3)]), 0, 0); check(is(px(d, 0), [0, 0, 255, 255]) && is(px(d, 1), [255, 0, 0, Math.round(16 * 255 / 31)]), 'A5I3');
  d = Nitro.decode(T(7, false, [0x1F, 0x80, 0xE0, 0x03]), 0, null); check(is(px(d, 0), [255, 0, 0, 255]) && is(px(d, 1), [0, 0, 0, 0]), 'direct colour: bit 15 shows it');
  // 4×4 blocks: one block, mode 3 (two colours and two mixes), texel k = 2 bits at 2k
  const t5 = T(5, false, [0b11100100, 0, 0, 0], 4, 4); a[160] = 1; a[161] = 0xC0;        // palette at 1×4 bytes = colours 2, 3; mode 3
  d = Nitro.decode(t5, 0, 0);
  check(is(px(d, 0), [0, 255, 0, 255]) && is(px(d, 1), [0, 0, 255, 255]) && is(px(d, 2), [0, (19 << 3) | (19 >> 2), (11 << 3) | (11 >> 2), 255]), '4×4 blocks: mode 3 mixes 5:3');
}

// ---------- the rasterizer, by hand ----------
{
  const V = { ppu: 1, k: 0, X0: 0, Z0: 0 };
  const mesh = (tris, mat = 0) => ({ pos: new Float32Array(tris.flat(2)), uv: new Float32Array(tris.length * 6), col: new Float32Array(tris.length * 9).fill(1), mat: new Uint16Array(tris.length).fill(mat), n: tris.length });
  const solid = { texture: null, alpha: 31, front: true, back: true }, half = { texture: null, alpha: 15, front: true, back: true };
  // a square of two triangles at height 0, 4 by 4 pixels: 16 pixels exactly (shared edges drawn once or twice, never left out)
  let B = R.target(8, 8);
  R.drawMesh(B, mesh([[[0, 0, 0], [4, 0, 0], [4, 0, 4]], [[0, 0, 0], [4, 0, 4], [0, 0, 4]]]), [solid], 0, 0, 0, V, 0);
  check([...B.px].filter(c => c >>> 24 === 255).length === 16, 'two triangles fill their square, no holes');
  // the nearer (higher) one wins whatever the order; a see-through one blends over and leaves the depth
  B = R.target(4, 4);
  const sq = y => [[[0, y, 0], [4, y, 0], [4, y, 4]], [[0, y, 0], [4, y, 4], [0, y, 4]]];
  const red = { ...solid }, blue = { ...solid };
  const m1 = mesh(sq(5)), m2 = mesh(sq(1));
  m1.col.fill(0); for (let i = 0; i < m1.col.length; i += 3) m1.col[i] = 1;          // red, high
  m2.col.fill(0); for (let i = 2; i < m2.col.length; i += 3) m2.col[i] = 1;          // blue, low, drawn after
  R.drawMesh(B, m1, [red], 0, 0, 0, V, 0); R.drawMesh(B, m2, [blue], 0, 0, 0, V, 0);
  check((B.px[5] & 255) === 255 && ((B.px[5] >>> 16) & 255) === 0, 'the higher one covers the lower one drawn after it');
  const m3 = mesh(sq(9)); m3.col.fill(1);
  R.drawMesh(B, m3, [half], 0, 0, 0, V, 1);
  check((B.px[5] & 255) === 255 && ((B.px[5] >>> 8) & 255) > 100 && ((B.px[5] >>> 8) & 255) < 140, 'a half see-through white over red: pink');
  // only the front shown: the same square turned over is not drawn
  B = R.target(4, 4);
  R.drawMesh(B, mesh([[[0, 0, 0], [4, 0, 4], [4, 0, 0]], [[0, 0, 0], [0, 0, 4], [4, 0, 4]]]), [{ ...solid, back: false }], 0, 0, 0, V, 0);
  const B2 = R.target(4, 4);
  R.drawMesh(B2, mesh([[[0, 0, 0], [4, 0, 0], [4, 0, 4]], [[0, 0, 0], [4, 0, 4], [0, 0, 4]]]), [{ ...solid, back: false }], 0, 0, 0, V, 0);
  check(([...B.px].some(c => c) ? 1 : 0) + ([...B2.px].some(c => c) ? 1 : 0) === 1, 'a polygon shown from the front only is drawn one way round and not the other');
  // slanted: a pixel 4 high lands k×4 further north
  B = R.target(8, 12);
  R.drawMesh(B, mesh([[[0, 4, 4], [4, 4, 4], [4, 4, 8]], [[0, 4, 4], [4, 4, 8], [0, 4, 8]]]), [solid], 0, 0, 0, { ppu: 1, k: 0.5, X0: 0, Z0: 0 }, 0);
  check(B.px[2 * 8 + 1] >>> 24 === 255 && !(B.px[1 * 8 + 1] >>> 24) && B.px[5 * 8 + 1] >>> 24 === 255 && !(B.px[6 * 8 + 1] >>> 24), 'slanted: height 4 at k = 0.5 moves the square 2 north');
}
// ---------- the ground's height (BDHC), by hand: one plate over the west half, sloping up 1 in 2 to the east ----------
{
  const pts = [[-256, -256], [0, 256]], n = [-0.4472, 0.8944, 0], d = 0;
  const b = new Uint8Array(16 + 16 + 12 + 4 + 8), dv = new DataView(b.buffer);
  b.set([0x42, 0x44, 0x48, 0x43]); [2, 1, 1, 1, 0, 0].forEach((v, i) => dv.setUint16(4 + i * 2, v, true));
  pts.forEach(([x, z], i) => { dv.setInt32(16 + i * 8, x * 4096, true); dv.setInt32(20 + i * 8, z * 4096, true); });
  n.forEach((v, i) => dv.setInt32(32 + i * 4, Math.round(v * 4096), true)); dv.setInt32(44, d, true);
  [0, 1, 0, 0].forEach((v, i) => dv.setUint16(48 + i * 2, v, true));
  const g = R.ground(b), at = (tx, tz) => g[tz * 32 + tx];
  check(Math.abs(at(0, 0) - (-124)) < 0.5 && Math.abs(at(15, 31) - (-4)) < 0.5 && Number.isNaN(at(16, 0)), `the ground's height from a plate (west edge ${at(0, 0)}, middle ${at(15, 31)}, east half ${at(16, 0)})`);
}
console.log(fails ? 'textures, rasterizer and ground: ' + fails + ' failed' : 'textures, rasterizer and ground height (by hand): good');

// ---------- with ROMs ----------
for (const f of process.argv.slice(2)) {
  const t0 = Date.now();
  const img = new NDS.Image(fs.readFileSync(f), path.basename(f));
  const g = DSGame.detect(img), M = DSMaps.of(g), RR = R.of(M), F = R.FILES[M.kind];
  console.log(`== ${g.name} (${img.code})`);
  // every texture set and model file the maps use
  let sets = 0, texs = 0, fmt5 = 0;
  for (const k of ['mapTex', 'bmTex']) for (const b of RR.arc(k)) {
    const T = Nitro.btx(b); if (!T) continue; sets++;
    T.tex.forEach((t, i) => { if (t.fmt === 5 || t.fmt === 7) fmt5++; const pk = T.palBy.has(t.name + '_pl') ? t.name + '_pl' : T.pal.length ? 0 : null; check(Nitro.decode(T, i, pk), `${k}: texture ${t.name} decodes`); texs++; });
  }
  check(!fmt5, 'no 4×4 or direct-colour texture in the map sets (the decoder for them is only tested by hand)');
  let models = 0, odd = 0, tris = 0;
  for (let l = 0; l < M.landCount; l++) { const B = Nitro.bmd(M.land(l).model); for (const md of B.models) { const me = Nitro.mesh(md); models++; tris += me.n; if (me.odd) odd++; } }
  for (const k of F.bmRoom ? ['bm', 'bmRoom'] : ['bm']) for (const b of RR.arc(k)) { if (!b || b.length < 16) continue; const B = Nitro.bmd(b); for (const md of B.models) { const me = Nitro.mesh(md); models++; if (me.odd) odd++; } }
  check(!odd, `${odd} models with a command not read`);
  console.log(`  ${sets} texture sets (${texs} textures) decode; ${models} models read to the end (${M.landCount} chunks, ${tris} triangles in their ground)`);
  // the region: every chunk finds its textures (with the neighbours' area for the filler chunks), and covers its square
  const mx = M.matrix(0); let cells = 0, missing = 0, low = [];
  const done = new Map();
  for (let c = 0; c < mx.w * mx.h; c++) {
    const l = mx.land[c]; if (l === 0xFFFF) continue; cells++;
    const a = RR.areaFor(0, c, mx.headers[c]), key = l + ':' + a;
    if (done.has(key)) continue;
    const r = RR.render(l, a, { k: 0, ppu: 0.25, nocache: true });
    missing += r.missing;
    let n = 0; for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) if (r.px[(r.oy + y) * r.w + r.ox + x] >>> 24) n++;
    done.set(key, n / 16384);
    if (n / 16384 < 0.97) low.push(l + ' ' + Math.round(n / 163.84) + '%');
  }
  check(!missing, `${missing} textures not found on the region`);
  const cov = [...done.values()], mean = cov.reduce((s, v) => s + v, 0) / cov.length;
  check(mean > 0.99 && low.length <= 3, `the region's chunks cover their squares (mean ${(mean * 100).toFixed(1)}%, under 97%: ${low.join(', ') || 'none'})`);
  console.log(`  region: ${cells} cells, ${done.size} chunk pictures, every texture found, mean cover ${(mean * 100).toFixed(1)}%${low.length ? ' (under 97%: ' + low.join(', ') + ')' : ''} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // every map: each chunk of its matrix, with the area the editor gives it, finds every texture its ground names
  const t1 = Date.now(); let pairs = new Set(), miss = [], none = [];
  for (const hd of M.headers()) {
    if (hd.matrix >= M.matrixCount) continue;
    const mx = M.matrix(hd.matrix);
    for (let c = 0; c < mx.w * mx.h; c++) {
      const l = mx.land[c]; if (l === 0xFFFF || l >= M.landCount) continue;
      if (mx.headers && mx.headers[c] !== hd.i) continue;            // a region cell is checked with its own map
      const a = RR.areaFor(hd.matrix, c, mx.headers ? mx.headers[c] : hd.i), key = l + ':' + a;
      if (pairs.has(key)) continue; pairs.add(key);
      const names = RR.chunkMats(l), cover = x => { const A = RR.area(x), T = A && RR.set('mapTex', A.tex); return T ? names.filter(n => T.texBy.has(n)).length : -1; };
      const got = cover(a);
      if (got === names.length) continue;
      let most = got; for (let x = 0; x < RR.arc('area').length; x++) most = Math.max(most, cover(x));
      if (most > got) miss.push(`${hd.id} land ${l} area ${a}: ${got} of ${names.length}, another area has ${most}`);
      else none.push(`${hd.id} ${names.length - got}`);
    }
  }
  check(!miss.length, `${miss.length} chunks drawn with a texture set when another has more of their textures: ${miss.slice(0, 6).join('; ')}`);
  console.log(`  every map: ${pairs.size} chunk and area pairs, each with the set that has the most of its textures; ${none.length} name a texture no set holds (${none.join(', ')}) · ${((Date.now() - t1) / 1000).toFixed(1)} s`);
  // the ground's height: every chunk's BDHC reads; Platinum's Twinleaf Town stands at 16, its pond at 8
  let grounds = 0, flatless = 0;
  for (let l = 0; l < M.landCount; l++) { const g0 = RR.ground(l); grounds++; if (![...g0].some(v => v === v)) flatless++; }
  if (M.kind === 'pt') { const g0 = RR.ground(0); check(g0[5 * 32 + 16] === 16 && g0[29 * 32 + 15] === 8, `Twinleaf's ground ${g0[5 * 32 + 16]}, its pond ${g0[29 * 32 + 15]}`); }
  check(flatless < M.landCount * 0.1, `${flatless} of ${M.landCount} chunks without a height anywhere`);
  console.log(`  ground heights: ${grounds} chunks read, ${flatless} without any plate`);
  // the people: the game's table is found; every person whose id it knows draws, unless the member is a 3D model
  const OT = DSGfx.owTable(g), OG = DSGfx.GAMES[g.key].ow; let people = 0, drawn = 0, model3d = 0; const unknown = new Map(), bad = [];
  check(OT && OT.map.size > 400, `the overworld table (${OT ? OT.map.size : 0} ids) is found`);
  const arc = NDS.NARC.parse(img.file(OG.arc)).files;
  for (let i = 0; i < M.eventCount; i++) for (const e of M.events(i).obj) {
    people++;
    if (DSGfx.overworld(g, e.gfx, { dir: e.dir & 3 })) { drawn++; continue; }
    const mi = OT.map.get(e.gfx);
    if (mi == null) unknown.set(e.gfx, (unknown.get(e.gfx) || 0) + 1);
    else if (arc[mi] && String.fromCharCode(...arc[mi].subarray(0, 4)) === 'BMD0') model3d++;
    else bad.push(e.gfx + ' → ' + mi);
  }
  check(!bad.length, `people whose sprite file does not read: ${bad.slice(0, 6).join(', ')}`);
  check(drawn / people > (M.kind === 'pt' ? 0.85 : 0.98), `people drawn ${drawn} of ${people}`);
  const names = SP[M.kind];
  console.log(`  people: table in overlay ${OG.ov} +0x${OT.at.toString(16)} (${OT.map.size} ids); ${drawn} of ${people} drawn as their sprite` +
    `, not in the table (signs, berry soil, looks set by a variable): ${[...unknown.keys()].map(k => names[k] || k).slice(0, 8).join(', ')}${unknown.size > 8 ? '…' : ''}`);
}
console.log(fails ? fails + ' failed' : 'all good');
process.exit(fails ? 1 : 0);
