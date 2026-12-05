// Kachol-Lavan: the IDF soldiers (soldiers_art.py -> art/soldiers.json). The soldier replaces sprite 60 (the policeman:
// the checkpoints and the gatehouse guards), the woman soldier takes sprite 21 (the sitting boy, on no map). Both get
// one palette of their own, tag 0x1146 in the special slot, like the legendaries and Sara. At the checkpoints every
// second soldier becomes a woman soldier (Itay, the brother in Yarkon Park, stays a soldier).
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/soldiers_ow.js')); await soldiersOw()
window.soldiersOw = async function () {
  const r = App.rom, O = App.game.offsets, MALE = 60, FEMALE = 21, TAG = 0x1146, rep = [];
  const art = await Host.readJSON('Z:/Projects/Pokemon Editor/editor/tools/kl/art/soldiers.json');
  const bytes = h => Uint8Array.from(h.match(/../g).map(x => parseInt(x, 16)));
  const palB = new Uint8Array(32); art.pal.forEach((c, i) => { palB[i * 2] = c & 255; palB[i * 2 + 1] = c >> 8; });
  // the palette tag
  const PT = r.ptr(0x5F5DC); let n = 0; while (r.r32(PT + n * 8)) n++;
  const palOff = r.writeNew(palB);
  let k = 0; while (k < n && r.r16(PT + k * 8 + 4) !== TAG) k++;
  if (k < n) r.wptr(PT + k * 8, palOff);
  else {
    const tbl = new Uint8Array((n + 2) * 8); tbl.set(r.u8.subarray(PT, PT + n * 8));
    const dv = new DataView(tbl.buffer, n * 8, 8); dv.setUint32(0, (0x08000000 + palOff) >>> 0, true); dv.setUint16(4, TAG, true);
    const nt = r.writeNew(tbl);
    for (const p of [0x5F4EC, 0x5F584, 0x5F5DC]) if (r.ptr(p) === PT) r.wptr(p, nt);
  }
  // both sprites from the policeman's graphics info (16x32 person, walking animations)
  const tmpl = r.u8.slice(Objects.spriteInfo(MALE).info, Objects.spriteInfo(MALE).info + 36);
  const write = (gfx, frames) => {
    const data = r.writeNew(Uint8Array.from(frames.flatMap(f => [...bytes(f)])));
    const imgs = new Uint8Array(frames.length * 8);
    frames.forEach((_, i) => { const dv = new DataView(imgs.buffer, i * 8, 8); dv.setUint32(0, (0x08000000 + data + i * 256) >>> 0, true); dv.setUint16(4, 256, true); });
    const info = tmpl.slice(), dv = new DataView(info.buffer);
    dv.setUint16(2, TAG, true); dv.setUint16(4, TAG, true); info[12] = (info[12] & 0xF0) | 0x0A;
    dv.setUint32(28, (0x08000000 + r.writeNew(imgs)) >>> 0, true);
    r.wptr(O.owGfx + gfx * 4, r.writeNew(info));
  };
  write(MALE, art.male); write(FEMALE, art.female);
  Objects.refresh();
  // the checkpoints: every second soldier a woman soldier
  const keep = { '3.67': [1] };                                       // Itay
  for (const key of ['3.29', '3.28', '3.33', '3.70', '3.27', '3.23', '3.24', '3.66', '3.67']) {
    const [g, m] = key.split('.').map(Number), ev = r.ptr(App.game.mapGroups[g][m] + 4), cnt = r.u8[ev], objs = r.ptr(ev + 4);
    const list = []; for (let i = 0; i < cnt; i++) if (r.u8[objs + i * 24 + 1] === MALE || r.u8[objs + i * 24 + 1] === FEMALE) list.push(objs + i * 24);
    list.sort((a, b) => r.s16(a + 4) - r.s16(b + 4) || r.s16(a + 6) - r.s16(b + 6));
    const sexes = list.map((o, i) => (keep[key] || []).includes(r.u8[o]) ? MALE : (list.length === 1 || i % 2 === 1) ? FEMALE : MALE);
    if (key === '3.67' && sexes.every(s => s === MALE)) sexes[sexes.length - 1] = FEMALE;
    list.forEach((o, i) => { r.u8[o + 1] = sexes[i]; });
    rep.push(key + ': ' + sexes.map(s => s === FEMALE ? 'f' : 'm').join(''));
  }
  r.dirty = true;
  return rep;
};
'soldiersOw ready';
