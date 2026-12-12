// Ember Studio DS: BLZ, the "backward LZ" packing of the DS game code (HeartGold and SoulSilver pack their arm9 and
// most overlays with it; Platinum packs nothing). Also runs in node for the tests.
//
// A packed module is [raw prefix][packed stream][pad][8-byte footer]. The footer: u32 = packed length (stream + pad +
// footer, 24 bits) | footer length (8 + pad, top 8 bits), u32 = how much longer the unpacked module is. The game's own
// routine (in the arm9, at +0x970) unpacks it in place, from the end towards the start: a flag byte for 8 tokens
// (bit 7 first), a literal byte, or a pair (hi, lo): length (hi >> 4) + 3, distance ((hi & 15) << 8 | lo) + 3 ahead
// in the output. It stops when the stream is used up.
//
// encode() writes a stream the game unpacks the same way:
//  - an optimal parse (the fewest bytes), from the longest match at every position (hash chains, 4098 bytes back);
//  - the first `keep` bytes stay raw (0x4000 for the arm9: the secure area must not change);
//  - unpacking in place must never write over bytes of the stream it has not read yet: the raw prefix starts where
//    (bytes out - bytes in) is at a running maximum, counting every flag byte before its tokens;
//  - `size`: the result is exactly that long (the game's own length), so nothing that points at the module's end
//    (the header, the module params, the footer after it) changes. The raw prefix is made longer until the result
//    fits, and a few pairs at the end are written as literals to use up the last bytes, so the footer stays 8–11
//    bytes as other tools expect. Nintendo's own packing of the HeartGold arm9 is ~8.7 KB longer than this one, so
//    there is room for edits; when there is not, encode() throws (nothing is written).
'use strict';

const BLZ = (() => {
  const r32 = (a, o) => (a[o] | a[o + 1] << 8 | a[o + 2] << 16 | a[o + 3] << 24) >>> 0;

  // packed bytes -> the unpacked module, or null when the footer says it is not packed
  function decode(p) {
    const n = p.length;
    if (n < 8) return null;
    const inc = r32(p, n - 4); if (!inc) return null;
    const hdr = p[n - 5], enc = p[n - 8] | p[n - 7] << 8 | p[n - 6] << 16;
    if (hdr < 8 || enc > n || hdr > enc) throw new Error('Packed game code with a broken footer');
    const raw = n + inc, top = n - enc, out = new Uint8Array(raw);
    out.set(p.subarray(0, n - hdr));                    // the raw prefix (and the stream, read from the same place)
    let ip = n - hdr, op = raw;
    while (ip > top) {
      let flags = p[--ip];
      for (let b = 0; b < 8 && ip > top; b++, flags <<= 1) {
        if (!(flags & 0x80)) { out[--op] = p[--ip]; continue; }
        const hi = p[--ip], lo = p[--ip], d = ((hi & 15) << 8 | lo) + 3;
        let len = (hi >> 4) + 3;
        if (op + d > raw || op - len < 0) throw new Error('Packed game code that does not unpack');
        while (len--) { out[op - 1] = out[op - 1 + d]; op--; }
      }
    }
    if (op !== top) throw new Error('Packed game code that unpacks to the wrong size');
    return out;
  }

  // the optimal parse of D[keep..N) read from the end: tokens in the order the game reads them
  function parse(D, keep) {
    const N = D.length, M = N - keep;
    const R = new Uint8Array(M); for (let i = 0; i < M; i++) R[i] = D[N - 1 - i];
    const HB = 1 << 16, head = new Int32Array(HB).fill(-1), prev = new Int32Array(M).fill(-1);
    const L = new Uint8Array(M), dist = new Uint16Array(M);
    const hash = i => ((R[i] << 8) ^ (R[i + 1] << 4) ^ R[i + 2]) & (HB - 1);
    let ins = 0;
    for (let i = 0; i < M; i++) {
      while (ins <= i - 3) { if (ins + 2 < M) { const h = hash(ins); prev[ins] = head[h]; head[h] = ins; } ins++; }
      if (i + 3 > M) continue;
      const lim = Math.min(18, M - i); let best = 0, bd = 0;
      for (let j = head[hash(i)]; j >= 0 && i - j <= 4098; j = prev[j]) {
        if (R[j + best] !== R[i + best]) continue;
        let l = 0; while (l < lim && R[j + l] === R[i + l]) l++;
        if (l > best) { best = l; bd = i - j; if (l === lim) break; }
      }
      if (best >= 3) { L[i] = best; dist[i] = bd; }
    }
    const cost = new Float64Array(M + 1), pick = new Uint8Array(M);    // bits: a literal 9, a pair 17
    for (let i = M - 1; i >= 0; i--) {
      let c = 9 + cost[i + 1], ch = 1;
      for (let l = 3; l <= L[i]; l++) { const x = 17 + cost[i + l]; if (x < c) { c = x; ch = l; } }
      cost[i] = c; pick[i] = ch;
    }
    const tok = [];                                     // [position in R, length (1 = literal), distance]
    for (let i = 0; i < M;) { const l = pick[i]; tok.push([i, l, l === 1 ? 0 : dist[i]]); i += l; }
    return { R, tok };
  }

  // the cuts where unpacking in place is safe: [tokens, bytes covered, stream bytes]
  function safeCuts(tok) {
    const out = []; let k = 0, m = 0, fmax = -Infinity;
    for (let t = 0; t < tok.length; t++) {
      if (!(t & 7)) { k++; if (m - k > fmax) fmax = m - k; }
      const l = tok[t][1]; if (l === 1) { k++; m++; } else { k += 2; m += l; }
      if (m - k >= fmax) out.push([t + 1, m, k]);
      if (m - k > fmax) fmax = m - k;
    }
    return out;
  }
  const streamLen = (lits, pairs, T) => lits + 2 * pairs + ((T + 7) >> 3);

  // raw (Uint8Array) -> packed bytes. o.keep: bytes at the start that stay raw; o.size: the exact length wanted
  function encode(raw, o = {}) {
    const N = raw.length, keep = Math.min(o.keep || 0, N);
    const { R, tok } = parse(raw, keep);
    const cuts = safeCuts(tok);
    let cut;
    if (o.size == null) {                              // the shortest
      let best = Infinity;
      for (const c of cuts) { const tot = N - c[1] + c[2] + 8; if (tot <= best) { best = tot; cut = c; } }
      if (!cut) cut = [0, 0, 0];
    } else {
      if (o.size & 3) throw new Error('A packed module must be a whole number of words long');
      let best = -1;
      for (const c of cuts) { const tot = N - c[1] + c[2] + 8; if (tot <= o.size && tot > best) { best = tot; cut = c; } }
      if (!cut) throw new Error('The changed game code does not pack into its old size: undo the last change to it');
    }
    const T0 = cut[0], use = tok.slice(0, T0).map(x => x.slice());
    let lits = 0, pairs = 0; for (const x of use) if (x[1] === 1) lits++; else pairs++;
    let T = T0, c = streamLen(lits, pairs, T);
    const s = N - cut[1];
    let pad = o.size == null ? (4 - ((s + c + 8) & 3)) & 3 : o.size - (s + c + 8);
    // use up the last bytes: the first pairs the game reads become literals (only the start of the stream changes,
    // so the cut stays safe; checked again below)
    for (let q = 0; pad > 3 && q < use.length; q++) {
      const l = use[q][1]; if (l === 1) continue;
      const c2 = streamLen(lits + l, pairs - 1, T + l - 1), grow = c2 - c;
      if (grow > pad) continue;
      const lit = []; for (let j = 0; j < l; j++) lit.push([use[q][0] + j, 1, 0]);
      use.splice(q, 1, ...lit); q += l - 1;
      lits += l; pairs--; T += l - 1; c = c2; pad -= grow;
    }
    if (pad < 0 || pad > 3) throw new Error('The changed game code does not pack into its old size: undo the last change to it');
    // the in-place check on the stream as written
    { let k = 0, m = 0, fmax = -Infinity;
      for (let t = 0; t < use.length; t++) { if (!(t & 7)) { k++; fmax = Math.max(fmax, m - k); } const l = use[t][1]; if (l === 1) { k++; m++; } else { k += 2; m += l; } if (t < use.length - 1) fmax = Math.max(fmax, m - k); }
      if (use.length && m - k < fmax) throw new Error('BLZ: the packed stream would not unpack in place'); }
    const enc = c + pad + 8, file = new Uint8Array(s + enc);
    file.set(raw.subarray(0, s));
    let w = s + c;                                       // written backwards, as the game reads it
    for (let t = 0; t < use.length; t += 8) {
      const grp = use.slice(t, t + 8); let flags = 0;
      grp.forEach((x, j) => { if (x[1] !== 1) flags |= 0x80 >> j; });
      file[--w] = flags;
      for (const [i, l, d] of grp) {
        if (l === 1) file[--w] = R[i];
        else { const v = (l - 3) << 12 | (d - 3); file[--w] = v >> 8; file[--w] = v & 255; }
      }
    }
    if (w !== s) throw new Error('BLZ: stream length');
    file.fill(0xFF, s + c, s + c + pad);
    const e = s + enc, inc = N - e;
    file[e - 8] = enc & 255; file[e - 7] = enc >> 8 & 255; file[e - 6] = enc >> 16 & 255; file[e - 5] = 8 + pad;
    file[e - 4] = inc & 255; file[e - 3] = inc >> 8 & 255; file[e - 2] = inc >> 16 & 255; file[e - 1] = inc >>> 24;
    return file;
  }

  return { decode, encode };
})();

if (typeof module !== 'undefined') module.exports = BLZ;
