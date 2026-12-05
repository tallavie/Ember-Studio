// Kachol-Lavan: the player meets Team Naza when first entering Ashdod (the second city) from the north.
// Two members run up from both sides, say the motto, brag that they spread the rumour about selling the port, and run
// off to the port. Two new people on the map (hidden by their flags, which a map script sets on every arrival; the
// scene shows them with addobject), three trigger tiles across the road at y = 3, and a new story variable.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/naza_intro.js')); nazaIntro()
window.nazaIntro = function () {
  const r = App.rom, M = Script.MOVE, C = Script.C, G = 3, N = 5, PLAYER = 0xFF;
  const MALE = 49, FEMALE = 50;                     // Team Naza walking sprites (tools/kl/team_naza2.py)
  const ROW = 3, XS = [22, 23, 24], A0 = [16, 5], B0 = [30, 5];
  const hdr = App.game.mapGroups[G][N];
  // story variable and two flags nobody uses
  const V = Script.freeVar();
  const fA = Objects._freeFlag();
  const addObj = (x, y, gfx, flag) => {
    MapsTab.api.addEvent(G, N, 'obj', x, y);
    const ev = r.ptr(hdr + 4), n = r.u8[ev], o = r.ptr(ev + 4) + (n - 1) * 24;
    r.u8[o + 1] = gfx; r.w16(o + 20, flag); r.wptr(o + 16, r.writeNew(Uint8Array.from([0x02])));
    return r.u8[o];
  };
  const idA = addObj(A0[0], A0[1], MALE, fA);
  const fB = Objects._freeFlag();
  const idB = addObj(B0[0], B0[1], FEMALE, fB);
  if (fA === fB) throw new Error('the same flag twice');
  // on every arrival: hide them (removeobject at the end of the scene sets the flags too; this covers new games)
  {
    const ms = r.ptr(hdr + 8), list = [];
    if (ms >= 0) for (let i = 0; i < 10 && r.u8[ms + i * 5]; i++) list.push([r.u8[ms + i * 5], r.ptr(ms + i * 5 + 1)]);
    const old3 = list.find(([t]) => t === 3);
    const a = new Script.Asm(); C.setflag(a, fA); C.setflag(a, fB);
    if (old3) a.b(0x05).ptr(old3[1]); else a.b(0x02);
    const { off } = a.write();
    if (old3) old3[1] = off; else list.unshift([3, off]);
    const tbl = new Uint8Array(list.length * 5 + 1);
    list.forEach(([t, p], i) => { tbl[i * 5] = t; new DataView(tbl.buffer).setUint32(i * 5 + 1, (0x08000000 + p) >>> 0, true); });
    r.wptr(hdr + 8, r.writeNew(tbl));
  }
  const say = (who, s) => who + ': ' + s;
  const NAZA = 'חבר נז“א', NAZA_F = 'חברת נז“א';
  const lines = [
    say(NAZA, 'הכונו לצרות!'),
    say(NAZA_F, 'כפולות ומכופלות!'),
    say(NAZA, 'אנחנו צוות נז“א! ובקרוב, כל הנמל של אשדוד יעבור לידיים שלנו!'),
    say(NAZA_F, 'כל העיר כבר מדברת על השמועה שמוכרים את הנמל. ויודע מי הפיץ אותה? אנחנו!'),
    say(NAZA, 'ששש! אל תספרי לו הכל! מהר, לנמל!'),
  ];
  const walk = (d, n) => Array(n).fill(M.walkFast(d));
  const done = [];
  for (const tx of XS) {
    const bx = tx === 24 ? 23 : tx + 1;               // the second one stops next to the first one, on a road that goes south
    const a = new Script.Asm();
    C.lockall(a);
    C.move(a, PLAYER, [M.emote['!']]); C.waitmove(a, PLAYER);
    C.clearflag(a, fA); C.clearflag(a, fB); C.addobject(a, idA); C.addobject(a, idB);
    C.move(a, idA, [...walk('right', tx - A0[0]), M.walkFast('up'), M.face('up')]);
    C.move(a, idB, [...walk('left', B0[0] - bx), M.face('up')]);
    C.waitmove(a, idA); C.waitmove(a, idB);
    C.move(a, PLAYER, [M.face('down')]); C.waitmove(a, PLAYER);
    for (const s of lines) C.msg(a, s);
    C.closemessage(a);
    C.move(a, idB, [M.emote['!']]); C.waitmove(a, idB);
    C.move(a, idA, walk('down', 10)); C.move(a, idB, walk('down', 9));
    C.waitmove(a, idA); C.waitmove(a, idB);
    C.removeobject(a, idA); C.removeobject(a, idB);
    C.move(a, PLAYER, [M.emote['?']]); C.waitmove(a, PLAYER);
    C.setvar(a, V, 1);
    a.b(0x6B, 0x02);                                  // releaseall, end
    const { off } = a.write();
    MapsTab.api.addEvent(G, N, 'coord', tx, ROW);
    const ev = r.ptr(hdr + 4), n = r.u8[ev + 2], c = r.ptr(ev + 12) + (n - 1) * 16;
    r.w16(c + 6, V); r.w16(c + 8, 0); r.wptr(c + 12, off);
    done.push({ tx, off: off.toString(16) });
  }
  return { V: V.toString(16), fA: fA.toString(16), fB: fB.toString(16), idA, idB, done };
};
'nazaIntro ready';
