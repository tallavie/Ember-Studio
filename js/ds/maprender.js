// Ember Studio DS: the maps drawn as the game shows them (also runs in node for the tests). Everything is read from the
// user's ROM when it is drawn: the chunk's 3D model (land data), the area's map textures, its buildings and their
// textures, and the area's noon light.
//
// The view: from above, slanted like the game's camera but without its perspective: a point (x, y, z) in world units
// (one tile = 16) lands at (x, z − k·y). Ground at height 0 stays exactly on the tile grid, so the collision and the
// people line up with it; houses and trees show their fronts. k = 0 is straight down (the "Flat" view).
// A chunk is drawn into its own buffer, a little wider than its 32×32 tiles and taller to the north (what stands up
// leans north); chunks are put down north to south so the nearer one covers the one behind it.
'use strict';

const DSMapRender = (() => {
  const N = typeof NDS !== 'undefined' ? NDS : require('./nds.js');
  const Nt = typeof Nitro !== 'undefined' ? Nitro : require('./nitro.js');
  const DSM = typeof DSMaps !== 'undefined' ? DSMaps : require('./mapdata.js');
  const { u16 } = N;

  const FILES = {
    pt: { area: 'fielddata/areadata/area_data.narc', mapTex: 'fielddata/areadata/area_map_tex/map_tex_set.narc',
      bmTex: 'fielddata/areadata/area_build_model/areabm_texset.narc', bm: 'fielddata/build_model/build_model.narc', light: 'data/arealight.narc' },
    hgss: { area: 'a/0/4/2', mapTex: 'a/0/4/4', bmTex: 'a/0/7/0', bm: 'a/0/4/0', bmRoom: 'fielddata/build_model/bm_room.narc', light: 'data/arealight.narc' },
  };
  const SKIP = /^wind/;                     // effect sheets placed like buildings (the wind over New Bark): not the map's look
  const MARGIN = 32, BLEED = 400;            // world units drawn past the chunk's sides; at most this far north

  // ---------- the area's noon light (data/arealight.narc: text, blocks of "time," 4 lights, 4 colours) ----------
  // the ground's height under each tile of a chunk, from its BDHC (the walkable surface the game puts people on):
  // "BDHC", u16 counts (points, slopes, heights, plates, strips, access list), then points { fx32 x, z }, slopes
  // { fx32 x, y, z }, heights fx32, plates { u16 corner a, u16 corner b, u16 slope, u16 height }: a plate is the rectangle
  // a..b and its plane n·p + d = 0, so y = -(n.x x + n.z z + d) / n.y (checked against the ground models). Units: 16 a
  // tile, the chunk's centre at 0. A tile under two plates (a bridge) takes the higher; under none, NaN.
  function ground(b) {
    const out = new Float32Array(1024).fill(NaN);
    if (!b || b.length < 16 || b[0] !== 0x42 || b[1] !== 0x44) return out;
    const u16 = o => b[o] | b[o + 1] << 8, i32 = o => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) / 4096;
    const np = u16(4), ns = u16(6), nh = u16(8), npl = u16(10);
    const P = 16, S = P + np * 8, H = S + ns * 12, L = H + nh * 4;
    if (L + npl * 8 > b.length) return out;
    for (let i = 0; i < npl; i++) {
      const q = L + i * 8, a = u16(q), c = u16(q + 2), sl = u16(q + 4), hi = u16(q + 6);
      if (a >= np || c >= np || sl >= ns || hi >= nh) continue;
      const ax = i32(P + a * 8), az = i32(P + a * 8 + 4), cx = i32(P + c * 8), cz = i32(P + c * 8 + 4);
      const nx = i32(S + sl * 12), ny = i32(S + sl * 12 + 4), nz = i32(S + sl * 12 + 8), d = i32(H + hi * 4);
      if (Math.abs(ny) < 1e-4) continue;
      const x0 = Math.min(ax, cx), x1 = Math.max(ax, cx), z0 = Math.min(az, cz), z1 = Math.max(az, cz);
      const tx0 = Math.max(0, Math.ceil((x0 + 256) / 16 - .5)), tx1 = Math.min(31, Math.floor((x1 + 256) / 16 - .5));
      const tz0 = Math.max(0, Math.ceil((z0 + 256) / 16 - .5)), tz1 = Math.min(31, Math.floor((z1 + 256) / 16 - .5));
      for (let tz = tz0; tz <= tz1; tz++) for (let tx = tx0; tx <= tx1; tx++) {
        const x = tx * 16 - 248, z = tz * 16 - 248, y = -(nx * x + nz * z + d) / ny, o = tz * 32 + tx;
        if (!(out[o] >= y)) out[o] = y;
      }
    }
    return out;
  }
  function parseLight(bytes) {
    let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    const blocks = s.split(/\r?\n\s*\r?\n/).map(b => b.split(/[\s,]+/).filter(Boolean).map(Number)).filter(b => b.length >= 41);
    if (!blocks.length) return null;
    const b = blocks.find(x => x[0] >= 21600) || blocks[blocks.length - 1];    // the time is in 2-second steps: 21600 = noon
    const lights = [];
    for (let i = 0; i < 4; i++) { const o = 1 + i * 7; lights.push(b[o] ? { c: [b[o + 1], b[o + 2], b[o + 3]], v: [b[o + 4] / 4096, b[o + 5] / 4096, b[o + 6] / 4096] } : null); }
    const o = 29;
    return { lights, dif: b.slice(o, o + 3), amb: b.slice(o + 3, o + 6), spe: b.slice(o + 6, o + 9), emi: b.slice(o + 9, o + 12) };
  }

  // ---------- the rasterizer ----------
  // one buffer: RGBA pixels (0xAABBGGRR), depth (bigger = nearer), where world (X0, Z0) is pixel (0, 0)
  function target(w, h) { return { w, h, px: new Uint32Array(w * h), z: new Float32Array(w * h).fill(-1e30) }; }
  // the triangles of one mesh, moved by (dx, dy, dz): pass 0 the solid ones, pass 1 the see-through ones
  function drawMesh(B, me, mats, dx, dy, dz, V, pass) {
    const { ppu, k, X0, Z0 } = V, W = B.w, H = B.h, fb = B.px, zb = B.z;
    const P = me.pos, UV = me.uv, C = me.col;
    for (let t = 0; t < me.n; t++) {
      const m = mats[me.mat[t]]; if (!m) continue;
      const pa = m.alpha; if (pa === 0) continue;                  // alpha 0: a wireframe, not drawn
      const tex = m.texture, see = pa < 31 || !!(tex && tex.alpha === 'blend');
      if ((pass === 1) !== see) continue;
      const i0 = t * 3, i1 = i0 + 1, i2 = i0 + 2;
      const xa = (P[i0 * 3] + dx - X0) * ppu, ya = (P[i0 * 3 + 2] + dz - Z0 - k * (P[i0 * 3 + 1] + dy)) * ppu;
      let xb = (P[i1 * 3] + dx - X0) * ppu, yb = (P[i1 * 3 + 2] + dz - Z0 - k * (P[i1 * 3 + 1] + dy)) * ppu;
      let xc = (P[i2 * 3] + dx - X0) * ppu, yc = (P[i2 * 3 + 2] + dz - Z0 - k * (P[i2 * 3 + 1] + dy)) * ppu;
      let area = (xb - xa) * (yc - ya) - (xc - xa) * (yb - ya);
      if (area === 0 || area !== area) continue;
      // the DS shows a polygon's front (counter-clockwise as seen) and/or its back, by its attributes
      const front = area < 0;
      if (front ? !m.front : !m.back) continue;
      let ib = i1, ic = i2;
      if (area < 0) { [xb, xc] = [xc, xb]; [yb, yc] = [yc, yb]; ib = i2; ic = i1; area = -area; }
      const x0 = Math.max(0, Math.floor(Math.min(xa, xb, xc))), x1 = Math.min(W - 1, Math.ceil(Math.max(xa, xb, xc)));
      const y0 = Math.max(0, Math.floor(Math.min(ya, yb, yc))), y1 = Math.min(H - 1, Math.ceil(Math.max(ya, yb, yc)));
      if (x0 > x1 || y0 > y1) continue;
      // the vertices' values: depth, texture s/t, colour
      const da = P[i0 * 3 + 1] + dy + k * (P[i0 * 3 + 2] + dz), db = P[ib * 3 + 1] + dy + k * (P[ib * 3 + 2] + dz), dc = P[ic * 3 + 1] + dy + k * (P[ic * 3 + 2] + dz);
      const sa = UV[i0 * 2], sb = UV[ib * 2], sc = UV[ic * 2], ta = UV[i0 * 2 + 1], tb = UV[ib * 2 + 1], tc = UV[ic * 2 + 1];
      const ra = C[i0 * 3], rb = C[ib * 3], rc = C[ic * 3], ga = C[i0 * 3 + 1], gb = C[ib * 3 + 1], gc = C[ic * 3 + 1], ba = C[i0 * 3 + 2], bb = C[ib * 3 + 2], bc = C[ic * 3 + 2];
      // edge functions (positive inside), stepped per pixel. A pixel exactly on an edge belongs to the triangle only if
      // that edge is a top or a left one, so two triangles sharing it do not both draw it (twice blended would show)
      const e0x = -(yc - yb), e1x = -(ya - yc), e2x = -(yb - ya);
      const tl0 = yc - yb < 0 || (yc === yb && xc > xb), tl1 = ya - yc < 0 || (ya === yc && xa > xc), tl2 = yb - ya < 0 || (yb === ya && xb > xa);
      const inv = 1 / area, palpha = pa / 31;
      const tw = tex ? tex.w : 1, th = tex ? tex.h : 1, tp = tex ? tex.px : null;
      const rs = m.rs, rt = m.rt, fs = m.fs, ft = m.ft, cut = tex && tex.alpha !== 'none';
      for (let y = y0; y <= y1; y++) {
        const py = y + 0.5;
        let w0 = (xc - xb) * (py - yb) - (yc - yb) * (x0 + 0.5 - xb);
        let w1 = (xa - xc) * (py - yc) - (ya - yc) * (x0 + 0.5 - xc);
        let w2 = (xb - xa) * (py - ya) - (yb - ya) * (x0 + 0.5 - xa);
        let o = y * W + x0;
        for (let x = x0; x <= x1; x++, o++, w0 += e0x, w1 += e1x, w2 += e2x) {
          if (w0 < 0 || w1 < 0 || w2 < 0 || (w0 === 0 && !tl0) || (w1 === 0 && !tl1) || (w2 === 0 && !tl2)) continue;
          const l0 = w0 * inv, l1 = w1 * inv, l2 = 1 - l0 - l1;
          const d = l0 * da + l1 * db + l2 * dc;
          if (d < zb[o] - 0.02) continue;
          let r = l0 * ra + l1 * rb + l2 * rc, g = l0 * ga + l1 * gb + l2 * gc, b = l0 * ba + l1 * bb + l2 * bc, a = palpha;
          if (tp) {
            let s = Math.floor(l0 * sa + l1 * sb + l2 * sc), u = Math.floor(l0 * ta + l1 * tb + l2 * tc);
            if (rs) { if (fs) { s &= 2 * tw - 1; if (s >= tw) s = 2 * tw - 1 - s; } else s &= tw - 1; } else s = s < 0 ? 0 : s >= tw ? tw - 1 : s;
            if (rt) { if (ft) { u &= 2 * th - 1; if (u >= th) u = 2 * th - 1 - u; } else u &= th - 1; } else u = u < 0 ? 0 : u >= th ? th - 1 : u;
            const c = tp[u * tw + s], ca = c >>> 24;
            if (cut && ca === 0) continue;
            r *= (c & 255); g *= (c >>> 8) & 255; b *= (c >>> 16) & 255; a *= ca / 255;
          } else { r *= 255; g *= 255; b *= 255; }
          if (a >= 0.996) { fb[o] = (0xFF000000 | Math.min(255, b) << 16 | Math.min(255, g) << 8 | Math.min(255, r)) >>> 0; zb[o] = d; }
          else if (a > 0.004) {
            const q = fb[o], qa = q >>> 24, ia = 1 - a;
            const nr = r * a + (q & 255) * ia, ng = g * a + ((q >>> 8) & 255) * ia, nb = b * a + ((q >>> 16) & 255) * ia, na = Math.max(qa, Math.round(a * 255));
            fb[o] = (na << 24 | Math.min(255, nb) << 16 | Math.min(255, ng) << 8 | Math.min(255, nr)) >>> 0;
          }
        }
      }
    }
  }
  // a smaller copy: f×f pixels a pixel, averaged (colours weighted by how much they cover)
  function shrink(B, f) {
    const w = Math.ceil(B.w / f), h = Math.ceil(B.h / f), out = new Uint32Array(w * h), src = B.px;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < f; j++) { const sy = y * f + j; if (sy >= B.h) break; for (let i = 0; i < f; i++) { const sx = x * f + i; if (sx >= B.w) break; const c = src[sy * B.w + sx], ca = c >>> 24; a += ca; r += (c & 255) * ca; g += ((c >>> 8) & 255) * ca; b += ((c >>> 16) & 255) * ca; } }
      if (a) out[y * w + x] = (Math.round(a / (f * f)) << 24 | Math.round(b / a) << 16 | Math.round(g / a) << 8 | Math.round(r / a)) >>> 0;
    }
    return { w, h, px: out };
  }

  // ---------- one game's renderer ----------
  class Renderer {
    constructor(maps) {
      this.m = maps; this.img = maps.img; this.kind = maps.kind; this.F = FILES[this.kind];
      this.arcs = {}; this.sets = new Map(); this.lights = new Map(); this.models = new Map(); this.chunks = new Map(); this.areas = new Map();
    }
    // the files drawn from are never edited in this version: read once
    arc(k) { if (!this.arcs[k]) this.arcs[k] = this.img.has(this.F[k]) ? N.NARC.parse(this.img.file(this.F[k])).files : []; return this.arcs[k]; }
    area(a) {
      const f = this.arc('area')[a]; if (!f) return null;
      return this.kind === 'pt' ? { bset: u16(f, 0), tex: u16(f, 2), light: u16(f, 6), room: false } : { bset: u16(f, 0), tex: u16(f, 2), light: f[7], room: f[6] === 0 };
    }
    set(key, i) { const id = key + i; if (!this.sets.has(id)) this.sets.set(id, Nt.btx(this.arc(key)[i]) || null); return this.sets.get(id); }
    light(i) { if (!this.lights.has(i)) { const f = this.arc('light')[i]; this.lights.set(i, f ? parseLight(f) : null); } return this.lights.get(i); }
    // a model with its materials bound to their textures, and its triangles lit by light li
    model(bytes, sets, li, key) {
      const id = key + ':' + li;
      if (this.models.has(id)) return this.models.get(id);
      let r = null;
      const B = bytes && bytes.length > 16 ? Nt.bmd(bytes) : null, M = B && B.models[0];
      if (M && !SKIP.test(M.name)) {
        const own = B.tex, all = own ? [own, ...sets] : sets, cache = new Map();
        const mats = M.mats.map(mt => {
          let texture = null;
          if (mt.tex) {
            const T = all.find(S => S && S.texBy.has(mt.tex));
            if (T) { const pk = T.palBy.has(mt.pal) ? mt.pal : null, ck = T.t + ':' + mt.tex + ':' + pk; if (!cache.has(ck)) cache.set(ck, Nt.decode(T, mt.tex, pk)); texture = cache.get(ck); }
          }
          const p = mt.texParam, a = mt.polyAttr;
          return { texture, missing: !!mt.tex && !texture, alpha: (a >>> 16) & 31, back: !!(a & 0x40), front: !!(a & 0x80),
            rs: (p >> 16) & 1, rt: (p >> 17) & 1, fs: (p >> 18) & 1, ft: (p >> 19) & 1 };
        });
        const me = Nt.mesh(M, this.light(li));
        let y1 = 0;
        for (let i = 1; i < me.pos.length; i += 3) if (me.pos[i] > y1) y1 = me.pos[i];
        r = { me, mats, y1, missing: mats.filter(x => x.missing).length };
      }
      this.models.set(id, r);
      return r;
    }
    // the area to draw land chunk l with: its own, unless its textures are not all there (some filler chunks of Platinum
    // sit in area 0 but use trees from the area next to them): then the nearest cell's area that has them all
    areaFor(mi, cell, hdr) {
      const key = mi + ':' + cell + ':' + hdr;
      if (this.areas.has(key)) return this.areas.get(key);
      const mx = this.m.matrix(mi), l = mx.land[cell], own = this.m.header(hdr) ? this.m.header(hdr).area : 0;
      const ok = a => { const A = this.area(a); if (!A) return false; const T = this.set('mapTex', A.tex); return !!T && this.chunkMats(l).every(n => T.texBy.has(n)); };
      let best = own;
      if (!ok(own)) {
        const cx = cell % mx.w, cz = (cell / mx.w) | 0; let found = -1;
        for (let r = 1; r <= 4 && found < 0; r++) for (let dz = -r; dz <= r && found < 0; dz++) for (let dx = -r; dx <= r && found < 0; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= mx.w || z >= mx.h) continue;
          const c = z * mx.w + x; if (mx.land[c] === 0xFFFF) continue;
          const h = mx.headers ? mx.headers[c] : hdr, a = this.m.header(h) ? this.m.header(h).area : -1;
          if (a >= 0 && ok(a)) found = a;
        }
        // a matrix several maps share (rooms, caves): the area of another map on it; at last any area whose set has them all
        if (found < 0) for (const h of this.m.headers()) if (h.matrix === mi && h.area !== own && ok(h.area)) { found = h.area; break; }
        if (found < 0) {                                         // else the area that has the most of them (the game data has a few
          const has = a => { const A = this.area(a), T = A && this.set('mapTex', A.tex); return T ? this.chunkMats(l).filter(n => T.texBy.has(n)).length : -1; };
          let most = has(own);                                   // rooms naming a texture no set holds)
          for (let a = 0; a < this.arc('area').length; a++) { const n = has(a); if (n > most) { most = n; found = a; } }
        }
        if (found >= 0) best = found;
      }
      this.areas.set(key, best);
      return best;
    }
    ground(l) {                                                  // heights under the tiles of chunk l (cached; see ground())
      this.grounds = this.grounds || new Map();
      if (!this.grounds.has(l)) { let g; try { g = ground(this.m.land(l).bdhc); } catch (e) { g = new Float32Array(1024).fill(NaN); } this.grounds.set(l, g); }
      return this.grounds.get(l);
    }
    chunkMats(l) {
      this.texNames = this.texNames || new Map();
      if (!this.texNames.has(l)) { let r = []; try { const M = Nt.bmd(this.m.land(l).model).models[0]; if (M) r = M.mats.filter(x => x.tex).map(x => x.tex); } catch (e) { /* drawn as it can be */ } this.texNames.set(l, r); }
      return this.texNames.get(l);
    }
    // land chunk l drawn with area a -> { w, h, ox, oy, px } (ox, oy: where the chunk's north-west corner is), cached
    render(l, a, opt = {}) {
      const k = opt.k == null ? 0.5 : opt.k, ppu = opt.ppu || 1, key = l + ':' + a + ':' + k + ':' + ppu;
      if (this.chunks.has(key)) { const c = this.chunks.get(key); this.chunks.delete(key); this.chunks.set(key, c); return c; }   // most recent last
      const A = this.area(a) || { bset: 0, tex: 0, light: 0, room: false }, L = this.m.land(l);
      const mapSets = [this.set('mapTex', A.tex)], bSets = [this.set('bmTex', A.bset)];
      const ground = this.model(L.model, mapSets, A.light, 'land' + l + '/' + A.tex);
      const props = [];
      const bmArc = this.kind === 'hgss' && A.room ? 'bmRoom' : 'bm';
      for (const p of L.props) {
        const bytes = this.arc(bmArc)[p.model];
        const md = this.model(bytes, bSets, A.light, bmArc + p.model + '/' + A.bset);
        if (md) props.push([md, p.x / 4096, p.y / 4096, p.z / 4096]);
      }
      let top = ground ? ground.y1 : 0;
      for (const [md, , y] of props) top = Math.max(top, md.y1 + y);
      const north = Math.min(BLEED, Math.max(0, k * top)) + MARGIN;
      const V = { ppu, k, X0: -256 - MARGIN, Z0: -256 - north };
      const B = target(Math.ceil((512 + 2 * MARGIN) * ppu), Math.ceil((512 + MARGIN + north) * ppu));
      for (const pass of [0, 1]) {
        if (ground) drawMesh(B, ground.me, ground.mats, 0, 0, 0, V, pass);
        for (const [md, x, y, z] of props) drawMesh(B, md.me, md.mats, x, y, z, V, pass);
      }
      const out = { w: B.w, h: B.h, ox: Math.round(MARGIN * ppu), oy: Math.round(north * ppu), px: B.px, ppu, missing: (ground ? ground.missing : 0) };
      if (opt.nocache) return out;
      this.chunks.set(key, out);
      while (this.chunks.size > (opt.keep || 48)) this.chunks.delete(this.chunks.keys().next().value);
      return out;
    }
  }

  const games = new WeakMap();
  const of = maps => { let r = games.get(maps); if (!r) { r = new Renderer(maps); games.set(maps, r); } return r; };
  return { FILES, ground, parseLight, target, drawMesh, shrink, Renderer, of };
})();

if (typeof module !== 'undefined') module.exports = DSMapRender;
