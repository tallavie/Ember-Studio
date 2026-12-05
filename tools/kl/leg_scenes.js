// Kachol-Lavan: a short scene before each legendary battle (Z:\Projects\Pokemon Editor\Kachol Lavan\Docs\פוקימונים-חדשים.md, section 2).
// In the place's script, setwildbattle (6 bytes) becomes call <scene> + nop; the scene ends with that same
// setwildbattle and return, so the puzzles and conditions before it are untouched.
//   Tsedkon (Migdal Tzedek): the ground shakes, it flies up off the tower and comes down again.
//   Zrichon (Masada): a flash like sunrise, it leaps from rock to rock and stops.
//   Ammoniton (Ramon Crater): a white flash, the cave shakes, its shell glows (it flickers).
//   Melchitan (Dead Sea): a big shake, it rises and sinks like a wave, then rises again.
//   Agurit (the Hula / Tiberias): a flock of three cranes crosses the sky, then the queen comes down.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/leg_scenes.js')); legScenes()
window.legScenes = function () {
  const r = App.rom, M = Script.MOVE, C = Script.C, P = 0xFF;
  const SH = Script.SPECIAL.shake;
  const shake = (a, strength, frames) => { const [hz, vt, d] = { 1: [0, 1, 10], 2: [1, 2, 10], 3: [3, 3, 12] }[strength]; C.setvar(a, 0x8004, hz); C.setvar(a, 0x8005, vt); C.setvar(a, 0x8006, d); C.setvar(a, 0x8007, Math.max(1, Math.round(frames / (d * 2)))); C.special(a, SH); };
  const flash = a => { C.fadescreen(a, 3); C.fadescreen(a, 2); };
  const cry = (a, sp) => a.b(0xA1).h(sp).h(0);
  const rep = n => x => Array(n).fill(x);
  const fast = (d, n) => rep(n)(M.walkFast(d)), wait = n => rep(n)(M.delay16);
  // [species, map, legendary's local id, scene]
  const S = [
    [401, [2, 27], 1, (a, id) => {
      shake(a, 3, 48); cry(a, 401);
      C.move(a, id, [...fast('up', 4), M.invisible, ...wait(2), ...fast('down', 4)]); C.waitmove(a, id);   // up and away, unseen on the way back
      C.move(a, id, [M.visible, M.face('down')]); C.waitmove(a, id);
      shake(a, 2, 24); C.move(a, P, [M.emote['!']]); C.waitmove(a, P);
    }],
    [408, [1, 94], 5, (a, id) => {
      flash(a); cry(a, 408);
      C.move(a, id, [M.jump('left'), M.jump('right'), M.jump('left'), M.jump('right'), M.face('down')]); C.waitmove(a, id);
      C.move(a, P, [M.emote['!']]); C.waitmove(a, P);
    }],
    [403, [1, 82], 27, (a, id) => {
      flash(a); shake(a, 2, 40);
      C.move(a, id, [M.invisible, M.delay8, M.visible, M.delay8, M.invisible, M.delay8, M.visible, M.delay16, M.invisible, M.delay4, M.visible]); C.waitmove(a, id);
      cry(a, 403); C.move(a, P, [M.emote['!']]); C.waitmove(a, P);
    }],
    [402, [3, 4], 6, (a, id) => {
      shake(a, 3, 60);
      C.move(a, id, [M.walk('down'), M.walk('up'), M.delay8, M.walk('down'), M.walk('up'), M.face('down')]); C.waitmove(a, id);
      cry(a, 402); C.move(a, P, [M.emote['!']]); C.waitmove(a, P);
    }],
    [407, [3, 7], 21, null],                                         // the flock needs objects on the map: below
  ];
  const out = [];
  // the crane flock on the Tiberias map: three cranes hidden by flags that a map script sets on every arrival
  const flock = (() => {
    const g = 3, n = 7, hdr = App.game.mapGroups[g][n], m = MapsTab.api.loadMap(g, n);
    const leg = m.events.obj.find(o => r.u8[o.off] === 21); const [lx, ly] = MapsTab.api.evXY(leg);
    const ids = [], flags = [];
    for (const [dx, dy] of [[7, -4], [8, -3], [9, -5]]) {
      const f = Objects._freeFlag();
      MapsTab.api.addEvent(g, n, 'obj', lx + dx, ly + dy);
      const ev = r.ptr(hdr + 4), k = r.u8[ev], o = r.ptr(ev + 4) + (k - 1) * 24;
      r.u8[o + 1] = r.u8[leg.off + 1]; r.w16(o + 20, f); r.wptr(o + 16, r.writeNew(Uint8Array.from([0x02])));
      ids.push(r.u8[o]); flags.push(f);
    }
    const ms = r.ptr(hdr + 8), list = [];
    if (ms >= 0) for (let i = 0; i < 10 && r.u8[ms + i * 5]; i++) list.push([r.u8[ms + i * 5], r.ptr(ms + i * 5 + 1)]);
    const old3 = list.find(([t]) => t === 3), a = new Script.Asm();
    for (const f of flags) C.setflag(a, f);
    if (old3) a.b(0x05).ptr(old3[1]); else a.b(0x02);
    const { off } = a.write();
    if (old3) old3[1] = off; else list.unshift([3, off]);
    const tbl = new Uint8Array(list.length * 5 + 1);
    list.forEach(([t, p], i) => { tbl[i * 5] = t; new DataView(tbl.buffer).setUint32(i * 5 + 1, (0x08000000 + p) >>> 0, true); });
    r.wptr(hdr + 8, r.writeNew(tbl));
    return { ids, flags };
  })();
  S[4][3] = (a, id) => {
    for (const f of flock.flags) C.clearflag(a, f);
    for (const k of flock.ids) C.addobject(a, k);
    flock.ids.forEach((k, i) => C.move(a, k, [...wait(i), ...fast('left', 14)]));
    C.move(a, P, [M.face('up'), M.emote['!']]);
    for (const k of flock.ids) C.waitmove(a, k);
    for (const k of flock.ids) C.removeobject(a, k);
    cry(a, 407);
    C.move(a, id, [...fast('up', 3), M.invisible, ...wait(1), ...fast('down', 3)]); C.waitmove(a, id);
    C.move(a, id, [M.visible, M.face('down')]); C.waitmove(a, id);
  };
  const battles = Gifts.scan();
  for (const [sp, [g, n], id, scene] of S) {
    const b = battles.find(x => x.species === sp && x.g === g && x.n === n);
    if (!b || r.u8[b.at] !== 0xB6) { out.push(sp + ': setwildbattle not found'); continue; }
    const wild = r.u8.slice(b.at, b.at + 6);                          // setwildbattle species level item
    const a = new Script.Asm(); scene(a, id); a.b(...wild); a.b(0x03);
    const { off } = a.write();
    r.u8[b.at] = 0x04; r.w32(b.at + 1, (0x08000000 + off) >>> 0); r.u8[b.at + 5] = 0x00;     // call scene; nop
    out.push(sp + ': scene at ' + off.toString(16) + ' (map ' + g + '.' + n + ')');
  }
  out.push('flock objects ' + flock.ids.join(',') + ' flags ' + flock.flags.map(f => f.toString(16)).join(','));
  r.dirty = true;
  return out;
};
'legScenes ready';
