// Ember Studio DS: the Pokémon the game gives (starters, gifts, eggs) and the legendaries and other Pokémon that stand
// in the world to be battled, as the game's own code and scripts say. Read only.
//
//   DSGifts.scan(g) -> { gifts: [entry], legends: [entry] }, worked out again when the scripts or the code change
//     entry: { kind: 'starter' | 'gift' | 'egg' | 'battle', species, level (null when the script reads it from a
//              variable it does not set), levels ([n] or, for a version's two paths, [45, 70]), item, file, at,
//              maps: [map index], place }
//   DSGifts.species(g, 'gifts' | 'legends') -> Set of species (for the board's Highlight)
//
// Found by the command and what always comes with it (an opcode followed by a likely species and level is not enough:
// tables and movement data match that too). From the decomps (pokeheartgold asm/macros/script.inc) and, for Platinum,
// from the known gifts and battles (Eevee Lv 20, Porygon Lv 25; Giratina Lv 47, Heatran Lv 50):
// - give: Platinum 0x0096 species, level, item, var (the answer: always a variable, 0x800C); HGSS 0x0089 (GiveMon)
//   species, level, item, form, ability, var. The item must be a real item.
// - egg: Platinum 0x0097 species, n; HGSS 0x008A (GiveEgg) species, n. Kept only in a script file a map names (Platinum's
//   file 1117 has the bytes in a table and no map).
// - battle: Platinum 0x02BD species, level, then 0x001F or 0x00EC (the legendaries, Drifloon) and 0x0124 species, level,
//   then 0x00EC (Rotom, Spiritomb); HGSS 0x024D (WildBattle) species, level, shiny byte, then 0x001F.
// - HGSS gives Lugia, Ho-Oh, Latias and Latios through variables: the species is every SetVar (0x0029) of that
//   variable in the file, the level every SetVar of the level's variable in the 80 bytes before (a version's two paths:
//   Lv 45 and 70, both shown). A SetVar counts only when it reaches the command (see reaches()).
// - starters: the table the game makes them from: Platinum overlay 78 +0x1BC0 (choose_starter_app.c), HGSS arm9
//   +0x108514 (choose_starter.c), three u32; nothing when they do not look like three Pokémon.
//   The offsets are those of the USA games; elsewhere the three values must still look like Pokémon, else nothing.
// Not seen: roaming Pokémon (Mesprit, Cresselia, the birds in Platinum, the beasts in HGSS), trades, and anything given
// or battled through other commands or a variable set in another file. Known to be missed that way: HGSS's Shuckle
// (Cianwood), the Spearow with mail and the Togepi Egg; Platinum's Shaymin and the Distortion World's Giratina.
// HGSS's Tentacool Lv 15 (file 878, Cianwood City) is a whole GiveMon, but whether the game reaches it is not known.
(function (root, make) {
  const m = make(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = m; else root.DSGifts = m;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const N = () => typeof NDS !== 'undefined' ? NDS : root.NDS || (typeof require === 'function' ? require('./nds.js') : null);
  const Maps = () => typeof DSMaps !== 'undefined' ? DSMaps : root.DSMaps || null;
  const Gfx = () => typeof DSGfx !== 'undefined' ? DSGfx : root.DSGfx || null;
  const u16 = (a, o) => a[o] | a[o + 1] << 8, u32 = (a, o) => (a[o] | a[o + 1] << 8 | a[o + 2] << 16 | a[o + 3] << 24) >>> 0;
  const LAST = 493;
  const isVar = v => (v >= 0x4000 && v <= 0x40FF) || (v >= 0x8000 && v <= 0x80FF);
  const isMon = v => v >= 1 && v <= LAST, isLv = v => v >= 1 && v <= 100;

  const PT = { scripts: 'fielddata/script/scr_seq.narc', give: 0x96, egg: 0x97, battles: [[0x2BD, [0x1F, 0xEC]], [0x124, [0xEC]]], starters: { ov: 78, at: 0x1BC0 } };
  const HGSS = { scripts: 'a/0/1/2', give: 0x89, egg: 0x8A, wild: 0x24D, setVar: 0x29, starters: { arm9: 0x108514 } };
  const SETS = { pt: PT, hg: HGSS, ss: HGSS };

  // the starters: three u32 species in the table the game makes them from
  function starters(g, S) {
    let a = null, at = 0;
    try {
      if (S.starters.arm9 != null) { a = g.img.arm9Code(); at = S.starters.arm9; }
      else { const ov = Gfx() && Gfx().overlay(g.img, S.starters.ov); a = ov && ov.u8; at = S.starters.at; }
    } catch (e) { a = null; }
    if (!a || at + 12 > a.length) return [];
    const sp = [0, 1, 2].map(i => u32(a, at + i * 4));
    return sp.every(isMon) ? sp.map((species, i) => ({ kind: 'starter', species, level: 5, levels: [5], item: 0, file: -1, at: at + i * 4, maps: [], place: '' })) : [];
  }

  // the script files a map names (its header's script) -> Map(file -> [map index]); null when the maps are not known
  function byFile(g) {
    const M = Maps(); if (!M) return null;
    let m; try { m = M.of(g); } catch (e) { return null; }
    const out = new Map();
    m.headers().forEach((h, i) => { if (!out.has(h.script)) out.set(h.script, []); out.get(h.script).push(i); });
    out.place = i => { try { return m.placeName(i); } catch (e) { return ''; } };
    return out;
  }

  const seen = new WeakMap();
  function scan(g) {
    const S = g && SETS[g.key], nds = N(); if (!S || !nds || !g.img.has(S.scripts)) return { gifts: [], legends: [] };
    const id = g.img.id(S.scripts), state = g.img.overrides.get(id) || null, code = g.img.arm9Code ? g.img.arm9Code() : null;
    const c = seen.get(g); if (c && c.state === state && c.code === code) return c.out;
    const files = nds.NARC.parse(g.img.file(id)).files, maps = byFile(g), nItems = (g.itemNames || []).length || 1000;
    const gifts = starters(g, S), legends = [];
    const where = (f, e) => { const ms = maps ? maps.get(f) || [] : []; e.maps = ms; e.place = ms.length ? maps.place(ms[0]) : ''; return e; };
    files.forEach((a, f) => {
      // past the table of script starts (u32 offsets ending 0xFD13): what follows is the code
      const heads = []; let o0 = 0;
      for (; o0 + 4 <= a.length; o0 += 4) { if (u16(a, o0) === 0xFD13) { o0 += 2; break; } heads.push(o0 + 4 + (u32(a, o0) | 0)); }
      // the script a place is in: from its start to the next script's (a temporary variable such as 0x8004 is set for
      // other things elsewhere in the file)
      const span = at => { let s = o0, e = a.length; for (const x of heads) { if (x <= at && x > s) s = x; if (x > at && x < e) e = x; } return [s, e]; };
      const setVars = (v, s, e) => { const out = []; for (let o = s; o + 6 <= e; o++) if (u16(a, o) === S.setVar && u16(a, o + 2) === v) out.push({ o, val: u16(a, o + 4) }); return out; };
      const levelsOf = (v, at) => isLv(v) ? [v] : isVar(v) && S.setVar ? [...new Set(setVars(v, Math.max(o0, at - 80), at).filter(x => isLv(x.val)).map(x => x.val))] : [];
      // a SetVar that reaches the command: in its script before it, or followed (past other SetVars) by a Jump (0x16) or
      // a Call (0x1A) into its script before it (Oak's three Kanto starters each set the species and call one place)
      const reaches = (o, at) => {
        const [s] = span(at); if (o >= s && o < at) return true;
        let p = o + 6; while (p + 6 <= a.length && u16(a, p) === S.setVar) p += 6;
        if (p + 6 > a.length || (u16(a, p) !== 0x16 && u16(a, p) !== 0x1A)) return false;
        const t = p + 6 + (u32(a, p + 2) | 0); return t >= s && t <= at;
      };
      const speciesOf = (v, at) => isMon(v) ? [v] : isVar(v) && S.setVar ? [...new Set(setVars(v, o0, a.length).filter(x => reaches(x.o, at)).map(x => x.val).filter(isMon))] : [];
      // a row of a table, not a command: the same species again within the next 12 bytes (Platinum's Pal Park, Villa and
      // Mystery Zone files have such rows that start with the egg command's number)
      const tableRow = (o, sp) => { for (let k = o + 4; k + 2 <= Math.min(a.length, o + 16); k += 2) if (u16(a, k) === sp) return true; return false; };
      for (let o = o0; o + 8 <= a.length; o++) {
        const op = u16(a, o);
        if (op === S.give) {
          const pt = S === PT, n = pt ? 10 : 14; if (o + n > a.length) continue;
          const sp = u16(a, o + 2), lv = u16(a, o + 4), item = u16(a, o + 6), ret = u16(a, o + n - 2);
          if (!isVar(ret) || item >= nItems || (!pt && (u16(a, o + 8) > 31 || u16(a, o + 10) > 400))) continue;
          const lvs = levelsOf(lv, o);
          for (const s of speciesOf(sp, o)) if (lvs.length || isVar(lv)) gifts.push(where(f, { kind: 'gift', species: s, level: lvs.length === 1 ? lvs[0] : null, levels: lvs, item, file: f, at: o }));
        } else if (op === S.egg) {
          const sp = u16(a, o + 2), n = u16(a, o + 4);
          if (!isMon(sp) || n > 0xFF || isVar(u16(a, o + 6)) || tableRow(o, sp) || !maps || !maps.has(f)) continue;
          gifts.push(where(f, { kind: 'egg', species: sp, level: null, levels: [], item: 0, file: f, at: o }));
        } else if (S.wild && op === S.wild) {
          if (o + 9 > a.length || a[o + 6] > 1 || u16(a, o + 7) !== 0x1F) continue;
          const lvs = levelsOf(u16(a, o + 4), o);
          for (const s of speciesOf(u16(a, o + 2), o)) if (lvs.length) legends.push(where(f, { kind: 'battle', species: s, level: lvs.length === 1 ? lvs[0] : null, levels: lvs, item: 0, file: f, at: o, shiny: !!a[o + 6] }));
        } else if (S.battles) {
          const b = S.battles.find(x => x[0] === op); if (!b) continue;
          const sp = u16(a, o + 2), lv = u16(a, o + 4);
          if (!isMon(sp) || !isLv(lv) || !b[1].includes(u16(a, o + 6))) continue;
          legends.push(where(f, { kind: 'battle', species: sp, level: lv, levels: [lv], item: 0, file: f, at: o }));
        }
      }
    });
    const out = { gifts, legends };
    seen.set(g, { state, code, out });
    return out;
  }
  function species(g, which) { return new Set((scan(g)[which] || []).map(e => e.species)); }

  return { SETS, scan, species };
});
