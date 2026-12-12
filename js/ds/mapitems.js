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

  // ---------- who else uses the same script or flag (across every events file, as they are now) ----------
  // → { balls: Map(script → [{ file, i }]), hidden: Map(script → [{ file, i }]), flags: Map(flag → [{ file, i }]) }
  const usage = new WeakMap();
  function users(M) {
    const ev = M.arcOf('events');
    if (usage.has(ev)) return usage.get(ev);
    const u = { balls: new Map(), hidden: new Map(), flags: new Map() };
    const add = (map, key, v) => { const l = map.get(key); if (l) l.push(v); else map.set(key, [v]); };
    for (let f = 0; f < ev.length; f++) {
      let E; try { E = M.events(f); } catch (e) { continue; }
      E.obj.forEach((o, i) => { if (o.script >= BALL && o.script < HIDDEN) add(u.balls, o.script, { file: f, i }); if (o.flag) add(u.flags, o.flag, { file: f, i }); });
      E.bg.forEach((b, i) => { if (b.type === 2 && b.script >= HIDDEN) add(u.hidden, b.script, { file: f, i }); });
    }
    usage.set(ev, u);
    return u;
  }

  return { BALL, HIDDEN, starts, ballFile, ball, setBall, hiddenTable, hidden, hiddenWritable, setHidden, users };
})();

if (typeof module !== 'undefined') module.exports = DSMapItems;
