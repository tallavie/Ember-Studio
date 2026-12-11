// node tests/ds/text.js <rom.nds>... : the Gen 4 text codec (js/ds/text.js) on the real games (Platinum, HeartGold,
// SoulSilver, English). 0) the character table: one letter per code, no letter twice, none of the editor's own
// escapes; 1) every line of every message bank: textLine(toText(codes)) == codes (the 9-bit packed lines that start
// with F100 included); 2) every bank: encode(decode(bytes)) == bytes; 3) the codes the table leaves out, counted;
// 4) spot checks: known lines (names, dialogue, other languages) read as expected, and the expected text gives the
// same codes back.
'use strict';
const fs = require('fs'), path = require('path');
const NDS = require(path.join(__dirname, '..', '..', 'js', 'ds', 'nds.js'));
const T = require(path.join(__dirname, '..', '..', 'js', 'ds', 'text.js'));

const NL = 0xE000, SCROLL = 0x25BC, CLEAR = 0x25BD, CMD = 0xFFFE, END = 0xFFFF, COMP = 0xF100;
const hx = n => n.toString(16).toUpperCase().padStart(4, '0');
const same = (a, b) => !!a && a.length === b.length && a.every((v, i) => v === b[i]);
let bad = 0;
function fail(m) { bad++; console.log('  FAIL ' + m); }

// the message banks of each game (msgdata/pl_msg.narc in Platinum, a/0/2/7 in HeartGold / SoulSilver)
const BANKS = {
  Platinum: { narc: 'msgdata/pl_msg.narc', species: 412, moves: 647, MOVES: 648, moveDesc: 646, items: 392, itemDesc: 391,
    abilities: 610, ABILITIES: 611, types: 624, trainers: 618, classes: 619 },
  'HeartGold / SoulSilver': { narc: 'a/0/2/7', species: 237, moves: 750, MOVES: 751, moveDesc: 749, items: 222, itemDesc: 221,
    abilities: 720, ABILITIES: 721, types: 735, trainers: 729, classes: 730 },
};
// a/0/2/7 is the same in HeartGold and SoulSilver; both games hold both Pokédex texts: 803 HeartGold's, 804 SoulSilver's
// (going by the entries: 803 has Gold's, 804 Silver's). Platinum: 706 its own, 698 Diamond's, 699 Pearl's, 700 = 698.
const dexOf = (game, code) => game === 'Platinum' ? 706 : /^IPG/.test(code) ? 804 : 803;

// lines every game has, by the bank names above
const COMMON = [
  ['species', 1, 'BULBASAUR'], ['species', 29, 'NIDORAN♀'], ['species', 32, 'NIDORAN♂'], ['species', 83, "FARFETCH'D"],
  ['species', 122, 'MR. MIME'], ['species', 493, 'ARCEUS'],
  ['moves', 1, 'Pound'], ['moves', 2, 'Karate Chop'], ['MOVES', 2, 'KARATE CHOP'],
  ['moveDesc', 1, 'The foe is physically\npounded with a long\ntail or a foreleg,\netc.\n'],
  ['items', 1, 'Master Ball'], ['items', 4, 'Poké Ball'], ['items', 55, 'Guard Spec.'], ['items', 221, "King's Rock"],
  ['items', 328, 'TM01'], ['items', 467, 'Secret Key'],
  ['itemDesc', 1, 'The best Ball with the ultimate level of\nperformance. It will catch any wild\nPokémon without fail.'],
  ['abilities', 1, 'Stench'], ['abilities', 123, 'Bad Dreams'], ['ABILITIES', 1, 'STENCH'],
  ['types', 0, 'NORMAL'], ['types', 9, '???'], ['types', 17, 'DARK'],
  ['classes', 2, 'Youngster'], ['classes', 0, '\\x01E0\\x01E1 Trainer'],           // 01E0 01E1: the "PK" "MN" glyphs
];
// lines of one game (bank numbers as they are)
const OWN = {
  Platinum: [
    [7, 76, 'I can pay ₽[0137 0000 0000].\nWould that be OK?'],
    [23, 90, "Oh, you're not knowledgeable...\nBut not to worry!\\fThere's the Trainers' School.\\rThe school will teach you the\nbasics of Pokémon."],
    [60, 30, 'This book is titled “Sinnoh\nMyth.” Want to read it?'],
    [0, 84, '[0101 0000 0000] used\nSand-Attack!'],
    [118, 2, 'PIKACHU: Pikappi!'],
    [706, 25, 'It occasionally uses an electric\nshock to recharge a fellow PIKACHU\nthat is in a weakened state.'],
    [701, 150, "Un Pokémon conçu en réorganisant\nles gènes de MEW. On raconte qu'il\ns'agit du Pokémon le plus féroce."],
    [702, 1, 'Nach der Geburt nimmt es für eine\nWeile Nährstoffe über den Samen\nauf seinem Rücken auf.'],
    [701, 94, "On dit que lorsqu'ECTOPLASMA se \ncache dans l'ombre, la température\nalentour chute de 5 °C."],
    [705, 1, 'うまれてから\u3000しばらくの\u3000あいだは\nせなかの\u3000タネから\u3000えいようを\nもらって\u3000おおきく\u3000そだつ。'],
    [717, 1, '００１  フシギダネ'], [717, 122, '１２２  バリヤード'], [723, 1, 'たねポケモン'],
    [707, 1, '\u2007\u200715.2 lbs.'],                                  // 01E2: the blank as wide as a digit
    [667, 1, 'こんにちは！'],
  ],
  'HeartGold / SoulSilver': [
    [10, 78, 'I can pay ₽[0137 0000 0000].\nWould that be OK?'],
    [39, 12, '[0205]If you select “Quit,”\n[0205]you\'ll keep those 18 Coins.'],
    [803, 25, 'This intelligent Pokémon roasts\nhard berries with electricity to\nmake them tender enough to eat.'],
    [804, 25, 'It raises its tail to check its\nsurroundings. The tail is sometimes\nstruck by lightning in this pose.'],
    [816, 1, 'Seed Pokémon'], [822, 1, 'フシギダネ'], [822, 25, 'ピカチュウ'],
    [812, 1, '\u2007\u200715.2 lbs.'],
    [731, 2, 'a Youngster'],
  ],
};
// trainer names are 9-bit packed (F100, then 15 bits a word, 0x1FF ends): unpacked here only to check the bank
const PACKED = { Platinum: [[1, 'Tristan'], [927, 'Jupiter']], 'HeartGold / SoulSilver': [[1, 'Silver'], [4, 'Wade']] };
function unpack(cs) {
  const out = []; let acc = 0, bits = 0;
  for (let i = 1; i < cs.length && cs[i] !== END; i++) {
    acc |= (cs[i] & 0x7FFF) << bits; bits += 15;
    while (bits >= 9) { const c = acc & 0x1FF; acc >>>= 9; bits -= 9; if (c === 0x1FF) return out; out.push(c); }
  }
  return out;
}

// ---- 0) the table
{
  const seen = new Map(), bad0 = bad;
  for (const [code, ch] of T.CHARS) {
    if (typeof ch !== 'string' || ch.length !== 1) { fail(`table ${hx(code)}: ${JSON.stringify(ch)} is not one letter`); continue; }
    const u = ch.charCodeAt(0);
    if ('\\[]\n\r'.includes(ch) || (u >= 0xD800 && u <= 0xDFFF)) fail(`table ${hx(code)}: ${JSON.stringify(ch)} cannot be a letter of the editor`);
    if (seen.has(ch)) fail(`table: ${hx(seen.get(ch))} and ${hx(code)} are both ${JSON.stringify(ch)}`);
    seen.set(ch, code);
    if (T.toText([code, END]) !== ch || !same(T.textLine(ch), [code, END])) fail(`table ${hx(code)} ${JSON.stringify(ch)} does not come back`);
  }
  for (const c of [NL, SCROLL, CLEAR, CMD, END, COMP]) if (T.CHARS.has(c)) fail(`table: control code ${hx(c)} has a letter`);
  console.log(`table: ${T.CHARS.size} characters` + (bad === bad0 ? ', each its own letter' : ', with the problems above'));
}

// ---- 1) - 4) each game
const files = process.argv.slice(2);
if (!files.length) { console.log('usage: node tests/ds/text.js <rom.nds>...'); process.exit(1); }
for (const f of files) {
  const img = new NDS.Image(fs.readFileSync(f), path.basename(f));
  const game = Object.keys(BANKS).find(g => img.has(BANKS[g].narc));
  if (!game) { fail(`${path.basename(f)}: no Gen 4 message banks`); continue; }
  const B = BANKS[game], banks = NDS.NARC.parse(img.file(B.narc)).files;
  console.log(`== ${img.name}: ${img.code} (${game}), ${B.narc}`);
  let lines = 0, ok = 0, packed = 0, packedOk = 0, encOk = 0, shown = 0;
  const unk = new Map(), decoded = [];
  banks.forEach((bytes, bi) => {
    let d; try { d = T.decode(bytes); } catch (e) { fail(`bank ${bi}: ${e.message}`); return; }
    decoded[bi] = d;
    if (same(T.encode(d), bytes)) encOk++; else fail(`bank ${bi}: encode(decode(bank)) is not the same bytes`);
    d.lines.forEach((cs, li) => {
      lines++;
      const isPacked = cs.includes(COMP); if (isPacked) packed++;
      let back = null, err = '';
      try { back = T.textLine(T.toText(cs)); } catch (e) { err = e.message; }
      if (same(back, cs)) { ok++; if (isPacked) packedOk++; }
      else {
        bad++;
        if (shown++ < 10) console.log(`  FAIL bank ${bi} line ${li}${isPacked ? ' (packed)' : ''}: ${err || 'comes back as other codes'}: ${cs.slice(0, 16).map(hx).join(' ')}`);
      }
      for (let i = 0; i < cs.length; i++) {                 // letters the table does not have (commands, packed text skipped)
        const c = cs[i];
        if (c === END || c === COMP) break;
        if (c === CMD) { i += 2 + (cs[i + 2] || 0); continue; }
        if (c === NL || c === SCROLL || c === CLEAR || T.CHARS.has(c)) continue;
        unk.set(c, (unk.get(c) || 0) + 1);
      }
    });
  });
  console.log(`  banks ${banks.length}, encode(decode) byte for byte ${encOk}/${banks.length}`);
  console.log(`  lines ${lines}, round-trip ${ok}/${lines} (packed F100 lines ${packedOk}/${packed})`);
  const top = [...unk].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  console.log(`  codes without a letter: ${unk.size} distinct, ${top.reduce((s, x) => s + x[1], 0)} uses` +
    (top.length ? '; top 20: ' + top.slice(0, 20).map(([c, n]) => `${hx(c)} x${n}`).join(', ') : ''));

  // spot checks
  let checked = 0;
  const check = (bank, line, want) => {
    const cs = decoded[bank] && decoded[bank].lines[line];
    if (!cs) return fail(`bank ${bank} line ${line}: missing`);
    const got = T.toText(cs);
    if (got !== want) return fail(`bank ${bank} line ${line} reads ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    let back; try { back = T.textLine(want); } catch (e) { return fail(`bank ${bank} line ${line}: ${e.message}`); }
    if (!same(back, cs)) return fail(`bank ${bank} line ${line}: the expected text gives other codes`);
    checked++;
  };
  for (const [name, line, want] of COMMON) check(B[name], line, want);
  for (const [bank, line, want] of OWN[game]) check(bank, line, want);
  for (const [line, want] of PACKED[game]) {
    const cs = decoded[B.trainers] && decoded[B.trainers].lines[line];
    const got = cs && cs[0] === COMP ? T.toText(unpack(cs)) : null;
    if (got === want) checked++; else fail(`trainer names bank ${B.trainers} line ${line}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)} (packed)`);
  }
  const total = COMMON.length + OWN[game].length + PACKED[game].length;
  console.log(`  spot checks ${checked}/${total} (species ${B.species}, moves ${B.moves}/${B.MOVES}, move text ${B.moveDesc}, ` +
    `items ${B.items}, item text ${B.itemDesc}, abilities ${B.abilities}/${B.ABILITIES}, types ${B.types}, ` +
    `Pokédex ${dexOf(game, img.code)}, trainer names ${B.trainers}, trainer classes ${B.classes})`);
}
console.log(bad ? `${bad} failure(s)` : 'all good');
process.exit(bad ? 1 : 0);
