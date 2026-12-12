// Ember Studio DS: the DS's own 3D files, read (also runs in node for the tests). Written from the formats as the
// NitroSDK files lay them out; nothing here is a picture: every texture and model comes from the user's ROM.
//   NSBTX (BTX0)  textures and palettes (a TEX0 section, also found inside an NSBMD)
//   NSBMD (BMD0)  models (an MDL0 section): nodes, materials, shapes (GX display lists), and the render commands (SBC)
//                 that place each shape with its material and matrix
// mesh() runs a model's commands and display lists into plain triangles: positions in world units (one map tile = 16),
// texture coordinates in texels, a colour a vertex, and the material of each triangle.
'use strict';

const Nitro = (() => {
  const u16 = (a, o) => a[o] | a[o + 1] << 8;
  const u32 = (a, o) => (a[o] | a[o + 1] << 8 | a[o + 2] << 16 | a[o + 3] << 24) >>> 0;
  const s16 = (a, o) => (u16(a, o) << 16) >> 16;
  const s32 = (a, o) => u32(a, o) | 0;
  const tag = (a, o) => String.fromCharCode(a[o], a[o + 1], a[o + 2], a[o + 3]);
  const name16 = (a, o) => { let s = ''; for (let i = 0; i < 16 && a[o + i]; i++) s += String.fromCharCode(a[o + i]); return s; };

  // the 3D files' dictionary: u8 0, u8 count, u16 size, a search tree, then (u16 entry size, u16 block size, the entries,
  // the names of 16 bytes) -> [{ name, at }] where at is the offset of the entry's data
  function dict(a, d) {
    const n = a[d + 1], info = d + u16(a, d + 6), es = u16(a, info), names = info + u16(a, info + 2), out = [];
    for (let i = 0; i < n; i++) out.push({ name: name16(a, names + i * 16), at: info + 4 + i * es });
    return out;
  }
  // the sections of a Nitro file: magic, BOM, version, size, header size, count, offsets
  function sections(a) {
    const n = u16(a, 14), out = {};
    for (let i = 0; i < n; i++) { const o = u32(a, 16 + i * 4); if (o + 8 <= a.length) out[tag(a, o)] = o; }
    return out;
  }

  // ---------- colours ----------
  const C5 = new Uint8Array(32); for (let i = 0; i < 32; i++) C5[i] = (i << 3) | (i >> 2);
  // RGB555 -> 0xAABBGGRR (little-endian RGBA in a Uint32Array)
  const rgba = (c, a = 255) => (a << 24 | C5[(c >> 10) & 31] << 16 | C5[(c >> 5) & 31] << 8 | C5[c & 31]) >>> 0;
  const mix = (c0, c1, w0, w1, d) => {                       // (w0·c0 + w1·c1) / d, a channel at a time, RGB555
    let r = 0;
    for (let s = 0; s <= 10; s += 5) r |= Math.min(31, Math.floor((((c0 >> s) & 31) * w0 + ((c1 >> s) & 31) * w1) / d)) << s;
    return r;
  };

  // ---------- textures (TEX0) ----------
  const FMT = ['none', 'A3I5', '4-colour', '16-colour', '256-colour', '4x4', 'A5I3', 'direct'];
  // a TEX0 section at t: { tex: [{ name, fmt, w, h, off, c0 }], pal: [{ name, off }] } with the data blocks' places
  function tex0(a, t) {
    const T = { a, t, tex: [], pal: [], data: t + u32(a, t + 0x14), cdata: t + u32(a, t + 0x24), cidx: t + u32(a, t + 0x28), pdata: t + u32(a, t + 0x38) };
    const td = u16(a, t + 0x0E), pd = u32(a, t + 0x34);
    if (td) for (const e of dict(a, t + td)) {
      const p = u32(a, e.at);
      T.tex.push({ name: e.name, off: (p & 0xFFFF) << 3, w: 8 << ((p >> 20) & 7), h: 8 << ((p >> 23) & 7), fmt: (p >> 26) & 7, c0: !!((p >> 29) & 1) });
    }
    if (pd) for (const e of dict(a, t + pd)) T.pal.push({ name: e.name, off: u16(a, e.at) << 3 });
    T.texBy = new Map(T.tex.map((x, i) => [x.name, i])); T.palBy = new Map(T.pal.map((x, i) => [x.name, i]));
    return T;
  }
  // an NSBTX (or an NSBMD with its own textures) -> the TEX0, or null
  function btx(a) {
    if (!a || a.length < 16) return null;
    const s = sections(a);
    return s.TEX0 != null ? tex0(a, s.TEX0) : null;
  }
  // texture ti with palette pi (an index, a name, or null) -> { w, h, px: Uint32Array of RGBA, alpha: 'none' | 'cut' | 'blend' }
  function decode(T, ti, pi) {
    const x = typeof ti === 'string' ? T.tex[T.texBy.get(ti)] : T.tex[ti];
    if (!x) return null;
    const p = pi == null ? null : typeof pi === 'string' ? T.pal[T.palBy.get(pi)] : T.pal[pi];
    const { a } = T, w = x.w, h = x.h, n = w * h, px = new Uint32Array(n);
    const pal = p ? T.pdata + p.off : -1, col = i => pal < 0 ? 0 : u16(a, pal + i * 2);
    const base = T.data + x.off;
    let alpha = 'none';
    switch (x.fmt) {
      case 1: case 6: {                                       // A3I5, A5I3: index and alpha in one byte
        const ib = x.fmt === 1 ? 5 : 3, mask = (1 << ib) - 1;
        for (let i = 0; i < n; i++) {
          const b = a[base + i], al = b >> ib, a8 = x.fmt === 1 ? Math.round(((al << 2) | (al >> 1)) * 255 / 31) : Math.round(al * 255 / 31);
          px[i] = rgba(col(b & mask), a8);
        }
        alpha = 'blend'; break;
      }
      case 2: case 3: case 4: {                               // 4, 16, 256 colours
        const bits = x.fmt === 2 ? 2 : x.fmt === 3 ? 4 : 8, per = 8 / bits, mask = (1 << bits) - 1;
        for (let i = 0; i < n; i++) {
          const v = (a[base + ((i / per) | 0)] >> ((i % per) * bits)) & mask;
          px[i] = v === 0 && x.c0 ? 0 : rgba(col(v));
        }
        if (x.c0) alpha = 'cut';
        break;
      }
      case 5: {                                               // 4×4 blocks, 2 bits a texel, a palette mode a block
        const tb = T.cdata + x.off, ib = T.cidx + (x.off >> 1), bw = w >> 2;
        for (let b = 0; b < (w >> 2) * (h >> 2); b++) {
          const word = u32(a, tb + b * 4), pidx = u16(a, ib + b * 2), mode = pidx >> 14, pb = (pidx & 0x3FFF) * 2;
          const c0 = col(pb), c1 = col(pb + 1);
          const cs = mode === 0 ? [rgba(c0), rgba(c1), rgba(col(pb + 2)), 0]
            : mode === 1 ? [rgba(c0), rgba(c1), rgba(mix(c0, c1, 1, 1, 2)), 0]
              : mode === 2 ? [rgba(c0), rgba(c1), rgba(col(pb + 2)), rgba(col(pb + 3))]
                : [rgba(c0), rgba(c1), rgba(mix(c0, c1, 5, 3, 8)), rgba(mix(c0, c1, 3, 5, 8))];
          if (mode < 2) alpha = 'cut';
          const bx = (b % bw) * 4, by = ((b / bw) | 0) * 4;
          for (let k = 0; k < 16; k++) px[(by + (k >> 2)) * w + bx + (k & 3)] = cs[(word >>> (k * 2)) & 3];
        }
        break;
      }
      case 7:                                                 // direct colour, bit 15 = shown
        for (let i = 0; i < n; i++) { const c = u16(a, base + i * 2); px[i] = c & 0x8000 ? rgba(c) : 0; }
        alpha = 'cut'; break;
      default: return null;
    }
    return { w, h, px, alpha, fmt: x.fmt };
  }

  // ---------- models (MDL0) ----------
  // 4×3 matrices, row vectors as the DS uses them: v' = [x y z 1] · M; [m00 m01 m02 m10 m11 m12 m20 m21 m22 tx ty tz]
  const I = () => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  function mul(A, B) {                                        // A · B (A first, then B)
    const r = new Float64Array(12);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
    for (let j = 0; j < 3; j++) r[9 + j] = A[9] * B[j] + A[10] * B[3 + j] + A[11] * B[6 + j] + B[9 + j];
    return r;
  }
  const scaleM = (x, y, z) => new Float64Array([x, 0, 0, 0, y, 0, 0, 0, z, 0, 0, 0]);
  const transM = (x, y, z) => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z]);
  // the rotation of a node given by a pivot: one ±1 and a 2×2 of (a, b) in the other rows and columns
  function pivot(sel, neg, a, b) {
    const one = neg & 1 ? -1 : 1, c = neg & 2 ? -b : b, d = neg & 4 ? -a : a;
    const m = new Float64Array(9), row = (sel / 3) | 0, colm = sel % 3;
    m[row * 3 + colm] = one;
    const rs = [0, 1, 2].filter(r => r !== row), cs = [0, 1, 2].filter(c2 => c2 !== colm);
    m[rs[0] * 3 + cs[0]] = a; m[rs[0] * 3 + cs[1]] = b; m[rs[1] * 3 + cs[0]] = c; m[rs[1] * 3 + cs[1]] = d;
    return m;
  }
  // one node's matrix (scale, then rotation, then translation)
  function node(a, o) {
    const f = u16(a, o), m0 = s16(a, o + 2) / 4096; let p = o + 4;
    let t = [0, 0, 0], r = null, sc = [1, 1, 1];
    if (!(f & 1)) { t = [s32(a, p) / 4096, s32(a, p + 4) / 4096, s32(a, p + 8) / 4096]; p += 12; }
    if (!(f & 2)) {
      if (f & 8) { r = pivot((f >> 4) & 15, (f >> 8) & 7, s16(a, p) / 4096, s16(a, p + 2) / 4096); p += 4; }
      else { r = new Float64Array(9); r[0] = m0; for (let i = 1; i < 9; i++) r[i] = s16(a, p + (i - 1) * 2) / 4096; p += 16; }
    }
    if (!(f & 4)) { sc = [s32(a, p) / 4096, s32(a, p + 4) / 4096, s32(a, p + 8) / 4096]; p += 12; }
    let M = scaleM(...sc);
    if (r) M = mul(M, new Float64Array([...r, 0, 0, 0]));
    return mul(M, transM(...t));
  }
  function material(a, o, name) {
    const flag = u16(a, o + 0x1E), m = {
      name, diffAmb: u32(a, o + 4), specEmi: u32(a, o + 8), polyAttr: u32(a, o + 0x0C), texParam: u32(a, o + 0x14),
      flag, origW: u16(a, o + 0x20), origH: u16(a, o + 0x22), sS: 1, sT: 1, tS: 0, tT: 0, tex: null, pal: null,
    };
    let p = o + 0x2C;
    if (flag & 1) {                                             // a texture matrix
      if (!(flag & 2)) { m.sS = s32(a, p) / 4096; m.sT = s32(a, p + 4) / 4096; p += 8; }
      if (!(flag & 4)) p += 4;                                  // a rotation (not used on maps)
      if (!(flag & 8)) { m.tS = s32(a, p) / 4096; m.tT = s32(a, p + 4) / 4096; p += 8; }
    }
    return m;
  }
  // an NSBMD -> { models: [{ name, scale, nodes, mats, shapes, sbc }], tex: its own TEX0 or null }
  function bmd(a) {
    const s = sections(a), out = { models: [], tex: s.TEX0 != null ? tex0(a, s.TEX0) : null };
    if (s.MDL0 == null) return out;
    for (const e of dict(a, s.MDL0 + 8)) {
      const m = s.MDL0 + u32(a, e.at);
      const M = { name: e.name, scale: s32(a, m + 0x1C) / 4096, nodes: [], mats: [], shapes: [] };
      M.sbc = a.subarray(m + u32(a, m + 4), m + u32(a, m + 8));
      for (const n of dict(a, m + 0x40)) M.nodes.push(node(a, m + 0x40 + u32(a, n.at)));
      const mb = m + u32(a, m + 8);
      for (const x of dict(a, mb + 4)) M.mats.push(material(a, mb + u32(a, x.at), x.name));
      const bind = (d, key) => { if (!d) return; for (const x of dict(a, mb + d)) { const lo = mb + u16(a, x.at), n = a[x.at + 2]; for (let i = 0; i < n; i++) { const mm = M.mats[a[lo + i]]; if (mm) mm[key] = x.name; } } };
      bind(u16(a, mb), 'tex'); bind(u16(a, mb + 2), 'pal');
      const sb = m + u32(a, m + 12);
      for (const x of dict(a, sb)) { const so = sb + u32(a, x.at); M.shapes.push({ name: x.name, dl: a.subarray(so + u32(a, so + 8), so + u32(a, so + 8) + u32(a, so + 12)) }); }
      out.models.push(M);
    }
    return out;
  }

  // ---------- running a model into triangles ----------
  const GX_ARGS = new Int8Array(256).fill(-1);
  Object.entries({ 0x00: 0, 0x10: 1, 0x11: 0, 0x12: 1, 0x13: 1, 0x14: 1, 0x15: 0, 0x16: 16, 0x17: 12, 0x18: 16, 0x19: 12, 0x1A: 9, 0x1B: 3, 0x1C: 3,
    0x20: 1, 0x21: 1, 0x22: 1, 0x23: 2, 0x24: 1, 0x25: 1, 0x26: 1, 0x27: 1, 0x28: 1, 0x29: 1, 0x2A: 1, 0x2B: 1, 0x30: 1, 0x31: 1, 0x32: 1, 0x33: 1, 0x34: 32,
    0x40: 1, 0x41: 0, 0x50: 1, 0x60: 1, 0x70: 3, 0x71: 2, 0x72: 1 }).forEach(([k, v]) => { GX_ARGS[k] = v; });
  const s10 = v => (v << 22) >> 22;

  // the colour of a lit vertex as the DS works it out (5 bits a channel): emission + for every light on, ambient × light +
  // diffuse × light × max(0, −L·N). L = { lights: [{ c: [r, g, b], v: [x, y, z] }], dif, amb, emi } (colours 0..31)
  function lit(L, on, nx, ny, nz) {
    const out = [L.emi[0], L.emi[1], L.emi[2]];
    L.lights.forEach((li, i) => {
      if (!li || !(on & (1 << i))) return;
      const d = Math.max(0, -(li.v[0] * nx + li.v[1] * ny + li.v[2] * nz));
      for (let k = 0; k < 3; k++) out[k] += (L.amb[k] * li.c[k] + L.dif[k] * li.c[k] * d) / 31;
    });
    return Math.min(31, Math.round(out[0])) | Math.min(31, Math.round(out[1])) << 5 | Math.min(31, Math.round(out[2])) << 10;
  }

  // model M -> { pos: Float32Array (x,y,z a vertex, 3 a triangle), uv, col (r,g,b 0..1), mat: Uint16Array a triangle, n }
  // light: the area's lights and the colours the field gives every map model (null: unlit, the vertex colours)
  function mesh(M, light) {
    const pos = [], uv = [], col = [], mats = [];
    const stack = new Array(32).fill(null).map(I);
    let cur = I(), mat = 0, odd = 0;
    const draw = sh => {
      const m = M.mats[mat] || null, dl = sh.dl, on = m ? m.polyAttr & 15 : 0;
      let vm = cur, mstack = [], mode = 1;
      let x = 0, y = 0, z = 0, s = 0, t = 0, c = m && (m.diffAmb & 0x8000) ? m.diffAmb & 0x7FFF : 0x7FFF;
      let prim = 0, vs = [];
      const sS = m ? m.sS : 1, sT = m ? m.sT : 1;
      const emit = () => {
        const p = [x * vm[0] + y * vm[3] + z * vm[6] + vm[9], x * vm[1] + y * vm[4] + z * vm[7] + vm[10], x * vm[2] + y * vm[5] + z * vm[8] + vm[11]];
        vs.push({ p, s: s * sS, t: t * sT, c });
        const tri = (A, B, C) => { for (const v of [A, B, C]) { pos.push(v.p[0], v.p[1], v.p[2]); uv.push(v.s, v.t); col.push((v.c & 31) / 31, ((v.c >> 5) & 31) / 31, ((v.c >> 10) & 31) / 31); } mats.push(mat); };
        const n = vs.length;
        if (prim === 0 && n === 3) { tri(vs[0], vs[1], vs[2]); vs = []; }
        else if (prim === 1 && n === 4) { tri(vs[0], vs[1], vs[2]); tri(vs[0], vs[2], vs[3]); vs = []; }
        else if (prim === 2 && n >= 3) { const k = n - 3; if (k & 1) tri(vs[k + 1], vs[k], vs[k + 2]); else tri(vs[k], vs[k + 1], vs[k + 2]); }
        else if (prim === 3 && n >= 4 && n % 2 === 0) { const k = n - 4; tri(vs[k], vs[k + 1], vs[k + 3]); tri(vs[k], vs[k + 3], vs[k + 2]); }
      };
      let p = 0;
      while (p + 4 <= dl.length) {
        const ops = [dl[p], dl[p + 1], dl[p + 2], dl[p + 3]]; p += 4;
        for (const op of ops) {
          const n = GX_ARGS[op]; if (n < 0) { odd++; return; }   // not a command: the list ends here (counted: the tests want none)
          const arg = i => u32(dl, p + i * 4);
          switch (op) {
            case 0x10: mode = arg(0) & 3; break;
            case 0x11: if (mode) mstack.push(vm); break;
            case 0x12: if (mode) { const k = s10(arg(0)) & 63; for (let i = 1; i < k; i++) mstack.pop(); vm = mstack.pop() || vm; } break;
            case 0x13: if (mode) stack[arg(0) & 31] = vm; break;
            case 0x14: if (mode) vm = stack[arg(0) & 31]; break;
            case 0x15: if (mode) vm = I(); break;
            case 0x1B: if (mode) vm = mul(scaleM(s32(dl, p) / 4096, s32(dl, p + 4) / 4096, s32(dl, p + 8) / 4096), vm); break;
            case 0x1C: if (mode) vm = mul(transM(s32(dl, p) / 4096, s32(dl, p + 4) / 4096, s32(dl, p + 8) / 4096), vm); break;
            case 0x20: c = arg(0) & 0x7FFF; break;
            case 0x21: if (light && on) {
              const v = arg(0), a0 = s10(v) / 512, a1 = s10(v >> 10) / 512, a2 = s10(v >> 20) / 512;
              let nx = a0 * vm[0] + a1 * vm[3] + a2 * vm[6], ny = a0 * vm[1] + a1 * vm[4] + a2 * vm[7], nz = a0 * vm[2] + a1 * vm[5] + a2 * vm[8];
              const l = Math.hypot(nx, ny, nz) || 1; c = lit(light, on, nx / l, ny / l, nz / l);
            } break;
            case 0x22: s = s16(dl, p) / 16; t = s16(dl, p + 2) / 16; break;
            case 0x23: x = s16(dl, p) / 4096; y = s16(dl, p + 2) / 4096; z = s16(dl, p + 4) / 4096; emit(); break;
            case 0x24: { const v = arg(0); x = s10(v) / 64; y = s10(v >> 10) / 64; z = s10(v >> 20) / 64; emit(); break; }
            case 0x25: x = s16(dl, p) / 4096; y = s16(dl, p + 2) / 4096; emit(); break;
            case 0x26: x = s16(dl, p) / 4096; z = s16(dl, p + 2) / 4096; emit(); break;
            case 0x27: y = s16(dl, p) / 4096; z = s16(dl, p + 2) / 4096; emit(); break;
            case 0x28: { const v = arg(0); x += s10(v) / 4096; y += s10(v >> 10) / 4096; z += s10(v >> 20) / 4096; emit(); break; }
            case 0x30: if (arg(0) & 0x8000) c = arg(0) & 0x7FFF; break;
            case 0x40: prim = arg(0) & 3; vs = []; break;
            case 0x41: vs = []; break;
            default: break;
          }
          p += n * 4;
        }
      }
    };
    const a = M.sbc;
    for (let p = 0; p < a.length;) {
      const op = a[p];
      switch (op) {
        case 0x00: p += 1; break;
        case 0x01: p = a.length; break;
        case 0x02: p += 3; break;
        case 0x03: cur = stack[a[p + 1] & 31]; p += 2; break;
        case 0x04: case 0x24: case 0x44: mat = a[p + 1]; p += 2; break;
        case 0x05: if (M.shapes[a[p + 1]]) draw(M.shapes[a[p + 1]]); p += 2; break;
        case 0x06: case 0x26: case 0x46: case 0x66: {
          const nd = a[p + 1]; let q = p + 4, st = -1, rs = -1;
          if (op === 0x26 || op === 0x66) st = a[q++];
          if (op === 0x46 || op === 0x66) rs = a[q++];
          if (rs >= 0) cur = stack[rs & 31];
          if (M.nodes[nd]) cur = mul(M.nodes[nd], cur);
          if (st >= 0) stack[st & 31] = cur;
          p = q; break;
        }
        case 0x07: case 0x08: p += 2; break;
        case 0x27: case 0x47: case 0x28: case 0x48: p += 3; break;
        case 0x67: case 0x68: p += 4; break;
        case 0x09: { const k = a[p + 2]; p += 3 + k * 3; break; }
        case 0x0A: p += 9; break;
        case 0x0B: cur = mul(scaleM(M.scale, M.scale, M.scale), cur); p += 1; break;
        case 0x2B: cur = mul(scaleM(1 / M.scale, 1 / M.scale, 1 / M.scale), cur); p += 1; break;
        case 0x0C: case 0x0D: p += 3; break;
        default: odd++; p = a.length;                           // a command not known: stop rather than misread
      }
    }
    return { pos: new Float32Array(pos), uv: new Float32Array(uv), col: new Float32Array(col), mat: new Uint16Array(mats), n: mats.length, odd };
  }

  return { u16, u32, dict, sections, tex0, btx, decode, bmd, mesh, lit, mul, I, scaleM, transM, FMT, rgba };
})();

if (typeof module !== 'undefined') module.exports = Nitro;
