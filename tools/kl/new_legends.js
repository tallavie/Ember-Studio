// Kachol-Lavan: the five legendaries of the main story (Z:\Projects\Pokemon Editor\Kachol Lavan\Docs\פוקימונים-חדשים.md, art in Z:\Projects\Pokemon Editor\Kachol Lavan\Art\NEW POKEMON).
//   - each is a new Pokémon over an unused legendary slot (Regirock, Regice, Registeel, Latias, Latios keep their cries);
//   - the battle at its place now uses it (setvar 0x8004, setwildbattle and playmoncry in the place's script);
//   - the character standing there looks like it: a 32x32 overworld sprite with its own palette (art/mons/leg_ow.json,
//     leg_ow.py), loaded in the "special" palette slot like the ferry's.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/new_mons.js')); eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/new_legends.js')); await newLegends()
window.newLegends = async function () {
  const r = App.rom, O = App.game.offsets;
  // [key, new species slot, map, old species, overworld sprite id, palette tag]
  const L = [
    ['tsedek', 401, [2, 27], 250, 145, 0x1140],
    ['sunrise', 408, [1, 94], 146, 148, 0x1141],
    ['ammon', 403, [1, 82], 405, 149, 0x1142],
    ['salt', 402, [3, 4], 404, 150, 0x1143],
    ['crane', 407, [3, 7], 245, 147, 0x1144],
  ];
  // 1. the Pokémon themselves (new_mons.js writes them, family 'legends')
  const rep = await newMons('legends');
  // 2. the battles
  const battles = Gifts.scan();
  for (const [key, sp, [g, n], old] of L) {
    const b = battles.find(x => x.species === old && x.g === g && x.n === n);
    if (!b) { rep.push(key + ': battle not found'); continue; }
    let k = 0;
    for (let p = b.at - 48; p < b.at + 24; p++) {
      const op = r.u8[p];
      if ((op === 0xB6 || op === 0xA1) && r.r16(p + 1) === old) { r.w16(p + 1, sp); k++; }
      if (op === 0x16 && r.r16(p + 1) === 0x8004 && r.r16(p + 3) === old) { r.w16(p + 3, sp); k++; }
    }
    rep.push(key + ': battle ' + g + '.' + n + ' (' + k + ' places)');
  }
  // 3. overworld sprites: a new palette tag each (the palette table grows), a copy of the ferry's graphics info
  //    (own palette, special slot) with the 32x32 size, frames and animations of Moltres' sprite
  const ow = await Host.readJSON('Z:/Projects/Pokemon Editor/editor/tools/kl/art/mons/leg_ow.json');
  const PT = r.ptr(0x5F5DC); let n = 0; while (r.r32(PT + n * 8)) n++;
  const tags = new Set(Array.from({ length: n }, (_, k) => r.r16(PT + k * 8 + 4)));
  const add = L.filter(l => !tags.has(l[5]));
  const tbl = new Uint8Array((n + add.length + 1) * 8); tbl.set(r.u8.subarray(PT, PT + n * 8));
  const palAt = {};
  for (const [key, , , , , tag] of L) {
    const pal = ow[key].pal, b = new Uint8Array(32); pal.forEach((c, i) => { b[i * 2] = c & 255; b[i * 2 + 1] = c >> 8; });
    palAt[tag] = r.writeNew(b);
  }
  add.forEach(([, , , , , tag], i) => { const dv = new DataView(tbl.buffer, (n + i) * 8, 8); dv.setUint32(0, (0x08000000 + palAt[tag]) >>> 0, true); dv.setUint16(4, tag, true); });
  for (let k = 0; k < n; k++) { const tag = r.r16(PT + k * 8 + 4); if (palAt[tag] != null) new DataView(tbl.buffer, k * 8, 8).setUint32(0, (0x08000000 + palAt[tag]) >>> 0, true); }
  const nt = r.writeNew(tbl);
  for (const p of [0x5F4EC, 0x5F584, 0x5F5DC]) if (r.ptr(p) === PT) r.wptr(p, nt);
  const moltres = Objects.spriteInfo(137).info;
  for (const [key, , [g, n2], , gfx, tag] of L) {
    const frames = ow[key].frames.map(h => Uint8Array.from(h.match(/../g).map(x => parseInt(x, 16))));
    const imgs = new Uint8Array(frames.length * 8);
    frames.forEach((f, i) => { const dv = new DataView(imgs.buffer, i * 8, 8); dv.setUint32(0, (0x08000000 + r.writeNew(f)) >>> 0, true); dv.setUint16(4, 0x200, true); });
    const info = r.u8.slice(moltres, moltres + 36), dv = new DataView(info.buffer);
    dv.setUint16(2, tag, true); dv.setUint16(4, tag, true);          // palette and reflection palette
    info[12] = 0x1A;                                                  // palette slot 10 (special, by tag), a shadow
    dv.setUint32(28, (0x08000000 + r.writeNew(imgs)) >>> 0, true);
    r.wptr(O.owGfx + gfx * 4, r.writeNew(info));
    // the character at the place: the object whose script starts the battle
    const m = MapsTab.api.loadMap(g, n2), b = battles.find(x => x.g === g && x.n === n2 && x.species === L.find(l => l[0] === key)[3]);
    let obj = null;
    for (const o of m.events.obj) { const sp = r.ptr(o.off + 16); if (b && sp >= 0 && sp <= b.at && b.at - sp < 600) obj = o; }
    if (obj) { r.u8[obj.off + 1] = gfx; rep.push(key + ': character ' + r.u8[obj.off] + ' at ' + MapsTab.api.evXY(obj) + ' -> sprite ' + gfx); }
    else rep.push(key + ': character not found');
  }
  r.dirty = true;
  return rep;
};
'newLegends ready';
