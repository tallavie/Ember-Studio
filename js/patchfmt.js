// Patch files: apply an IPS, UPS, BPS or xdelta (VCDIFF) patch to a ROM, and read what a patch says about the ROM it
// needs (BPS and UPS carry the CRC32 of their base ROM, so the editor can tell which game and version a hack was made from).
//   PatchFmt.detect(u8) -> 'ips' | 'ups' | 'bps' | 'vcdiff' | null
//   PatchFmt.needs(u8)  -> { format, srcSize, srcCrc, dstSize, dstCrc } (what can be known without the base ROM)
//   PatchFmt.apply(base, patch) -> { data, format, srcOk, dstOk, notes[] }   (throws with a plain message when it can't)
'use strict';

const PatchFmt = (() => {
  let table = null;
  function crc32(u8, start = 0, end = u8.length) {
    if (!table) { table = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; for (let i = start; i < end; i++) c = table[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  const hex8 = v => (v >>> 0).toString(16).toUpperCase().padStart(8, '0');
  const r32 = (u, o) => (u[o] | (u[o + 1] << 8) | (u[o + 2] << 16) | (u[o + 3] << 24)) >>> 0;
  const magic = (u, s) => [...s].every((c, i) => u[i] === c.charCodeAt(0));

  function detect(u) {
    if (magic(u, 'PATCH')) return 'ips';
    if (magic(u, 'UPS1')) return 'ups';
    if (magic(u, 'BPS1')) return 'bps';
    if (u[0] === 0xD6 && u[1] === 0xC3 && u[2] === 0xC4) return 'vcdiff';
    return null;
  }

  // beat's variable-length numbers (UPS / BPS)
  function reader(u, p = 0) {
    return {
      get p() { return p; }, set p(v) { p = v; },
      byte() { if (p >= u.length) throw new Error(T('The patch file ends too early.')); return u[p++]; },
      num() { let d = 0, s = 1; for (;;) { const x = this.byte(); d += (x & 0x7F) * s; if (x & 0x80) break; s *= 128; d += s; } return d; },
    };
  }

  function needs(u) {
    const f = detect(u), r = reader(u, 4);
    if (f === 'ups') { const srcSize = r.num(), dstSize = r.num(); return { format: f, srcSize, dstSize, srcCrc: hex8(r32(u, u.length - 12)), dstCrc: hex8(r32(u, u.length - 8)) }; }
    if (f === 'bps') { const srcSize = r.num(), dstSize = r.num(); return { format: f, srcSize, dstSize, srcCrc: hex8(r32(u, u.length - 12)), dstCrc: hex8(r32(u, u.length - 8)) }; }
    return { format: f };
  }

  function ips(base, u) {
    const out = [], notes = [];
    let data = base.slice(), p = 5, size = base.length;
    const grow = n => { if (n > data.length) { const d = new Uint8Array(n); d.set(data); data = d; } size = Math.max(size, n); };
    for (;;) {
      if (p + 3 > u.length) throw new Error(T('The patch file ends too early.'));
      if (u[p] === 0x45 && u[p + 1] === 0x4F && u[p + 2] === 0x46 && (p + 3 === u.length || p + 6 === u.length)) {
        if (p + 6 === u.length) { const t = (u[p + 3] << 16) | (u[p + 4] << 8) | u[p + 5]; data = data.slice(0, t); size = t; notes.push('truncate'); }
        break;
      }
      const off = (u[p] << 16) | (u[p + 1] << 8) | u[p + 2], len = (u[p + 3] << 8) | u[p + 4]; p += 5;
      if (len) { grow(off + len); data.set(u.subarray(p, p + len), off); p += len; }
      else { const n = (u[p] << 8) | u[p + 1], v = u[p + 2]; p += 3; grow(off + n); data.fill(v, off, off + n); }
    }
    return { data: data.subarray(0, size), notes, out };
  }

  function ups(base, u) {
    const r = reader(u, 4), srcSize = r.num(), dstSize = r.num(), end = u.length - 12;
    const srcCrc = r32(u, end), dstCrc = r32(u, end + 4);
    const data = new Uint8Array(dstSize); data.set(base.subarray(0, Math.min(base.length, dstSize)));
    let pos = 0;
    while (r.p < end) {
      pos += r.num();
      for (;;) { const x = r.byte(); if (pos < dstSize) data[pos] = (pos < base.length ? base[pos] : 0) ^ x; pos++; if (!x) break; }
    }
    return { data, srcOk: base.length === srcSize && crc32(base) === srcCrc, dstOk: crc32(data) === dstCrc, srcCrc: hex8(srcCrc), notes: [] };
  }

  function bps(base, u) {
    const r = reader(u, 4), srcSize = r.num(), dstSize = r.num(), metaLen = r.num(); r.p += metaLen;
    const end = u.length - 12, srcCrc = r32(u, end), dstCrc = r32(u, end + 4);
    const data = new Uint8Array(dstSize);
    let out = 0, srcRel = 0, dstRel = 0;
    while (r.p < end) {
      const d = r.num(), cmd = d % 4, len = Math.floor(d / 4) + 1;
      if (out + len > dstSize) throw new Error(T('The patch file is damaged.'));
      if (cmd === 0) { for (let i = 0; i < len; i++, out++) data[out] = base[out]; }
      else if (cmd === 1) { data.set(u.subarray(r.p, r.p + len), out); r.p += len; out += len; }
      else if (cmd === 2) { const o = r.num(); srcRel += (o & 1 ? -1 : 1) * Math.floor(o / 2); for (let i = 0; i < len; i++) data[out++] = base[srcRel++]; }
      else { const o = r.num(); dstRel += (o & 1 ? -1 : 1) * Math.floor(o / 2); for (let i = 0; i < len; i++) data[out++] = data[dstRel++]; }
    }
    return { data, srcOk: base.length === srcSize && crc32(base) === srcCrc, dstOk: crc32(data) === dstCrc, srcCrc: hex8(srcCrc), notes: [] };
  }

  // VCDIFF (RFC 3284) as xdelta3 writes it, without secondary compression (xdelta3 -S none, or a patch that has none).
  let codeTable = null;
  function defaultCodeTable() {
    if (codeTable) return codeTable;
    const t = [], e = (t1, s1, m1, t2 = 0, s2 = 0, m2 = 0) => t.push([t1, s1, m1, t2, s2, m2]);
    e(2, 0, 0); e(1, 0, 0);                                         // RUN, ADD with the size in the instructions
    for (let s = 1; s <= 17; s++) e(1, s, 0);
    for (let m = 0; m < 9; m++) { e(3, 0, m); for (let s = 4; s <= 18; s++) e(3, s, m); }
    for (let m = 0; m < 6; m++) for (let a = 1; a <= 4; a++) for (let s = 4; s <= 6; s++) e(1, a, 0, 3, s, m);
    for (let m = 6; m < 9; m++) for (let a = 1; a <= 4; a++) e(1, a, 0, 3, 4, m);
    for (let m = 0; m < 9; m++) e(3, 4, m, 1, 1, 0);
    return (codeTable = t);
  }
  function vcdiff(base, u) {
    let p = 4;
    const byte = () => { if (p >= u.length) throw new Error(T('The patch file ends too early.')); return u[p++]; };
    const num = () => { let v = 0; for (;;) { const x = byte(); v = v * 128 + (x & 0x7F); if (!(x & 0x80)) return v; } };
    const hi = byte();
    if (hi & 1) { const id = byte(); if (id) throw new Error(T('This xdelta patch is compressed a second time (secondary compression). Make it again with "xdelta3 -S none", or apply it with xdelta first.')); }
    if (hi & 2) throw new Error(T('This xdelta patch uses its own code table, which the editor cannot read yet.'));
    if (hi & 4) p += num();                                         // application header (xdelta3: the file names)
    const ct = defaultCodeTable(), chunks = []; let total = 0, adlerBad = 0;
    const outSoFar = () => { const d = new Uint8Array(total); let o = 0; for (const c of chunks) { d.set(c, o); o += c.length; } return d; };
    while (p < u.length) {
      const wi = byte(); let seg = null;
      if (wi & 3) {
        const len = num(), pos = num();
        const src = wi & 1 ? base : outSoFar();
        if (pos + len > src.length) throw new Error(T('This patch was made for a different ROM.'));
        seg = src.subarray(pos, pos + len);
      }
      num();                                                         // length of the delta encoding
      const tlen = num(), di = byte();
      if (di) throw new Error(T('This xdelta patch is compressed a second time (secondary compression). Make it again with "xdelta3 -S none", or apply it with xdelta first.'));
      const dataLen = num(), instLen = num(), addrLen = num();
      let adler = null;
      if (wi & 4) { adler = ((u[p] << 24) | (u[p + 1] << 16) | (u[p + 2] << 8) | u[p + 3]) >>> 0; p += 4; }
      let dp = p, ip = p + dataLen, ap = ip + instLen; const iend = ap, aend = ap + addrLen; p = aend;
      const inum = () => { let v = 0; for (;;) { const x = u[ip++]; v = v * 128 + (x & 0x7F); if (!(x & 0x80)) return v; } };
      const anum = () => { let v = 0; for (;;) { const x = u[ap++]; v = v * 128 + (x & 0x7F); if (!(x & 0x80)) return v; } };
      const segLen = seg ? seg.length : 0, win = new Uint8Array(tlen);
      const near = [0, 0, 0, 0], same = new Array(3 * 256).fill(0); let nextNear = 0, out = 0;
      const addr = (mode) => {
        const here = segLen + out; let a;
        if (mode === 0) a = anum();
        else if (mode === 1) a = here - anum();
        else if (mode < 6) a = near[mode - 2] + anum();
        else a = same[(mode - 6) * 256 + u[ap++]];
        near[nextNear] = a; nextNear = (nextNear + 1) % 4; same[a % (3 * 256)] = a;
        return a;
      };
      const run = (type, size, mode) => {
        if (type === 1) { win.set(u.subarray(dp, dp + size), out); dp += size; out += size; }
        else if (type === 2) { win.fill(u[dp++], out, out + size); out += size; }
        else if (type === 3) {
          const a = addr(mode);
          for (let i = 0; i < size; i++) { const x = a + i; win[out++] = x < segLen ? seg[x] : win[x - segLen]; }
        }
      };
      while (ip < iend) {
        const [t1, s1, m1, t2, s2, m2] = ct[u[ip++]];
        if (t1) run(t1, s1 || inum(), m1);
        if (t2) run(t2, s2 || inum(), m2);
      }
      if (out !== tlen) throw new Error(T('The patch file is damaged.'));
      if (adler !== null) { let a = 1, b = 0; for (let i = 0; i < win.length; i++) { a = (a + win[i]) % 65521; b = (b + a) % 65521; } if (((b << 16) | a) >>> 0 !== adler) adlerBad++; }
      chunks.push(win); total += tlen;
    }
    return { data: outSoFar(), srcOk: null, dstOk: adlerBad ? false : null, notes: adlerBad ? ['checksum'] : [] };
  }

  function apply(base, patch) {
    const format = detect(patch);
    if (!format) throw new Error(T('This is not a patch file the editor knows (IPS, UPS, BPS or xdelta).'));
    const r = { ips, ups, bps, vcdiff }[format](base, patch);
    return Object.assign({ format, srcOk: null, dstOk: null }, r);
  }

  return { detect, needs, apply, crc32, hex8 };
})();
