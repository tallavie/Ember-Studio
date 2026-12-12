// Ember Studio DS: what the item balls and hidden items on the maps give (also runs in node: tests/ds/maps.js).
//   item ball    a person whose script is 7000 + n runs script n (from 0) of the item scripts' file (Platinum
//                scr_seq 404, HeartGold / SoulSilver a/0/1/2 file 141): SetVar 0x8008 item, SetVar 0x8009 how many,
//                Jump to the shared ending (SetVar is 0x28 in Platinum, 0x29 in HGSS). That file is found by that
//                shape (the file where most scripts start so), not by its number. Writing the two numbers changes
//                that script only; the ball's own flag (its "hidden by flag") remembers it was picked up.
//   hidden item  a sign of kind 2 whose script is 8000 + n: the game looks n up in a table of its code (arm9),
//                8 bytes an entry: item (u16), how many (u8), a range (u8), 0 (u16), n (u16). It searches the table
//                for n, it does not count to it (HeartGold arm9+0x40578: a loop over 231 entries comparing +6):
//                Platinum's numbers jump from 228 to 256. Found by its shape. Written with g.editArm9 (Platinum;
//                HGSS keeps its code packed, so there it is read only, like the map headers).
'use strict';

const DSMapItems = (() => {
  const u16 = (d, o) => d[o] | d[o + 1] << 8;
  const w16 = (d, o, v) => { d[o] = v & 0xFF; d[o + 1] = (v >> 8) & 0xFF; };
  const BALL = 7000, HIDDEN = 8000;
  const SETVAR = { pt: 0x28, hgss: 0x29 };

  // where each script of a scripts file starts (the table of u32 offsets before 0xFD13)
  function starts(d) {
    const at = [];
    for (let o = 0; o + 4 <= d.length && u16(d, o) !== 0xFD13; o += 4) at.push(o + 4 + ((d[o] | d[o + 1] << 8 | d[o + 2] << 16 | d[o + 3] << 24) | 0));
    return at;
  }
  // a script that gives an item: SetVar 0x8008, item; SetVar 0x8009, how many
  const gives = (d, o, op) => o >= 0 && o + 12 <= d.length && u16(d, o) === op && u16(d, o + 2) === 0x8008 && u16(d, o + 6) === op && u16(d, o + 8) === 0x8009;

  // the item scripts' file: the one where most scripts give an item (at least 50), per scripts NARC as it is now
  const ballFiles = new WeakMap();
  function ballFile(M) {
    const S = M.arcOf('scripts');
    if (ballFiles.has(S)) return ballFiles.get(S);
    const op = SETVAR[M.kind]; let best = -1, most = 49;
    S.forEach((d, f) => {
      if (d.length < 400) return;
      const at = starts(d); if (at.length < 50) return;
      let n = 0; for (const o of at) if (gives(d, o, op)) n++;
      if (n > most) { most = n; best = f; }
    });
    ballFiles.set(S, best);
    return best;
  }

  // a person's item ball → { file, n, at, item, qty } (at: where its SetVar of the item starts in the file) or null
  function ball(M, e) {
    if (!e || e.script < BALL || e.script >= HIDDEN) return null;
    const f = ballFile(M); if (f < 0) return null;
    const d = M.arcOf('scripts')[f], at = starts(d), n = e.script - BALL;
    if (n >= at.length || !gives(d, at[n], SETVAR[M.kind])) return null;
    return { file: f, n, at: at[n], item: u16(d, at[n] + 4), qty: u16(d, at[n] + 10) };
  }
  // what the ball gives, changed: { item, qty } (either). Call inside a History step. → changed or not
  function setBall(M, e, v) {
    const b = ball(M, e); if (!b) throw new Error('This person does not give an item through the item scripts');
    const item = v.item != null ? v.item : b.item, qty = v.qty != null ? v.qty : b.qty;
    if (!(item > 0 && item < 0x10000) || !(qty >= 1 && qty <= 99)) throw new Error('An item ball gives 1 to 99 of an item');
    const d = M.arcOf('scripts')[b.file].slice();
    w16(d, b.at + 4, item); w16(d, b.at + 10, qty);
    return M.setScriptFile(b.file, d);
  }

  // ---------- hidden items ----------
  // the table in the game code: the longest run of entries shaped like one (item 1..1023, 1 to 99 of it, range under 8,
  // 0, a number under 1024, every number once), at least 100 long → { at, count } or null. It never moves: found once a game
  const tables = new WeakMap();
  function hiddenTable(M) {
    const g = M.g;
    if (tables.has(g)) return tables.get(g);
    const a = g.arm9(); let best = null;
    const ok = o => { const it = u16(a, o); return it > 0 && it < 1024 && a[o + 2] >= 1 && a[o + 2] <= 99 && a[o + 3] < 8 && u16(a, o + 4) === 0 && u16(a, o + 6) < 1024; };
    for (let o = 0; o + 8 * 100 <= a.length; o += 4) {
      if (!ok(o) || (o >= 8 && ok(o - 8))) continue;           // only where a run starts
      const seen = new Set(); let k = 0;
      while (o + k * 8 + 8 <= a.length && ok(o + k * 8) && !seen.has(u16(a, o + k * 8 + 6))) { seen.add(u16(a, o + k * 8 + 6)); k++; }
      if (k >= 100 && (!best || k > best.count)) best = { at: o, count: k };
    }
    tables.set(g, best);
    return best;
  }
  // a hidden item (a sign of kind 2 with script 8000 + n) → { n, k, at, item, qty, range } (k: its entry, at: where in
  // the code) or null
  function hidden(M, b) {
    if (!b || b.type !== 2 || b.script < HIDDEN || b.script >= HIDDEN + 1024) return null;
    const t = hiddenTable(M); if (!t) return null;
    const a = M.g.arm9(), n = b.script - HIDDEN;
    for (let k = 0; k < t.count; k++) {
      const o = t.at + k * 8;
      if (u16(a, o + 6) === n) return { n, k, at: o, item: u16(a, o), qty: a[o + 2], range: a[o + 3] };
    }
    return null;
  }
  const hiddenWritable = M => !!M.g.arm9Writable;
  // what the hidden item gives, changed: { item, qty } (either). Call inside a History step. → changed or not
  function setHidden(M, b, v) {
    const x = hidden(M, b); if (!x) throw new Error('This is not a hidden item of the game\'s table');
    const item = v.item != null ? v.item : x.item, qty = v.qty != null ? v.qty : x.qty;
    if (!(item > 0 && item < 1024) || !(qty >= 1 && qty <= 99)) throw new Error('A hidden item gives 1 to 99 of an item');
    if (item === x.item && qty === x.qty) return false;
    M.g.editArm9(a => { w16(a, x.at, item); a[x.at + 2] = qty; });
    return true;
  }

  // ---------- a new item ball: a script of its own and a flag of its own ----------
  // Flags the decompilations leave unused, right before the trainers' flags (0x550): Platinum FLAG_UNUSED_0x053C..0x054F
  // and 0x40F, 0x4E4, 0x4F5 (inside the balls' range); HGSS 0x51F..0x54F (unnamed). Hidden items (Pt 730 + id, HGSS
  // 800 + id), trainers, daily and map flags are never taken. Of those, only a flag no person's "hidden by flag" and no
  // script of the game mentions (any u16 equal to it, so a false match only leaves one out) is offered.
  const FREE = { pt: [...Array(20).keys()].map(k => 0x53C + k).concat([0x40F, 0x4E4, 0x4F5]), hgss: [...Array(49).keys()].map(k => 0x51F + k) };
  function freeFlags(M) {
    const used = users(M).flags, S = M.arcOf('scripts'), want = new Set(FREE[M.kind].filter(f => !used.has(f)));
    for (const d of S) for (let o = 0; o + 2 <= d.length && want.size; o++) { const v = d[o] | d[o + 1] << 8; if (want.has(v)) want.delete(v); }
    return FREE[M.kind].filter(f => want.has(f));
  }
  // one more script at the end of the item scripts' file: SetVar 0x8008 item, SetVar 0x8009 count, Jump to the shared
  // ending (the one the other scripts jump to), End. The table grows by one entry, so every offset in it grows by 4;
  // the scripts reach the ending by relative jumps, which do not change. → its n (the ball's script is 7000 + n)
  function addBallScript(M, item, qty) {
    const f = ballFile(M); if (f < 0) throw new Error('The item scripts were not found');
    const d = M.arcOf('scripts')[f], at = starts(d), N = at.length, op = SETVAR[M.kind];
    if (BALL + N >= HIDDEN) throw new Error('The game has no room for another item ball script');
    const first = at.find(o => gives(d, o, op)), j = first + 12;               // the first item script's Jump
    if (first == null || u16(d, j) !== 0x16) throw new Error('The item scripts do not look as expected');
    const end = j + 6 + ((d[j + 2] | d[j + 3] << 8 | d[j + 4] << 16 | d[j + 5] << 24) | 0) + 4;   // the ending, after the shift
    const out = new Uint8Array(d.length + 4 + 20), w32 = (o, v) => { out[o] = v & 0xFF; out[o + 1] = (v >> 8) & 0xFF; out[o + 2] = (v >> 16) & 0xFF; out[o + 3] = (v >>> 24) & 0xFF; };
    for (let k = 0; k < N; k++) w32(k * 4, at[k] + 4 - (k * 4 + 4));
    out.set(d.subarray(N * 4), N * 4 + 4);                                     // 0xFD13 and every script, 4 further on
    const o = d.length + 4;
    w32(N * 4, o - (N * 4 + 4));
    w16(out, o, op); w16(out, o + 2, 0x8008); w16(out, o + 4, item);
    w16(out, o + 6, op); w16(out, o + 8, 0x8009); w16(out, o + 10, qty);
    w16(out, o + 12, 0x16); w32(o + 14, end - (o + 18)); w16(out, o + 18, 0x02);
    M.setScriptFile(f, out);
    return N;
  }
  // a new item ball on events file ef: { x, z, y, id } where it stands, v { item, qty }. Call inside a History step
  // (everything is undone at once). → its index among the file's people
  function addBall(M, ef, o, v) {
    if (!(v.item > 0 && v.item < 0x10000) || !(v.qty >= 1 && v.qty <= 99)) throw new Error('An item ball gives 1 to 99 of an item');
    const flag = freeFlags(M)[0];
    if (flag == null) throw new Error('No free flag is left for a new item ball');
    const n = addBallScript(M, v.item, v.qty);
    const E = JSON.parse(JSON.stringify(M.events(ef)));
    E.obj.push(Object.assign({ gfx: 87, move: 0, trainer: 0, dir: 0, p0: 0, p1: 0, p2: 0, rx: 0, rz: 0, y: 0 }, o, { flag, script: BALL + n }));
    M.setEvents(ef, E);
    return E.obj.length - 1;
  }

  // ---------- who else uses the same script or flag (across every events file, as they are now) ----------
  // → { balls: Map(script → [{ file, i }]), hidden: Map(script → [{ file, i }]), flags: Map(flag → [{ file, i }]) }
  const usage = new WeakMap();
  // the trainer a person battles: script 3000 + id - 1, or 5000 + id - 1 for the second of a double battle; 0 for none
  const trainerOf = o => o.script >= 3000 && o.script < 5000 ? o.script - 2999 : o.script >= 5000 && o.script < BALL ? o.script - 4999 : 0;
  // users(M).trainers: trainer id → the people (file, index) who battle as that trainer
  function users(M) {
    const ev = M.arcOf('events');
    if (usage.has(ev)) return usage.get(ev);
    const u = { balls: new Map(), hidden: new Map(), flags: new Map(), trainers: new Map() };
    const add = (map, key, v) => { const l = map.get(key); if (l) l.push(v); else map.set(key, [v]); };
    for (let f = 0; f < ev.length; f++) {
      let E; try { E = M.events(f); } catch (e) { continue; }
      E.obj.forEach((o, i) => {
        if (o.script >= BALL && o.script < HIDDEN) add(u.balls, o.script, { file: f, i });
        if (o.flag) add(u.flags, o.flag, { file: f, i });
        const t = trainerOf(o); if (t) add(u.trainers, t, { file: f, i });
      });
      E.bg.forEach((b, i) => { if (b.type === 2 && b.script >= HIDDEN) add(u.hidden, b.script, { file: f, i }); });
    }
    usage.set(ev, u);
    return u;
  }

  return { BALL, HIDDEN, FREE, starts, ballFile, ball, setBall, hiddenTable, hidden, hiddenWritable, setHidden, users, trainerOf, freeFlags, addBallScript, addBall };
})();

if (typeof module !== 'undefined') module.exports = DSMapItems;
