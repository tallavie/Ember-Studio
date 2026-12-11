// node tests/ds/identity.js <rom.nds>... : the DS core reads and writes back every file the same.
// 1) header CRC; 2) every NARC: parse -> build == the bytes the game came with; 3) build() with no edits == the image;
// 4) every NARC put back as an edit (rebuilt) -> build() == the image.
'use strict';
const fs = require('fs'), path = require('path');
const NDS = require(path.join(__dirname, '..', '..', 'js', 'ds', 'nds.js'));

let bad = 0;
for (const f of process.argv.slice(2)) {
  const t0 = Date.now(), img = new NDS.Image(fs.readFileSync(f), path.basename(f));
  console.log(`== ${img.name}: ${img.code} rev ${img.rev}, ${img.count} files, header CRC ${img.headerCrcOk ? 'ok' : 'BAD'}`);
  if (!img.headerCrcOk) bad++;
  let narcs = 0, same = 0, differ = [];
  for (let id = 0; id < img.count; id++) {
    const a = img.file(id);
    if (!NDS.NARC.is(a)) continue;
    narcs++;
    try {
      const n = NDS.NARC.parse(a), b = NDS.NARC.build(n.files, { fnt: n.fnt, pad: n.pad, flags: n.flags });
      if (b.length === a.length && b.every((v, i) => v === a[i])) { same++; img.overrides.set(id, b); }   // force a rewrite of the same bytes
      else differ.push(img.paths[id] || id);
    } catch (e) { differ.push((img.paths[id] || id) + ' (' + e.message + ')'); }
  }
  console.log(`  NARC: ${same}/${narcs} rebuild byte for byte` + (differ.length ? '; differ: ' + differ.slice(0, 12).join(', ') + (differ.length > 12 ? ' …' : '') : ''));
  if (differ.length) bad++;
  const out = img.build().u8;
  let eq = out.length === img.u8.length; if (eq) for (let i = 0; i < out.length; i++) if (out[i] !== img.u8[i]) { eq = false; console.log('  first difference at 0x' + i.toString(16)); break; }
  console.log(`  build() with every NARC rewritten: ${eq ? 'identical' : 'DIFFERENT'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (!eq) bad++;
}
process.exit(bad ? 1 : 0);
