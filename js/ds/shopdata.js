// Ember Studio DS: the Poké Mart lists, without the page (also runs in node for the tests: tests/ds/shops.js).
//
//   common mart   in the game code (arm9): 19 × (u16 item, u16 badges needed). The game goes through exactly 19 and
//                 puts on the shelf each one whose badge count the player has. Every Poké Mart's first clerk sells it.
//                 Platinum arm9+0xEBAFC, HeartGold / SoulSilver +0xFBF22 (unpacked); found by its shape and by the
//                 code that reads it (a pointer to it in the code).
//   specialty     lists of u16 items ending 0xFFFF, and a table of pointers to them (Platinum 29 at +0x100AF8, lists
//                 packed one after the other in +0xEB978..0xEBAFC; HeartGold / SoulSilver 30 at +0x10FA3C). The second
//                 clerk of a mart, the Veilstone Department Store. The table is the one the same code reads.
//   who sells     Platinum scripts: 0x0147 u16 opens the common mart, 0x0148 u16 n specialty list n; a real call is
//                 always followed by 0x0061 (release all) — other byte matches are movement data. The script number
//                 is the one the call is in; the map whose header names that script file is where it stands (the
//                 screen asks js/ds/mapdata.js, when it is there).
// Writes: only where the game code can be written (g.arm9Writable: Platinum), each by the caller in one History step.
'use strict';

const DSShops = (() => {
  const N = typeof NDS !== 'undefined' ? NDS : require('./nds.js');
  const { u16, u32 } = N;
  const BASE = 0x02000000, COMMON = 19, HIDDEN = 7, SCRIPTS = { pt: 'fielddata/script/scr_seq.narc' };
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
      // the specialty lists: a run of pointers to item lists, whose start the same code reads (a pointer near the
      // common mart's)
      const listLen = p => { const o = p - BASE; if (o < 0 || (o & 1) || o + 2 > c.length) return 0; let n = 0; while (o + n * 2 + 2 <= c.length) { const v = u16(c, o + n * 2); if (v === 0xFFFF) return n; if (!okItem(v) || ++n > 60) return 0; } return 0; };
      let table = -1, count = 0;
      for (let o = 0; o + 4 <= c.length; o += 4) {
        let k = 0; while (o + k * 4 + 4 <= c.length && listLen(u32(c, o + k * 4)) > 0) k++;
        if (k < 8) continue;
        for (let s = o; s < o + k * 4; s += 4) {
          const r = refsTo(c, BASE + s);
          if (r.some(x => commonRef >= 0 && Math.abs(x - commonRef) < 0x400)) { table = s; count = (o + k * 4 - s) / 4; break; }
        }
        if (table >= 0) break;
        o += k * 4 - 4;
      }
      if (common >= 0) {
        loc = { common, table, count, block: null };
        if (table >= 0) {
          // the lists' block: they must lie one after the other with nothing between them to be written again whole
          const spans = []; for (let k = 0; k < count; k++) { const p = u32(c, table + k * 4) - BASE; spans.push([p, p + listLen(BASE + p) * 2 + 2]); }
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
  // the specialty lists: [[item…]] × count
  function lists(g) {
    const c = g.arm9(), L = locate(g), out = [];
    for (let k = 0; k < L.count; k++) { const o = u32(c, L.table + k * 4) - BASE, l = []; for (let n = 0; u16(c, o + n * 2) !== 0xFFFF; n++) l.push(u16(c, o + n * 2)); out.push(l); }
    return out;
  }
  // free items in the lists' block (0 as the game comes); -1 when the lists cannot be written again whole
  function room(g) {
    const L = locate(g); if (!L.block || !L.block.tight) return -1;
    return (L.block.end - L.block.start) / 2 - lists(g).reduce((a, l) => a + l.length + 1, 0);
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
      for (let o = 0; o + 6 <= a.length; o++) {
        const cmd = u16(a, o); if ((cmd !== 0x147 && cmd !== 0x148) || u16(a, o + 4) !== 0x61) continue;
        let s = -1; heads.forEach((h, j) => { if (h <= o && (s < 0 || h > heads[s])) s = j; });
        out.push({ kind: cmd === 0x147 ? 'common' : 'list', list: cmd === 0x147 ? -1 : u16(a, o + 2), file: f, script: s + 1 });
      }
    });
    seen.set(g, { state, out });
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
    const now = lists(g), c0 = g.arm9(), at = k => u32(c0, L.table + k * 4) - BASE;
    const order = [...Array(L.count).keys()].sort((x, y) => at(x) - at(y));
    now[n] = items.slice();
    const need = now.reduce((a, l) => a + l.length + 1, 0), size = (L.block.end - L.block.start) / 2;
    if (need > size) throw new Error(`No room: the shop lists share ${size} places in the game code and would need ${need}. Take items off another list first.`);
    g.editArm9(c => {
      let o = L.block.start;
      for (const k of order) {
        N.w32(c, L.table + k * 4, BASE + o);
        for (const v of now[k]) { N.w16(c, o, v); o += 2; }
        N.w16(c, o, 0xFFFF); o += 2;
      }
      for (; o < L.block.end; o += 2) N.w16(c, o, 0xFFFF);
    });
  }

  return { COMMON, HIDDEN, TIERS, badgesFor, locate, ok, common, commonWith, lists, room, sellers, setCommon, setList };
})();

if (typeof module !== 'undefined') module.exports = DSShops;
