// The overworld sprites: the picture of a person (a map object) on the map, read from the user's ROM when shown.
// A map object names its look by a graphics id; the field code turns that into a member of the sprite archive:
//   Platinum: overlay 5 holds rows { u32 graphics id, u32 member } (Platinum's data/mmodel/mmodel.narc),
//   HeartGold / SoulSilver: overlay 1 holds rows { u16 graphics id, u16 member, u16 flags } (a/0/8/1), not in id order.
// Both end with the id 0xFFFF. The table is found by its first rows (ids 1, 2, 3 on members 0, 1, 2), not by an
// address, so another language or revision finds it too. A member is an NSBTX: textures <name>.1 ... <name>.16, four a
// direction (up, down, left, right; the first of each four stands still), and a palette. A member with one or two
// textures (a berry tree, a sign) shows its first. Only the picture is read: nothing is written.
// sprite(g, gfx, { dir }) -> { w, h, px: Uint32Array RGBA, model } or null (an id the table does not know, or a member
// that is not a texture set, as the 3D models the follower code uses); canvas(...) the same as a <canvas> (browser).
'use strict';
const DSOverworld = (() => {
  const N = typeof NDS !== 'undefined' ? NDS : require('./nds.js');
  const Nt = typeof Nitro !== 'undefined' ? Nitro : require('./nitro.js');
  const DSM = typeof DSMaps !== 'undefined' ? DSMaps : require('./mapdata.js');
  const Z = typeof BLZ !== 'undefined' ? BLZ : require('./blz.js');           // the one BLZ (js/ds/blz.js)
  const KIND = {
    pt: { arc: 'data/mmodel/mmodel.narc', ov: 5, row: 8, sig: [1, 0, 2, 1, 3, 2], w: 4, back: 1 },
    hgss: { arc: 'a/0/8/1', ov: 1, row: 6, sig: [1, 0, 0, 2, 1, 0, 3, 2, 0], w: 2, back: 0 },
  };
  const u16 = (b, o) => b[o] | b[o + 1] << 8, u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
  const per = new WeakMap();                                   // img -> { kind, table, files, sprites, canvases }

  // the bytes of overlay i as the game runs it (unpacked when the overlay table marks it packed)
  function overlay(img, i) {
    const a = img.u8, o = img.ovt9.off + i * 32;
    if (i < 0 || (i + 1) * 32 > img.ovt9.size) return null;
    const fid = u32(a, o + 24), fl = u32(a, o + 28), b = img.file(fid);
    return (fl >>> 24) & 1 ? Z.decode(b) : b;
  }
  // the rows from the start found by the signature; the start is one row before it in Platinum (the id 0 row)
  function findTable(img, K) {
    const n = img.ovt9.size >> 5, order = [K.ov, ...Array.from({ length: n }, (_, i) => i).filter(i => i !== K.ov)];
    const rd = K.w === 4 ? u32 : u16;
    for (const ov of order) {
      let b; try { b = overlay(img, ov); } catch (e) { continue; }
      if (!b) continue;
      for (let p = 0; p + K.sig.length * K.w <= b.length; p += 2) {
        let ok = true;
        for (let j = 0; j < K.sig.length && ok; j++) ok = rd(b, p + j * K.w) === K.sig[j];
        if (!ok) continue;
        const start = p - K.back * K.row, t = new Map();
        for (let q = start; q + K.row <= b.length; q += K.row) {
          const id = u16(b, q); if (id === 0xFFFF) break;
          if (!t.has(id)) t.set(id, K.w === 4 ? u32(b, q + 4) : u16(b, q + 2));
          if (t.size > 4096) break;
        }
        if (t.size > 50) return { table: t, overlay: ov, at: start };
      }
    }
    return { table: new Map(), overlay: -1, at: -1 };
  }
  function state(g) {
    const img = g && (g.img || g); if (!img || !img.u8) return null;
    let s = per.get(img);
    if (!s) {
      const kind = DSM.kindOf(img), K = KIND[kind]; if (!K) return null;
      s = { kind, K, found: null, files: null, sprites: new Map(), canvases: new Map() };
      per.set(img, s);
    }
    if (!s.found) s.found = findTable(img, s.K);
    if (!s.files) s.files = img.has(s.K.arc) ? N.NARC.parse(img.file(s.K.arc)).files : [];
    return s;
  }
  // the table of the game: graphics id -> member (for tests and for a list of looks)
  function table(g) { const s = state(g); return s ? s.found : null; }
  function modelOf(g, gfx) { const s = state(g); return s ? s.found.table.get(gfx) : undefined; }

  // the texture to show: direction d (0 up, 1 down, 2 left, 3 right) standing still, else the lowest number
  function pick(T, dir) {
    const nums = new Map();
    for (const t of T.tex) { const m = /^(.*)\.(\d+)$/.exec(t.name); if (m) nums.set(+m[2], t.name); }
    if (!nums.size) return T.tex.length ? T.tex[0].name : null;
    const want = (dir >= 0 && dir < 4 ? dir : 1) * 4 + 1;
    return nums.get(want) || nums.get(Math.min(...nums.keys()));
  }
  function sprite(g, gfx, o = {}) {
    const s = state(g); if (!s) return null;
    const dir = o.dir == null ? 1 : o.dir, key = gfx + ':' + dir;
    if (s.sprites.has(key)) return s.sprites.get(key);
    let r = null;
    const model = s.found.table.get(gfx), bytes = model == null ? null : s.files[model];
    if (bytes) {
      let T = null; try { T = Nt.btx(bytes); } catch (e) { T = null; }
      const name = T && pick(T, dir);
      if (name) {
        const pl = T.palBy.has(name + '_pl') ? name + '_pl' : T.pal.length ? 0 : null;
        const d = Nt.decode(T, name, pl);
        if (d) r = { w: d.w, h: d.h, px: d.px, model, texture: name };
      }
    }
    s.sprites.set(key, r);
    return r;
  }
  function canvas(g, gfx, o = {}) {
    const s = state(g); if (!s || typeof document === 'undefined') return null;
    const key = gfx + ':' + (o.dir == null ? 1 : o.dir);
    if (s.canvases.has(key)) return s.canvases.get(key);
    const sp = sprite(g, gfx, o); let cv = null;
    if (sp) {
      cv = document.createElement('canvas'); cv.width = sp.w; cv.height = sp.h; cv.className = 'pixel ds-pic';
      const id = new ImageData(new Uint8ClampedArray(sp.px.buffer.slice(sp.px.byteOffset, sp.px.byteOffset + sp.px.byteLength)), sp.w, sp.h);
      cv.getContext('2d').putImageData(id, 0, 0);
    }
    s.canvases.set(key, cv);
    return cv;
  }
  return { KIND, table, modelOf, sprite, canvas, pick };
})();
if (typeof module !== 'undefined') module.exports = DSOverworld;
