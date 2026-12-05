// Kachol-Lavan: Sara Netanyahu from the user's reference (sara_art.py -> art/sara.json): battle picture 80 and the
// overworld sprite 89 (9 frames 16x32) with its own palette tag 0x1145 in the special slot, like the legendaries.
// Written into the editor ROM (the patch), not the stage: a stage change moves free space under the patch.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/sara_ow.js')); await saraOw()
window.saraOw = async function () {
  const r = App.rom, O = App.game.offsets, PIC = 80, GFX = 89, TAG = 0x1145, rep = [];
  const art = await Host.readJSON('Z:/Projects/Pokemon Editor/editor/tools/kl/art/sara.json');
  const bytes = h => Uint8Array.from(h.match(/../g).map(x => parseInt(x, 16)));
  const palBytes = pal => { const b = new Uint8Array(32); pal.forEach((c, i) => { b[i * 2] = c & 255; b[i * 2 + 1] = c >> 8; }); return b; };
  // 1. battle picture
  r.wptr(O.trainerPics + PIC * 8, r.writeNew(LZ.compress(bytes(art.pic))));
  r.wptr(O.trainerPals + PIC * 8, r.writeNew(LZ.compress(palBytes(art.picPal))));
  const users = []; for (let id = 1; id < App.game.trainerCount; id++) if (r.u8[O.trainers + id * 40 + 3] === PIC) users.push(id);
  rep.push('picture ' + PIC + ' (trainers ' + users.join(',') + ')');
  // 2. the palette: a new tag in the overworld palette table (or the same tag again when run twice)
  const PT = r.ptr(0x5F5DC); let n = 0; while (r.r32(PT + n * 8)) n++;
  const palOff = r.writeNew(palBytes(art.owPal));
  let k = 0; while (k < n && r.r16(PT + k * 8 + 4) !== TAG) k++;
  if (k < n) r.wptr(PT + k * 8, palOff);
  else {
    const tbl = new Uint8Array((n + 2) * 8); tbl.set(r.u8.subarray(PT, PT + n * 8));
    const dv = new DataView(tbl.buffer, n * 8, 8); dv.setUint32(0, (0x08000000 + palOff) >>> 0, true); dv.setUint16(4, TAG, true);
    const nt = r.writeNew(tbl);
    for (const p of [0x5F4EC, 0x5F584, 0x5F5DC]) if (r.ptr(p) === PT) r.wptr(p, nt);
  }
  // 3. the sprite: new frames, frame table and graphics info (16x32, its animations kept), palette by tag in slot 10
  const si = Objects.spriteInfo(GFX);
  if (si.w !== 16 || si.h !== 32) throw new Error('sprite ' + GFX + ' is ' + si.w + 'x' + si.h);
  const data = r.writeNew(Uint8Array.from(art.frames.flatMap(f => [...bytes(f)])));
  const imgs = new Uint8Array(art.frames.length * 8);
  art.frames.forEach((_, i) => { const dv = new DataView(imgs.buffer, i * 8, 8); dv.setUint32(0, (0x08000000 + data + i * 256) >>> 0, true); dv.setUint16(4, 256, true); });
  const info = r.u8.slice(si.info, si.info + 36), dv = new DataView(info.buffer);
  dv.setUint16(2, TAG, true); dv.setUint16(4, TAG, true);
  info[12] = (info[12] & 0xF0) | 0x0A;
  dv.setUint32(28, (0x08000000 + r.writeNew(imgs)) >>> 0, true);
  r.wptr(O.owGfx + GFX * 4, r.writeNew(info));
  Objects.refresh();
  // where she stands
  const at = [];
  for (let g = 0; g < App.game.mapGroups.length; g++) for (let m = 0; m < App.game.mapGroups[g].length; m++) {
    const ev = r.ptr(App.game.mapGroups[g][m] + 4); if (ev < 0) continue;
    const cnt = r.u8[ev], objs = r.ptr(ev + 4);
    for (let i = 0; i < cnt && objs >= 0; i++) if (r.u8[objs + i * 24 + 1] === GFX) at.push(g + '.' + m);
  }
  rep.push('sprite ' + GFX + ' on maps ' + at.join(' '));
  r.dirty = true;
  return rep;
};
'saraOw ready';
