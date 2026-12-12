// Ember Studio DS: the trainers beyond their record and team (js/ds/game.js): what they say in battle, the AI rules by
// name, where each one is fought, and Platinum's Vs. Seeker rematches. Read from the user's ROM at run time (no ROM
// bytes in the editor). Only the battle lines are written: one line through DSGame's setLine (same bank, same number),
// or lines a trainer has not added with addLines (its run copied to the end of the table and the bank, its offset
// moved there); everything else here is read-only. Runs in node too (tests/ds/trainers.js).
//
// What was checked on the three US games (tests/ds/trainers.js):
//   battle lines  Platinum poketool/trmsg/trtbl.narc (u16 pairs: trainer id, line kind) + trtblofs.narc (a byte offset
//                 per trainer into trtbl), message bank 617; HeartGold / SoulSilver a/0/5/7 + a/1/3/1, bank 728. Line i
//                 of the bank belongs to pair i. Each trainer's pairs are one run, in no order of id; the offsets have
//                 0 for "none" (and HeartGold has 3 trainers fewer than trdata), so a trainer's run is found by its id.
//   where fought  the map headers in the game code (24 bytes a map; Platinum's arm9 as it is, HeartGold / SoulSilver's
//                 packed: unpacked here, read only) give each map its event file, script file and place name. A person
//                 whose script is 3000 + id - 1 is that trainer; 5000 + id - 1 is the second person of a double
//                 battle. Battles a script starts: Platinum's commands 0x00E5 (trainer, partner) and 0x0125 (trainer:
//                 Barry's first battle, one per starter, followed by a Jump), HeartGold /
//                 SoulSilver's 0x00D5 (trainer, partner, 0/1), found in the bytes of the script files and kept only when
//                 a command the games put after a battle follows; these are "in a script", less sure than a person.
//   rematches     Platinum: overlay 5, 240 entries of 6 × u16 (the trainer, then up to 5 rematch stages; 0 = no more,
//                 0xFFFF = this stage keeps the team of the one before), found by shape.
'use strict';

const DSTrainers = (() => {
  const N = typeof NDS !== 'undefined' ? NDS : require('./nds.js');
  const { u16, u32 } = N;

  const PT = {
    trtbl: 'poketool/trmsg/trtbl.narc', trofs: 'poketool/trmsg/trtblofs.narc', lineBank: 617,
    events: 'fielddata/eventdata/zone_event.narc', scripts: 'fielddata/script/scr_seq.narc', placeBank: 433,
    hdr: { music: 10, script: 4, event: 16, place: 18 }, maps: 593,
    // 0x00E5 (trainer, partner); 0x0125 (trainer) starts Barry's first battle (script 427, one per starter), then a Jump
    battles: [{ cmd: 0xE5, size: 4, next: [0xEC, 0x16, 0x1B, 0x43, 0x1F] }, { cmd: 0x125, size: 2, next: [0x16] }],
  };
  const HGSS = {
    trtbl: 'a/0/5/7', trofs: 'a/1/3/1', lineBank: 728,
    events: 'a/0/3/2', scripts: 'a/0/1/2', placeBank: 279,
    hdr: { music: 12, script: 6, event: 16, place: 18 }, maps: 540,
    battles: [{ cmd: 0xD5, size: 6, next: [0xDC, 0x16] }],
  };
  const DEF = { pt: PT, hg: HGSS, ss: HGSS };

  // the AI rules: one bit each of the u32 at trdata +12 (the games' own order). Unknown bits are kept as they are.
  // (the names of the 0.7 GBA editor where the rule is the same; the decomps' order: BASIC, EVAL_ATTACK, EXPERT,
  // SETUP_FIRST_TURN, RISKY, PRIORITIZE_EXTREMES, BATON_PASS, TAG_STRATEGY, CHECK_HP, WEATHER, HARASSMENT)
  const AI = [
    ['Avoids useless moves', 'Never picks a move that cannot work (an immune target, a stat already at its limit)'],
    ['Goes for the knock-out', 'Picks the move that can knock your Pokémon out'],
    ['Picks good moves', 'Weighs each move against the moment: the expert rules'],
    ['Sets up on the first turn', 'Likes moves that raise its stats on the first turn'],
    ['Takes risks', 'Likes moves that may miss or hurt itself but hit hard'],
    ['Prefers its strongest move', 'Leans to the extremes: its strongest moves'],
    ['Uses Baton Pass', 'Raises its stats, then passes them on with Baton Pass'],
    ['Double battle tactics', 'Thinks of its partner (the game turns this on in every double battle)'],
    ['Watches its HP', 'Heals or plays differently when its HP is low'],
    ['Uses the weather', 'Plays with the weather and the moves that need it'],
    ['Harasses', 'Likes moves that annoy: status, traps, lowering stats'],
  ];
  // the kinds of battle lines (the games' numbers, the decomps' names in brackets)
  const KINDS = {
    0: ['Before battle', 'When they see you (PRE_BATTLE)'],
    1: ['Beaten', 'In battle, when you win (DEFEAT)'],
    2: ['After battle', 'When you talk to them again (POST_BATTLE)'],
    3: ['Double, first: before', 'The first of the two, when they see you'],
    4: ['Double, first: beaten', 'The first of the two, in battle, when you win'],
    5: ['Double, first: after', 'The first of the two, talked to again'],
    6: ['Double, first: one Pokémon', 'The first of the two, when you have only one Pokémon'],
    7: ['Double, second: before', 'The second of the two, when they see you'],
    8: ['Double, second: beaten', 'The second of the two, in battle, when you win'],
    9: ['Double, second: after', 'The second of the two, talked to again'],
    10: ['Double, second: one Pokémon', 'The second of the two, when you have only one Pokémon'],
    11: ['Not used (morning)', 'The game never shows this line (NOT_MORNING_UNUSED)'],
    12: ['Not used (night)', 'The game never shows this line (NOT_NIGHT_UNUSED)'],
    13: ['First hit', 'In battle, the first time one of their Pokémon is hit'],
    14: ['Half HP', 'In battle, when their Pokémon is down to half its HP'],
    15: ['Last Pokémon', 'In battle, when they send out their last Pokémon'],
    16: ['Last Pokémon, half HP', 'In battle, when their last Pokémon is down to half its HP'],
    17: ['Rematch', 'When they battle you again (Vs. Seeker, or a call)'],
    18: ['Rematch, first of two', 'The first of the two, battling you again'],
    19: ['Rematch, second of two', 'The second of the two, battling you again'],
    20: ['They win', 'In a battle you may lose, when they win (WIN)'],
  };
  const kind = k => KINDS[k] || ['Line kind ' + k, ''];
  // a class name to show: the game's "PKMN" (two glyphs, \x01E0 \x01E1 in the text) as the letters
  const shown = s => (s || '').replace(/\\x01E0\\x01E1/g, 'PKMN');
  const className = (g, c) => shown(g.trClasses[c]);

  // caches that follow the game: a value is kept with the files it was read from (the override bytes, or none for
  // the file the game came with), so an edit, Undo or another place's change of those files reads them again
  function cached(g, key, paths, make) {
    const img = g.img, ver = paths.map(p => img.overrides.get(img.id(p)));
    const c = g._trc || (g._trc = {}), e = c[key];
    if (e && e.ver.length === ver.length && e.ver.every((v, i) => v === ver[i])) return e.val;
    const val = make();
    c[key] = { ver, val };
    return val;
  }
  const def = g => DEF[g.key];
  const narc = (g, p) => N.NARC.parse(g.img.file(p)).files;

  // ---------- battle lines ----------
  // the pairs of trtbl: [trainer id, kind] per line of the bank, and each trainer's run of them: the rows the game reads
  // for that trainer, from its offset on while they are the trainer's (trainer_data.c). In the games as they come each
  // trainer has one run and its offset points at it; a run addLines moved to the end leaves its old rows where they
  // were (a lookup from the old offset still finds the trainer's own lines there). A trainer past the offsets
  // (HeartGold's last 3, which the game cannot look up) gets its first rows, to be shown.
  function pairs(g) {
    const d = def(g);
    return cached(g, 'pairs', [d.trtbl, d.trofs], () => {
      const a = narc(g, d.trtbl)[0], list = [], first = new Map(), runs = new Map(), ofs = offsets(g);
      for (let o = 0, k = 0; o + 3 < a.length; o += 4, k++) { const id = u16(a, o); list.push([id, u16(a, o + 2)]); if (!first.has(id)) first.set(id, k); }
      for (const [id, k0] of first) {
        const s = id < ofs.length ? ofs[id] / 4 : k0, run = [];
        for (let k = s; Number.isInteger(k) && k < list.length && list[k][0] === id; k++) run.push(k);
        if (run.length) runs.set(id, run);
      }
      return { list, runs };
    });
  }
  // the offsets file: a byte offset into trtbl per trainer, where the game starts looking for its lines
  function offsets(g) { const a = narc(g, def(g).trofs)[0], out = []; for (let o = 0; o + 1 < a.length; o += 2) out.push(u16(a, o)); return out; }
  // a trainer's lines: [{ i (line of the bank), kind, label, help, text }]
  function lines(g, id) {
    const d = def(g), P = pairs(g), ks = P.runs.get(id) || [], L = g.lines(d.lineBank);
    return ks.map(i => { const k = P.list[i][1], [label, help] = kind(k); return { i, kind: k, label, help, text: L[i] == null ? '' : L[i] }; });
  }
  // one line changed: the same bank, the same line (the game finds it by its number)
  function setLine(g, i, text) {
    const d = def(g), L = g.lines(d.lineBank);
    if (!(i >= 0 && i < L.length)) throw new Error('No such line');
    g.setLine(d.lineBank, i, text);
  }
  const lineBank = g => def(g).lineBank;

  // ---------- AI ----------
  const aiRules = mask => AI.map(([name, help], b) => ({ bit: b, name, help, on: !!((mask >>> b) & 1) }));
  // the masks the game's own trainers use, the most used first: the "how smart" presets of this game
  function aiMasks(g) {
    return cached(g, 'ai', [g.def.files.trdata], () => {
      const m = new Map();
      for (let i = 1; i < g.trainerCount; i++) { const v = u32(g.t.trdata.get(i), 12); m.set(v, (m.get(v) || 0) + 1); }
      return [...m].sort((a, b) => b[1] - a[1]).map(([mask, n]) => ({ mask, n }));
    });
  }
  const aiName = mask => { const on = aiRules(mask).filter(r => r.on).map(r => r.name), extra = mask >>> AI.length; return on.length || extra ? on.join(' + ') + (extra ? (on.length ? ' + ' : '') + 'other rules' : '') : 'None (random moves)'; };

  // ---------- the game code ----------
  // Nitro "backward LZ" (arm9 and overlays of HeartGold / SoulSilver): read only, nothing is packed back
  function unpack(src) {
    const n = src.length, extra = u32(src, n - 4);
    if (!extra) return src.slice();
    const hdr = src[n - 5], enc = u32(src, n - 8) & 0xFFFFFF, stop = n - enc;
    if (enc > n || hdr > enc) throw new Error('Not packed game code');
    const out = new Uint8Array(n + extra); out.set(src);
    let s = n - hdr, d = n + extra;
    while (s > stop && d > stop) {
      const flags = out[--s];
      for (let b = 0; b < 8 && s > stop && d > stop; b++) {
        if (flags & (0x80 >> b)) { const v = out[--s] << 8 | out[--s]; let len = (v >> 12) + 3; const disp = (v & 0xFFF) + 3; while (len-- && d > stop) { d--; out[d] = out[d + disp]; } }
        else out[--d] = out[--s];
      }
    }
    if (d !== stop) throw new Error('The game code did not unpack cleanly');
    return out;
  }
  // arm9 as the game runs it (the header's arm9 never changes in the editor: kept once per game)
  function arm9(g) {
    if (g._arm9) return g._arm9;
    const i9 = g.img.arm9, a = g.img.u8.subarray(i9.off, i9.off + i9.size);
    return (g._arm9 = g.key === 'pt' ? a : unpack(a.slice()));
  }

  // ---------- where they are fought ----------
  // the map headers, found by shape (music day and night in 1000–1300, an event file that exists), as many as the
  // game has (Platinum 593, HeartGold / SoulSilver 540) -> [{ map, event, script, place }] or null
  function headers(g) {
    const d = def(g);
    return cached(g, 'hdr', [d.events], () => {
      const a = arm9(g), r = o => a[o] | a[o + 1] << 8, mus = v => v >= 1000 && v <= 1300, H = d.hdr;
      const nev = narc(g, d.events).length;
      let best = null;
      for (let s = 0; s + 24 * 100 < a.length; s += 2) {
        if (!mus(r(s + H.music))) continue;
        let n = 0;
        while (s + (n + 1) * 24 <= a.length) { const o = s + n * 24; if (mus(r(o + H.music)) && mus(r(o + H.music + 2)) && r(o + H.event) < nev) n++; else break; }
        if (n >= 400 && (!best || n > best.n)) best = { s, n };
        if (n) s += n * 24 - 2;
      }
      if (!best) return null;
      const out = [];
      for (let m = 0; m < best.n; m++) { const o = best.s + m * 24; out.push({ map: m, event: r(o + H.event), script: r(o + H.script), place: a[o + H.place] }); }
      return out;
    });
  }
  // trainer id -> [{ kind: 'person' | 'script', map, place, x, y, sight, second }]; null when the headers are not found
  function where(g) {
    const d = def(g);
    return cached(g, 'where', [d.events, d.scripts, d.placeBank != null ? g.def.files.msg : d.events], () => {
      const hs = headers(g); if (!hs) return null;
      const names = g.lines(d.placeBank), evs = narc(g, d.events), scr = narc(g, d.scripts), T = g.trainerCount;
      const out = new Map();
      const add = (id, x) => {
        if (!out.has(id)) out.set(id, []);
        const L = out.get(id);
        if (!L.some(y => y.kind === x.kind && y.place === x.place && y.x === x.x && y.y === x.y)) L.push(x);
      };
      // the battles each script file starts (by its bytes; see the top of this file)
      const byScript = new Map();
      scr.forEach((s, f) => {
        for (const B of d.battles) for (let o = 0; o + B.size + 3 < s.length; o++) {
          if (u16(s, o) !== B.cmd) continue;
          const t = u16(s, o + 2), p = B.size > 2 ? u16(s, o + 4) : 0;
          if (!(t > 0 && t < T && p < T) || !B.next.includes(u16(s, o + 2 + B.size))) continue;
          if (!byScript.has(f)) byScript.set(f, new Set());
          byScript.get(f).add(t); if (p) byScript.get(f).add(p);
        }
      });
      for (const h of hs) {
        const place = names[h.place] || '', e = evs[h.event];
        if (e && e.length >= 8) {
          let p = 0; const ns = u32(e, p); p += 4 + ns * 20;
          const no = p + 4 <= e.length ? u32(e, p) : 0; p += 4;
          for (let k = 0; k < no && p + (k + 1) * 32 <= e.length; k++) {
            const q = p + k * 32, s = u16(e, q + 10);
            const id = s >= 3000 && s < 5000 ? s - 2999 : s >= 5000 && s < 7000 ? s - 4999 : 0;
            if (id > 0 && id < T) add(id, { kind: 'person', map: h.map, place, x: u16(e, q + 24), y: u16(e, q + 26), sight: u16(e, q + 14), second: s >= 5000,
              obj: k, sprite: u16(e, q + 2), dir: u16(e, q + 12) });
          }
        }
        const set = byScript.get(h.script);
        if (set) for (const id of set) add(id, { kind: 'script', map: h.map, place });
      }
      return out;
    });
  }

  // ---------- Platinum's Vs. Seeker rematches ----------
  function overlayFile(g, k) { const o = g.img.ovt9.off + k * 32; return { id: u32(g.img.u8, o + 24), packed: (u32(g.img.u8, o + 28) >>> 24) & 1 }; }
  // -> { list: [{ ids: [base, stage1..5] }], of: Map(id -> { e, stage }) } or null (not Platinum, or not found)
  function rematches(g) {
    if (g.key !== 'pt') return null;
    const ov = overlayFile(g, 5);
    if (ov.packed || !(ov.id >= 0 && ov.id < g.img.count)) return null;
    return cached(g, 'rem', [g.img.paths[ov.id] || '', g.def.files.trdata, g.def.files.msg].filter(Boolean), () => {
      const a = g.img.file(ov.id), T = g.trainerCount, nm = i => g.trainerName(i);
      const ok = e => {
        const b = u16(a, e); if (!(b > 0 && b < T) || !u16(a, e + 2)) return false;
        const name = nm(b);
        for (let j = 1; j < 6; j++) { const v = u16(a, e + j * 2); if (v === 0 || v === 0xFFFF) continue; if (v >= T || nm(v) !== name) return false; }
        return true;
      };
      let best = null;
      for (let s = 0; s + 12 * 50 < a.length; s += 2) {
        if (!ok(s)) continue;
        let n = 0; while (s + (n + 1) * 12 <= a.length && ok(s + n * 12)) n++;
        if (n >= 100 && (!best || n > best.n)) best = { s, n };
        s += n * 12 - 2;
      }
      if (!best) return null;
      const list = [], of = new Map();
      for (let k = 0; k < best.n; k++) {
        const o = best.s + k * 12, ids = [0, 1, 2, 3, 4, 5].map(j => u16(a, o + j * 2)), e = { ids };
        list.push(e);
        ids.forEach((v, stage) => { if (v && v !== 0xFFFF && !of.has(v)) of.set(v, { e, stage }); });
      }
      return { list, of, at: best.s };
    });
  }

  // the moves a Pokémon knows at a level when the trainer does not choose them: the last four it learned by then
  function movesAt(g, sp, level) {
    const out = [];
    for (const e of g.learnset(sp)) if (e.level <= level) { const k = out.indexOf(e.move); if (k >= 0) out.splice(k, 1); out.push(e.move); }
    const last = out.slice(-4); while (last.length < 4) last.push(0);
    return last;
  }

  // ---------- every time you meet them (0.7's meetings, js/trainers.js) ----------
  // One person: the same name in the same class (the Elite Four and the champion count as one class). Their battles, by
  // level, are the meetings. When the first meeting comes in versions (the rival: one per starter, told apart by the
  // family of the one Pokémon that differs), each later meeting groups the slots of those families, the same team size
  // and about the same level. Two people whose versions are the same families are one (HeartGold's rival is a
  // "Passerby" in Cherrygrove). Platinum's Vs. Seeker table is exact: each row is one person and its stages the meetings
  // (0xFFFF: the team of the stage before). A name met once, more than 12 times (a class of many people), or never on a
  // map is not a person met again.
  // -> Map(id -> { m: { enc: [{ lvl, slots: [{ id, v }], seeker, same }], versions }, i (the meeting), v (the version's family) })
  function meetings(g) {
    const d = def(g), f = g.def.files;
    return cached(g, 'meet', [f.trdata, f.trpoke, f.evo, f.msg, d.events, d.scripts], () => {
      const pre = new Map();
      for (let s = 1; s < g.species.length; s++) for (const e of g.evolutions(s)) if (e.species && !pre.has(e.species)) pre.set(e.species, s);
      const root = sp => { let s = sp; for (let k = 0; k < 8 && pre.has(s); k++) s = pre.get(s); return s; };
      const of = new Map(), T = g.trainerCount, w = where(g), rem = rematches(g);
      const lvl = id => Math.max(0, ...g.trainer(id).team.map(m => m.level));
      // Platinum's Vs. Seeker rows
      if (rem) for (const e of rem.list) {
        const enc = []; let prev = null;
        e.ids.forEach((v, k) => {
          if (!v) return;
          if (v === 0xFFFF) { if (prev) enc.push({ lvl: prev.lvl, slots: prev.slots, seeker: true, same: true }); return; }
          prev = { lvl: lvl(v), slots: [{ id: v, v: 0 }], seeker: k > 0 }; enc.push(prev);
        });
        if (enc.length < 2) continue;
        const m = { enc, versions: false };
        enc.forEach((c, i) => { if (!c.same) c.slots.forEach(x => { if (!of.has(x.id)) of.set(x.id, { m, i, v: 0 }); }); });
      }
      // everyone else: by class and name
      const byKey = new Map();
      for (let id = 1; id < T; id++) {
        if (of.has(id)) continue;
        const t = g.trainer(id), name = (g.trainerName(id) || '').trim(); if (!name || !t.team.length) continue;
        const c = className(g, t.cls), key = (/elite four|champion/i.test(c) ? 'E' : t.cls) + ':' + name;
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push({ id, lvl: lvl(id), n: t.team.length, roots: t.team.map(m => root(m.species)) });
      }
      const groups = [];
      for (const slots of byKey.values()) {
        slots.sort((a, b) => a.lvl - b.lvl || a.id - b.id);
        // the versions: the first meeting's slots (lowest level, same size) differ in one family each
        const first = slots.filter(x => x.lvl === slots[0].lvl && x.n === slots[0].n);
        let trio = new Set();
        if (first.length > 1) {
          const common = first[0].roots.filter(r => first.every(x => x.roots.includes(r)));
          const vs = first.map(x => x.roots.filter(r => !common.includes(r)));
          if (vs.every(v => v.length === 1) && new Set(vs.map(v => v[0])).size === first.length) trio = new Set(vs.map(v => v[0]));
        }
        groups.push({ slots, trio, k3: [...trio].sort((a, b) => a - b).join(',') });
      }
      // one meeting in versions, at the level of another person's first meeting with the same versions, is that person
      // before you know their name (HeartGold's Passerby); partners of the same level elsewhere (Lucas, Dawn) are not
      for (const gr of groups) {
        if (gr.trio.size < 2 || gr.slots.some(x => x.lvl !== gr.slots[0].lvl)) continue;
        const to = groups.find(o => o !== gr && !o.gone && o.k3 === gr.k3 && o.slots.length > gr.slots.length && o.slots[0].lvl === gr.slots[0].lvl);
        if (to) { to.slots.push(...gr.slots); gr.gone = true; }
      }
      for (const { slots, trio, gone } of groups) {
        if (gone) continue;
        slots.sort((a, b) => a.lvl - b.lvl || a.id - b.id);
        if (w && !slots.some(x => w.has(x.id))) continue;
        for (const x of slots) { const k = x.roots.filter(r => trio.has(r)); x.v = k.length === 1 ? k[0] : 0; }
        const enc = [];
        for (const x of slots) {
          const c = enc[enc.length - 1];
          if (c && trio.has(x.v) && Math.abs(c.lvl - x.lvl) <= 3 && c.slots.every(y => trio.has(y.v) && y.v !== x.v && y.n === x.n)) { c.slots.push(x); c.lvl = Math.max(c.lvl, x.lvl); }
          else enc.push({ lvl: x.lvl, slots: [x] });
        }
        if (enc.length < 2 || enc.length > 12) continue;
        const m = { enc, versions: trio.size > 1 };
        enc.forEach((e, i) => e.slots.forEach(x => of.set(x.id, { m, i, v: x.v })));
      }
      return of;
    });
  }

  // the kind of a trainer, as 0.7 groups them: 'elite' (the Elite Four, the champion), 'leader', 'rival' (the class says
  // so, or a person met in versions by starter: Platinum's Barry is a "PKMN Trainer") or 'other'
  function kindOf(g, id) {
    const c = className(g, g.trainer(id).cls);
    if (/elite four|champion/i.test(c)) return 'elite';
    if (/leader/i.test(c)) return 'leader';
    if (/rival/i.test(c)) return 'rival';
    const m = meetings(g).get(id);
    return m && m.m.versions ? 'rival' : 'other';
  }

  // one trainer in brief, for other screens (ds-map's People & doors card): null for a number out of range
  // -> { id, cls, className, name, label, line (what they say when they see you, on one line), lvl, n (Pokémon), kind,
  //      double }
  function brief(g, id) {
    if (!(id >= 1 && id < g.trainerCount)) return null;
    const t = g.trainer(id), c = className(g, t.cls), name = g.trainerName(id) || '';
    const l = lines(g, id).find(x => x.kind === 0) || lines(g, id)[0];
    return { id, cls: t.cls, className: c, name, label: (c + ' ' + name).trim(), line: l ? l.text.replace(/\\[rnf]|\n/g, ' ').replace(/\s+/g, ' ').trim() : '',
      lvl: Math.max(0, ...t.team.map(m => m.level)), n: t.team.length, kind: kindOf(g, id), double: !!t.double };
  }

  // what a trainer who stands on a map needs, as ds-map's + Trainer keeps it (pokeplatinum / pokeheartgold
  // trainer_data.c): one person and lines 0, 1, 2 (before, beaten, after) for a single battle; for a double battle two
  // people on the same map (script 3000 + id - 1 and its partner 5000 + id - 1: with one alone the game crashes when it
  // spots the player) and lines 3 to 10. A trainer no person stands for (a story battle, a rematch, unused) needs none.
  // -> { double, maps: [{ map, place, first, second }], alone: [maps with one of the two], extra: [maps with a partner
  //      for a single battle], missing: [line kinds the battle shows that the trainer has not] }
  const NEEDS = { single: [0, 1, 2], double: [3, 4, 5, 6, 7, 8, 9, 10] };
  function standing(g, id) {
    const t = g.trainer(id), w = where(g), ppl = ((w && w.get(id)) || []).filter(a => a.kind === 'person'), by = new Map();
    for (const a of ppl) {
      if (!by.has(a.map)) by.set(a.map, { map: a.map, place: a.place, first: 0, second: 0 });
      by.get(a.map)[a.second ? 'second' : 'first']++;
    }
    const maps = [...by.values()], has = new Set(lines(g, id).map(l => l.kind));
    return { double: !!t.double, maps,
      alone: t.double ? maps.filter(m => !m.first || !m.second) : [],
      extra: t.double ? [] : maps.filter(m => m.second),
      missing: maps.length ? NEEDS[t.double ? 'double' : 'single'].filter(k => !has.has(k)) : [] };
  }

  // ---------- adding lines a trainer has not (a double battle's 3 to 10, a single battle's 0 to 2) ----------
  // The game (trainer_data.c) finds a trainer's lines from its offset: the text loop walks on to the end of trtbl, but
  // the check whether a line exists stops at the first row of another trainer, so the lines must be one run from the
  // offset. New lines are never put in the middle: every later row and bank line would move (in Platinum that lost a
  // moved trainer's in-battle line in the game, though the files were as the decomp reads them: ds-trainers-double).
  // Instead the trainer's run, with the new lines after it, is copied to the end of the table and of the bank, and only
  // its own offset changes; every other trainer's rows, offsets and line numbers stay as they were. The old rows stay
  // too (a lookup from the old offset still finds the same lines). A run already at the end only grows. A trainer with
  // no run gets one at the end. Kinds it already has are left as they are. -> how many lines were added
  function addLines(g, id, add) {
    const d = def(g), P = pairs(g), ofs = offsets(g), bank = d.lineBank;
    if (!(id >= 1 && id < g.trainerCount)) throw new Error('No such trainer');
    if (id >= ofs.length) throw new Error('This game keeps no place for the lines of trainer #' + id);
    const run = P.runs.get(id) || [], have = new Set(run.map(k => P.list[k][1]));
    const todo = add.filter((x, j) => x.kind >= 0 && x.kind < 0x10000 && !have.has(x.kind) && add.findIndex(y => y.kind === x.kind) === j);
    if (!todo.length) return 0;
    const tb0 = narc(g, d.trtbl)[0], ob0 = narc(g, d.trofs)[0], bk = g.bank(bank), end = P.list.length;
    // only a table as the games keep it: one line a 4-byte entry (its size ends the game's loop)
    if (bk.lines.length !== end || tb0.length !== end * 4) throw new Error('The battle lines and their table do not match: nothing was added');
    const atEnd = run.length && run[run.length - 1] === end - 1;
    const rows = [...(atEnd ? [] : run.map(k => ({ kind: P.list[k][1], line: bk.lines[k] }))), ...todo.map(x => ({ kind: x.kind, line: DSText.textLine(x.text) }))];
    if (tb0.length + 4 * rows.length > 0xFFFC) throw new Error('The battle lines table would pass 64 KB: nothing was added');
    // the table and the bank: the rows at the end; the offset: the start of the trainer's run there
    const tb = new Uint8Array(tb0.length + 4 * rows.length); tb.set(tb0);
    rows.forEach((r, j) => { N.w16(tb, (end + j) * 4, id); N.w16(tb, (end + j) * 4 + 2, r.kind); });
    const ob = ob0.slice(); if (!atEnd) N.w16(ob, id * 2, end * 4);
    const L = bk.lines.concat(rows.map(r => r.line));
    g.t.msg.edit(bank, () => DSText.encode({ seed: bk.seed, lines: L }));
    delete g.cache['b' + bank]; delete g.cache['L' + bank];             // as DSGame's setLine
    for (const [p, b] of [[d.trtbl, tb], [d.trofs, ob]]) { const A = new N.Arc(g.img, p); A.put(0, b); A.save(); g.touched(p); }
    return todo.length;
  }
  // the lines a trainer on a map would lack as a double (or single) battle, with a first text to change on the board:
  // each of the two says what the trainer says alone (and the reverse); "only one Pokémon" gets a line of its own
  const ONE = 'You have only one Pokémon?\nCome back with two!';
  function linesFor(g, id, double) {
    const by = new Map(lines(g, id).map(l => [l.kind, l.text])), from = (...ks) => { for (const k of ks) if (by.has(k)) return by.get(k); return null; };
    const want = double ? { 3: [0, 7], 4: [1, 8], 5: [2, 9], 6: [10], 7: [0, 3], 8: [1, 4], 9: [2, 5], 10: [6] } : { 0: [3, 7, 17], 1: [4, 8], 2: [5, 9] };
    return Object.entries(want).filter(([k]) => !by.has(+k)).map(([k, ks]) => ({ kind: +k, text: from(...ks) || (+k === 6 || +k === 10 ? ONE : '…') }));
  }

  return { AI, KINDS, kind, shown, className, pairs, offsets, lines, setLine, lineBank, aiRules, aiMasks, aiName, unpack, arm9, headers, where, rematches, meetings, kindOf, brief, standing, NEEDS, addLines, linesFor, movesAt, DEF };
})();

if (typeof module !== 'undefined') module.exports = DSTrainers;
