// Ember Studio DS: the Poké Mart lists, without the page (also runs in node for the tests: tests/ds/shops.js).
//
//   common mart   in the game code (arm9): 19 × (u16 item, u16 badges needed). The game goes through exactly 19 and
//                 puts on the shelf each one whose badge count the player has. Every Poké Mart's first clerk sells it.
//                 Platinum arm9+0xEBAFC, HeartGold / SoulSilver +0xFBF22 (unpacked); found by its shape and by the
//                 code that reads it (a pointer to it in the code).
//   specialty     lists of u16 items ending 0xFFFF, and a table of pointers to them (Platinum 20 at +0x100B1C, read at
//                 +0x46BF0, its decoration marts' 9 just before it at +0x100AF8, all 29 lists packed one after the other
//                 in +0xEB978..0xEBAFC; HeartGold / SoulSilver 30 at +0x10FA3C). The second clerk of a mart, the
//                 Veilstone Department Store. The table is the one the code right after the common mart's reads.
//   who sells     Platinum scripts: 0x0147 u16 opens the common mart, 0x0148 u16 n specialty list n; a real call is
//                 always followed by 0x0061 (release all) — other byte matches are movement data. The script number
//                 is the one the call is in; the map whose header names that script file is where it stands (the
//                 screen asks js/ds/mapdata.js, when it is there).
// Writes: only where the game code can be written (g.arm9Writable: Platinum), each by the caller in one History step.
'use strict';

const DSShops = (() => {
  const N = typeof NDS !== 'undefined' ? NDS : require('./nds.js');
  const { u16, u32 } = N;
  const BASE = 0x02000000, COMMON = 19, HIDDEN = 7, SCRIPTS = { pt: 'fielddata/script/scr_seq.narc', hg: 'a/0/1/2', ss: 'a/0/1/2' };
  // the common mart's tiers: the badges a player needs (the game's own table: 0 badges = 1, 1-2 = 2, 3-4 = 3, 5-6 = 4,
  // 7 = 5, 8 = 6); a tier over 6 is never reached: the item is not on the shelf (HIDDEN)
  const TIERS = [[1, 0], [2, 1], [3, 3], [4, 5], [5, 7], [6, 8]];
  const badgesFor = t => t <= 1 ? 0 : t > 6 ? -1 : TIERS[t - 1][1];

  // ---------- where the tables are (per game object, found once) ----------
  const where = new WeakMap();
  function refsTo(c, v) { const out = []; for (let o = 0; o + 4 <= c.length; o += 4) if (u32(c, o) === v) out.push(o); return out; }
  function locate(g) {
    if (where.has(g)) return where.get(g);
    let loc = null;
    try {
      const c = g.arm9(), items = g.itemNames.length;
      const okItem = v => v > 0 && v < items;
      // the common mart: 19 (item, badges 0..8) with the Poké Ball in it, read by the code (a pointer to it)
      let common = -1, commonRef = -1;
      for (let p = 0; p + COMMON * 4 <= c.length && common < 0; p += 2) {
        let ok = true, ball = false; const bs = new Set();
        for (let k = 0; k < COMMON && ok; k++) { const it = u16(c, p + k * 4), b = u16(c, p + k * 4 + 2); if (!okItem(it) || b > 8) ok = false; if (it === 4) ball = true; bs.add(b); }
        if (!ok || !ball || bs.size < 4) continue;
        const r = refsTo(c, BASE + p); if (r.length) { common = p; commonRef = r[0]; }
      }
      // the specialty lists: a table of pointers to item lists read by the code right after the common mart's (the
      // nearest pointer to a table start). Platinum keeps its 9 decoration-mart lists (command 0x0149, other numbers
      // than items) in the table just before it and in the same block: all the lists of that block are kept, the
      // decoration lists moved as they are when a list before them changes size (span).
      const listLen = p => { const o = p - BASE; if (o < 0 || (o & 1) || o + 2 > c.length) return 0; let n = 0; while (o + n * 2 + 2 <= c.length) { const v = u16(c, o + n * 2); if (v === 0xFFFF) return n; if (!okItem(v) || ++n > 60) return 0; } return 0; };
      let best = null;
      for (let o = 0; o + 4 <= c.length && commonRef >= 0; o += 4) {
        let k = 0; while (o + k * 4 + 4 <= c.length && listLen(u32(c, o + k * 4)) > 0) k++;
        if (k < 8) continue;
        const starts = [];
        for (let s = o; s < o + k * 4; s += 4) for (const x of refsTo(c, BASE + s)) { const d = Math.abs(x - commonRef); if (d < 0x400) starts.push({ s, d }); }
        if (starts.length) {
          const near = starts.reduce((a, b) => b.d < a.d ? b : a), first = Math.min(...starts.map(x => x.s));
          if (!best || near.d < best.d) best = { d: near.d, table: near.s, end: o + k * 4, span: first };
        }
        o += k * 4 - 4;
      }
      if (common >= 0) {
        loc = { common, table: -1, count: 0, span: null, block: null };
        if (best) {
          loc.table = best.table; loc.count = (best.end - best.table) / 4; loc.span = { start: best.span, count: (best.end - best.span) / 4 };
          // the lists' block: they must lie one after the other with nothing between them to be written again whole
          const spans = []; for (let k = 0; k < loc.span.count; k++) { const p = u32(c, loc.span.start + k * 4) - BASE; spans.push([p, p + listLen(BASE + p) * 2 + 2]); }
          spans.sort((x, y) => x[0] - y[0]);
          let tight = true; for (let k = 1; k < spans.length; k++) if (spans[k][0] !== spans[k - 1][1]) tight = false;
          loc.block = { start: spans[0][0], end: spans[spans.length - 1][1], tight };
        }
      }
    } catch (e) { loc = null; }
    where.set(g, loc);
    return loc;
  }
  const ok = g => !!locate(g);

  // ---------- reading ----------
  // the common mart: [{ item, badges }] × 19, in the game's order
  function common(g) {
    const c = g.arm9(), L = locate(g), out = [];
    for (let k = 0; k < COMMON; k++) out.push({ item: u16(c, L.common + k * 4), badges: u16(c, L.common + k * 4 + 2) });
    return out;
  }
  // what the common mart sells with b badges (as the game does it)
  const commonWith = (g, b) => common(g).filter(e => b >= e.badges).map(e => e.item);
  // the lists of a table: [[number…]]
  function read(c, at, n) {
    const out = [];
    for (let k = 0; k < n; k++) { const o = u32(c, at + k * 4) - BASE, l = []; for (let j = 0; u16(c, o + j * 2) !== 0xFFFF; j++) l.push(u16(c, o + j * 2)); out.push(l); }
    return out;
  }
  // the specialty lists: [[item…]] × count (list n is what script command 0x0148 n opens)
  function lists(g) { const L = locate(g); return L.table < 0 ? [] : read(g.arm9(), L.table, L.count); }
  // free places in the lists' block (0 as the game comes); -1 when the lists cannot be written again whole
  function room(g) {
    const L = locate(g); if (!L.block || !L.block.tight) return -1;
    return (L.block.end - L.block.start) / 2 - read(g.arm9(), L.span.start, L.span.count).reduce((a, l) => a + l.length + 1, 0);
  }

  // who sells what: the mart calls in the scripts → [{ kind: 'common' | 'list', list, file, script }] (Platinum).
  // Worked out again when the scripts' file changes. Which map each file belongs to is the map headers' (the screen).
  const seen = new WeakMap();
  function sellers(g) {
    const arc = SCRIPTS[g.key];
    if (!arc || !g.img.has(arc)) return [];
    const id = g.img.id(arc), state = g.img.overrides.get(id) || null, c = seen.get(g);
    if (c && c.state === state) return c.out;
    const out = [];
    N.NARC.parse(g.img.file(arc)).files.forEach((a, f) => {
      const heads = []; for (let o = 0; o + 4 <= a.length; o += 4) { if (u16(a, o) === 0xFD13) break; heads.push(o + 4 + (u32(a, o) | 0)); }
      const script = o => { let s = -1; heads.forEach((h, j) => { if (h <= o && (s < 0 || h > heads[s])) s = j; }); return s + 1; };
      if (g.key === 'pt') {
        // Platinum: 0x0147 u16 (the common mart) or 0x0148 u16 n (list n), then 0x0061 (release all)
        for (let o = 0; o + 6 <= a.length; o++) {
          const cmd = u16(a, o); if ((cmd !== 0x147 && cmd !== 0x148) || u16(a, o + 4) !== 0x61) continue;
          out.push({ kind: cmd === 0x147 ? 'common' : 'list', list: cmd === 0x147 ? -1 : u16(a, o + 2), file: f, script: script(o) });
        }
      } else {
        // HeartGold / SoulSilver: the clerk sets 0x8004 = n (0x0029 0x8004 n) and calls a standard script (0x0014):
        // 2048 runs 0x0113 0x8004 (the common mart), 2052 runs 0x0114 0x8004 (list n)
        for (let o = 0; o + 10 <= a.length; o++) {
          if (u16(a, o) !== 0x29 || u16(a, o + 2) !== 0x8004 || u16(a, o + 6) !== 0x14) continue;
          const std = u16(a, o + 8); if (std !== 0x800 && std !== 0x804) continue;
          out.push({ kind: std === 0x800 ? 'common' : 'list', list: std === 0x800 ? -1 : u16(a, o + 4), file: f, script: script(o) });
        }
      }
    });
    seen.set(g, { state, out });
    return out;
  }

  // Platinum's maps by script file, when js/ds/mapdata.js is not loaded: the map headers (24 bytes a map, script file
  // at +4, place name at +18), found by shape as DSGame.areaNames finds them -> Map(file -> [{ header, place }])
  const placesSeen = new WeakMap();
  function scriptPlaces(g) {
    if (g.key !== 'pt') return null;
    const c = g.arm9();
    if (placesSeen.has(c)) return placesSeen.get(c);
    const out = findPlaces(g, c); placesSeen.set(c, out); return out;
  }
  function findPlaces(g, c) {
    const r = o => c[o] | c[o + 1] << 8, mus = v => v >= 1000 && v <= 1300;
    let best = null;
    for (let s = 0; s + 24 * 100 < c.length; s += 2) {
      if (!mus(r(s + 10))) continue;
      let n = 0; while (s + (n + 1) * 24 <= c.length) { const o = s + n * 24, w = r(o + 14); if (mus(r(o + 10)) && mus(r(o + 12)) && (w === 0xFFFF || w < g.encCount)) n++; else break; }
      if (n >= 400 && (!best || n > best.n)) best = { s, n };
    }
    if (!best) return null;
    const loc = g.lines(433), out = new Map();
    for (let k = 0; k < best.n; k++) { const o = best.s + k * 24, f = r(o + 4); if (!out.has(f)) out.set(f, []); out.get(f).push({ header: k, place: loc[c[o + 18]] || '', loc: c[o + 18] }); }
    return out;
  }

  // ---------- writing (the game code: Platinum; call inside one History step) ----------
  const itemOk = (g, v) => Number.isInteger(v) && v > 0 && v < g.itemNames.length;
  // the 19 of the common mart, all at once: [{ item, badges (the tier) }]. One item at least must be on the shelf from
  // the start (what the shop does with nothing to sell was never seen).
  function setCommon(g, list) {
    const L = locate(g);
    if (list.length !== COMMON) throw new Error('The common mart has 19 places');
    for (const e of list) { if (!itemOk(g, e.item)) throw new Error('No such item: ' + e.item); if (!(Number.isInteger(e.badges) && e.badges >= 0 && e.badges <= 0xFFFF)) throw new Error('A tier is a number 0-65535'); }
    if (!list.some(e => e.badges <= 1)) throw new Error('One item at least must be on the shelf from the start');
    g.editArm9(c => list.forEach((e, k) => { N.w16(c, L.common + k * 4, e.item); N.w16(c, L.common + k * 4 + 2, e.badges); }));
  }
  // specialty list n gets new items: the lists' block is written again in the order its lists are kept (not their
  // numbers), the ones after it moved up or down, their pointers with them. Room comes only from shorter lists.
  function setList(g, n, items) {
    const L = locate(g);
    if (!L.block || !L.block.tight) throw new Error('These shop lists cannot be written again (other data lies between them)');
    if (!(n >= 0 && n < L.count)) throw new Error('No such shop list');
    if (!items.length) throw new Error('A shop sells one item at least');
    for (const v of items) if (!itemOk(g, v)) throw new Error('No such item: ' + v);
    const c0 = g.arm9(), now = read(c0, L.span.start, L.span.count), first = (L.table - L.span.start) / 4, at = k => u32(c0, L.span.start + k * 4) - BASE;
    const order = [...Array(L.span.count).keys()].sort((x, y) => at(x) - at(y));
    now[first + n] = items.slice();
    const need = now.reduce((a, l) => a + l.length + 1, 0), size = (L.block.end - L.block.start) / 2;
    if (need > size) throw new Error(`No room: the shop lists share ${size} places in the game code and would need ${need}. Take items off another list first.`);
    g.editArm9(c => {
      let o = L.block.start;
      for (const k of order) {
        N.w32(c, L.span.start + k * 4, BASE + o);
        for (const v of now[k]) { N.w16(c, o, v); o += 2; }
        N.w16(c, o, 0xFFFF); o += 2;
      }
      for (; o < L.block.end; o += 2) N.w16(c, o, 0xFFFF);
    });
  }

  return { COMMON, HIDDEN, TIERS, badgesFor, locate, ok, common, commonWith, lists, room, sellers, scriptPlaces, setCommon, setList };
})();

if (typeof module !== 'undefined') module.exports = DSShops;
