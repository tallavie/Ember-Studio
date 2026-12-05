// "ROM report": what is this ROM? Which game and version, is it clean or a hack, what kind of hack (made with binary
// tools like AdvanceMap / HMA, or rebuilt from the decompiled source), and where each of its tables is - found three
// ways and checked by its shape, with a confidence for each. Read only: nothing here changes the ROM.
//   1. the Game Freak header at 0x100: pointers to the Pokémon pictures, names, base stats, items and moves. The game
//      keeps it for the GameCube games, and the decompilations build it from the real addresses, so it survives hacks.
//   2. the code's own pointers to each table (js/symbols_gen3.js): a binary hack that moved a table changes all of them.
//   3. the table's address in the official version (pret symbol files).
'use strict';

const HackScan = (() => {
  const SYMS = () => (typeof Gen3Symbols !== 'undefined' ? Gen3Symbols : {});
  const GAMES = { PR: 'FireRed', PG: 'LeafGreen', PE: 'Emerald', XV: 'Ruby', XP: 'Sapphire' };
  const LANGS = { E: 'US', J: 'Japan', F: 'France', D: 'Germany', S: 'Spain', I: 'Italy' };
  const HDR = { frontPics: 0x128, backPics: 0x12C, pals: 0x130, shinyPals: 0x134, icons: 0x138, iconPalIds: 0x13C,
    speciesNames: 0x144, moveNames: 0x148, speciesInfo: 0x1BC, abilityNames: 0x1C0, abilityDescriptions: 0x1C4, items: 0x1C8, moves: 0x1CC };
  const LABEL = { speciesNames: 'Pokémon names', moveNames: 'Move names', moves: 'Moves (power, type…)', speciesInfo: 'Pokémon base stats',
    abilityNames: 'Ability names', abilityDescriptions: 'Ability descriptions', items: 'Items', itemEffects: 'Item effects', trainers: 'Trainers',
    trainerClassNames: 'Trainer classes', trainerPics: 'Trainer pictures', trainerPals: 'Trainer palettes', mapGroups: 'Maps', mapLayouts: 'Map layouts',
    wild: 'Wild Pokémon', evolutions: 'Evolutions', learnsets: 'Level-up moves', eggMoves: 'Egg moves', tmCompat: 'TM/HM compatibility', tmMoves: 'TM/HM moves',
    tutorMoves: 'Tutor moves', tutorCompat: 'Tutor compatibility', typeEffectiveness: 'Type chart', typeNames: 'Type names', frontPics: 'Pokémon front pictures',
    backPics: 'Pokémon back pictures', pals: 'Pokémon palettes', shinyPals: 'Shiny palettes', icons: 'Pokémon icons', iconPalIds: 'Icon palettes',
    moveDescriptions: 'Move descriptions', pokedex: 'Pokédex entries', moveAnims: 'Move animations', animPics: 'Move animation pictures', songs: 'Songs',
    scriptCmds: 'Script commands', specials: 'Specials', objectGfx: 'Overworld sprites', expTables: 'Experience curves', regionMapEntries: 'Region map names',
    itemIcons: 'Item icons', ballBonus: 'Poké Ball catch bonuses', dexNums: 'National Pokédex numbers', iconPalTable: 'Icon palette table', owPals: 'Overworld palettes' };

  const ptrOk = (rom, v) => rom.isPtrVal(v);
  const P = (rom, o) => (o >= 0 && o + 4 <= rom.size ? rom.ptr(o) : -1);

  function identify(rom) {
    const u = rom.u8, code = rom.code, rev = u[0xBC], key = code + rev, ver = SYMS()[key] || null;
    const crc = PatchFmt.hex8(PatchFmt.crc32(u));
    const game = GAMES[code.slice(1, 3)] || null, lang = LANGS[code[3]] || code[3];
    const clean = !!(ver && ver.crc && ver.crc === crc);
    return { code, rev, key, ver, crc, game, lang, clean, size: u.length,
      name: (game ? 'Pokémon ' + game : T('Unknown game') + ' (' + code + ')') + ' (' + lang + ')' + (game ? ' 1.' + rev : '') };
  }

  // the Game Freak header (FireRed / LeafGreen / Emerald; Ruby and Sapphire have an older one we don't read)
  function header(rom) {
    const u = rom.u8, name = String.fromCharCode(...u.subarray(0x108, 0x128)).replace(/\0.*$/s, '');
    if (!/^pokemon /.test(name)) return null;
    const h = { gameName: name, version: rom.r32(0x100), language: rom.r32(0x104), dexCount: rom.r32(0x170), nameLen: u[0x176], ptrs: {} };
    for (const [k, o] of Object.entries(HDR)) { const v = rom.r32(o); h.ptrs[k] = ptrOk(rom, v) ? v & 0x1FFFFFF : -1; }
    return h;
  }

  // pokeemerald-expansion's own header (src/rom_header_rhh.c): "RHHEXP", the version and the real counts. Right after the
  // Game Freak header (0x204 so far); the magic is there so a tool can find it if it moves.
  function rhh(rom) {
    const u = rom.u8, at = o => u[o] === 0x52 && u[o + 1] === 0x48 && u[o + 2] === 0x48 && u[o + 3] === 0x45 && u[o + 4] === 0x58 && u[o + 5] === 0x50;
    let o = at(0x204) ? 0x204 : -1;
    for (let i = 0x100; o < 0 && i < 0x1000; i += 2) if (at(i)) o = i;
    if (o < 0) return null;
    const ab = rom.r32(o + 0x10);
    return { at: o, version: u[o + 6] + '.' + u[o + 7] + '.' + u[o + 8], major: u[o + 6], minor: u[o + 7], patch: u[o + 8], tagged: !!(u[o + 9] & 1),
      moves: rom.r16(o + 0x0A), species: rom.r16(o + 0x0C), abilities: rom.r16(o + 0x0E), abilityInfo: ptrOk(rom, ab) ? ab & 0x1FFFFFF : -1,
      items: rom.r16(o + 0x14), itemNameLen: u[o + 0x16] };
  }

  // ---------- shape checks: does this offset hold that kind of table? ----------
  function nameOk(rom, o, stride, k) {
    const u = rom.u8; let n = 0;
    for (; n < stride && u[o + n] !== 0xFF; n++);
    return n < stride && (k === 0 || (n >= 1 && u.subarray(o, o + n).some(b => b !== 0)));
  }
  function names(rom, off, stride, max = 2000, min = 20) {
    let n = 0; while (n < max && off + (n + 1) * stride <= rom.size && nameOk(rom, off + n * stride, stride, n)) n++;
    return { ok: n >= min, count: n, stride };
  }
  // a stride (bytes per entry) that makes entries 1..40 look right
  function stride(test, from, to, step = 4, need = 36) {
    let best = null;
    for (let s = from; s <= to; s += step) { let n = 0; for (let k = 1; k <= 40; k++) if (test(s, k)) n++; if (n >= need && (!best || n > best.n)) best = { s, n }; }
    return best;
  }
  const CHECK = {
    speciesNames: (rom, o, ctx) => names(rom, o, (ctx.nameLen || 10) + 1, 3000),
    moveNames: (rom, o) => names(rom, o, 13, 3000),
    abilityNames: (rom, o) => names(rom, o, 13, 1000),
    typeNames: (rom, o) => names(rom, o, 7, 40, 17),
    trainerClassNames: (rom, o) => names(rom, o, 13, 300),
    speciesInfo(rom, o) {
      const u = rom.u8, good = e => { if (e + 8 > rom.size) return false; for (let i = 0; i < 6; i++) if (!u[e + i]) return false; return u[e + 6] < 32 && u[e + 7] < 32; };
      const b = stride((s, k) => good(o + s * k), 28, 600);
      if (!b) return { ok: false };
      // the name inside each entry (pokeemerald-expansion keeps it there): find Bulbasaur's in entry 1
      let nameAt = -1;
      if (b.s > 28) { const pats = ['BULBASAUR', 'Bulbasaur'].map(w => [...w].map(c => Charmap.ENC.get(c)));
        for (let i = 8; i < b.s && nameAt < 0; i++) if (pats.some(pt => pt.every((c, j) => u[o + b.s + i + j] === c))) nameAt = i; }
      let n = 1, last = 1, miss = 0;
      if (nameAt >= 0) {                         // with names inside: up to the last named entry before 64 empty ones (gaps for forms)
        while (n < 5000 && o + (n + 1) * b.s <= rom.size && miss < 64) { if (good(o + n * b.s) && nameOk(rom, o + n * b.s + nameAt, 13, n)) { last = n; miss = 0; } else miss++; n++; }
      } else { while (n < 5000 && o + (n + 1) * b.s <= rom.size && good(o + n * b.s)) n++; last = n - 1; }
      return { ok: true, stride: b.s, vanilla: b.s === 28, count: last + 1, nameAt };
    },
    items(rom, o) {
      const b = stride((s, k) => { const e = o + s * k; return e + 16 <= rom.size && nameOk(rom, e, 14, k) && rom.r16(e + 14) === k; }, 40, 96, 4, 30);
      if (!b) return { ok: false, note: T('the item entries have a layout the editor does not know') };
      // a hack with more items can leave a slot empty (all zero) between them: those do not end the table
      const empty = e => { for (let j = 0; j < b.s; j++) if (rom.u8[e + j]) return false; return true; };
      let n = 1, last = 0;
      for (; n < 5000 && o + (n + 1) * b.s <= rom.size; n++) {
        const e = o + n * b.s;
        if (nameOk(rom, e, 14, n)) last = n; else if (!empty(e)) break;
      }
      return { ok: true, stride: b.s, vanilla: b.s === 44, count: last + 1 };
    },
    moves(rom, o) {
      const u = rom.u8, b = stride((s, k) => { const e = o + s * k; return e + 12 <= rom.size && u[e + 2] < 32 && u[e + 3] <= 100 && u[e + 4] <= 64 && u[e + 4] > 0; }, 12, 64, 4, 32);
      if (!b) return { ok: false, note: T('the move entries have a layout the editor does not know') };
      let n = 1; while (n < 5000 && o + (n + 1) * b.s <= rom.size && u[o + n * b.s + 2] < 32 && u[o + n * b.s + 4] > 0 && u[o + n * b.s + 4] <= 64) n++;
      return { ok: true, stride: b.s, vanilla: b.s === 12, count: n };
    },
    trainers(rom, o) {
      const u = rom.u8, b = stride((s, k) => { const e = o + s * k; return e + 40 <= rom.size && u[e + 32] >= 1 && u[e + 32] <= 6 && P(rom, e + 36) >= 0; }, 40, 96, 4, 30);
      if (!b) return { ok: false };
      let n = 1; while (n < 10000 && o + (n + 1) * b.s <= rom.size && u[o + n * b.s + 32] >= 1 && u[o + n * b.s + 32] <= 6 && P(rom, o + n * b.s + 36) >= 0) n++;
      return { ok: true, stride: b.s, vanilla: b.s === 40, count: n };
    },
    mapGroups(rom, o) {
      const g = groups(rom, o);
      return { ok: g.length >= 3, count: g.reduce((a, m) => a + m.length, 0), groups: g.length };
    },
    wild(rom, o) {
      const u = rom.u8; let n = 0;
      while (n < 2000 && u[o + n * 20] !== 0xFF) {
        const e = o + n * 20; let any = false;
        for (let i = 0; i < 4; i++) { const v = rom.r32(e + 4 + i * 4); if (v && !ptrOk(rom, v)) return { ok: n >= 10, count: n }; if (v) any = true; }
        if (!any) break; n++;
      }
      return { ok: n >= 10, count: n };
    },
    picTable: (rom, o) => tagged(rom, o, 6),                        // {picture, size, tag}: tags count up
    palTable: (rom, o) => tagged(rom, o, 4),                        // {palette, tag, -}
    ptrTable(rom, o) {
      let n = 0; while (n < 5000 && P(rom, o + n * 4) >= 0) n++;
      return { ok: n >= 8, count: n };
    },
    any(rom, o) { return { ok: o >= 0 && o < rom.size }; },
  };
  // the tags mostly count up; an engine upgrade (CFRU) leaves a few off (a copied entry, the old Unown slots all pointing
  // at one palette), so a short run of wrong tags is let through and the table ends at a long one or a bad pointer
  function tagged(rom, o, at) {
    const t0 = rom.r16(o + at); let n = 0, last = 0, good = 0, run = 0;
    while (n < 5000 && P(rom, o + n * 8) >= 0) {
      if (rom.r16(o + n * 8 + at) === ((t0 + n) & 0xFFFF)) { good++; last = n + 1; run = 0; } else if (++run > 40) break;
      n++;
    }
    return { ok: last >= 20 && good >= last * 0.75, count: last, stride: 8 };
  }
  const KIND = { frontPics: 'picTable', backPics: 'picTable', pals: 'palTable', shinyPals: 'palTable', trainerPics: 'picTable', trainerPals: 'palTable',
    icons: 'ptrTable', learnsets: 'ptrTable', moveDescriptions: 'ptrTable', abilityDescriptions: 'ptrTable', moveAnims: 'ptrTable', scriptCmds: 'ptrTable',
    specials: 'ptrTable', objectGfx: 'ptrTable', animPics: 'picTable', mapLayouts: 'ptrTable', itemIcons: 'ptrTable' };
  function check(rom, key, off, ctx) {
    if (off < 0 || off >= rom.size) return { ok: false };
    const f = CHECK[key] || CHECK[KIND[key]] || CHECK.any;
    try { return f(rom, off, ctx); } catch (e) { return { ok: false, note: e.message }; }
  }

  // all map groups, without the editor's usual caps (a hack can have far more maps)
  function groups(rom, off) {
    const starts = [];
    for (let i = 0; i < 255; i++) { const p = P(rom, off + i * 4); if (p < 0 || !Game.isHeader(rom, P(rom, p))) break; starts.push(p); }
    return starts.map(s => {
      const next = starts.filter(v => v > s).sort((a, b) => a - b)[0], lim = next ? Math.min(1024, (next - s) / 4) : 1024, maps = [];
      for (let i = 0; i < lim; i++) { const hp = P(rom, s + i * 4); if (!Game.isHeader(rom, hp)) break; maps.push(hp); }
      return maps;
    });
  }

  // ---------- search by shape, for a ROM whose code was rebuilt ----------
  const GAME_KEYS = { speciesNames: 'speciesNames', moveNames: 'moveNames', abilityNames: 'abilityNames', typeNames: 'typeNames', items: 'items',
    speciesInfo: 'baseStats', learnsets: 'learnsets', evolutions: 'evolutions', trainers: 'trainers', frontPics: 'frontPics', backPics: 'backPics',
    pals: 'pals', shinyPals: 'shinyPals', mapGroups: 'mapGroups', wild: 'wild', tmCompat: 'tmCompat' };
  function searched(rom, given) {
    let o = given || {};
    if (!given) try { o = (typeof App !== 'undefined' && App.rom === rom && App.game ? App.game : Game.detect(rom)).offsets || {}; } catch (e) { o = {}; }
    const r = {};
    for (const [k, g] of Object.entries(GAME_KEYS)) if (o[g] >= 0) r[k] = o[g];
    const u = rom.u8;
    for (const k of ['trainers', 'mapGroups', 'wild']) if (r[k] >= 0 && !check(rom, k, r[k], {}).ok) delete r[k];
    if (!(r.trainers >= 0)) for (let x = 0x100000; x < rom.size - 40 * 30; x += 4) {
      let ok = true;
      for (let k = 1; k <= 24 && ok; k++) { const e = x + 40 * k; ok = u[e + 32] >= 1 && u[e + 32] <= 6 && P(rom, e + 36) >= 0 && nameOk(rom, e + 4, 12, k); }
      if (ok) { r.trainers = x; break; }
    }
    if (!(r.mapGroups >= 0)) {
      const grp = off => { const p = P(rom, off); return p >= 0 && Game.isHeader(rom, P(rom, p)); };
      for (let x = 0x100; x < rom.size - 16; x += 4) if (grp(x) && grp(x + 4) && grp(x + 8) && grp(x + 12) && !grp(x - 4)) { r.mapGroups = x; break; }
    }
    return r;
  }

  // ---------- find every table ----------
  // code: js/codescan.js's result - the functions of the clean game found in this ROM, and where they read each table
  function locate(rom, id, hdr, given, code) {
    const ver = id.ver, out = {}, ctx = { nameLen: hdr ? hdr.nameLen : 10 }; let found = null;
    const keys = new Set([...Object.keys(ver ? ver.tables : {}), ...Object.keys(HDR)]);
    for (const k of keys) {
      const t = ver && ver.tables[k], cands = new Map();
      const add = (off, src) => { if (off < 0) return; const c = cands.get(off) || { off, src: [] }; c.src.push(src); cands.set(off, c); };
      let agree = null;
      if (t && t[2].length) {                                         // the code's own pointers
        const votes = new Map();
        for (const r of t[2]) { const v = rom.r32(r); votes.set(v, (votes.get(v) || 0) + 1); }
        const [v, n] = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
        agree = { n, of: t[2].length };
        if (ptrOk(rom, v) && n / t[2].length >= 0.5) add(v & 0x1FFFFFF, 'code');
      }
      // the functions that read this table, found in this ROM and still used: where their literal pools point. Strong when
      // most of them agree and none was replaced by new code; a live reader outranks a table that only looks right
      const ct = code && code.tables[k];
      let reader = null;
      if (ct && ct.off >= 0 && ct.agree >= 1) {
        reader = { off: ct.off, n: ct.agree, of: ct.readers, found: ct.found,
          strong: (ct.agree >= 2 && ct.agree / ct.found >= 0.8) || (ct.agree === ct.found && !ct.replaced.length) };
        add(ct.off, 'reader');
      }
      if (hdr && hdr.ptrs[k] >= 0) add(hdr.ptrs[k], 'header');
      if (t) add(t[0], 'official');
      if (cands.size === 0 || ![...cands.values()].some(c => check(rom, k, c.off, ctx).ok)) {
        const s = (found || (found = searched(rom, given)))[k]; if (s >= 0) add(s, 'search');
      }
      let best = null;
      for (const c of cands.values()) {
        c.check = check(rom, k, c.off, ctx);
        const score = (c.check.ok ? 10 : 0) + (c.src.includes('reader') ? (reader.strong ? 14 : 2) : 0) + (c.src.includes('code') ? 4 : 0)
          + (c.src.includes('header') ? 4 : 0) + c.src.length;
        if (!best || score > best.score) best = Object.assign(c, { score });
      }
      const r = { key: k, label: LABEL[k] || k, agree, reader, replaced: ct ? ct.replaced : [], changedCode: ct ? ct.changed : [], cands: [...cands.values()].map(c => ({ off: c.off, src: c.src, ok: !!c.check.ok })) };
      if (!best || !best.check.ok) {
        r.off = best ? best.off : -1; r.conf = 'low'; r.edit = 'no';
        r.note = (best && best.src.includes('reader') && reader.strong ? T('the code reads it here, but the layout is new') : '')
          || (best && best.src.includes('header') ? T('the header points here, but the layout is new') : '') || (best && best.check.note) || T('not found');
      }
      else {
        Object.assign(r, { off: best.off, src: best.src, count: best.check.count, stride: best.check.stride, layout: best.check.vanilla === false ? 'changed' : 'original' });
        if (best.check.nameAt >= 0) r.note = Tf('the names are inside, at byte {n}', { n: best.check.nameAt });
        const solid = (agree && agree.of >= 2 && agree.n / agree.of >= 0.8 && best.src.includes('code')) || (reader && reader.strong && best.src.includes('reader'));
        const strong = best.src.includes('code') || best.src.includes('reader') || best.src.includes('header') || best.src.includes('search') || id.clean;
        r.conf = id.clean || solid || (strong && best.src.length >= 2) ? 'high' : strong ? 'medium' : 'low';
        r.moved = t ? best.off !== t[0] : null;
        r.edit = r.conf === 'high' && r.layout === 'original' ? 'yes' : r.conf === 'low' ? 'no' : 'view';
        // the hack replaced code that reads this table: its layout may be new, so it stays view only until the editor knows it
        if (r.replaced.length && r.edit === 'yes') { r.edit = 'view'; r.note = T('the hack replaced code that reads it'); }
      }
      out[k] = r;
    }
    // a count never runs into the next table that was found
    const starts = Object.values(out).filter(t => t.off >= 0 && t.conf !== 'low').map(t => t.off).sort((a, b) => a - b);
    for (const t of Object.values(out)) if (t.stride && t.count) {
      const next = starts.find(s => s > t.off);
      if (next) t.count = Math.min(t.count, Math.floor((next - t.off) / t.stride));
    }
    return out;
  }

  // ---------- what kind of hack ----------
  function family(rom, id, hdr, tabs) {
    const ev = [];
    if (id.clean) return { kind: 'clean', label: T('The original game, unchanged'), evidence: [T('Its CRC32 is the one of the clean game.')] };
    const withRefs = Object.values(tabs).filter(t => t.agree && t.agree.of >= 2);
    const agree = withRefs.length ? withRefs.reduce((a, t) => a + t.agree.n / t.agree.of, 0) / withRefs.length : null;
    if (agree !== null && !rhh(rom)) ev.push(Tf('The game\'s code points at its tables the way the official version does in {p}% of the places checked.', { p: Math.round(agree * 100) }));
    if (hdr) {
      const want = { FireRed: 'pokemon red version', LeafGreen: 'pokemon green version', Emerald: 'pokemon emerald version' }[id.game];
      if (want && hdr.gameName !== want) ev.push(Tf('The header inside says "{n}": it was built from the code of another game.', { n: hdr.gameName }));
    }
    const si = tabs.speciesInfo, sn = tabs.speciesNames, it = tabs.items, mv = tabs.moves;
    const expanded = (sn && sn.count > 450) || (si && si.layout === 'changed') || (it && it.conf === 'low') || (mv && mv.layout === 'changed');
    if (sn && sn.count) ev.push(Tf('{n} Pokémon names.', { n: sn.count }));
    if (si && si.stride && si.stride !== 28) ev.push(Tf('A Pokémon\'s data takes {n} bytes instead of 28: the data has a new layout.', { n: si.stride }));
    if (it && it.conf === 'low') ev.push(T('The items table has a layout the editor does not know.'));
    const moved = Object.values(tabs).filter(t => t.moved).length;
    if (moved) ev.push(Tf('{n} tables are not where the official version keeps them.', { n: moved }));
    const expHdr = hdr && hdr.ptrs.speciesInfo >= 0 && hdr.ptrs.frontPics < 0 && hdr.ptrs.speciesNames < 0, x = rhh(rom);
    if (x || expHdr) {
      if (expHdr) ev.unshift(T("The Game Freak header leaves the Pokémon names and pictures empty: they live inside each Pokémon's data, the way pokeemerald-expansion builds a game."));
      if (x) ev.unshift(Tf('pokeemerald-expansion {v}: {s} Pokémon, {m} moves, {a} abilities, {i} items (its own header says so).',
        { v: x.version, s: x.species, m: x.moves, a: x.abilities, i: x.items }));
      if (hdr && hdr.dexCount > 386) ev.push(Tf('Its Pokédex has {n} Pokémon.', { n: hdr.dexCount }));
      return { kind: 'decomp-expansion', label: T('Rebuilt from the decompiled source, with new data layouts (like pokeemerald-expansion)'), evidence: ev };
    }
    if (agree !== null && agree >= 0.7) {
      return expanded ? { kind: 'binary-engine', label: T('A binary hack with an engine upgrade (like CFRU or DPE)'), evidence: ev }
        : { kind: 'binary', label: T('A binary hack (made with tools like AdvanceMap, XSE or HMA)'), evidence: ev };
    }
    if (hdr && Object.values(hdr.ptrs).filter(p => p >= 0).length >= 3) {
      ev.unshift(T('The code was rebuilt: its pointers are not in the official places, but the Game Freak header is complete.'));
      return expanded ? { kind: 'decomp-expanded', label: T('Rebuilt from the decompiled source, with more or differently laid out data than the original'), evidence: ev }
        : { kind: 'decomp', label: T('Rebuilt from the decompiled source (pokefirered / pokeemerald)'), evidence: ev };
    }
    return { kind: 'unknown', label: T('Could not tell'), evidence: ev };
  }

  // the longest run of 0xFF bytes: where the original game's data ends and the empty space begins
  function longestFF(u) {
    let best = { start: u.length, len: 0 };
    for (let i = 0; i < u.length;) {
      if (u[i] !== 0xFF) { i++; continue; }
      let j = i; while (j < u.length && u[j] === 0xFF) j++;
      if (j - i > best.len) best = { start: i, len: j - i };
      i = j;
    }
    return best;
  }
  function space(rom) {
    const f = longestFF(rom.u8);
    return { used: f.start, tail: f.len, size: rom.u8.length };
  }

  // the result of a scan, kept by the ROM's CRC (and the scanner version and the language, since notes are translated):
  // a big ROM is read once, then opens at once. Bump VERSION whenever what scan() finds can change.
  const VERSION = 4, KEEP = 12, PREFIX = 'hackscan:';
  const memo = new Map();
  const cache = {
    on: true,
    key: id => `${PREFIX}${VERSION}:${typeof I18N !== 'undefined' ? I18N.lang : ''}:${id.crc}:${id.size}`,
    get(k) {
      if (!this.on) return null;
      if (memo.has(k)) return memo.get(k);
      try { const v = localStorage.getItem(k); if (v) { const r = JSON.parse(v); memo.set(k, r); return r; } } catch (e) { /* no storage */ }
      return null;
    },
    put(k, r) {
      if (!this.on) return;
      memo.set(k, r);
      try {
        const keys = JSON.parse(localStorage.getItem(PREFIX + 'index') || '[]').filter(x => x !== k && localStorage.getItem(x));
        keys.push(k); while (keys.length > KEEP) localStorage.removeItem(keys.shift());
        localStorage.setItem(k, JSON.stringify(r)); localStorage.setItem(PREFIX + 'index', JSON.stringify(keys));
      } catch (e) { /* full or no storage: the memory copy is enough */ }
    },
  };

  // given: the offsets Game.detect found so far (so the search by shape does not run the detection again)
  function scan(rom, given) {
    const id = identify(rom), ck = cache.key(id), hit = cache.get(ck);
    if (hit) return Object.assign({}, hit, { id, cached: true });
    const hdr = header(rom), code = typeof CodeScan !== 'undefined' ? CodeScan.run(rom, id.key) : null;
    const tabs = locate(rom, id, hdr, given, code), fam = family(rom, id, hdr, tabs);
    // a rebuilt ROM has no free space the editor can trust and its code may read a table differently: view only for now
    if (/^decomp|unknown|binary-engine/.test(fam.kind)) for (const t of Object.values(tabs)) if (t.edit === 'yes') t.edit = 'view';
    for (const t of Object.values(tabs)) delete t.cands;
    const slim = code && { base: code.base, relinked: code.relinked, ms: code.ms, summary: code.summary, tables: code.tables, own: code.own };
    const r = { id, hdr, rhh: rhh(rom), code: slim, tabs, family: fam, space: space(rom) };
    cache.put(ck, r);
    return r;
  }

  // what changed against a clean ROM of the same version, by table (sizes from the symbol files)
  function compare(rom, base, id) {
    const a = base, b = rom.u8, n = Math.min(a.length, b.length), ver = id.ver;
    let changed = 0, after = 0; const per = {};
    const ff = longestFF(a), baseEnd = ff.len >= 0x10000 ? ff.start : a.length;
    const ranges = ver ? Object.entries(ver.tables).filter(([, t]) => t[1] > 0).map(([k, t]) => [t[0], t[0] + t[1], k]).sort((x, y) => x[0] - y[0]) : [];
    let ri = 0;
    for (let i = 0; i < n; i++) {
      if (a[i] === b[i]) continue;
      if (i >= baseEnd) { after++; continue; }
      changed++;
      while (ri < ranges.length && ranges[ri][1] <= i) ri++;
      if (ri < ranges.length && ranges[ri][0] <= i) per[ranges[ri][2]] = (per[ranges[ri][2]] || 0) + 1;
    }
    after += Math.max(0, b.length - a.length);
    const inTables = Object.values(per).reduce((x, y) => x + y, 0);
    return { changed, after, per, other: changed - inTables, grew: b.length - a.length };
  }

  // ---------- the screen ----------
  let lastBase = null;
  function render(root) {
    root.innerHTML = '';
    const rom = App.rom, r = scan(rom, App.game && App.game.offsets), id = r.id;     // the ROM as it is now (kept by its CRC)
    const kb = n => (n / 1024).toFixed(0) + ' KB';
    const head = h('div', { class: 'panel' }, h('h2', {}, '🔎 ' + T('ROM report')),
      h('p', { class: 'muted' }, T('What this ROM is, what kind of hack it is, and where the editor found each of its tables. Nothing here changes the ROM.')));
    const fam = h('div', { class: 'panel' },
      h('h3', {}, id.name + (id.ver ? '' : ' · ' + T('no official address list for this version'))),
      h('p', {}, h('b', {}, r.family.label)),
      h('ul', {}, ...r.family.evidence.map(e => h('li', {}, e))),
      h('p', { class: 'muted' }, `CRC32 ${id.crc} · ${(id.size / 1048576).toFixed(1)} MB · ${T('largest empty area')}: ${kb(r.space.tail)} ${T('from')} ${hex(r.space.used)}` +
        (r.hdr ? ` · ${T('header')}: "${r.hdr.gameName}", ${T('Pokédex')} ${r.hdr.dexCount}` : '')));
    // the game's code: which functions of the original game are still there (js/codescan.js)
    const c = r.code, codeP = h('div', { class: 'panel' }, h('h3', {}, T("The game's code")));
    if (!c) codeP.append(h('p', { class: 'muted' }, T('The editor has no fingerprints of the code of this version.')));
    else {
      const sm = c.summary, found = sm.total - sm.missing;
      if (!found) codeP.append(h('p', {}, T('None of the functions of the original game were found: this game was built again with another compiler, so the editor reads it by the Game Freak header and by the shape of its data.')));
      else {
        codeP.append(h('p', {}, Tf('{f} of the {t} functions of the original game that read its tables were found: {s} in their place, {m} moved, {c} changed a little, {r} replaced by new code.',
          { f: found, t: sm.total, s: sm.same, m: sm.moved, c: sm.changed, r: sm.replaced })));
        const repl = Object.values(r.tabs).filter(t => t.replaced && t.replaced.length).map(t => T(t.label));
        if (repl.length) codeP.append(h('p', {}, T('The hack replaced code that reads:') + ' ' + repl.slice(0, 12).join(', ') + (repl.length > 12 ? '…' : '')));
        const own = (c.own || []).map(n => T(n));
        if (own.length) codeP.append(h('p', { class: 'muted' }, T('Changes the editor itself makes:') + ' ' + [...new Set(own)].join(', ')));
      }
    }
    const badge = c => h('span', { class: 'hs-badge hs-' + c }, { high: '✓ ' + T('sure'), medium: '~ ' + T('likely'), low: '✗ ' + T('not found') }[c]);
    const src = s => (s || []).map(x => ({ reader: T('the code that reads it'), code: T('code'), header: T('header'), official: T('official place'), search: T('search') }[x])).join(' + ');
    const editTxt = e => ({ yes: T('can be edited'), view: T('view only'), no: '—' }[e]);
    const order = Object.keys(LABEL);
    const rows = Object.values(r.tabs).sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)).map(t => h('tr', {},
      h('td', {}, T(t.label)), h('td', {}, badge(t.conf)), h('td', {}, t.off >= 0 ? hex(t.off) : '—'),
      h('td', {}, t.count != null ? String(t.count) : ''), h('td', {}, src(t.src) + (t.reader && (t.src || []).includes('reader') ? ` (${t.reader.n}/${t.reader.of})` : t.agree && (t.src || []).includes('code') ? ` (${t.agree.n}/${t.agree.of})` : '')),
      h('td', {}, t.layout === 'changed' ? Tf('new layout ({n} bytes)', { n: t.stride }) : t.moved ? T('moved') : t.note || ''),
      h('td', {}, editTxt(t.edit))));
    const tbl = h('div', { class: 'panel' }, h('h3', {}, T('Tables')),
      h('p', { class: 'muted' }, T('"sure": its shape checked, and the functions of the game that read it agree on where it is, or it was found in two ways, or the ROM is the clean game. "likely": its shape checked, found one way.')),
      h('table', { class: 'grid hs-table' }, h('tr', {}, ...['Table', 'Confidence', 'Where', 'Entries', 'Found by', 'Note', 'Editing'].map(x => h('th', {}, T(x)))), ...rows));
    // compare with the clean game
    const cmpOut = h('div');
    const showCmp = base => {
      cmpOut.innerHTML = '';
      const c = compare(rom, base, id), top = Object.entries(c.per).sort((a, b) => b[1] - a[1]).slice(0, 15);
      cmpOut.append(h('p', {}, Tf('{a} bytes changed inside the original game, {b} of new data after its end, {c} of that outside the tables listed here (code, text, scripts, graphics).', { a: c.changed.toLocaleString(), b: kb(c.after), c: c.other.toLocaleString() })),
        top.length ? h('table', { class: 'grid' }, ...top.map(([k, v]) => h('tr', {}, h('td', {}, T(LABEL[k] || k)), h('td', {}, v.toLocaleString() + ' ' + T('bytes'))))) : '');
    };
    const pick = h('input', { type: 'file', accept: '.gba', hidden: true, onchange: async e => {
      const f = e.target.files[0]; if (!f) return;
      const u = new Uint8Array(await f.arrayBuffer()), crc = PatchFmt.hex8(PatchFmt.crc32(u));
      if (id.ver && id.ver.crc && crc !== id.ver.crc) { toast(Tf('That is not a clean {v} ROM (CRC {c}).', { v: id.ver.name, c: crc }), 'err'); return; }
      lastBase = u; showCmp(u);
    } });
    const orig = !id.clean && id.ver && id.ver.crc && rom.original && rom.original.length && PatchFmt.hex8(PatchFmt.crc32(rom.original)) === id.ver.crc ? rom.original : null;
    const cmp = h('div', { class: 'panel' }, h('h3', {}, T('What changed')),
      h('p', { class: 'muted' }, T('Compare with a clean copy of the same game and version: which tables the hack changed and how much new data it added.')),
      h('button', { onclick: () => pick.click() }, '📂 ' + T('Choose the clean ROM…')), pick,
      orig ? h('button', { onclick: () => showCmp(orig) }, T('Compare with the ROM the patch was applied to')) : '', cmpOut);
    const warn = [];
    const g = App.game;
    if (g && g.access === 'view') warn.push(T('This ROM is open for viewing only: the other tabs read the tables found here, a tab whose tables were not found is switched off, and nothing can be changed.'));
    if (r.family.kind === 'binary-engine') warn.push(T('An engine upgrade changes how some tables are laid out (level-up moves, evolutions, TMs) and can add Pokémon, moves and items after the original ones: the editor shows only the original ones, and those tables are off for now.'));
    if (orig) warn.push(T('"IPS patch" saves the whole hack against the clean ROM, not only your changes.'));
    if (warn.length) fam.append(...warn.map(w => h('p', { class: 'hs-warn' }, '⚠ ' + w)));
    root.append(head, fam, codeP, tbl, cmp);
    if (lastBase && lastBase.length) showCmp(lastBase);
  }

  // ---------- open a hack from a patch file ----------
  async function openPatch(file, baseBytes) {
    const patch = new Uint8Array(await file.arrayBuffer()), nd = PatchFmt.needs(patch);
    if (!nd.format) { toast(T('This is not a patch file the editor knows (IPS, UPS, BPS or xdelta).'), 'err'); return; }
    const want = nd.srcCrc ? Object.values(SYMS()).find(v => v.crc === nd.srcCrc) : null;
    const msg = want ? Tf('This patch is for {v}. Choose your clean copy of it.', { v: want.name })
      : nd.srcCrc ? Tf('This patch is for a ROM with CRC32 {c}. Choose it.', { c: nd.srcCrc })
      : T('This patch does not say which ROM it is for (usually FireRed 1.0 or 1.1, or Emerald). Choose the clean ROM its author named.');
    if (!baseBytes) toast(msg, 'ok');
    const base = baseBytes || await new Promise(res => {
      const inp = h('input', { type: 'file', accept: '.gba', hidden: true, onchange: async e => res(e.target.files[0] ? new Uint8Array(await e.target.files[0].arrayBuffer()) : null) });
      document.body.append(inp); inp.click(); setTimeout(() => inp.remove(), 60000);
    });
    if (!base) return;
    if (nd.srcCrc && PatchFmt.hex8(PatchFmt.crc32(base)) !== nd.srcCrc && !(await ask(T('That ROM is not the one the patch was made for. The result will probably be broken. Apply anyway?'), { danger: true }))) return;
    let res;
    try { res = PatchFmt.apply(base, patch); } catch (e) { toast(e.message, 'err'); return; }
    if (res.dstOk === false && !(await ask(T('The patched ROM does not match the checksum inside the patch. Open it anyway?'), { danger: true }))) return;
    lastBase = base;
    await App.load(res.data.slice().buffer, file.name.replace(/\.[^.]+$/, '') + '.gba', base.slice().buffer);
    if (App.rom) { App.rom.dirty = true; App.dirtyUI(); App.show('hackreport'); }
  }
  const isPatchName = n => /\.(ips|ups|bps|xdelta|vcdiff|delta)$/i.test(n);

  // ---------- an engine upgrade's own layouts (CFRU / DPE), found from the data ----------
  // Level-up moves: the original game packs a move and a level in 2 bytes (ends FF FF); CFRU uses 3 bytes {move u16, level u8}
  // (ends 00 00 FF). Evolutions: the original game has 5 slots of 8 bytes per Pokémon; CFRU 16. Each layout is tried on
  // the first Pokémon and kept only when nearly all of them read cleanly. Read only: the editing code knows the original ones.
  function engineLayout(rom, tabs, N, moves) {
    const out = {}, u = rom.u8, sample = Math.min(N - 1, 200);
    const ls = tabs.learnsets && tabs.learnsets.conf === 'high' ? tabs.learnsets.off : -1;
    if (ls >= 0) {
      const read = (p, w) => {           // w = 2 (original) or 3 (CFRU): the entries, or null when they do not read cleanly
        const e = [];
        for (let q = p; e.length < 64 && q + w <= rom.size; q += w) {
          if (w === 2 ? rom.r16(q) === 0xFFFF : rom.r16(q) === 0 && u[q + 2] === 0xFF) return e;
          const move = w === 2 ? rom.r16(q) & 0x1FF : rom.r16(q), lvl = w === 2 ? rom.r16(q) >> 9 : u[q + 2];
          if (!move || move >= moves || lvl > 100) return null;
          e.push({ move, lvl });
        }
        return null;
      };
      for (const w of [3, 2]) {
        let ok = 0, n = 0;
        for (let sp = 1; sp <= sample; sp++) { const p = P(rom, ls + sp * 4); if (p < 0) continue; n++; const e = read(p, w); if (e && e.length) ok++; }
        if (n >= 20 && ok >= n * 0.9) { out.learnsets = ls; out.learnsetWidth = w; break; }
      }
    }
    const ev = tabs.evolutions && tabs.evolutions.conf === 'high' ? tabs.evolutions.off : -1;
    if (ev >= 0) {
      // the right slot count: every Pokémon's evolutions start at its first slot, have no gaps, and point at real Pokémon
      let best = null;
      for (const slots of [16, 10, 8, 5]) {
        const st = slots * 8; let good = 0, any = 0, bad = 0;
        for (let sp = 1; sp <= sample && ev + (sp + 1) * st <= rom.size; sp++) {
          let gap = false, cnt = 0;
          for (let i = 0; i < slots; i++) {
            const e = ev + sp * st + i * 8, m = rom.r16(e);
            if (!m) { gap = true; continue; }
            if (gap || m > 0xFF || rom.r16(e + 4) >= N) { bad++; break; }
            if (rom.r16(e + 4)) cnt++;                                  // a method with no Pokémon (CFRU leaves some): not counted
          }
          if (cnt) any++;
          if (!bad) good++;
        }
        if (!bad && any >= 20 && (!best || any > best.any)) best = { slots, any };
      }
      if (best) { out.evolutions = ev; out.evoSlots = best.slots; }
    }
    return out;
  }

  return { cache, identify, header, rhh, locate, family, scan, compare, render, openPatch, isPatchName, engineLayout };
})();
