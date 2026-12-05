// Kachol-Lavan: the Pokédex comes straight after the battle with the rival, without Oak's parcel. When the rival
// leaves the lab, Zelekha calls the player back and gives the Pokédex and five Poké Balls; the state afterwards is
// FireRed's after the parcel was delivered, so neither mart (Beersheba 5.3, Ashdod 9.5) hands out the parcel
// (their frame script runs while 0x4057 == 0) and Zelekha goes on to rating the Pokédex.
// The end of the lab battle (0x169572: setvar 0x4055 4) becomes a goto to the scene; the scene does that first.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/dex_scene.js')); dexScene()
window.dexScene = function () {
  const r = App.rom, C = Script.C, M = Script.MOVE, ZEL = 4, P = 0xFF, AT = 0x169572;
  if (r.u8[AT] === 0x05) return ['already there: goto ' + (r.r32(AT + 1) - 0x08000000).toString(16)];
  if (r.u8[AT] !== 0x16 || r.r16(AT + 1) !== 0x4055 || r.r16(AT + 3) !== 4) throw new Error('unexpected bytes at 0x169572');
  const a = new Script.Asm();
  C.setvar(a, 0x4055, 4); C.setflag(a, 0x258);                        // what the battle's end did
  C.delay(a, 20);
  C.move(a, ZEL, [M.emote['!']]); C.waitmove(a, ZEL);
  C.msg(a, 'זליכה: {PLAYER}! רגע, אל תצא עוד!');
  C.closemessage(a);
  C.move(a, P, [M.face('up')]); C.waitmove(a, P);
  C.msg(a, 'זליכה: ראיתי את הקרב. בכלל לא רע\\nבשביל פעם ראשונה!\\pיש לי בשבילך עוד משהו:\\nההמצאה שלי, הפוקידקס!\\pהוא רושם לבד מידע על כל פוקימון\\nשראית או תפסת.\\pשקיפות מלאה! אין יותר פוקימונים\\nמתחת לשולחן!');
  C.closemessage(a);
  // received the Pokédex (FireRed's own lines: fanfare, message, restore the text colour)
  a.b(0xC7, 3); a.b(0x31).h(0x13E);                                   // textcolor 3, playfanfare
  a.b(0x67).ptr(0x0EB23F8); a.b(0x66, 0x32);                          // message "{PLAYER} received the Pokédex", waitmessage, waitfanfare
  a.b(0x04).ptr(0x1A66ED);                                            // call: restore the text colour
  C.setflag(a, 0x829); C.special(a, 0x181); C.setvar(a, 0x407C, 1);
  a.b(0x0F, 0x00).ptr(0x18E68A); a.b(0x09, 4);                        // "you must catch them to get full data..."
  C.additem(a, 4, 5);
  a.b(0x0F, 0x00).ptr(0x18E72B); C.copyvarIfNotZero(a, 0x8000, 4); C.copyvarIfNotZero(a, 0x8001, 5); C.copyvarIfNotZero(a, 0x8002, 0x101); a.b(0x09, 9);
  a.b(0x0F, 0x00).ptr(0x18E748); a.b(0x09, 4);                        // how to catch
  C.setvar(a, 0x8004, 0); C.setvar(a, 0x8005, 1); C.special(a, 0x173);   // as after the original scene's Poké Balls
  C.msg(a, 'זליכה: להכין מדריך מלא על כל\\nהפוקימונים בארץ... זה החלום שלי!\\pאבל אני עסוק מדי. ועדות, ראיונות,\\nדו”חות.\\pאז אני סומך עליך, {PLAYER}.\\nזו משימה היסטורית!');
  C.closemessage(a);
  // the state after the parcel scene
  C.setvar(a, 0x4055, 6); C.setvar(a, 0x4057, 2); C.setvar(a, 0x4051, 1); C.setvar(a, 0x4058, 1); C.setvar(a, 0x4054, 1);
  C.releaseall(a); C.end(a);
  const { off } = a.write();
  r.u8[AT] = 0x05; r.w32(AT + 1, (0x08000000 + off) >>> 0);
  r.dirty = true;
  return ['scene at ' + off.toString(16)];
};
'dexScene ready';
