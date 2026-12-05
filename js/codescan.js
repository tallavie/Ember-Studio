// Finds the functions of the clean game that read the editor's tables (fingerprints: js/codesigs_gen3.js, made by
// tools/gen_codesigs.py) in any ROM of the same game: in their place, moved, changed a little, or replaced by a jump to
// new code. A function that is found and still used tells, from its literal pool, where this ROM keeps each table.
'use strict';
const CodeScan = (() => {
  const ANCHOR = 16, B = 0x01000193;
  // the fingerprints of which clean game, for a version key (code + revision)
  const BASE = { BPRE0: 'BPRE1', BPRE1: 'BPRE1', BPGE0: 'BPRE1', BPGE1: 'BPRE1', BPEE0: 'BPEE0' };
  // code the editor itself patches in the clean game: not a sign that a hack replaced anything
  // [base, from, to, what]
  const OWN = [['BPRE1', 0x431A0, 0x431A8, 'Ember Studio: more evolution methods']];

  function fnv(u, at, n, masked) {
    let h = 0x811C9DC5 | 0, mi = 0;
    for (let j = 0; j < n; j++) {
      while (mi < masked.length && masked[mi][0] + masked[mi][1] <= j) mi++;
      if (mi < masked.length && masked[mi][0] <= j) continue;
      h = Math.imul(h ^ u[at + j], 0x01000193);
    }
    return h >>> 0;
  }
  // one 32-byte block: its hash, and how many of its bytes count (a block that is almost all pointers proves nothing)
  function fnvBlock(u, at, n, masked, from, len) {
    let h = 0x811C9DC5 | 0, kept = 0;
    for (let j = from; j < Math.min(n, from + len); j++) {
      if (masked.some(m => m[0] <= j && j < m[0] + m[1])) continue;
      h = Math.imul(h ^ u[at + j], 0x01000193); kept++;
    }
    return [h >>> 0, kept];
  }
  // FireRed 1.1 address -> the same place in another FireRed / LeafGreen version (js/symbols_gen3.js)
  function shifted(key, a) {
    if (key === 'BPRE1' || key === 'BPEE0') return a;
    const sh = typeof Gen3Symbols !== 'undefined' && Gen3Symbols._shift[key]; if (!sh) return -1;
    let lo = 0, hi = sh.length - 1, d = null;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (sh[m][0] <= a) { d = sh[m][1]; lo = m + 1; } else hi = m - 1; }
    return d === null ? -1 : a + d;
  }
  // the first instructions jump away: "ldr rX, [pc, #n]; bx rX" or "ldr rX, [pc, #n]; mov pc, rX" -> where to
  function jumpAway(rom, a) {
    const u = rom.u8;
    for (let i = 0; i < 8; i += 2) {
      const h1 = rom.r16(a + i), h2 = rom.r16(a + i + 2);
      if ((h1 & 0xF800) !== 0x4800) continue;
      const rd = (h1 >> 8) & 7, lit = ((a + i + 4) & ~3) + (h1 & 0xFF) * 4;
      const bx = (h2 & 0xFF87) === 0x4700 && ((h2 >> 3) & 15) === rd;
      const movpc = (h2 & 0xFF00) === 0x4600 && (h2 & 0x87) === 0x87 && ((h2 >> 3) & 15) === rd;
      if ((bx || movpc) && lit + 4 <= u.length) { const v = rom.r32(lit); return (v >>> 24) === 8 || (v >>> 24) === 9 ? (v & 0x1FFFFFE) : -1; }
    }
    return null;
  }
  // BL targets called from inside [a, a + n)
  function calls(rom, a, n, out) {
    for (let i = a; i + 3 < a + n; i += 2) {
      const h1 = rom.r16(i), h2 = rom.r16(i + 2);
      if ((h1 & 0xF800) === 0xF000 && (h2 & 0xF800) === 0xF800) {
        let off = ((h1 & 0x7FF) << 12) | ((h2 & 0x7FF) << 1); if (off & 0x400000) off -= 0x800000;
        out.add(i + 4 + off); i += 2;
      }
    }
  }

  // -> { base, funcs: [{ name, at, status, live, target, reads }], tables: { key: { votes: {off: n}, readers, found, replaced, changed } }, summary }
  function run(rom, key) {
    const base = BASE[key], sigs = typeof CodeSigs !== 'undefined' && base && CodeSigs[base];
    if (!sigs) return null;
    const t0 = performance.now(), u = rom.u8, size = u.length & ~1;
    // 1. every place an anchor (16 bytes) of a fingerprint occurs: a rolling hash over halfwords
    const want = new Map(), bloom = new Uint8Array(1 << 17);
    sigs.forEach((s, i) => { const h = s[4] >>> 0; (want.get(h) || want.set(h, []).get(h)).push(i); bloom[(h >>> 3) & 0x1FFFF] |= 1 << (h & 7); });
    let pw = 1; for (let k = 0; k < ANCHOR / 2 - 1; k++) pw = Math.imul(pw, B);
    const hits = sigs.map(() => []);
    let h = 0;
    for (let p = 0; p < ANCHOR; p += 2) h = (Math.imul(h, B) + (u[p] | (u[p + 1] << 8))) | 0;
    for (let p = 0; p + ANCHOR <= size; p += 2) {
      const hu = h >>> 0;
      if (bloom[(hu >>> 3) & 0x1FFFF] & (1 << (hu & 7))) {
        const list = want.get(hu);
        if (list) for (const i of list) {
          const s = sigs[i], st = p - s[3];
          if (st >= 0 && st + s[2] <= size && hits[i].length < 8 && fnv(u, st, s[2], s[7]) === s[5] >>> 0) hits[i].push(st);
        }
      }
      if (p + ANCHOR + 1 < size) h = (Math.imul((h - Math.imul(u[p] | (u[p + 1] << 8), pw)) | 0, B) + (u[p + ANCHOR] | (u[p + ANCHOR + 1] << 8))) | 0;
    }
    // 2. each function: in place, moved, changed, replaced or not found
    const funcs = sigs.map((s, i) => {
      const exp = shifted(key, s[1]), f = { name: s[0], size: s[2], exp, at: -1, status: 'missing', target: -1, reads: s[8] };
      const hs = hits[i];
      if (exp >= 0 && hs.includes(exp)) { f.at = exp; f.status = 'same'; }
      else if (hs.length === 1) { f.at = hs[0]; f.status = 'moved'; }
      else if (hs.length > 1) f.status = 'ambiguous';
      else if (exp >= 0 && exp + s[2] <= size) {
        const own = OWN.find(o => o[0] === base && o[1] < s[1] + s[2] && s[1] <= o[1]);
        const j = jumpAway(rom, exp);
        if (j !== null) { f.status = 'replaced'; f.target = j; }
        else {
          // changed a little: most of its meaningful blocks (16+ bytes that count) are still the same
          let same = 0, all = 0;
          s[6].forEach((bh, b) => { const [hh, kept] = fnvBlock(u, exp, s[2], s[7], b * 32, 32); if (kept >= 16) { all++; if (hh === bh >>> 0) same++; } });
          const blocks = { length: all };
          if (all >= 2 && same >= 2 && same * 2 >= all) { f.status = own ? 'own' : 'changed'; f.at = exp; f.sameBlocks = same + '/' + blocks.length; if (own) f.note = own[3]; }
        }
      }
      return f;
    });
    // 3. still used? one found in its own place is; one found elsewhere needs a call from another found function
    const called = new Set();
    for (const f of funcs) if (f.at >= 0) calls(rom, f.at, f.size, called);
    const ptrTo = new Set();
    for (const f of funcs) if (f.status === 'moved') ptrTo.add((0x08000000 + f.at + 1) >>> 0);
    if (ptrTo.size) for (let p = 0; p + 4 <= size; p += 4) { const v = rom.r32(p); if (ptrTo.has(v)) ptrTo.delete(v); }
    // a ROM where most of the code moved was linked again from the source: its moved functions are its own code. In a
    // ROM where the code stayed, a copy found elsewhere may be a leftover: it counts only if something calls it.
    const relinked = funcs.filter(f => f.status === 'moved').length > funcs.filter(f => f.status === 'same').length;
    for (const f of funcs) f.live = f.status === 'same' || f.status === 'changed' || f.status === 'own'
      || (f.status === 'moved' && (relinked || called.has(f.at) || !ptrTo.has((0x08000000 + f.at + 1) >>> 0)));
    // 4. what each live function's literal pool says about the tables
    const tables = {};
    for (const f of funcs) for (const [slot, tk, add] of f.reads) {
      const t = tables[tk] || (tables[tk] = { votes: {}, readers: 0, found: 0, replaced: [], changed: [], missing: [] });
      t.readers++;
      if (f.status === 'replaced') { t.replaced.push(f.name); continue; }
      if (f.status === 'changed') t.changed.push(f.name);
      if (f.status === 'missing' || f.status === 'ambiguous') { t.missing.push(f.name); continue; }
      if (!f.live || f.at < 0) continue;
      const v = rom.r32(f.at + slot);
      if ((v >>> 24) !== 8 && (v >>> 24) !== 9) continue;
      const off = (v & 0x1FFFFFF) - add;
      if (off < 0 || off >= size) continue;
      t.found++; t.votes[off] = (t.votes[off] || 0) + 1;
    }
    for (const t of Object.values(tables)) {
      const top = Object.entries(t.votes).sort((a, b) => b[1] - a[1])[0];
      t.off = top ? +top[0] : -1; t.agree = top ? top[1] : 0;
    }
    const count = st => funcs.filter(f => f.status === st).length;
    const own = [...new Set(funcs.filter(f => f.status === 'own').map(f => f.note))];
    return { base, funcs, tables, relinked, own, ms: Math.round(performance.now() - t0),
      summary: { total: funcs.length, same: count('same'), moved: count('moved'), changed: count('changed') + count('own'), replaced: count('replaced'),
        missing: count('missing') + count('ambiguous'), live: funcs.filter(f => f.live).length } };
  }
  return { run, shifted, jumpAway };
})();
