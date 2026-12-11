// Ember Studio DS: the games' text (Gen 4 message banks in msgdata/pl_msg.narc, a/0/2/7 in HeartGold / SoulSilver).
// A bank: u16 count, u16 seed, then per line (offset u32, length u32 in characters) XOR a key from the seed, then the
// lines as 16-bit characters, each line XOR its own running key. Characters go through DSText.CHARS (code -> text);
// anything not in the table is kept as \x#### so every line comes back to the same bytes.
'use strict';

const DSText = (() => {
  const u16 = (a, o) => a[o] | a[o + 1] << 8, u32 = (a, o) => (a[o] | a[o + 1] << 8 | a[o + 2] << 16 | a[o + 3] << 24) >>> 0;

  // code -> character. Filled below from ranges; checked against the text of all three games (tests/ds/text.js).
  // Codes outside the table stay as \x#### in the editor and are written back as they were.
  // Every entry's glyph was looked at in the games' own font (Platinum graphic/pl_font.narc, HeartGold a/0/1/6, glyph
  // = code - 1). 323 of them also occur in the games' text (English, the French / German / Italian / Spanish /
  // Japanese Pokédex) and read right there; the others (e.g. × ÷ « » ¡ ¿ Œ Ñ, some kana and full-width letters) are
  // known from the font only.
  // One character per code, no two codes on the same character (fromText must give the code back), never \ [ ] or a
  // line break. Where the font has a symbol twice (a Japanese full-width one and an international one), the letter
  // goes to one and the twin stays \x####: ♂ ♀ to the international 01BB 01BC (the English text uses them, though
  // HeartGold also has the twins 00EE 00EF a few times), and the symbol run ♠ ♣ ♥ ♦ ★ ◎ ○ □ △ ◇ ♪ ☀ ☁ ☂ ☃ to the
  // Japanese 00FA-010A, because the English text writes ♥ ♦ ★ ♪ with those; × ÷ … (unused) to the international ones.
  // Left out on purpose: 00E0 (empty), 00EE 00EF 00F2 00F3 (twins of ♂ ♀ × ÷), 010B-0111 / 01D7-01DD (faces,
  // curved arrows, "Zz"), 0113-011A (the Bag pocket icons), 01A5-01A7 (superscript "er" "re" "r"), 01C6-01CF 01D1
  // 01D3-01D6 (twins of the symbols above), 01DF, 01E0 01E1 ("PK" "MN", two letters in one glyph), 01E3-01E7 (blank
  // spaces of other widths), and 0400+ (Korean).
  const CHARS = new Map();
  const range = (start, s) => { [...s].forEach((c, i) => CHARS.set(start + i, c)); };
  // Japanese block (full width): kana, letters, punctuation, symbols
  CHARS.set(0x0001, String.fromCharCode(0x3000));     // full-width space (U+3000)
  range(0x0002, 'ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞただちぢっつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽまみむめもゃやゅゆょよらりるれろわをん');
  range(0x0052, 'ァアィイゥウェエォオカガキギクグケゲコゴサザシジスズセゼソゾタダチヂッツヅテデトドナニヌネノハバパヒビピフブプヘベペホボポマミムメモャヤュユョヨラリルレロワヲン');
  range(0x00A2, '０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ');
  range(0x00E1, '！？、。⋯・／「」『』（）');                // 00E5: the centred Japanese ellipsis
  range(0x00F0, '＋ー');
  range(0x00F4, '＝～：；．，♠♣♥♦★◎○□△◇＠♪％☀☁☂☃');
  CHARS.set(0x0112, '円');
  range(0x011B, '←↑↓→►＆');
  // International block: digits, letters, Latin-1 letters (0176 = ×, 0196 = ÷), punctuation
  range(0x0121, '0123456789');
  range(0x012B, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  range(0x0145, 'abcdefghijklmnopqrstuvwxyz');
  for (let c = 0xC0; c <= 0xFF; c++) CHARS.set(0x015F + c - 0xC0, String.fromCharCode(c));   // À ... ÿ
  range(0x019F, 'ŒœŞşªº');
  range(0x01A8, '₽¡¿!?,.…·/‘\'“”„«»()♂♀+-*#=&~:;');   // 01A8: the Pokédollar sign; 01B3 (apostrophe) as '
  CHARS.set(0x01D0, '@');
  CHARS.set(0x01D2, '%');
  CHARS.set(0x01DE, ' ');
  CHARS.set(0x01E2, String.fromCharCode(0x2007));     // U+2007: a blank as wide as a digit (Pokédex heights / weights)
  range(0x01E8, '°_＿');

  const CODES = new Map();                             // character -> code (built from CHARS when first needed)
  function codes() { if (!CODES.size) for (const [k, v] of CHARS) if (!CODES.has(v)) CODES.set(v, k); return CODES; }

  // the control codes as the editor shows them
  const NL = 0xE000, SCROLL = 0x25BC, CLEAR = 0x25BD, CMD = 0xFFFE, END = 0xFFFF, COMP = 0xF100;

  function hx(n) { return n.toString(16).toUpperCase().padStart(4, '0'); }

  // one decrypted line (array of u16) -> editor text
  function toText(cs) {
    let s = '';
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      if (c === END) break;
      if (c === NL) s += '\n';
      else if (c === SCROLL) s += '\\r';
      else if (c === CLEAR) s += '\\f';
      else if (c === CMD) {                            // {cmd, n params}: [VAR 0100 0000]
        const id = cs[i + 1], n = cs[i + 2] || 0, ps = [];
        for (let k = 0; k < n; k++) ps.push(hx(cs[i + 3 + k] || 0));
        s += '[' + hx(id) + (ps.length ? ' ' + ps.join(' ') : '') + ']';
        i += 2 + n;
      } else if (c === COMP) {                         // 9-bit packed text (a few names): kept raw
        s += '\\x' + hx(c);
      } else if (CHARS.has(c)) {
        const t = CHARS.get(c);
        s += t === '\\' || t === '[' ? '\\' + t : t;
      } else s += '\\x' + hx(c);
    }
    return s;
  }
  // editor text -> u16 codes (without the END)
  function fromText(s) {
    const map = codes(), out = [];
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\n') { out.push(NL); continue; }
      if (c === '\\') {
        const d = s[i + 1];
        if (d === 'r') { out.push(SCROLL); i++; continue; }
        if (d === 'f') { out.push(CLEAR); i++; continue; }
        if (d === 'x' && /^[0-9A-Fa-f]{4}$/.test(s.substr(i + 2, 4))) { out.push(parseInt(s.substr(i + 2, 4), 16)); i += 5; continue; }
        if (d === '\\' || d === '[') { out.push(map.get(d)); i++; continue; }
        throw new Error('Unknown \\' + d);
      }
      if (c === '[') {
        const j = s.indexOf(']', i); if (j < 0) throw new Error('A [ without ]');
        const parts = s.slice(i + 1, j).trim().split(/\s+/).map(x => parseInt(x, 16));
        if (parts.some(x => !(x >= 0 && x <= 0xFFFF))) throw new Error('Bad command ' + s.slice(i, j + 1));
        out.push(CMD, parts[0], parts.length - 1, ...parts.slice(1)); i = j; continue;
      }
      // a character the game has: surrogate pairs are not in the games' fonts
      if (!map.has(c)) throw new Error('The game has no letter "' + c + '"');
      out.push(map.get(c));
    }
    return out;
  }

  // a bank's bytes -> { seed, lines: [[u16...]] } (raw codes, END included as the game has it)
  function decode(a) {
    const n = u16(a, 0), seed = u16(a, 2), lines = [];
    for (let i = 0; i < n; i++) {
      const key = (seed * 0x2FD * (i + 1)) & 0xFFFF, k2 = (key | key << 16) >>> 0;
      const off = (u32(a, 4 + i * 8) ^ k2) >>> 0, len = (u32(a, 8 + i * 8) ^ k2) >>> 0;
      let ck = (0x91BD3 * (i + 1)) & 0xFFFF; const cs = new Array(len);
      for (let j = 0; j < len; j++) { cs[j] = u16(a, off + j * 2) ^ ck; ck = (ck + 0x493D) & 0xFFFF; }
      lines.push(cs);
    }
    return { seed, lines };
  }
  // { seed, lines } -> bank bytes (the same layout as the games: table, then the lines one after another)
  function encode(bank) {
    const n = bank.lines.length, seed = bank.seed;
    let size = 4 + n * 8; for (const l of bank.lines) size += l.length * 2;
    const a = new Uint8Array(size), dv = new DataView(a.buffer);
    let p = 4 + n * 8;
    dv.setUint16(0, n, true); dv.setUint16(2, seed, true);
    bank.lines.forEach((cs, i) => {
      const key = (seed * 0x2FD * (i + 1)) & 0xFFFF, k2 = (key | key << 16) >>> 0;
      dv.setUint32(4 + i * 8, (p ^ k2) >>> 0, true); dv.setUint32(8 + i * 8, (cs.length ^ k2) >>> 0, true);
      let ck = (0x91BD3 * (i + 1)) & 0xFFFF;
      for (const c of cs) { dv.setUint16(p, (c ^ ck) & 0xFFFF, true); ck = (ck + 0x493D) & 0xFFFF; p += 2; }
    });
    return a;
  }
  // the text of a line, and back: the END the game puts after each line is kept
  function lineText(cs) { return toText(cs); }
  function textLine(s) { return [...fromText(s), END]; }

  return { CHARS, codes, decode, encode, toText, fromText, lineText, textLine, NL, END, CMD, COMP };
})();

if (typeof module !== 'undefined') module.exports = DSText;
