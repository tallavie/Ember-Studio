// pokeemerald-expansion: reads its data with the layout of its version (src/rom_header_rhh.c gives the version and the
// counts; the structs are from include/pokemon.h, move.h and item.h of that version), and checks every part against
// the data before using it. A part that does not check stays off. Read only: nothing here writes.
'use strict';
const Expansion = (() => {
  // known layouts, by "major.minor" (1.16 and 1.17 are the same for every field read here). Fields that depend on the
  // game's own config (gender differences, footprints, overworld sprites) are found by the data, not listed here.
  const LAYOUTS = {
    '1.16': {
      species: { hp: 0, atk: 1, def: 2, spe: 3, spa: 4, spd: 5, type1: 6, type2: 7, catchRate: 8, expYield: [10, 2], evs: [12, 2],
        item1: [14, 2], item2: [16, 2], gender: 18, eggCycles: 19, friendship: 20, growth: 21, egg1: 22, egg2: 23,
        ab1: [24, 2], ab2: [26, 2], ab3: [28, 2], category: [31, 13], name: [44, 13] },
      // MoveInfo: name and description pointers, effect u16, then bit fields (type:5 category:2 power:9 accuracy:7 target:9)
      moves: { name: 0, desc: 4, effect: 8 },
      // ItemInfo
      items: { price: 0, desc: 12, name: 20, holdEffect: 28, param: 29, flags: 30, icon: 36, iconPal: 40, stride: 48 },
      abilities: { name: [0, 17], desc: 20, stride: 28 },
    },
  };
  LAYOUTS['1.17'] = LAYOUTS['1.16'];
  const ptr = (rom, o) => rom.ptr(o);
  const text = (rom, p, max) => p < 0 ? '' : Charmap.decode(rom.u8, p, max).text;

  // ---------- each part, checked ----------
  function species(rom, x, sc, L) {
    const si = sc.tabs.speciesInfo, off = si && si.off >= 0 ? si.off : sc.hdr && sc.hdr.ptrs.speciesInfo;
    if (!(off >= 0)) return null;
    const stride = si && si.stride || 0; if (!stride) return null;
    const count = Math.min(x.species, Math.floor((rom.size - off) / stride));
    const at = sp => off + sp * stride;
    // Bulbasaur: 45/49/49/45/65/65, Grass/Poison (types 12 and 3 in the expansion), and a name
    const b = at(1), s = L.species;
    if (![45, 49, 49, 45, 65, 65].every((v, i) => rom.u8[b + i] === v) || !text(rom, b + s.name[0], s.name[1])) return null;
    // pointer fields: offsets where every Pokémon holds a pointer or nothing, and most hold a pointer
    const n = Math.min(count, 400), slots = [];
    for (let f = 0; f + 4 <= stride; f += 4) {
      let ok = 0, nul = 0;
      for (let sp = 1; sp < n; sp++) { const v = rom.r32(at(sp) + f); if (v === 0) nul++; else if (ptr(rom, at(sp) + f) >= 0) ok++; }
      if (ok + nul === n - 1 && ok >= (n - 1) * 0.2) slots.push(f);
    }
    // the first is the Pokédex text, then the front animation frames, front and back pictures, palettes and the icon
    const desc = slots.find(f => f >= 56); if (desc === undefined) return null;
    const p = { desc, frontPic: desc + 12, backPic: desc + 16, pal: desc + 20, shinyPal: desc + 24, icon: desc + 28 };
    const lz = (sp, f) => { const q = ptr(rom, at(sp) + f); return q >= 0 && rom.u8[q] === 0x10; };
    if (![1, 4, 7, 25].every(sp => lz(sp, p.frontPic) && lz(sp, p.backPic) && lz(sp, p.pal))) delete p.frontPic, delete p.backPic, delete p.pal, delete p.shinyPal;
    // level-up moves: the first pointer after the icon that leads to {move, level} pairs ending with 0xFFFF
    const lvl = q => { if (q < 0) return false; for (let i = 0; i < 40; i++) { const m = rom.r16(q + i * 4); if (m === 0xFFFF) return i > 0; if (m >= x.moves || rom.r16(q + i * 4 + 2) > 100) return false; } return false; };
    const ls = slots.find(f => f > desc + 28 && [1, 4, 7, 25, 150].every(sp => lvl(ptr(rom, at(sp) + f))));
    if (ls !== undefined) {
      p.learnset = ls; p.teachable = ls + 4; p.eggMoves = ls + 8; p.evolutions = ls + 12;
      // evolutions: {method, param, target, params} 12 bytes, ending with method 0xFFFF; Bulbasaur -> Ivysaur at 16
      const e = ptr(rom, at(1) + p.evolutions);
      if (!(e >= 0 && rom.r16(e + 4) === 2 && rom.r16(e + 2) === 16)) delete p.evolutions;
    }
    return { off, stride, count, at, f: s, p };
  }

  function moves(rom, x, sc, L) {
    const off = sc.hdr && sc.hdr.ptrs.moves; if (!(off >= 0)) return null;
    const m = L.moves;
    // the stride: every move has a name and a description pointer, and Pound (1) has power 40, accuracy 100, 35 PP
    for (let stride = 12; stride <= 96; stride += 4) {
      const at = i => off + i * stride;
      if (![...Array(40).keys()].every(i => ptr(rom, at(i + 1) + m.name) >= 0 && ptr(rom, at(i + 1) + m.desc) >= 0)) continue;
      const d = decodeMove(rom, at(1));
      if (d.power === 40 && d.acc === 100 && d.pp === 35) return { off, stride, count: Math.min(x.moves, Math.floor((rom.size - off) / stride)), at, f: m };
    }
    return null;
  }
  function decodeMove(rom, a) {
    const b10 = rom.u8[a + 10], w10 = rom.r16(a + 10), w12 = rom.r16(a + 12);
    return { effect: rom.r16(a + 8), type: b10 & 31, category: (b10 >> 5) & 3, power: (w10 >> 7) & 0x1FF, acc: w12 & 0x7F, target: (w12 >> 7) & 0x1FF, pp: rom.u8[a + 14] };
  }

  function items(rom, x, sc, L) {
    const off = sc.hdr && sc.hdr.ptrs.items, it = L.items; if (!(off >= 0)) return null;
    const at = i => off + i * it.stride;
    const named = [...Array(60).keys()].filter(i => { const q = ptr(rom, at(i + 1) + it.name); return q >= 0 && text(rom, q, x.itemNameLen + 1).length > 1; }).length;
    if (named < 55) return null;
    // and the first items are Poké Balls, the way every version so far starts them
    if (![...Array(10).keys()].some(i => /ball$/i.test(text(rom, ptr(rom, at(i + 1) + it.name), x.itemNameLen + 1)))) return null;
    return { off, stride: it.stride, count: Math.min(x.items, Math.floor((rom.size - off) / it.stride)), at, f: it };
  }

  function abilities(rom, x, L) {
    const off = x.abilityInfo, a = L.abilities; if (!(off >= 0)) return null;
    const at = i => off + i * a.stride;
    if (!/^stench$/i.test(text(rom, at(1) + a.name[0], a.name[1]))) return null;
    return { off, stride: a.stride, count: Math.min(x.abilities, Math.floor((rom.size - off) / a.stride)), at, f: a };
  }

  // -> null when this is not an expansion game; else { version, layout: known?, species, moves, items, abilities } (each part null when it did not check)
  function profile(rom, sc) {
    const x = sc && sc.rhh; if (!x) return null;
    const L = LAYOUTS[x.major + '.' + x.minor] || LAYOUTS['1.17'];   // an unknown version: try the newest known one, the data decides
    const e = { version: x.version, known: !!LAYOUTS[x.major + '.' + x.minor], layout: LAYOUTS[x.major + '.' + x.minor] ? x.major + '.' + x.minor : '1.17', rhh: x,
      species: species(rom, x, sc, L), moves: moves(rom, x, sc, L), items: items(rom, x, sc, L), abilities: abilities(rom, x, L) };
    // the order of the types (enum Type): Bulbasaur is Grass/Poison (13, 4), Thunderbolt is Electric (14)
    e.typesOk = !!(e.species && e.moves) && rom.u8[e.species.at(1) + 6] === 13 && rom.u8[e.species.at(1) + 7] === 4 && decodeMove(rom, e.moves.at(85)).type === 14;
    return e;
  }

  // ---------- reading ----------
  function lists(rom, e) {
    const out = { species: [], moves: [], items: [], abilities: [], types: null };
    if (e.species) for (let i = 0; i < e.species.count; i++) out.species.push(text(rom, e.species.at(i) + e.species.f.name[0], e.species.f.name[1]));
    if (e.moves) for (let i = 0; i < e.moves.count; i++) out.moves.push(text(rom, ptr(rom, e.moves.at(i) + e.moves.f.name), 40));
    if (e.items) for (let i = 0; i < e.items.count; i++) out.items.push(text(rom, ptr(rom, e.items.at(i) + e.items.f.name), e.rhh.itemNameLen + 1));
    if (e.abilities) for (let i = 0; i < e.abilities.count; i++) out.abilities.push(text(rom, e.abilities.at(i), e.abilities.f.name[1]));
    return out;
  }
  function mon(rom, e, sp) {
    const S = e.species, a = S.at(sp), f = S.f, u = rom.u8, r16 = k => rom.r16(a + f[k][0]);
    const evs = r16('evs');
    const d = { name: text(rom, a + f.name[0], f.name[1]), category: text(rom, a + f.category[0], f.category[1]),
      stats: [u[a + f.hp], u[a + f.atk], u[a + f.def], u[a + f.spa], u[a + f.spd], u[a + f.spe]],
      types: [u[a + f.type1], u[a + f.type2]], catchRate: u[a + f.catchRate], expYield: r16('expYield'),
      evs: [evs & 3, (evs >> 2) & 3, (evs >> 4) & 3, (evs >> 8) & 3, (evs >> 10) & 3, (evs >> 6) & 3],
      items: [r16('item1'), r16('item2')], gender: u[a + f.gender], eggCycles: u[a + f.eggCycles], friendship: u[a + f.friendship],
      growth: u[a + f.growth], eggGroups: [u[a + f.egg1], u[a + f.egg2]], abilities: [r16('ab1'), r16('ab2'), r16('ab3')] };
    const P = S.p;
    if (P.desc !== undefined) d.dex = text(rom, ptr(rom, a + P.desc), 400);
    if (P.learnset !== undefined) {
      d.learnset = []; const q = ptr(rom, a + P.learnset);
      for (let i = 0; q >= 0 && i < 100; i++) { const m = rom.r16(q + i * 4); if (m === 0xFFFF) break; d.learnset.push({ level: rom.r16(q + i * 4 + 2), move: m }); }
      d.teachable = []; const t = ptr(rom, a + P.teachable);
      for (let i = 0; t >= 0 && i < 400; i++) { const m = rom.r16(t + i * 2); if (m === 0xFFFF || m === 0 || m >= e.rhh.moves) break; d.teachable.push(m); }
    }
    if (P.evolutions !== undefined) {
      d.evolutions = []; const q = ptr(rom, a + P.evolutions);
      for (let i = 0; q >= 0 && i < 32; i++) { const m = rom.r16(q + i * 12); if (m === 0xFFFF) break; d.evolutions.push({ method: m, param: rom.r16(q + i * 12 + 2), target: rom.r16(q + i * 12 + 4) }); }
    }
    return d;
  }
  // the front (or back) picture, 64x64, as a canvas; null when the pictures did not check
  function picture(rom, e, sp, back, shiny) {
    const P = e.species.p, a = e.species.at(sp);
    if (P.frontPic === undefined) return null;
    const g = ptr(rom, a + (back ? P.backPic : P.frontPic)), pl = ptr(rom, a + (shiny ? P.shinyPal : P.pal));
    if (g < 0 || pl < 0) return null;
    try {
      const px = Gfx.tilesToPixels(rom.decompress(rom.u8, g).subarray(0, 0x800), 64, 64);
      const pal = Gfx.readPal(rom.decompress(rom.u8, pl), 0, 16);
      const c = h('canvas', { width: 64, height: 64, style: { width: '128px', height: '128px', imageRendering: 'pixelated' } });
      c.getContext('2d').putImageData(Gfx.toImageData(px, 64, 64, pal, true), 0, 0);
      return c;
    } catch (err) { return null; }
  }
  function move(rom, e, i) {
    const a = e.moves.at(i);
    return Object.assign(decodeMove(rom, a), { name: text(rom, ptr(rom, a + e.moves.f.name), 40), desc: text(rom, ptr(rom, a + e.moves.f.desc), 300) });
  }
  function item(rom, e, i) {
    const a = e.items.at(i), f = e.items.f;
    return { name: text(rom, ptr(rom, a + f.name), e.rhh.itemNameLen + 1), price: rom.r32(a + f.price), desc: text(rom, ptr(rom, a + f.desc), 300),
      holdEffect: rom.u8[a + f.holdEffect], param: rom.u8[a + f.param], pocket: rom.u8[a + f.flags] >> 3, importance: rom.u8[a + f.flags] & 3 };
  }
  return { profile, lists, mon, picture, move, item, decodeMove };
})();
