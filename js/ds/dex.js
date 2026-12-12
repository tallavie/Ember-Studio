// Ember Studio DS: the Pokédex page of a Pokémon (category, height, weight, the entry), read from the game's own text.
//
//   DSDex.of(g)              -> the game's Pokédex banks (below), or null when the game does not have them where expected
//   DSDex.read(g, sp)        -> { cat, entry, height, weight, dm, hg, form } or null (sp 1..493; 0 and past 493: null)
//   DSDex.setCategory(g, sp, text) / DSDex.setEntry(g, sp, text)   (wrap in DS.step: one Undo step each)
//   DSDex.limits(g)          -> { cat: letters, lines, width }: what the game's own text keeps within
//
// Where (found in the ROMs by content, banks checked against the decomps):
// - The entry: HeartGold bank 803 and SoulSilver 804 (pokeheartgold ZUKAN_FLAVOR_GMM, one per version); Platinum 706,
//   the one of its nine entry banks with Platinum's own text (698 Diamond, 699 Pearl, 700 a Diamond copy, 701-705
//   French, German, Italian, Spanish, Japanese). Platinum's number is by content, not seen in the game's Pokédex.
// - The category ("Seed Pokémon"): HeartGold/SoulSilver 816 (the decomp's own-language bank); Platinum 711 (the same
//   block 105 banks earlier). 718 / 823 are the same text again, for the foreign-language Pokédex.
// - Height and weight as the Pokédex prints them ("2'04”", "15.2 lbs.", padded with U+2007): Platinum 709 and 707,
//   HGSS 814 and 812; Giratina's Altered Forme in the next bank (710 / 708, 815 / 813: the decomps' _GIRA banks).
//   The numbers (tenths of metres and of kilograms) are in zukan_data, member 0 and 1 (Platinum
//   application/zukanlist/zkn_data/zukan_data.narc and _gira.narc, HGSS a/0/7/4 and a/2/1/4); the game uses them for
//   the size comparison and the sort, the page shows the text. Read only here: an edit would have to change both
//   archives and both banks (the text is not the numbers turned into feet: 23 weights differ by 0.1 lbs).
(function (root, make) {
  const m = make(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = m; else root.DSDex = m;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  // nds.js is a script's const in the page (not a property of window), a module under node
  const N = () => typeof NDS !== 'undefined' ? NDS : root.NDS || (typeof require === 'function' ? require('./nds.js') : null);
  const PT = { entry: 706, cat: 711, height: [709, 710], weight: [707, 708], data: ['application/zukanlist/zkn_data/zukan_data.narc', 'application/zukanlist/zkn_data/zukan_data_gira.narc'] };
  const HGSS = { cat: 816, height: [814, 815], weight: [812, 813], data: ['a/0/7/4', 'a/2/1/4'] };
  const SETS = { pt: PT, hg: Object.assign({ entry: 803 }, HGSS), ss: Object.assign({ entry: 804 }, HGSS) };
  const LAST = 493, GIRATINA = 487;
  const u32 = (a, o) => (a[o] | a[o + 1] << 8 | a[o + 2] << 16 | a[o + 3] << 24) >>> 0;

  // the banks, when they look like the Pokédex's: 494 lines each, a height with a foot mark, a weight with a unit
  const checked = new WeakMap();
  function of(g) {
    const s = g && SETS[g.key]; if (!s) return null;
    if (checked.has(g)) return checked.get(g);
    let ok = null;
    try {
      const n = b => g.lines(b).length > LAST;
      if ([s.entry, s.cat, ...s.height, ...s.weight].every(n) && /'\d\d”$/.test(g.line(s.height[0], 1)) && /(lbs\.|kg)$/.test(g.line(s.weight[0], 1))) ok = s;
    } catch (e) { ok = null; }
    checked.set(g, ok);
    return ok;
  }
  // the numbers of one archive (0 the usual one, 1 Giratina's Altered Forme), read again when the archive changes
  const nums = new WeakMap();
  function numbers(g, k) {
    const s = of(g), nds = N(); if (!s || !nds) return null;
    const id = g.img.id(s.data[k]); if (id < 0) return null;
    let per = nums.get(g.img); if (!per) nums.set(g.img, per = {});
    const key = g.img.overrides.get(id) || null, c = per[k];
    if (c && c.key === key) return c.v;
    let v = null;
    try { const f = nds.NARC.parse(g.img.file(id)).files; if (f[0] && f[1] && f[0].length > LAST * 4 && f[1].length > LAST * 4) v = { h: f[0], w: f[1] }; } catch (e) { v = null; }
    per[k] = { key, v };
    return v;
  }

  function read(g, sp) {
    const s = of(g); if (!s || !(sp >= 1 && sp <= LAST)) return null;
    const k = sp === GIRATINA ? 1 : 0, n = numbers(g, k);       // Giratina's page shows its Altered Forme, its usual form
    return { cat: g.line(s.cat, sp), entry: g.line(s.entry, sp), height: g.line(s.height[k], sp).trim().replace(/ /g, ''),
      weight: g.line(s.weight[k], sp).trim().replace(/ /g, ''), dm: n ? u32(n.h, sp * 4) : null, hg: n ? u32(n.w, sp * 4) : null,
      form: sp === GIRATINA ? 'Altered Forme' : '' };
  }

  // what the game's own text keeps within: the longest category, the most lines and the widest line of an entry
  const lim = new WeakMap();
  function limits(g) {
    const s = of(g); if (!s) return null;
    if (lim.has(g)) return lim.get(g);
    let lines = 1, width = 1;
    for (let i = 1; i <= LAST; i++) { const L = g.line(s.entry, i).split('\n'); lines = Math.max(lines, L.length); for (const l of L) width = Math.max(width, l.length); }
    const v = { cat: g.maxLen(s.cat), lines, width };
    lim.set(g, v);
    return v;
  }
  function setCategory(g, sp, text) {
    const s = of(g); if (!s || !(sp >= 1 && sp <= LAST)) throw new Error('No Pokédex page for #' + sp);
    const max = limits(g).cat; if (text.length > max) throw new Error(max + ' letters at most');
    g.setLine(s.cat, sp, text);
  }
  function setEntry(g, sp, text) {
    const s = of(g); if (!s || !(sp >= 1 && sp <= LAST)) throw new Error('No Pokédex page for #' + sp);
    const L = limits(g), rows = text.split('\n');
    if (rows.length > L.lines) throw new Error(L.lines + ' lines at most');
    if (rows.some(r => r.length > L.width)) throw new Error(L.width + ' letters a line at most');
    g.setLine(s.entry, sp, text);
  }

  return { SETS, of, read, limits, setCategory, setEntry, numbers };
});
