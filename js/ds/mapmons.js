// Ember Studio DS: a Pokémon that stands on a map (0.7's legendary drop); also runs in node (tests/ds/maps.js).
//   A person showing the Pokémon, with a hide flag of its own and a new script at the end of the map's own scripts
//   file (local scripts are numbered from 1). Talking to it: the cry, it is removed (RemoveObject 0x800D, the person
//   talked to, sets its hide flag), a wild battle with it. Lost: the flag is cleared again (it is back after the
//   black-out) and the game blacks out (a lost battle started by a script does not restore the map by itself). Won,
//   caught or fled: gone for good. As the decomps' static encounters (pokeplatinum Heatran, pokeheartgold Snorlax):
//     60 00             LockAll
//     4C 00 sp 00 00    PlayCry species
//     4D 00             WaitCry
//     65 00 0D 80       RemoveObject (the person talked to)
//     24 01 sp lv       Platinum StartWildBattle (u16, u16); HGSS 4D 02 sp lv 00 WildBattle (u16, u16, u8 shiny)
//     EC 00 0C 80       Platinum CheckWonBattle 0x800C; HGSS DC 00
//     11 00 0C 80 00 00 CompareVarToValue 0x800C, 0 (lost)
//     1C 00 01 +4       GoToIf equal, past the next two commands
//     61 00 02 00       ReleaseAll, End
//     1F 00 flag        ClearFlag
//     EB 00             Platinum BlackOutFromBattle; HGSS DB 00 WhiteOut
//     61 00 02 00       ReleaseAll, End
//   Sprites: Platinum has an overworld picture for 37 Pokémon (no table: the list below, from the decomp's
//   object_events_gfx); HeartGold / SoulSilver have every species (the following Pokémon, DSGfx.followerId).
'use strict';

const DSMapMons = (() => {
  const u16 = (d, o) => d[o] | d[o + 1] << 8;
  const w16 = (d, o, v) => { d[o] = v & 0xFF; d[o + 1] = (v >> 8) & 0xFF; };
  const w32 = (d, o, v) => { d[o] = v & 0xFF; d[o + 1] = (v >> 8) & 0xFF; d[o + 2] = (v >> 16) & 0xFF; d[o + 3] = (v >>> 24) & 0xFF; };
  const OP = { pt: { battle: 0x124, won: 0xEC, lost: 0xEB, shiny: false }, hgss: { battle: 0x24D, won: 0xDC, lost: 0xDB, shiny: true } };
  // Platinum: overworld sprite -> species
  const PT = { 71: 25, 72: 35, 73: 39, 74: 54, 78: 255, 79: 300, 151: 480, 152: 481, 153: 482, 154: 483, 155: 484, 156: 493,
    157: 491, 158: 492, 159: 488, 160: 487, 161: 485, 173: 396, 184: 486, 185: 425, 195: 129, 204: 417, 205: 285, 206: 427,
    207: 440, 208: 66, 220: 387, 221: 388, 222: 389, 223: 390, 224: 391, 225: 392, 226: 393, 227: 394, 228: 395, 229: 453 };
  const LEVEL = 30;                                        // as 0.7

  // the Pokémon that can stand on a map (M: DSMaps.of(g)): [{ species, gfx }], the same list for a game
  const LISTS = new WeakMap();
  function standing(M) {
    let out = LISTS.get(M.g); if (out) return out;
    if (M.kind !== 'hgss') out = Object.entries(PT).map(([gfx, species]) => ({ species, gfx: +gfx })).sort((a, b) => a.species - b.species);
    else {
      out = [];
      for (let sp = 1; sp <= 493; sp++) { try { const gfx = DSGfx.followerId(M.g, sp); if (gfx >= 0) out.push({ species: sp, gfx }); } catch (e) { /* none */ } }
    }
    LISTS.set(M.g, out); return out;
  }
  const gfxOf = (M, sp) => { const s = standing(M).find(x => x.species === sp); return s ? s.gfx : -1; };

  function body(kind, sp, lv, flag) {
    const op = OP[kind], b = [];
    const p16 = v => b.push(v & 0xFF, (v >> 8) & 0xFF);
    p16(0x60);
    p16(0x4C); p16(sp); p16(0);
    p16(0x4D);
    p16(0x65); p16(0x800D);
    p16(op.battle); p16(sp); p16(lv); if (op.shiny) b.push(0);
    p16(op.won); p16(0x800C);
    p16(0x11); p16(0x800C); p16(0);
    p16(0x1C); b.push(1, 4, 0, 0, 0);
    p16(0x61); p16(0x02);
    p16(0x1F); p16(flag);
    p16(op.lost);
    p16(0x61); p16(0x02);
    return Uint8Array.from(b);
  }
  // script bytes appended to scripts file f -> its number (from 1)
  function appendScript(M, f, bytes) {
    const d = M.arcOf('scripts')[f]; if (!d) throw new Error('This map has no scripts file');
    const at = DSMapItems.starts(d), N = at.length;
    if (N + 1 >= 2000) throw new Error('This map has no room for another script');
    const out = new Uint8Array(d.length + 4 + bytes.length);
    for (let k = 0; k < N; k++) w32(out, k * 4, at[k] + 4 - (k * 4 + 4));
    out.set(d.subarray(N * 4), N * 4 + 4);                                     // 0xFD13 and every script, 4 further on
    const o = d.length + 4; w32(out, N * 4, o - (N * 4 + 4)); out.set(bytes, o);
    M.setScriptFile(f, out);
    return N + 1;
  }
  // the Pokémon person o of map i stands for: { file, at, species, level, flag } (a script made here), or null
  function monOf(M, i, o) {
    if (!o || !(o.script >= 1 && o.script < 2000)) return null;
    const h = M.header(i); if (!h) return null;
    const d = M.arcOf('scripts')[h.script]; if (!d) return null;
    const at = DSMapItems.starts(d), p = at[o.script - 1], op = OP[M.kind];
    if (p == null || p + 51 + (op.shiny ? 1 : 0) > d.length) return null;
    if (u16(d, p) !== 0x60 || u16(d, p + 2) !== 0x4C || u16(d, p + 8) !== 0x4D || u16(d, p + 10) !== 0x65 || u16(d, p + 12) !== 0x800D || u16(d, p + 14) !== op.battle) return null;
    const x = op.shiny ? 1 : 0;
    if (u16(d, p + 4) !== u16(d, p + 16) || u16(d, p + 20 + x) !== op.won || u16(d, p + 41 + x) !== 0x1F) return null;
    return { file: h.script, at: p, species: u16(d, p + 16), level: u16(d, p + 18), flag: u16(d, p + 43 + x) };
  }
  // a new Pokémon on map i: o { id, x, z, y } where it stands, v { species, level }. Call inside a History step.
  // -> its index among the people of the map's events file
  function addMon(M, i, o, v) {
    const h = M.header(i); if (!h || h.events >= M.eventCount) throw new Error('This map has no events file');
    const sp = v.species, lv = v.level || LEVEL, gfx = gfxOf(M, sp);
    if (gfx < 0) throw new Error('This game has no picture of it standing on a map');
    if (!(lv >= 1 && lv <= 100)) throw new Error('A level is 1 to 100');
    const flag = DSMapItems.freeFlags(M)[0];
    if (flag == null) throw new Error('No free flag is left for it');
    const n = appendScript(M, h.script, body(M.kind, sp, lv, flag));
    const E = JSON.parse(JSON.stringify(M.events(h.events)));
    E.obj.push(Object.assign({ gfx, move: 0, trainer: 0, dir: 1, p0: 0, p1: 0, p2: 0, rx: 0, rz: 0, y: 0 }, o, { flag, script: n }));
    M.setEvents(h.events, E);
    return E.obj.length - 1;
  }
  // another Pokémon or level for the person o of map i (its script is written in place). Call inside a History step.
  function setMon(M, i, o, v) {
    const s = monOf(M, i, o); if (!s) throw new Error('It is not a Pokémon made here');
    const sp = v.species == null ? s.species : v.species, lv = v.level == null ? s.level : v.level;
    if (!(lv >= 1 && lv <= 100)) throw new Error('A level is 1 to 100');
    const d = M.arcOf('scripts')[s.file].slice();
    w16(d, s.at + 4, sp); w16(d, s.at + 16, sp); w16(d, s.at + 18, lv);
    M.setScriptFile(s.file, d);
  }

  return { PT, LEVEL, standing, gfxOf, body, appendScript, monOf, addMon, setMon };
})();

if (typeof module !== 'undefined') module.exports = DSMapMons;
