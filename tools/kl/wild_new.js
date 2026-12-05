// Kachol-Lavan: the new regional Pokémon in the wild, next to their cities (Z:\Projects\Pokemon Editor\Kachol Lavan\Docs\פוקימונים-חדשים.md, section 3).
// Each line puts a family into some slots of an area's grass / surfing / fishing list; the slot keeps its levels, and
// where those levels are at or past the evolution level the evolved form appears instead.
// Grass slots: 0-1 20% each, 2-5 10% each, 6-7 5%, 8-9 4%, 10-11 1%. Surfing: 60 30 5 4 1. Fishing (10): old rod 0-1,
// good rod 2-4, super rod 5-9.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/wild_new.js')); wildNew()
window.wildNew = function () {
  const r = App.rom;
  // family: [base form, evolved form, evolution level]
  const F = {
    hoopoe: [304, 305, 18], camel: [339, 340, 30], crab: [326, 327, 28], lionfish: [330, 331, 30], starling: [358, 359, 32],
    date: [298, 299, 32], tilapia: [323, 324, 33], olive: [344, 345, 34], boar: [351, 352, 34], cat: [315, 316, 36],
    cham: [317, 317, 999], lion: [337, 338, 40], fennec: [288, 289, 28], scorp: [390, 391, 30], fly: [290, 292, 10],
  };
  // [map, kind, family, slots]
  const PLAN = [
    // Rosh HaAyin and the coastal plain
    ['3.19', 'grass', 'hoopoe', [2, 3, 4]],
    ['1.0', 'grass', 'hoopoe', [2, 3]], ['1.0', 'grass', 'fly', [4, 5]],
    // Ashdod: the port
    ['3.5', 'water', 'crab', [1]], ['3.5', 'fish', 'crab', [1, 3, 6]], ['1.4', 'water', 'crab', [1]],
    // the northern Negev and Beersheba
    ['3.29', 'grass', 'camel', [2, 3]], ['3.29', 'grass', 'scorp', [6]],
    ['3.20', 'grass', 'camel', [2, 3]], ['3.20', 'grass', 'fennec', [4]],
    ['3.28', 'grass', 'fennec', [2, 3]], ['3.28', 'grass', 'scorp', [4, 5]], ['3.28', 'grass', 'camel', [6]],
    ['1.81', 'grass', 'scorp', [2, 3]], ['1.82', 'grass', 'scorp', [2, 3]],
    // the Arava and Eilat
    ['3.30', 'grass', 'fennec', [2, 3]], ['3.30', 'grass', 'scorp', [4]], ['3.31', 'grass', 'fennec', [2]], ['3.31', 'grass', 'camel', [3, 4]],
    ['3.32', 'grass', 'scorp', [2, 3]], ['3.33', 'grass', 'fennec', [2, 3]],
    ['3.8', 'water', 'lionfish', [0]], ['3.8', 'fish', 'lionfish', [0, 2, 3, 5, 6]],
    // Masada and the Dead Sea
    ['1.90', 'grass', 'starling', [2, 3, 4]], ['1.91', 'grass', 'starling', [2, 3]], ['1.92', 'grass', 'starling', [2, 3]], ['1.93', 'grass', 'starling', [2, 3]], ['1.94', 'grass', 'starling', [2, 3, 4]],
    // the Jordan Valley
    ['3.34', 'grass', 'date', [2, 3, 4]], ['3.34', 'grass', 'starling', [6]], ['3.35', 'grass', 'date', [2, 3]],
    // Tiberias and the Kinneret, the Hula
    ['3.7', 'water', 'tilapia', [0]], ['3.7', 'fish', 'tilapia', [0, 2, 3, 5, 6]], ['3.37', 'water', 'tilapia', [0]], ['3.38', 'water', 'tilapia', [0]], ['3.12', 'water', 'tilapia', [1]],
    ['1.63', 'grass', 'fly', [2, 3]], ['1.64', 'grass', 'fly', [2]], ['1.65', 'grass', 'fly', [2]], ['1.66', 'grass', 'fly', [2]],
    // the Galilee and Nazareth
    ['3.36', 'grass', 'olive', [2, 3]], ['3.36', 'grass', 'fly', [4, 5]],
    ['3.27', 'grass', 'olive', [2, 3]], ['3.27', 'grass', 'boar', [4]],
    // Haifa and the Carmel
    ['3.43', 'grass', 'boar', [2, 3, 4]], ['3.44', 'grass', 'boar', [2, 3]],
    // the coast road, Ra'anana
    ['3.23', 'grass', 'cat', [2, 3]], ['3.24', 'grass', 'cat', [2, 3, 4]], ['3.24', 'water', 'crab', [1]],
    // around Tel Aviv
    ['3.25', 'grass', 'cham', [2, 3]], ['3.25', 'grass', 'cat', [4]], ['3.26', 'grass', 'cham', [2, 3]],
    // the road up to Jerusalem
    ['3.21', 'grass', 'lion', [4, 5]], ['3.22', 'grass', 'lion', [4, 5]], ['3.41', 'grass', 'lion', [2, 3]], ['3.42', 'grass', 'lion', [2, 3]],
    ['1.39', 'grass', 'lion', [6]], ['1.40', 'grass', 'lion', [6]], ['1.41', 'grass', 'lion', [6]],
  ];
  const L = App.getLists().species, out = [];
  // fishing: the fourth list of the wild header (FireRed: header + 16), 10 slots
  const fishInfo = (g, n) => { const hd = Wild.headers().find(h => h.g === g && h.n === n); if (!hd) return null; const p = r.ptr(hd.off + 16); return p < 0 ? null : { info: p, mons: r.ptr(p + 4) }; };
  for (const [key, kind, fam, slots] of PLAN) {
    const [g, n] = key.split('.').map(Number), [base, evo, at] = F[fam];
    const pick = lvl => lvl >= at ? evo : base;
    if (kind === 'fish') {
      const fi = fishInfo(g, n); if (!fi || fi.mons < 0) { out.push(key + ' fish: none'); continue; }
      for (const s of slots) r.w16(fi.mons + s * 4 + 2, pick(r.u8[fi.mons + s * 4 + 1]));
      out.push(key + ' fish ' + fam); continue;
    }
    const w = Wild.read(g, n, kind); if (!w) { out.push(key + ' ' + kind + ': none'); continue; }
    const list = w.slots.map(s => ({ ...s }));
    for (const s of slots) if (list[s]) list[s].sp = pick(list[s].max);
    Wild.write(g, n, kind, w.rate, list);
    out.push(key + ' ' + kind + ' ' + fam + ' → ' + [...new Set(slots.map(s => L[list[s] && list[s].sp]))].join('/'));
  }
  r.dirty = true;
  return out;
};
'wildNew ready';
