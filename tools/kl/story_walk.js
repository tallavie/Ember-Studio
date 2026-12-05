// Kachol-Lavan: plays the story without an emulator, to check that the roads between maps open in the story's order.
// The state is the story flags and variables. Each round:
//   1. walk the world from the player's room: walls, ledges, heights, doors, map edges, Surf / Cut / Strength / Rock
//      Smash once the HM and its badge are had; people and objects that are visible stand in the way (an object is
//      hidden when its flag is set); a trigger tile whose condition holds and that changes nothing (a guard who sends
//      the player back) is a wall;
//   2. every story event (StoryMap) whose place is reached and whose conditions hold happens: flags, variables,
//      items, HMs, badges.
// Prints, round by round, the maps first reached, the badges won and the events that opened the way.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/story_walk.js')); storyWalk()
window.storyWalk = function (opts = {}) {
  const r = App.rom, G = App.game, SM = StoryMap.get();
  const WATER = new Set([0x10, 0x11, 0x12, 0x15, 0x1A]), WATERFALL = 0x13;
  const HM = { 339: 'cut', 340: 'fly', 341: 'surf', 342: 'strength', 343: 'flash', 344: 'smash', 345: 'waterfall' };
  const OBST = G.obstacleGfx, BADGE_FOR = G.hmBadge;
  const DIRS = [[0, 1, 0x3B], [0, -1, 0x3A], [1, 0, 0x38], [-1, 0, 0x39]];
  const persistentVar = v => v >= 0x4010 && v < 0x4100;
  const mapName = (g, n) => { const hp = (G.mapGroups[g] || [])[n]; return hp == null ? g + '.' + n : Game.mapName(r, G, r.u8[hp + 20]) + ' ' + g + '.' + n; };

  // ---------- the world (fixed part) ----------
  const maps = new Map();
  function mapOf(g, n) {
    const k = g + '.' + n; if (maps.has(k)) return maps.get(k);
    const hp = (G.mapGroups[g] || [])[n]; if (hp == null) { maps.set(k, null); return null; }
    let m; try { m = MapsTab.api.loadMap(g, n); } catch (e) { maps.set(k, null); return null; }
    const N = m.w * m.h, beh = new Uint16Array(N), coll = new Uint8Array(N), elev = new Uint8Array(N), bc = new Map();
    const behavior = id => { if (bc.has(id)) return bc.get(id); const sec = id >= G.primaryMetatiles, ts = sec ? m.sec : m.prim, a = r.ptr(ts.off + 20); const v = a < 0 ? 0 : r.r32(a + (sec ? id - G.primaryMetatiles : id) * 4) & 0x1FF; bc.set(id, v); return v; };
    for (let i = 0; i < N; i++) { const v = r.r16(m.blocks + i * 2); coll[i] = (v >> 10) & 3; elev[i] = v >> 12; beh[i] = behavior(v & 0x3FF); }
    for (const t of opened(hp)) if (t.x < m.w && t.y < m.h) { const i = t.y * m.w + t.x; coll[i] = 0; beh[i] = behavior(t.id); }   // puzzles, gates (not when: an over-estimate)
    const objs = m.events.obj.map(e => { const [x, y] = MapsTab.api.evXY(e); return { x, y, i: y * m.w + x, gfx: r.u8[e.off + 1], flag: r.r16(e.off + 20), id: r.u8[e.off] }; });
    const warps = new Map(); for (const e of m.events.warp) { const [x, y] = MapsTab.api.evXY(e), o = e.off; warps.set(y * m.w + x, { g: r.u8[o + 7], n: r.u8[o + 6], id: r.u8[o + 5] }); }
    const coords = m.events.coord.map(e => { const [x, y] = MapsTab.api.evXY(e); return { x, y, i: y * m.w + x, v: r.r16(e.off + 6), n: r.r16(e.off + 8), ref: e.off + 12 }; });
    const conns = [], cp = r.ptr(hp + 12);
    if (cp >= 0) { const cn = r.r32(cp), l = r.ptr(cp + 4); for (let i = 0; i < cn && i < 32 && l >= 0; i++) { const c = l + i * 12; conns.push({ dir: r.r32(c), off: r.r32(c + 4) | 0, g: r.u8[c + 8], n: r.u8[c + 9] }); } }
    const info = { k, g, n, w: m.w, h: m.h, beh, coll, elev, objs, warps, coords, conns, warpList: m.events.warp.map(e => MapsTab.api.evXY(e)) };
    maps.set(k, info); return info;
  }

  // setmetatile x, y, block, passable in the scripts of a map (as in js/pathcheck.js)
  function opened(hp) {
    const out = [], starts = [], ev = r.ptr(hp + 4), LEN = Gifts.LEN, TL = Gifts.TRAINER_LEN;
    if (ev >= 0) {
      const no = r.u8[ev], po = r.ptr(ev + 4), nc = r.u8[ev + 2], pc = r.ptr(ev + 12), nb = r.u8[ev + 3], pb = r.ptr(ev + 16);
      for (let i = 0; i < no && po >= 0; i++) starts.push(r.ptr(po + i * 24 + 16));
      for (let i = 0; i < nc && pc >= 0; i++) starts.push(r.ptr(pc + i * 16 + 12));
      for (let i = 0; i < nb && pb >= 0; i++) if (r.u8[pb + i * 12 + 5] < 5) starts.push(r.ptr(pb + i * 12 + 8));
    }
    const ms = r.ptr(hp + 8);
    if (ms >= 0) for (let i = 0; i < 10 && r.u8[ms + i * 5]; i++) { const t = r.u8[ms + i * 5], p = r.ptr(ms + i * 5 + 1); if (p < 0) continue; if (t === 2 || t === 4) { for (let k = 0; k < 16 && r.r16(p + k * 8); k++) starts.push(r.ptr(p + k * 8 + 4)); } else starts.push(p); }
    const seen = new Set();
    const go = (p0, depth) => {
      if (p0 < 0 || seen.has(p0) || depth > 6) return; seen.add(p0);
      for (let p = p0, end = p0 + 1500; p < end && p < r.size - 12;) {
        const op = r.u8[p];
        if (op === 0xA2) { const x = r.r16(p + 1), y = r.r16(p + 3), id = r.r16(p + 5), imp = r.r16(p + 7); if (x < 0x4000 && y < 0x4000 && !imp) out.push({ x, y, id: id & 0x3FF }); }
        if (op === 0x02 || op === 0x03) return;
        if (op === 0x04 || op === 0x05) { go(r.ptr(p + 1), depth + 1); if (op === 0x05) return; }
        if (op === 0x06 || op === 0x07) go(r.ptr(p + 2), depth + 1);
        const len = op === 0x5C ? (TL[r.u8[p + 1]] || 0) : LEN[op]; if (!len) return; p += len;
      }
    };
    starts.forEach(p => go(p, 0));
    return out;
  }

  // ---------- events ----------
  const events = SM.beats.flatMap(b => b.events.map(e => Object.assign(e, { _beat: b })));
  const eventRefs = new Set(events.filter(e => e.kind === 'coord' && (e.eff.length || e.gives.length || e.battles.length)).map(e => e.g + '.' + e.n + ':' + e.xy));
  const F = new Set(), V = new Map(), items = new Set();
  // what a new game sets before the player can move (FireRed: EventScript_ResetAllMapFlags hides people and items)
  if (opts.initScript) for (let p = opts.initScript, k = 0; k < 400; k++) {
    const op = r.u8[p]; if (op === 0x02 || op === 0x03) break;
    if (op === 0x29) F.add(r.r16(p + 1)); else if (op === 0x16 && persistentVar(r.r16(p + 1))) V.set(r.r16(p + 1), r.r16(p + 3));
    const len = Gifts.LEN[op]; if (!len) break; p += len;
  }
  const condOk = c => c.k === 'flag' ? F.has(c.f) === c.set : c.k === 'var' ? [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 0, 1]][c.c][(V.get(c.v) || 0) < c.n ? 0 : (V.get(c.v) || 0) === c.n ? 1 : 2] === 1 : true;

  // a trigger whose script (or what it calls) sets its own variable lets the player go on: it is an event, even when
  // StoryMap did not list it (specials, waitstate…); the highest value it sets is used
  const ownVar = new Map();
  function setsOwnVar(c) {
    const key = c.ref; if (ownVar.has(key)) return ownVar.get(key) != null;
    let best = null; const seen = new Set();
    const go = (p0, depth) => { if (p0 < 0 || seen.has(p0) || depth > 4) return; seen.add(p0);
      for (let p = p0, end = p0 + 800; p < end && p < r.size - 8;) { const op = r.u8[p];
        if (op === 0x16 && r.r16(p + 1) === c.v) best = Math.max(best == null ? 0 : best, r.r16(p + 3));
        if (op === 0x17 && r.r16(p + 1) === c.v) best = Math.max(best == null ? 0 : best, c.n + r.r16(p + 3));
        if (op === 0x02 || op === 0x03) return;
        if (op === 0x04 || op === 0x05) { go(r.ptr(p + 1), depth + 1); if (op === 0x05) return; }
        if (op === 0x06 || op === 0x07) go(r.ptr(p + 2), depth + 1);
        const len = op === 0x5C ? (Gifts.TRAINER_LEN[r.u8[p + 1]] || 0) : Gifts.LEN[op]; if (!len) return; p += len; } };
    go(r.ptr(c.ref), 0);
    if (best === c.n) best = null;
    ownVar.set(key, best); return best != null;
  }
  // triggers StoryMap missed: they happen like events when their tile is reached
  function scriptTriggers(seen) {
    let changed = false;
    for (const [k, s] of seen) { const mi = maps.get(k); if (!mi) continue;
      for (const c of mi.coords) if (c.v && persistentVar(c.v) && !eventRefs.has(k + ':' + c.x + ',' + c.y) && (V.get(c.v) || 0) === c.n && setsOwnVar(c) && s[c.i]) { V.set(c.v, ownVar.get(c.ref)); changed = true; extra.push('trigger ' + k + ' (' + c.x + ',' + c.y + ') var ' + c.v.toString(16) + '=' + ownVar.get(c.ref)); } }
    return changed;
  }
  let extra = [];
  // map scripts that run on arrival (types 1, 3, 5), run against the current state by a small interpreter: compare,
  // checkflag, goto / call (with conditions), setvar, addvar, setflag, clearflag; everything else is skipped
  const COND = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 0, 1]];
  function runScript(p0, tag) {
    let changed = false, cmp = 1, steps = 0; const temp = new Map(), stack = [];
    const val = v => v < 0x4000 ? v : v < 0x4010 || v >= 0x8000 ? (temp.get(v) || 0) : (V.get(v) || 0);
    let p = p0;
    while (p >= 0 && steps++ < 3000 && p < r.size - 8) {
      const op = r.u8[p];
      if (op === 0x02) { break; }
      if (op === 0x03) { if (!stack.length) break; p = stack.pop(); continue; }
      if (op === 0x04) { stack.push(p + 5); p = r.ptr(p + 1); continue; }
      if (op === 0x05) { p = r.ptr(p + 1); continue; }
      if (op === 0x06 || op === 0x07) { const c = r.u8[p + 1], t = r.ptr(p + 2); if (c < 6 && COND[c][cmp]) { if (op === 0x07) stack.push(p + 6); p = t; continue; } p += 6; continue; }
      if (op === 0x21) { const a = val(r.r16(p + 1)), b = r.r16(p + 3); cmp = a < b ? 0 : a === b ? 1 : 2; }
      else if (op === 0x22) { const a = val(r.r16(p + 1)), b = val(r.r16(p + 3)); cmp = a < b ? 0 : a === b ? 1 : 2; }
      else if (op === 0x2B) { cmp = F.has(r.r16(p + 1)) ? 1 : 0; }
      else if (op === 0x16 || op === 0x17 || op === 0x19) { const v = r.r16(p + 1), x = op === 0x19 ? val(r.r16(p + 3)) : r.r16(p + 3), nv = op === 0x17 ? val(v) + x : x;
        if (persistentVar(v)) { if ((V.get(v) || 0) !== nv) { V.set(v, nv); changed = true; extra.push(tag + ' var ' + v.toString(16) + '=' + nv); } } else temp.set(v, nv); }
      else if (op === 0x29 || op === 0x2A) { const f = r.r16(p + 1); if (f >= 0x20 && f < 0x900) { const was = F.has(f); if (op === 0x29) F.add(f); else F.delete(f); if (was !== (op === 0x29)) { changed = true; extra.push(tag + ' flag ' + f.toString(16) + (op === 0x29 ? ' set' : ' clear')); } } }
      const len = op === 0x5C ? (Gifts.TRAINER_LEN[r.u8[p + 1]] || 0) : Gifts.LEN[op]; if (!len) break; p += len;
    }
    return changed;
  }
  function arrivalScripts(seen) {
    let changed = false;
    for (const k of seen.keys()) {
      const [g, n] = k.split('.').map(Number), hp = G.mapGroups[g][n], ms = r.ptr(hp + 8); if (ms < 0) continue;
      for (let i = 0; i < 10 && r.u8[ms + i * 5]; i++) { const t = r.u8[ms + i * 5]; if ([1, 3, 5].includes(t)) changed = runScript(r.ptr(ms + i * 5 + 1), 'arrival ' + k) || changed; }
    }
    return changed;
  }

  // StoryMap stops at some battles (trainerbattle without a script of its own): what the script does after the battle
  // (flags, variables) is read straight on from the battle
  function afterBattle(e) {
    // the commands after a battle are not always lined up with the parser (trainerbattle has several lengths in
    // hacks), so look at the next 96 bytes for setflag / setvar of story flags and variables
    for (const b of e.battles) { if (b.at == null || r.u8[b.at] !== 0x5C) continue;
      for (let p = b.at + 6; p < b.at + 96; p++) { const op = r.u8[p], a = r.r16(p + 1);
        if (op === 0x2A && a >= 0x20 && a < 0x900 && r.u8[p + 3] !== 0x08 && hideFlags().has(a)) F.delete(a);
        if (op === 0x29 && a >= 0x20 && a < 0x900 && r.u8[p + 3] !== 0x08 && hideFlags().has(a)) { if (!F.has(a)) extra.push('after battle ' + e.g + '.' + e.n + ' flag ' + a.toString(16)); F.add(a); }
      } }
  }
  // flags that hide some person or object on a map (only those are taken from after a battle)
  let hf = null;
  function hideFlags() { if (hf) return hf; hf = new Set(); G.mapGroups.forEach((grp, g) => (grp || []).forEach((h, n) => { const m = mapOf(g, n); if (m) m.objs.forEach(o => { if (o.flag >= 0x20) hf.add(o.flag); }); })); return hf; }

  // ---------- walking ----------
  function walk(can) {
    const seen = new Map(), q = [];
    const visit = (mi, x, y) => { let s = seen.get(mi.k); if (!s) { s = new Uint8Array(mi.w * mi.h); seen.set(mi.k, s); } const i = y * mi.w + x; if (s[i]) return; s[i] = 1; q.push([mi, x, y]); };
    const blockedBy = mi => { if (mi._round === round) return mi._blk; const b = new Set();
      for (const o of mi.objs) { if (o.flag && F.has(o.flag)) continue; const ob = OBST[o.gfx]; if (ob && can[ob]) continue; b.add(o.i); }
      for (const c of mi.coords) if (c.v && persistentVar(c.v) && !eventRefs.has(mi.k + ':' + c.x + ',' + c.y) && (V.get(c.v) || 0) === c.n && !setsOwnVar(c)) b.add(c.i);   // sends the player back
      mi._round = round; mi._blk = b; return b; };
    const free = (mi, i, from) => {
      if (mi.coll[i] || blockedBy(mi).has(i)) return false;
      const b = mi.beh[i]; if (WATER.has(b) && !can.surf) return false; if (b === WATERFALL && !can.waterfall) return false;
      if (from >= 0) { const e1 = mi.elev[from], e2 = mi.elev[i], wet = WATER.has(b) || WATER.has(mi.beh[from]); if (e1 && e2 && e1 !== 15 && e2 !== 15 && e1 !== e2 && !wet) return false; }
      return true;
    };
    visit(start, sx, sy);
    for (let pass = 0; pass < 20; pass++) {
    while (q.length) {
      const [mi, x, y] = q.pop(), here = y * mi.w + x, w = mi.warps.get(here);
      if (w && (mi.beh[here] || mi.coll[here]) && w.g !== 127) { const t = mapOf(w.g, w.n); if (t && t.warpList[w.id]) { const [tx, ty] = t.warpList[w.id]; if (tx >= 0 && ty >= 0 && tx < t.w && ty < t.h) visit(t, tx, ty); } }
      if (mi.coll[here] && !w) continue;
      if (stops.has(mi.k + ':' + x + ',' + y) || mi.coords.some(c => c.i === here && c.v && persistentVar(c.v) && (V.get(c.v) || 0) === c.n && !eventRefs.has(mi.k + ':' + x + ',' + y) && setsOwnVar(c))) continue;          // a trigger happens here first (it may send the player elsewhere)
      if (w && DIRS.every(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx < 0 || ny < 0 || nx >= mi.w || ny >= mi.h || mi.coll[ny * mi.w + nx]; }))
        for (const [dx, dy] of DIRS) { const nx2 = x + 2 * dx, ny2 = y + 2 * dy; if (nx2 >= 0 && ny2 >= 0 && nx2 < mi.w && ny2 < mi.h && !mi.coll[ny2 * mi.w + nx2]) visit(mi, nx2, ny2); }
      for (const [dx, dy, jump] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= mi.w || ny >= mi.h) {
          const dir = ny >= mi.h ? 1 : ny < 0 ? 2 : nx < 0 ? 3 : 4;
          for (const c of mi.conns) { if (c.dir !== dir) continue; const t = mapOf(c.g, c.n); if (!t) continue;
            const tx = dir <= 2 ? nx - c.off : dir === 4 ? 0 : t.w - 1, ty = dir <= 2 ? (dir === 1 ? 0 : t.h - 1) : ny - c.off;
            if (tx >= 0 && ty >= 0 && tx < t.w && ty < t.h && free(t, ty * t.w + tx, -1)) visit(t, tx, ty); }
          continue;
        }
        const i = ny * mi.w + nx, b = mi.beh[i];
        if ((b === 0x32 && dy === 1) || (b === 0x33 && dy === -1) || (b === 0x30 && dx === -1) || (b === 0x31 && dx === 1)) continue;
        if (b >= 0x38 && b <= 0x3B) { if (b === jump) { const jx = nx + dx, jy = ny + dy; if (jx >= 0 && jy >= 0 && jx < mi.w && jy < mi.h && free(mi, jy * mi.w + jx, -1)) visit(mi, jx, jy); } continue; }
        if (mi.warps.has(i) || free(mi, i, here)) visit(mi, nx, ny);
      }
    }
    let more = false;
    for (const j of jumps) if (seen.get(j.from) && (!j.e || done.has(j.e.id))) { const t = mapOf(j.g, j.n); if (t && !seen.get(t.k)) { const [cx, cy] = t.warpList[0] || [Math.floor(t.w / 2), Math.floor(t.h / 2)]; visit(t, cx, cy); more = true; } }
    if (!more) break;
    }
    return seen;
  }
  // the place of an event is reached: on the tile (triggers), next to it (people, signs), or anywhere on the map (scripts on arrival)
  function placeReached(e, seen) {
    const s = seen.get(e.g + '.' + e.n); if (!s) return false;
    if (e.kind === 'frame' || e.kind === 'warpin' || !e.xy) return true;
    const mi = mapOf(e.g, e.n), [x, y] = e.xy;
    if (e.kind === 'obj') { const o = mi.objs.find(o => o.id === e.localId); if (o && o.flag && F.has(o.flag)) return false; }
    if (e.kind === 'coord') return !!s[y * mi.w + x];
    for (const [dx, dy] of [[0, 0], ...DIRS]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < mi.w && ny < mi.h && s[ny * mi.w + nx]) return true; }
    // across a counter (shops, the Pokémon center)
    for (const [dx, dy] of DIRS) { const nx = x + 2 * dx, ny = y + 2 * dy; if (nx >= 0 && ny >= 0 && nx < mi.w && ny < mi.h && s[ny * mi.w + nx]) return true; }
    return false;
  }

  const start = mapOf(...G.startMap), sx = start.warpList[0] ? start.warpList[0][0] : 5, sy = start.warpList[0] ? start.warpList[0][1] : 5;
  const jumps = [];
  for (const e of events) for (const a of (e.acts || [])) if (a.k === 'warp' && a.g != null && a.g !== 127 && !(a.g === e.g && a.n === e.n)) jumps.push({ from: e.g + '.' + e.n, g: a.g, n: a.n, e });
  for (const [from, gg, nn] of G.engineWarps) jumps.push({ from, g: gg, n: nn });
  const done = new Set(), log = [], firstSeen = new Map(), badges = [];
  const cities = opts.cities || [];
  let round = 0, seen = null, stops = new Set(); const sigs = new Set();
  for (; round < (opts.rounds || 400); round++) {
    const can = {}; for (const hmItem of items) { const hm = HM[hmItem]; if (hm && (!BADGE_FOR[hm] || F.has(G.badgeFlag + BADGE_FOR[hm] - 1))) can[hm] = true; }
    stops = new Set(events.filter(e => e.kind === 'coord' && !done.has(e.id) && e.conds.every(condOk)).map(e => e.g + '.' + e.n + ':' + e.xy));
    seen = walk(can);
    for (const k of seen.keys()) if (!firstSeen.has(k)) firstSeen.set(k, round);
    // the events that can happen now; one round = everything that is possible at the start of it
    extra = [];
    const trig = scriptTriggers(seen) | arrivalScripts(seen);
    const now = events.filter(e => !done.has(e.id) && e.conds.every(condOk) && placeReached(e, seen));
    const sig = [...F].sort().join(',') + '|' + [...V].map(([a, b]) => a + '=' + b).sort().join(',');
    if (!now.length && (!trig || sigs.has(sig))) break;
    sigs.add(sig);
    const fired = [];
    for (const e of now) {
      done.add(e.id); fired.push(e);
      for (const x of e.eff) {
        if (x.k === 'flag') { if (x.set) F.add(x.f); else F.delete(x.f); if (x.set && G.isBadge(x.f) && !badges.find(b => b.f === x.f)) badges.push({ f: x.f, n: x.f - G.badgeFlag + 1, round, where: mapName(e.g, e.n) }); }
        else if (x.k === 'var') V.set(x.v, Math.max(V.get(x.v) || 0, x.n));
        else if (x.k === 'addvar') V.set(x.v, (V.get(x.v) || 0) + x.n);
      }
      for (const gv of e.gives) if (gv.item) items.add(gv.item);
      if (e.kind === 'obj' && e.gives.some(gv => gv.found)) { const o = mapOf(e.g, e.n).objs.find(o => o.id === e.localId); if (o && o.flag) F.add(o.flag); }   // an item ball: picking it up sets its flag
      if (e.battles.length) afterBattle(e);
      for (const a of (e.acts || [])) if (a.k === 'hide' || a.k === 'show') {          // removeobject sets the object's flag, addobject clears it
        const o = mapOf(e.g, e.n).objs.find(o => o.id === a.id); if (o && o.flag >= 0x20) { if (a.k === 'hide') F.add(o.flag); else F.delete(o.flag); } }
    }
    const newMaps = [...seen.keys()].filter(k => firstSeen.get(k) === round);
    log.push({ round, newMaps, fired: fired.map(e => (e._beat.title || '') + ' @' + mapName(e.g, e.n)).concat(extra) });
  }
  const order = cities.map(([name, k]) => ({ name, k, round: firstSeen.has(k) ? firstSeen.get(k) : null }));
  return { _seen: seen, _maps: maps, _mapOf: mapOf, rounds: round, order, badges, can: Object.keys(HM).map(i => HM[i]).filter(h => items.has(+Object.keys(HM).find(k => HM[k] === h))), log, firstSeen, F, V, unreached: cities.filter(([, k]) => !firstSeen.has(k)).map(c => c[0]) };
};
'storyWalk ready';
