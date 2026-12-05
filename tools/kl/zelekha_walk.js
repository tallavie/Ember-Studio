// Kachol-Lavan: leaving Rosh HaAyin without a Pokémon. Zelekha comes out of his lab, walks up to the player, talks,
// and walks back to the lab with the player behind him (instead of the screen warping straight to the lab).
// One script per trigger tile (the walk depends on where the player stands); the texts, flags and variables are the
// ones of the old script (0x747958), which warped the player into the lab.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/zelekha_walk.js')); zelekhaWalk()
window.zelekhaWalk = function () {
  const r = App.rom, M = Script.MOVE, G = 3, N = 0, ZEL = 3, PLAYER = 0xFF;
  const DOOR = [26, 13], FRONT = [26, 14], HOME = [20, 8];
  const OLD = 0x747958, MSG1 = r.ptr(OLD + 7), MSG2 = r.ptr(OLD + 15);
  const m = MapsTab.api.loadMap(G, N), W = m.w, H = m.h;
  const coll = (x, y) => (r.r16(m.blocks + (y * W + x) * 2) >> 10) & 3;
  const people = new Set(m.events.obj.filter(o => r.u8[o.off] !== ZEL).map(o => MapsTab.api.evXY(o).join(',')));
  const ok = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !coll(x, y) && !people.has(x + ',' + y);
  const DIRS = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
  // shortest walk with few turns (Dijkstra, a turn costs a little)
  function path(a, b) {
    const key = (x, y, d) => x + ',' + y + ',' + d, dist = new Map(), prev = new Map(), q = [[0, a[0], a[1], '']];
    dist.set(key(a[0], a[1], ''), 0);
    while (q.length) {
      q.sort((p, s) => p[0] - s[0]); const [c, x, y, d] = q.shift();
      if (x === b[0] && y === b[1]) { const out = []; let k = key(x, y, d); while (prev.has(k)) { const [pk, dir] = prev.get(k); out.unshift(dir); k = pk; } return out; }
      for (const [dir, [dx, dy]] of Object.entries(DIRS)) {
        const nx = x + dx, ny = y + dy; if (!(ok(nx, ny) || (nx === b[0] && ny === b[1]))) continue;
        const nc = c + 1 + (d && d !== dir ? 0.3 : 0), nk = key(nx, ny, dir);
        if (nc < (dist.get(nk) ?? 1e9)) { dist.set(nk, nc); prev.set(nk, [key(x, y, d), dir]); q.push([nc, nx, ny, dir]); }
      }
    }
    return null;
  }
  const opp = { down: 'up', up: 'down', left: 'right', right: 'left' };
  const dirTo = (a, b) => b[0] > a[0] ? 'right' : b[0] < a[0] ? 'left' : b[1] > a[1] ? 'down' : 'up';
  const done = [];
  for (const e of m.events.coord) {
    if (r.ptr(e.off + 12) !== OLD && !e._redo) { if (!window._zelekhaRefs || !window._zelekhaRefs.has(e.off)) continue; }
    const T = MapsTab.api.evXY(e);
    // the player came from the town side: the tile next to him that is not the way out
    const side = [[1, 0], [-1, 0], [0, -1], [0, 1]].map(([dx, dy]) => [T[0] + dx, T[1] + dy]).filter(([x, y]) => ok(x, y) && !m.events.coord.some(c => MapsTab.api.evXY(c).join(',') === x + ',' + y));
    let best = null;
    for (const Nt of side) { const p = path(FRONT, Nt); if (p && (!best || p.length < best.p.length)) best = { N: Nt, p }; }
    if (!best) { console.warn('no walk to', T); continue; }
    const Nt = best.N, there = best.p, back = path(Nt, FRONT);
    const a = new Script.Asm(), C = Script.C;
    C.lockall(a); C.playbgm(a, 0x12E);
    C.move(a, PLAYER, [M.emote['!']]); C.waitmove(a, PLAYER);
    C.move(a, PLAYER, [M.face(dirTo(T, Nt))]); C.waitmove(a, PLAYER);
    a.b(0x63).h(ZEL).h(DOOR[0]).h(DOOR[1]);                                  // setobjectxyperm: he starts in the lab's door
    a.b(0xAC).h(DOOR[0]).h(DOOR[1]); a.b(0xAE);                              // opendoor, waitdooranim
    C.clearflag(a, 0x2C); C.addobject(a, ZEL);
    C.move(a, ZEL, [M.walk('down')]); C.waitmove(a, ZEL);
    a.b(0xAD).h(DOOR[0]).h(DOOR[1]); a.b(0xAE);                              // closedoor
    C.move(a, ZEL, [...there.map(d => M.walk(d)), M.face(dirTo(Nt, T))]); C.waitmove(a, ZEL);
    a.b(0x0F, 0x00).ptr(MSG1).b(0x09, 0x04);
    a.b(0x0F, 0x00).ptr(MSG2).b(0x09, 0x04);
    C.closemessage(a);
    // back to the lab: he walks in front, the player one step behind
    C.move(a, ZEL, back.map(d => M.walk(d)));
    C.move(a, PLAYER, [M.walk(dirTo(T, Nt)), ...back.slice(0, -1).map(d => M.walk(d))]);
    C.waitmove(a, ZEL); C.waitmove(a, PLAYER);
    a.b(0xAC).h(DOOR[0]).h(DOOR[1]); a.b(0xAE);
    C.move(a, ZEL, [M.walk('up'), M.invisible]); C.waitmove(a, ZEL);
    C.move(a, PLAYER, [M.walk(back[back.length - 1]), M.walk('up')]); C.waitmove(a, PLAYER);
    C.removeobject(a, ZEL); a.b(0x63).h(ZEL).h(HOME[0]).h(HOME[1]);
    // what the old script did, then into the lab
    C.setvar(a, 0x4055, 1); C.clearflag(a, 0x2B); C.setvar(a, 0x4050, 1); C.setflag(a, 0x2C); C.setflag(a, 0x4001);
    a.b(0x39, 4, 3, 0xFF).h(6).h(12); a.b(0x27); a.b(0x6B); a.b(0x02);      // warp 4.3 (6,12), waitstate, releaseall, end
    const { off } = a.write();
    r.wptr(e.off + 12, off);
    (window._zelekhaRefs = window._zelekhaRefs || new Set()).add(e.off);
    done.push({ T, N: Nt, there: there.join(' '), off: off.toString(16) });
  }
  return done;
};
'zelekhaWalk ready';
