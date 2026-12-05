// Kachol-Lavan: IDF checkpoints between the cities, in the gyms' order (plan section 7a): the road out of each city
// opens with that city's badge. Like the two that were already there (Yarkon Park, 7 badges; Migdal Tzedek, 8):
//   - narrow roads: soldiers (the policeman sprite, 60) stand across the road and are gone once the badge is had
//     (the object's flag is the badge flag);
//   - wide roads or roads with water: one or two soldiers at the side and trigger tiles across the rest. Without the
//     badge the soldier turns to the player, says his line and the player steps back; with it, a variable turns the
//     triggers off for good.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/checkpoints.js')); checkpoints()
window.checkpoints = function () {
  const r = App.rom, C = Script.C, M = Script.MOVE, SOLDIER = 60, BADGE = k => 0x820 + k - 1;

  // badge, map, soldiers [x, y], trigger tiles [x, y] (empty: the soldiers block the road), the player's step back, line
  const GATES = [
    [1, [3, 29], [[4, 8]], [[4, 9], [4, 10], [4, 11], [4, 12], [4, 13]], 'left', 0x40F1,
      'עצור! מחסום של צבא ההגנה.\\nבלי התג של אשדוד אין נגב.\\pגנץ עוד מתלבט אם לתת לך אותו?\\nגם אנחנו מחכים.'],
    [2, [3, 28], [[11, 2], [12, 2]], [], null, 0,
      'עצור! הדרך לאילת פתוחה רק\\nלמי שיש לו את התג של באר שבע.\\pואם יש לך בקבוק ריק,\\nיש פה פיקדון.'],
    [3, [3, 33], [[5, 10], [5, 11], [5, 12]], [], null, 0,
      'עצור! בערבה חם, ואין לנו מזגן.\\pבלי התג של אילת אני לא מעביר.\\nגם לי אין אישור לצאת מפה.'],
    [4, [3, 70], [[98, 41], [99, 41], [100, 41], [101, 41]], [], null, 0,
      'מחסום! לגליל רק עם התג של טבריה.\\pאין לך? יש טופס.\\nבשלושה עותקים, וחתימה של דרעי.'],
    [5, [3, 27], [[69, 8], [69, 9], [69, 10]], [], null, 0,
      'רגע, רגע. בלי התג של נצרת\\nלא עולים לכרמל.\\pוזאת לא שמועה. בדקתי פעמיים.'],
    [6, [3, 23], [[15, 1], [32, 1]], [[16, 1], [17, 1], [18, 1], [29, 1], [30, 1], [31, 1]], 'up', 0x40F2,
      'מחסום של צבא ההגנה!\\nבלי התג של חיפה אין כביש החוף.\\pואם אתה עולה לליברמן,\\nתביא לי צלחות חד-פעמיות.'],
    [7, [3, 24], [[10, 38], [11, 38], [12, 38]], [], null, 0,
      'עצור! לתל אביב רק עם\\nהתג של רעננה.\\pרגב אמרה שאין מעבר בלי טקס.\\nעם סרט. ומספריים. וצלם.'],
  ];
  const FACE = { 1: 9, 2: 7, 3: 9, 4: 10, 5: 10, 6: 7, 7: 7 };   // toward the city the player comes from (7 up, 9 left, 10 right)
  const rep = [];
  for (const [k, [g, n], soldiers, tiles, back, v, line] of GATES) {
    const flag = BADGE(k), ids = [];
    // the soldiers: talking to them gives the line
    const talk = new Script.Asm(); C.msg(talk, line, 2); C.end(talk);
    const talkOff = talk.write().off;
    for (const [x, y] of soldiers) {
      const e = MapsTab.api.addEvent(g, n, 'obj', x, y);
      r.u8[e.off + 1] = SOLDIER; r.u8[e.off + 9] = FACE[k]; r.wptr(e.off + 16, talkOff);
      r.w16(e.off + 20, tiles.length ? 0 : flag);              // blocking soldiers leave with the badge
      ids.push(r.u8[e.off]);
    }
    // the triggers
    if (tiles.length) {
      // the triggers only send the player back; entering the map with the badge turns them off (a map script)
      const a = new Script.Asm();
      C.lockall(a);
      C.move(a, ids[0], [M.emote['!']]); C.waitmove(a, ids[0]);
      C.msg(a, line); C.closemessage(a);
      C.move(a, 0xFF, [M.walk(back)]); C.waitmove(a, 0xFF);
      C.releaseall(a); C.end(a);
      const sc = a.write().off;
      for (const [x, y] of tiles) {
        const e = MapsTab.api.addEvent(g, n, 'coord', x, y);
        r.u8[e.off + 4] = 0; r.w16(e.off + 6, v); r.w16(e.off + 8, 0); r.wptr(e.off + 12, sc);   // any height; while var == 0
      }
      // on entering the map (map script type 3, before the old one): with the badge, var = 1
      const hdr = App.game.mapGroups[g][n], ms = r.ptr(hdr + 8), list = [];
      if (ms >= 0) for (let i = 0; i < 10 && r.u8[ms + i * 5]; i++) list.push([r.u8[ms + i * 5], r.ptr(ms + i * 5 + 1)]);
      const old3 = list.find(([t]) => t === 3), b = new Script.Asm(), on = b.fresh('on');
      C.checkflag(b, flag); C.callIf(b, '=', on);
      if (old3) C.gotoAbs(b, old3[1]); else C.end(b);
      b.label(on); C.setvar(b, v, 1); C.ret(b);
      const { off } = b.write();
      if (old3) old3[1] = off; else list.unshift([3, off]);
      const tbl = new Uint8Array(list.length * 5 + 1);
      list.forEach(([t, p], i) => { tbl[i * 5] = t; new DataView(tbl.buffer).setUint32(i * 5 + 1, (0x08000000 + p) >>> 0, true); });
      r.wptr(hdr + 8, r.writeNew(tbl));
    }
    rep.push(k + ': ' + g + '.' + n + ' soldiers ' + ids.join(',') + (tiles.length ? ' + ' + tiles.length + ' triggers (var ' + v.toString(16) + ')' : ' (gone with badge ' + k + ')'));
  }
  r.dirty = true;
  return rep;
};
'checkpoints ready';
