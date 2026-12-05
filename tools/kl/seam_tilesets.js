// Kachol-Lavan: walking across a map edge (LoadMapFromCameraTransition, FireRed 1.1 at 0x080558D8) loads only the new
// map's secondary tileset and its palettes. The desert roads (Negev, Arava, Jordan Valley) have their own primary
// tileset (a recoloured copy), so after crossing from a city the screen kept the old primary graphics until a warp.
// The two calls now go to the functions that load both tilesets (CopyMapTilesetsToVramUsingHeap 0x08059AC4,
// LoadMapTilesetPalettes 0x08059AEC, same argument), and the weather colours are applied from palette 0 instead of 7.
//   eval(await Host.readText('Z:/Projects/Pokemon Editor/editor/tools/kl/seam_tilesets.js')); seamTilesets()
window.seamTilesets = function () {
  const r = App.rom;
  const bl = (from, to) => { const o = to - (from + 4); return [0xF000 | ((o >> 12) & 0x7FF), 0xF800 | ((o >> 1) & 0x7FF)]; };
  const put = (at, from, to, was) => {
    const [hi, lo] = bl(0x08000000 + at, to), [ohi, olo] = bl(0x08000000 + at, was);
    if (r.r16(at) === hi && r.r16(at + 2) === lo) return 'already';
    if (r.r16(at) !== ohi || r.r16(at + 2) !== olo) throw new Error('unexpected code at ' + at.toString(16));
    r.w16(at, hi); r.w16(at + 2, lo); return 'ok';
  };
  const out = [
    put(0x558DC, 0, 0x08059AC4, 0x08059A90),          // CopySecondaryTilesetToVramUsingHeap -> both tilesets
    put(0x558E2, 0, 0x08059AEC, 0x08059AB4),          // LoadSecondaryTilesetPalette -> both palettes
  ];
  if (r.r16(0x558E6) === 0x2407) { r.w16(0x558E6, 0x2400); out.push('weather from palette 0'); }   // movs r4, #7 -> #0
  r.dirty = true;
  return out;
};
'seamTilesets ready';
