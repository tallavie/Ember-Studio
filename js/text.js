// Text tab: finds every pointed-to string in the ROM, lets you translate it with a live in-game preview,
// writes it back (in place or relocated + repointed). Also fixed-length name tables.
'use strict';

const TextTab = (() => {
  let entries = null, filtered = [], page = 0, scanning = false;
  const PER_PAGE = 60;
  const state = { q: '', only: 'all', table: 'species', tool: 'edit', rep: '', whole: false, sel: null };
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const SAMPLE = { 1: 'ASH', 2: 'POTION', 3: '10', 4: 'SAMPLE', 6: 'MAY', 7: 'EMERALD' };

  // ---------- scanning ----------
  function scan(done, progress) {
    const rom = App.rom, u8 = rom.u8, N = u8.length;
    const valid = new Map(), refs = new Map();
    let i = 0;
    const step = () => {
      const stop = Math.min(N - 4, i + 0x80000);
      for (; i < stop; i++) {
        const hi = u8[i + 3];
        if (hi !== 8 && hi !== 9) continue;
        const t = u8[i] | (u8[i + 1] << 8) | (u8[i + 2] << 16) | ((hi & 1) << 24);
        if (t >= N || t < 0x200) continue;
        const prev = u8[t - 1];
        if (prev !== 0xFF && prev !== 0 && (t & 3)) continue;
        let v = valid.get(t);
        if (v === undefined) { v = Charmap.scanString(u8, t); valid.set(t, v); }
        if (v > 0) { let r = refs.get(t); if (!r) refs.set(t, r = []); r.push(i); }
      }
      progress(i / N);
      if (i < N - 4) setTimeout(step, 0);
      else {
        const list = [...refs.entries()].sort((a, b) => a[0] - b[0]).map(([off, r]) => {
          const len = valid.get(off), d = Charmap.decodeEditable(u8, off, App.settings.rtl);
          // a "fragment" starts in the middle of another string (prev byte is text) — almost always a false pointer
          const prev = u8[off - 1], frag = prev !== 0xFF && prev !== 0 && Charmap.T[prev] != null;
          return { id: off, off, cap: len, refs: r, orig: d.text, cur: d.text, saved: d.text, frag };
        });
        const real = list.filter(e => !e.frag);
        for (let k = 0; k + 1 < real.length; k++)
          if (real[k + 1].off < real[k].off + real[k].cap) real[k].overlap = real[k + 1].overlap = true;
        done(list);
      }
    };
    step();
  }

  // ---------- width / preview ----------
  function widthTable(fontId) {
    const f = App.game.fonts.length ? Font.fontById(fontId) : null;
    return code => f ? App.rom.u8[f.widths + code] : 6;
  }
  function expand(bytes) {
    // like StringExpandPlaceholders: replace {PLAYER} etc. with sample text
    const out = [];
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] === 0xFD) { const s = SAMPLE[bytes[++i]] || 'VAR'; for (const c of s) out.push(Charmap.ENC.get(c)); }
      else out.push(bytes[i]);
    }
    return out;
  }
  function tokenWidth(t, wOf) {
    if (t.kind === 'char') return t.bytes.length === 1 ? wOf(t.bytes[0]) : (t.bytes[0] === 0xF9 ? wOf(0x100 + t.bytes[1]) : t.bytes[0] === 0xFC ? wOf(t.bytes[2]) : 8);
    if (t.kind === 'ph') return (SAMPLE[t.bytes[1]] || 'VAR').length * 6;
    if (t.bytes[0] === 0xFD) return 48; // battle buffers (names) — average width
    return 0;
  }
  const FC_ARGS = c => (Charmap.FC[c] || [0, 0])[1];

  // Simulates RenderText (+ the RTL hook when engine mode) and returns draw ops [{code,x,y}].
  function layout(bytes, fontId, rtlEngine) {
    const b = expand(bytes), wOf = widthTable(fontId), ops = [];
    const cls = Charmap.dirClass;
    let x = 0, y = 0, box = 0, E = 0, S = 0, runStart = 0, prevLTR = 0, segRTL = false;
    // does the segment starting at byte j contain a Hebrew glyph? (same as the ASM "seghasrtl")
    const segHasRTL = j => {
      for (;;) {
        const c = b[j];
        if (c === 0xFD) { j += 2; continue; }
        if (c === 0xFC) {
          const k = b[j + 1];
          if (k === 0x0C) { j += 2; continue; }
          if (k > 0x18 || k === 0x0D || k === 0x0E || (k >= 0x11 && k <= 0x13)) return false;
          j += 2 + FC_ARGS(k); continue;
        }
        if (c >= 0xFA || c === undefined) return false;
        if (c >= 0xF7) { j += 2; continue; }
        j++;
        if (cls(c) === 2) return true;
      }
    };
    // class of the next glyph, skipping zero-width control codes (same as the ASM "peek")
    const peek = i => {
      for (;;) {
        const c = b[i];
        if (c === 0xFD) { i += 2; continue; }
        if (c !== 0xFC) return cls(c);
        const k = b[i + 1];
        if (k === 0x0C) return cls(b[i + 2]);
        if (k > 0x18 || k === 0x0D || k === 0x0E || (k >= 0x11 && k <= 0x13)) return 0;
        i += 2 + FC_ARGS(k);
      }
    };
    const scanW = (i, skip) => {
      let sum = 0;
      while (i < b.length) {
        let c = b[i], code;
        if (c >= 0xFA && c !== 0xFC && c !== 0xFD) break;
        if (c === 0xFD || c === 0xF7) { i += 2; continue; }
        if (c === 0xFC) {
          const k = b[i + 1];
          if (k === 0x0C) { code = b[i + 2]; c = code; i += 3; }
          else if ([0x0D, 0x0E, 0x11, 0x12, 0x13].includes(k)) break;
          else { i += 2 + FC_ARGS(k); continue; }
        }
        else if (c === 0xF9) { code = 0x100 + b[i + 1]; c = 0; i += 2; }
        else if (c === 0xF8) { code = 0; c = 0; i += 2; }
        else { code = c; i++; }
        if (skip) {
          const k = cls(c);
          if (k === 1 || (k === 0 && peek(i) === 1)) continue;
          skip = false;
        }
        sum += wOf(code);
      }
      return sum;
    };
    for (let i = 0; i < b.length;) {
      const c = b[i++];
      if (c === 0xFF) break;
      if (c === 0xFE || c === 0xFA) { x = 0; y += 16; continue; }
      if (c === 0xFB) { x = 0; y += 16; box++; ops.push({ sep: true, y }); continue; }
      if (c === 0xFD || c === 0xF7 || c === 0xF8) { i++; continue; }
      let code = c;
      if (c === 0xFC) {
        const k = b[i++];
        if (k === 0x12 || k === 0x13 || k === 0x0D) { x = b[i++]; continue; }
        if (k === 0x11) { x += b[i++]; continue; }
        if (k === 0x0C) code = b[i++];
        else { i += FC_ARGS(k); continue; }
      }
      if (c === 0xF9) code = 0x100 + b[i++];
      const w = wOf(code);
      let drawX = x;
      if (rtlEngine) {
        if (((x + 1) & 255) !== E) { S = x; prevLTR = 0; segRTL = segHasRTL(i - 1); }
        E = (x + w + 1) & 255;
      }
      if (rtlEngine && segRTL) {
        let k = cls(code > 255 ? 0 : code);
        if (k === 0) k = prevLTR && peek(i) === 1 ? 1 : 0;
        if (k === 1) {
          if (!prevLTR) runStart = x;
          prevLTR = 1;
          drawX = S + scanW(i, true) + (x - runStart);
        } else { prevLTR = 0; drawX = S + scanW(i, false); }
      }
      ops.push({ code, x: drawX, y, w });
      x += w;
    }
    return { ops, height: y + 16 };
  }

  function preview(bytes, fontId = App.game.dialogueFont, scale = 2) {
    const g = App.game, rtl = App.settings.rtl === 'engine';
    const { ops, height } = layout(bytes, fontId, rtl);
    const W = g.msgBoxWidth, c = h('canvas', { class: 'pixel preview', width: W + 8, height: height + 6 });
    c.style.width = (W + 8) * scale + 'px';
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f8f8f8'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#6890c0'; ctx.strokeRect(0.5, 0.5, c.width - 1, c.height - 1);
    const f = g.fonts.length ? Font.fontById(fontId) : null;
    let overflow = false;
    for (const op of ops) {
      if (op.sep) { ctx.fillStyle = '#c0d0e8'; ctx.fillRect(1, op.y + 2, c.width - 2, 1); continue; }
      if (f) ctx.drawImage(Font.glyphCanvas(f, op.code), op.x + 4, op.y + 3);
      if (op.x + op.w > W) overflow = true;
    }
    if (overflow) { ctx.fillStyle = 'rgba(255,0,0,.25)'; ctx.fillRect(W + 4, 0, 4, c.height); }
    c.title = overflow ? 'A line is wider than the message box!' : '';
    return c;
  }

  function encodeOpts(text, noAlign) {
    const s = App.settings, wOf = widthTable(App.game.dialogueFont);
    const dialogue = /\\[nlp]|\n/.test(text) || text.length > 30;
    return { rtl: s.rtl, align: s.align && dialogue && !noAlign, boxWidth: s.boxWidth || App.game.msgBoxWidth, widthOf: t => tokenWidth(t, wOf) };
  }

  // a new dialogue text as the game stores it: paragraphs (blank line or a line break) -> \p, wrapped to the
  // message box, right-aligned if Hebrew (used by the story / block compilers)
  function encodeDialogue(text) {
    const par = String(text).replace(/\r/g, '').split(/\n+/).map(x => x.trim()).filter(Boolean).join('\\p');
    const wrapped = wrapText(par || ' ', '\\p');
    return Charmap.encode(wrapped, encodeOpts(wrapped));
  }

  // Is this pointer location a real reference? Aligned words (C tables) or script commands that take a text pointer.
  // Unaligned matches elsewhere are usually random bytes, and rewriting them would corrupt the game.
  function realRef(p) {
    const u = App.rom.u8;
    return p % 4 === 0 || (u[p - 2] === 0x0F && u[p - 1] < 4) || u[p - 1] === 0x67 || u[p - 2] === 0x85 || u[p - 1] === 0x78 ||
      u[p - 6] === 0x5C || u[p - 10] === 0x5C || u[p - 14] === 0x5C;
  }

  // ---------- saving ----------
  function saveEntry(e) {
    let bytes = Charmap.encode(e.cur, encodeOpts(e.cur, e.noAlign));
    const rom = App.rom;
    if (!e.overlap && bytes.length > e.cap) {           // try to fit in place without the alignment padding
      const plain = Charmap.encode(e.cur, encodeOpts(e.cur, true));
      if (plain.length <= e.cap) bytes = plain;
    }
    if (e.overlap || bytes.length > e.cap) {
      const refs = realRefs(e);
      if (!refs.length) throw new Error('Too long to fit (' + bytes.length + '/' + e.cap + ' bytes) and no safe pointer to relocate it');
      const old = e.off, oldLen = e.cap, mine = e.cap0 != null && old !== e.id;   // moved by this editor since the scan
      const n = rom.writeNew(bytes);
      for (const p of refs) rom.wptr(p, n);
      if (mine && n !== old) rom.u8.fill(0xFF, old, old + oldLen);
      e.off = n; e.cap = bytes.length; e.overlap = false;
    } else {
      rom.write(e.off, bytes);
      for (let i = bytes.length; i < e.cap; i++) rom.u8[e.off + i] = 0xFF;
      rom.changed();
    }
    e.saved = e.cur;
    return bytes;
  }
  // Used by the map editor: save arbitrary text at a pointer target
  function saveAt(off, text) {
    stale = true;
    if (entries) { const e = entries.find(x => x.off === off && !x.frag); if (e && e.cap0 != null) { sync(e); if (e.off === off) { e.cur = text; saveEntry(e); return e.off; } } }
    const rom = App.rom, len = Charmap.scanString(rom.u8, off, 0) || Charmap.decode(rom.u8, off).len;
    const bytes = Charmap.encode(text, encodeOpts(text));
    const refs = rom.findPointers(off);
    return rom.replaceData(off, len, bytes, refs);
  }

  // ---------- automatic line wrapping for translations ----------
  // A translation without \n or \l is wrapped to fit: dialogue (the English has \p or \l, or wide lines)
  // uses the message box (line 1 \n line 2 \l line 3…); multi-line descriptions keep the English line width.
  // message box (2 visible lines, extra lines scroll with \l) vs. a fixed window (menus, descriptions, pages)
  function isDialogue(en) {
    const wOf = widthTable(App.game.dialogueFont);
    const lines = en.replace(/\n/g, '').split(/\\[nlp]/).filter(Boolean);
    const w = l => { try { return Charmap.tokenize(l).reduce((a, t) => a + tokenWidth(t, wOf), 0); } catch (e) { return l.length * 6; } };
    return /\\[pl]/.test(en) || /\{FD /.test(en) || (lines.length <= 2 && Math.max(0, ...lines.map(w)) > 150);
  }
  function wrapText(he, en) {
    if (/\\[nl]/.test(he)) return he;
    const wOf = widthTable(App.game.dialogueFont);
    const PH = { 1: 42, 2: 60, 3: 60, 4: 60, 6: 42 };
    const width = s => { try { return Charmap.tokenize(s).reduce((a, t) => a + (t.kind === 'ph' ? (PH[t.bytes[1]] || 48) : tokenWidth(t, wOf)), 0); } catch (e) { return s.length * 6; } };
    const enLines = en.replace(/\n/g, '').split(/\\[nlp]/).filter(Boolean);
    if (enLines.length <= 1 && !/\\p/.test(en) && width(he) <= (App.settings.boxWidth || App.game.msgBoxWidth) - 6) return he;
    const enMax = Math.max(...enLines.map(width));
    const dialogue = /\\[pl]/.test(en) || enLines.length <= 2;
    const maxW = dialogue ? (App.settings.boxWidth || App.game.msgBoxWidth) - 6 : Math.max(enMax, 60) + 4;
    const out = he.split('\\p').map(par => {
      const words = par.trim().match(/(?:\{[^}]*\}|[^ ])+/g) || [], lines = [];
      let cur = '';
      for (const w of words) {
        const t = cur ? cur + ' ' + w : w;
        if (cur && width(t) > maxW) { lines.push(cur); cur = w; } else cur = t;
      }
      if (cur) lines.push(cur);
      return lines.map((l, i) => i === 0 ? l : (dialogue && i >= 2 ? '\\l' : '\\n') + l).join('');
    });
    return out.join('\\p');
  }

  // Apply a translation pack {OFFSET_HEX: [english, hebrew]} to every string that is still in English.
  async function applyTranslation(pack, progress = () => {}) {
    // a pack entry is [English, Hebrew] or [FNV-1a hash of the English line, Hebrew] (the published pack carries no
    // English text: the English comes from the ROM that is open)
    const fnv = t => { let x = 0x811c9dc5; for (const ch of t) x = Math.imul(x ^ ch.codePointAt(0), 0x01000193) >>> 0; return x.toString(16).padStart(8, '0'); };
    const isHash = v => /^[0-9a-f]{8}$/.test(v);
    const list = await scanRom(), rom = App.rom, byEn = new Map();
    for (const [, [en, he]] of Object.entries(pack)) byEn.set(en, he);
    const report = { applied: 0, skipped: 0, errors: [] };
    list.forEach((e, i) => {
      if (e.frag || /[א-ת]/.test(e.orig)) { report.skipped++; return; }
      const key = e.id.toString(16).toUpperCase(), en = e.orig.replace(/\n/g, '');
      const hen = fnv(en), match = v => v === en || (isHash(v) && v === hen);
      let he = pack[key] && match(pack[key][0]) ? pack[key][1] : byEn.has(en) ? byEn.get(en) : byEn.get(hen);
      if (he == null) return;
      try {
        e.cur = wrapText(he, en);
        // hand-placed line breaks = a fixed layout (menus, small windows): only align real paragraph dialogue
        e.noAlign = /\\[nl]/.test(he) ? !/\\p/.test(en) : !isDialogue(en);
        if (/\\p$/.test(en) && !/\\p$/.test(e.cur)) e.cur += '\\p';
        saveEntry(e); report.applied++;
      } catch (x) { report.errors.push(key + ': ' + x.message); }
      if (i % 500 === 0) progress(i / list.length);
    });
    entries = null;
    return report;
  }
  const scanRom = () => new Promise(r => scan(r, () => {}));
  // replace whole words in every text of the game: pairs = [[old, new], …]. A Hebrew prefix (ו ב כ ל מ ש ה) stays
  // in front of the word: "מעיירת פאלט" -> "מראש העין". Returns { changed, errors }.
  async function replaceAll(pairs) {
    const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const res = pairs.filter(([a, b]) => a && a !== b).map(([a, b]) => [new RegExp('(?<!\\p{L})([ובכלמשה]{0,2})' + esc(a) + '(?!\\p{L})', 'gu'), b]);
    const out = { changed: 0, errors: [] };
    if (!res.length) return out;
    const list = await scanRom();
    for (const e of list) {
      if (e.frag) continue;
      let t = e.cur; for (const [re, b] of res) t = t.replace(re, (m, pre) => pre + b);
      if (t === e.cur) continue;
      e.cur = t;
      try { saveEntry(e); out.changed++; } catch (x) { out.errors.push(x.message); }
    }
    entries = null;
    return out;
  }

  // ---------- the lines, as they are in the game now ----------
  // An entry keeps what the scan found: id (where the line was), the pointers to it (refs; rr = the safe ones), its
  // room there (cap0) and the text the game came with (first, read from the file as it was opened). Where the line is
  // now, its room and its text are read from the ROM again (sync), so History can move the game back and forward.
  const realRefs = e => e.rr || (e.rr = e.refs.filter(realRef));
  const heb = s => /[א-ת]/.test(s);
  const box = () => App.settings.boxWidth || App.game.msgBoxWidth;
  // the widest line of a text, in pixels of the message box font (bytes from the ROM or from Charmap.encode); a name
  // like {PLAYER} counts as the widest name it can be, as the Game check does
  const PHW = { 1: 42, 2: 60, 3: 60, 4: 60, 6: 42 };
  function widest(u8, p) {
    const wOf = widthTable(App.game.dialogueFont);
    let w = 0, mx = 0;
    for (let i = p, n = 0; n < 1200 && i < u8.length; i++, n++) {
      const c = u8[i];
      if (c === 0xFF) break;
      if (c === 0xFE || c === 0xFA || c === 0xFB) { mx = Math.max(mx, w); w = 0; continue; }
      if (c === 0xFD) { w += PHW[u8[i + 1]] || 48; i++; continue; }
      if (c === 0xFC) { i += 1 + FC_ARGS(u8[i + 1]); continue; }
      if (c >= 0xF7) { i++; continue; }
      w += wOf(c);
    }
    return Math.max(mx, w);
  }
  function sync(e) {
    const u8 = App.rom.u8, rr = realRefs(e);
    let off = e.id;
    if (rr.length) { const p = App.rom.ptr(rr[0]); if (p > 0 && p < u8.length) off = p; }
    if (off !== e.off || e.cap == null) {
      e.off = off;
      e.cap = off === e.id ? e.cap0 : (Charmap.scanString(u8, off, 0) || Charmap.decode(u8, off).len);
      e.overlap = off === e.id && e.overlap0;
    }
    e.cur = e.saved = Charmap.decodeEditable(u8, e.off, App.settings.rtl).text;
    e.w = e.dlg ? widest(u8, e.off) : 0;
  }
  // once after a scan: the text each line had when the game was opened, and whether it is said in the message box
  function prepare(list) {
    const o = App.rom.original, u8 = App.rom.u8, rtl = App.settings.rtl;
    for (const e of list) {
      e.cap0 = e.cap; e.overlap0 = !!e.overlap;
      if (e.frag) continue;
      const rr = realRefs(e), at = rr.length ? rr[0] : e.refs[0];
      let p = -1;
      if (o && at + 3 < o.length) { const v = (o[at] | o[at + 1] << 8 | o[at + 2] << 16 | o[at + 3] << 24) >>> 0; if ((v >>> 25) === 4) p = v & 0x1FFFFFF; }
      let same = p === e.id;
      if (same) for (let i = 0; i < e.cap0; i++) if (o[p + i] !== u8[p + i]) { same = false; break; }
      e.first = same || p < 0 || p >= o.length ? e.orig : Charmap.decodeEditable(o, p, rtl).text;
      e.dlg = isDialogue(e.first);
      sync(e);
    }
    return list;
  }
  const syncAll = () => { if (entries) for (const e of entries) if (!e.frag) sync(e); };
  let stale = false;                                     // History or another screen changed the game since the lines were read

  // ---------- the text workbench (spec 5.3, mockup b6b) ----------
  const LISTS = [['all', 'All text in the game'], ['dialogue', 'Said in the message box'], ['english', 'Still in English'], ['hebrew', 'Has Hebrew'],
    ['changed', 'Changed'], ['wide', 'Too wide for the box']];
  const inList = (e, k) => k === 'dialogue' ? e.dlg : k === 'english' ? !heb(e.cur) && /[A-Za-z]{3}/.test(e.cur.replace(/\{[^}]*\}/g, ''))
    : k === 'hebrew' ? heb(e.cur) : k === 'changed' ? e.cur !== e.first : k === 'wide' ? e.dlg && e.w > box() : true;
  const short = s => { const t = String(s).replace(/\\[nlp]|\n/g, ' ').replace(/\s+/g, ' ').trim(); return t.length > 34 ? t.slice(0, 33) + '…' : t; };
  const SVG = {
    edit: '<svg class="i" viewBox="0 0 16 16"><path d="M3 13h2.5l7-7L10 3.5l-7 7z"/><path d="m8.8 4.7 2.5 2.5"/></svg>',
    find: '<svg class="i" viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.2"/><path d="m10.2 10.2 3 3"/></svg>',
    replace: '<svg class="i" viewBox="0 0 16 16"><path d="M2.5 5h9l-2.5-2.5M13.5 11h-9L7 13.5"/></svg>',
    lines: '<svg class="i" viewBox="0 0 16 16"><path d="M3 4.5h10M3 8h10M3 11.5h6"/></svg>',
    warn: '<svg class="i" viewBox="0 0 16 16"><path d="M8 2.3 14.2 13H1.8z"/><path d="M8 6.5v3.2M8 11.3v.2"/></svg>',
    names: '<svg class="i" viewBox="0 0 16 16"><rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M5 6.5h6M5 9.5h4"/></svg>',
  };
  const svg = k => { const t = document.createElement('template'); t.innerHTML = SVG[k]; return t.content.firstChild; };
  let UI = null;

  function render(root) {
    root.innerHTML = '';
    const prev = App.prev && App.prev !== 'text' && App.tabs[App.prev] ? App.prev : 'story';
    const back = prev === 'home' ? 'Game' : App.tabs[prev][0].replace(/^\p{Extended_Pictographic}\S* /u, '');
    const crumbList = h('b', {});
    const trayBtn = (k, name) => h('button', { 'data-tool': k, onclick: () => { state.tool = k; if (k === 'edit') state.q = ''; page = 0; draw(); if (k !== 'edit') setTimeout(() => { const q = UI && UI.stage.querySelector('.tb-q'); if (q) q.focus(); }); } }, svg(k), h('span', {}, T(name)));
    const tray = h('div', {}, trayBtn('edit', 'Edit lines'), trayBtn('find', 'Find'), trayBtn('replace', 'Find and replace'));
    const stage = h('div', { class: 'tb' });
    const boxCard = Workbench.card('In the message box', ''), lineCard = Workbench.card('This line', ''), writeCard = Workbench.card('How text is written', ''), fileCard = Workbench.card('Translation file', '');
    UI = { prev, stage, tray, crumbList, boxCard, lineCard, writeCard, fileCard };
    Workbench.open({ back, crumb: [T('Text / Translation'), crumbList], status: '',
      action: h('button', { class: 'wb-act', onclick: () => Frame.settings() }, Frame.icon('gear'), T('Game settings')),
      tray, stage, inspector: [boxCard, lineCard, writeCard, fileCard],
      onClose: () => { UI = null; App.show(prev); },
      refresh: () => { if (entries) syncAll(); stale = false; draw(); } });
    drawWrite(); drawFile();
    if (!entries) {
      const prog = h('progress', { max: 1, value: 0 });
      stage.append(h('div', { class: 'tb-scan' }, h('p', {}, T('Reading every line of the game…')), prog));
      if (!scanning) {
        scanning = true;
        const me = UI;
        scan(list => { entries = prepare(list); scanning = false; stale = false; if (UI === me) draw(); }, p => { prog.value = p; });
      }
      return;
    }
    syncAll(); stale = false;                            // reading every line again takes a few ms: other screens may have written text
    draw();
  }

  // the stage: the lists on the start side, the lines (as the game came · now) in pages, or the name tables
  function draw() {
    if (!UI || !entries) return;
    const { stage, tray, crumbList } = UI;
    tray.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tool === state.tool));
    const names = state.only === 'names';
    crumbList.textContent = names ? T('Names of Pokémon, moves, items') : T((LISTS.find(l => l[0] === state.only) || LISTS[0])[1]);
    const keep = stage.querySelector('.tb-main'), top = keep ? keep.scrollTop : 0;
    const main = h('div', { class: 'tb-main' });
    stage.replaceChildren(listsCol(), main);
    status();
    if (names) { drawNames(main); UI.lineCard.hidden = UI.boxCard.hidden = true; return; }
    UI.lineCard.hidden = UI.boxCard.hidden = false;
    filtered = entries.filter(e => !e.frag && inList(e, state.only) && match(e));
    const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
    page = Math.min(page, pages - 1);
    if (state.tool !== 'edit' || state.q) main.append(findBar());
    const he = App.settings.rtl !== 'none';
    main.append(h('div', { class: 'tb-head' }, h('span'), h('span', {}, T('As the game came'), he ? ' · ' + T('English') : ''), h('span', {}, he ? T('Translation') + ' · ' + T('Hebrew') : T('In the game now'))));
    const rows = h('div', { class: 'tb-rows' });
    filtered.slice(page * PER_PAGE, (page + 1) * PER_PAGE).forEach((e, i) => rows.append(row(e, page * PER_PAGE + i + 1)));
    if (!filtered.length) rows.append(h('p', { class: 'wb-hint tb-none' }, T('No lines here.')));
    main.append(rows);
    if (pages > 1) main.append(h('div', { class: 'tb-pager' },
      h('button', { class: 'fr-btn', disabled: page === 0, onclick: () => { page--; draw(); UI.stage.querySelector('.tb-main').scrollTop = 0; } }, '‹'),
      h('span', {}, Tf('page {n} of {m}', { n: page + 1, m: pages })),
      h('button', { class: 'fr-btn', disabled: page >= pages - 1, onclick: () => { page++; draw(); UI.stage.querySelector('.tb-main').scrollTop = 0; } }, '›')));
    main.scrollTop = top;
    const sel = entries.find(e => e.id === state.sel && filtered.includes(e)) || filtered[page * PER_PAGE];
    if (sel) showLine(sel); else { UI.lineCard.hidden = UI.boxCard.hidden = true; }
  }
  function listsCol() {
    const cnt = {}; for (const [k] of LISTS) cnt[k] = 0;
    for (const e of entries) { if (e.frag) continue; for (const [k] of LISTS) if (inList(e, k)) cnt[k]++; }
    const li = (k, name, icon, n, warn) => h('button', { class: 'tb-li' + (state.only === k ? ' on' : '') + (warn ? ' warn' : ''), 'data-list': k,
      onclick: () => { state.only = k; page = 0; draw(); } }, svg(icon), h('span', {}, T(name)), n == null ? '' : h('small', {}, n.toLocaleString()));
    return h('div', { class: 'tb-lists' }, h('div', { class: 'cap' }, T('Lines')),
      ...LISTS.map(([k, name]) => li(k, name, k === 'wide' ? 'warn' : 'lines', cnt[k], k === 'wide' && cnt[k] > 0)),
      h('div', { class: 'tsep' }), li('names', 'Names of Pokémon, moves, items', 'names', null));
  }
  function status() {
    const all = entries.filter(e => !e.frag), ch = all.filter(e => e.cur !== e.first).length;
    Workbench.status(Tf('{n} lines', { n: all.length.toLocaleString() }) + ' · ' + Tf('{n} changed', { n: ch.toLocaleString() }));
  }
  function match(e) {
    const q = state.q.toLowerCase(); if (!q) return true;
    return e.first.toLowerCase().includes(q) || e.cur.toLowerCase().includes(q) || hex(e.off).toLowerCase().includes(q) || hex(e.id).toLowerCase().includes(q);
  }
  // Find (and replace): what is found is the list; Replace changes the lines of this list as one step in History
  function findBar() {
    const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = () => !state.q ? null : state.whole ? new RegExp('(?<!\\p{L})([ובכלמשה]{0,2})' + esc(state.q) + '(?!\\p{L})', 'gu') : new RegExp('()' + esc(state.q), 'g');
    const hits = () => { const r = re(); return r ? filtered.filter(e => { r.lastIndex = 0; return r.test(e.cur); }) : []; };
    const go = h('button', { class: 'fr-btn pri', onclick: () => replace(re(), hits()) });
    const upd = () => { const n = state.tool === 'replace' ? hits().length : 0; go.textContent = Tf('Replace in {n} lines', { n }); go.disabled = !n; };
    const q = h('input', { type: 'search', class: 'tb-q', placeholder: 'Find in the text or an address…', value: state.q,
      oninput: e => { state.q = e.target.value; page = 0; clearTimeout(findBar.t); findBar.t = setTimeout(() => { draw(); const n = UI && UI.stage.querySelector('.tb-q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); } });
    const bar = h('div', { class: 'tb-find' }, svg('find'), q, h('small', {}, Tf('{n} lines', { n: filtered.length.toLocaleString() })));
    if (state.tool === 'replace') {
      bar.append(h('input', { type: 'text', class: 'tb-rep', dir: 'auto', placeholder: 'Replace with…', value: state.rep, oninput: e => { state.rep = e.target.value; } }),
        h('label', { class: 'tb-whole', title: 'A Hebrew prefix (ו ב כ ל מ ש ה) stays in front of the word' }, h('input', { type: 'checkbox', checked: state.whole, onchange: e => { state.whole = e.target.checked; upd(); } }), T('Whole words')),
        go);
      upd();
    }
    return bar;
  }
  function replace(r, list) {
    if (!r || !list.length) return;
    const label = 'Text · ' + T('Replace') + ' “' + state.q + '” → “' + state.rep + '”', errs = [];
    let n = 0;
    History.step(label, () => {
      for (const e of list) {
        r.lastIndex = 0;
        const t = e.cur.replace(r, (m, pre) => pre + state.rep);
        if (t === e.cur) continue;
        const was = e.cur;
        try { e.cur = t; saveEntry(e); n++; } catch (x) { e.cur = was; errs.push(hex(e.id) + ': ' + x.message); }
      }
    });
    for (const e of list) sync(e);
    draw();
    if (n) DataTable.stepToast(label);
    if (errs.length) toast(Tf('Not changed: {n}', { n: errs.length }) + ': ' + errs.slice(0, 3).join('; '), 'err');
  }

  // one line: its number, the text the game came with, the text now (edit it: it is in the game when you leave the
  // field or press Ctrl+Enter; Esc puts it back), how wide it is
  function row(e, n) {
    const ta = h('textarea', { class: 'tb-in', dir: 'auto', spellcheck: false, rows: Math.min(14, e.cur.split('\n').length) });
    ta.value = e.cur;
    const fill = h('i'), note = h('small'), err = h('div', { class: 'tb-err' });
    const r = h('div', { class: 'tb-row' + (e.id === state.sel ? ' on' : '') + (e.cur !== e.first ? ' chg' : ''), 'data-id': e.id },
      h('div', { class: 'tb-n' }, String(n)), h('div', { class: 'tb-orig', dir: 'auto' }, txt(e.first)),
      h('div', { class: 'tb-cell' }, ta, h('div', { class: 'tb-meter' + (e.dlg ? '' : ' bytes') }, h('span', { class: 'bar' }, fill), note), err));
    const measure = () => {
      err.textContent = '';
      try {
        const b = Charmap.encode(ta.value, encodeOpts(ta.value, e.noAlign)), B = box();
        if (e.dlg) {
          const w = widest(b, 0);
          fill.style.width = Math.min(100, w / B * 100) + '%'; r.classList.toggle('wide', w > B);
          note.textContent = w > B ? Tf('{n} px too wide for the box', { n: w - B }) : Tf('fits the {b} px box', { b: B });
        } else {
          r.classList.remove('wide');
          note.textContent = Tf('{n} of {m} bytes', { n: b.length, m: e.cap }) + (b.length > e.cap || e.overlap ? ' · ' + T('moves to free space') : '');
        }
        return b;
      } catch (x) { err.textContent = x.message; return null; }
    };
    ta.onfocus = () => select(e, r);
    ta.oninput = () => { measure(); if (state.sel === e.id) showBox(e, ta.value); ta.rows = Math.min(14, ta.value.split('\n').length); };
    ta.onchange = () => commit(e, ta.value, r);
    ta.onkeydown = ev => {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); commit(e, ta.value, r); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ta.value = e.cur; measure(); showBox(e, e.cur); ta.blur(); }
    };
    r.onmousedown = ev => { if (!ev.target.closest('textarea')) { ev.preventDefault(); ta.focus(); } };
    r._ta = ta; r._measure = measure;
    measure();
    return r;
  }
  function select(e, r) {
    state.sel = e.id;
    UI.stage.querySelectorAll('.tb-row.on').forEach(x => x !== r && x.classList.remove('on'));
    r.classList.add('on');
    showLine(e, r._ta.value);
  }
  function commit(e, v, r) {
    if (v === e.cur) return true;
    const err = r && r.querySelector('.tb-err');
    try {
      Charmap.encode(v, encodeOpts(v, e.noAlign));                       // a wrong {CODE} stops here, before anything is written
      History.step('Text · ' + short(e.first), () => { e.cur = v; saveEntry(e); });
    } catch (x) { sync(e); if (err) err.textContent = x.message; else toast(x.message, 'err'); return false; }
    sync(e);
    if (r && r.isConnected) {
      r.classList.toggle('chg', e.cur !== e.first);
      if (document.activeElement !== r._ta) r._ta.value = e.cur;
      r._measure();
      const lists = UI.stage.querySelector('.tb-lists'); if (lists) lists.replaceWith(listsCol());
      status(); if (state.sel === e.id) showLine(e, r._ta.value);
    } else draw();
    return true;
  }

  // the inspector: the line in the game's own message box and font, and where it is
  function showBox(e, text) {
    const c = UI.boxCard; c.hidden = false;
    const body = h('div', { class: 'tb-box' });
    try {
      const b = Charmap.encode(text, encodeOpts(text, e.noAlign)), w = widest(b, 0), B = box();
      body.append(preview(b, App.game.dialogueFont, 1),
        h('div', { class: 'wb-hint' }, e.dlg ? (w > B ? Tf('{n} px too wide for the box', { n: w - B }) : Tf('{w} of {b} px wide', { w, b: B }))
          : T('Not said in the message box (a menu, a name or a description): the box width does not apply.')));
    } catch (x) { body.append(h('div', { class: 'tb-err' }, x.message)); }
    c.replaceChildren(c.firstChild, body);
  }
  function showLine(e, text) {
    showBox(e, text == null ? e.cur : text);
    const c = UI.lineCard; c.hidden = false;
    const kv = (k, v) => h('div', { class: 'wb-row' }, h('span', {}, T(k)), h('small', {}, v));
    c.replaceChildren(c.firstChild,
      kv('In the ROM at', hex(e.off) + (e.off !== e.id ? ' (' + T('moved') + ')' : '')),
      kv('Pointers to it', String(realRefs(e).length)),
      kv('Room', Tf('{m} bytes', { m: e.cap })),
      e.overlap ? h('div', { class: 'wb-hint' }, T('Another line starts inside this one, so a change always moves it to free space.')) : '',
      h('div', { class: 'wb-hint' }, T('Longer text moves to free space by itself.')),
      e.cur !== e.first ? h('button', { class: 'fr-btn', style: { alignSelf: 'flex-start' }, onclick: () => { const r = UI.stage.querySelector('.tb-row[data-id="' + e.id + '"]'); commit(e, e.first, r); if (r) r._ta.value = e.cur; } }, T('Back to how the game came')) : '');
  }
  function drawWrite() {
    const s = App.settings, c = UI.writeCard;
    const dir = h('select', { onchange: ev => { s.rtl = ev.target.value; App.saveSettings(); syncAll(); draw(); drawWrite(); } },
      ...[['none', 'Left to right'], ['engine', 'Right to left (Hebrew in the game)'], ['visual', 'Stored reversed (no Hebrew patch)']].map(([v, n]) => h('option', { value: v, selected: s.rtl === v }, T(n))));
    const st = (() => { try { return Font.rtlStatus(); } catch (x) { return 'unsupported'; } })();
    c.replaceChildren(c.firstChild,
      h('label', { class: 'wb-row' }, h('span', {}, T('Writing direction')), dir),
      s.rtl === 'engine' && App.game.rtl && st !== 'on' ? h('div', { class: 'wb-hint warn' }, T('Hebrew is not turned on in this game yet.'), ' ', h('a', { href: '#', onclick: ev => { ev.preventDefault(); Frame.settings(); } }, T('Game settings'))) : '',
      h('label', { class: 'wb-row', title: 'Adds a {SKIP} at the start of Hebrew dialogue lines so they hug the right edge' }, h('span', {}, T('Right-align in the box')),
        h('input', { type: 'checkbox', checked: !!s.align, onchange: ev => { s.align = ev.target.checked; App.saveSettings(); draw(); } })),
      h('label', { class: 'wb-row' }, h('span', {}, T('Message box width')), h('input', { type: 'number', min: 100, max: 240, value: box(), style: { width: '64px' },
        onchange: ev => { s.boxWidth = +ev.target.value || 0; App.saveSettings(); draw(); } }), h('small', {}, 'px')));
  }
  function drawFile() {
    const c = UI.fileCard;
    c.replaceChildren(c.firstChild,
      h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } },
        h('button', { class: 'fr-btn', onclick: exportJSON, disabled: !entries }, T('Export translations')),
        h('label', { class: 'fr-btn' }, T('Import translations…'), h('input', { type: 'file', accept: '.json', hidden: true, onchange: ev => { const f = ev.target.files[0]; ev.target.value = ''; if (f) importJSON(f); } }))),
      h('div', { class: 'wb-hint' }, T('A JSON file of the changed lines, by their address in the game. Importing puts them in the game as one step.')),
      h('button', { class: 'fr-btn', style: { alignSelf: 'flex-start' }, onclick: () => { entries = null; render($('#main')); } }, T('Read every line again')));
  }
  function exportJSON() {
    if (!entries) return;
    const out = { game: App.rom.code, note: 'Keys are the original string offsets', strings: {} };
    for (const e of entries) if (!e.frag && e.cur !== e.first) out.strings[hex(e.id)] = { en: e.first, he: e.cur };
    download(JSON.stringify(out, null, 1), App.rom.name.replace(/\.gba$/i, '') + '_translation.json', 'application/json');
  }
  async function importJSON(file) {
    if (!entries) return;
    let data; try { data = JSON.parse(await file.text()); } catch (x) { toast(x.message, 'err'); return; }
    const byId = new Map(entries.map(e => [e.id, e])), label = 'Text · ' + T('Import translations'), errs = [];
    let n = 0;
    History.step(label, () => {
      for (const [k, v] of Object.entries(data.strings || {})) {
        const e = byId.get(parseInt(k, 16)), t = typeof v === 'string' ? v : v && v.he;
        if (!e || e.frag || t == null || t === e.cur) continue;
        const was = e.cur;
        try { e.cur = t; saveEntry(e); n++; } catch (x) { e.cur = was; errs.push(k + ': ' + x.message); }
      }
    });
    syncAll(); state.only = 'changed'; page = 0; draw();
    toast(Tf('{n} lines imported', { n }));
    if (n) DataTable.stepToast(label);
    if (errs.length) toast(Tf('Not changed: {n}', { n: errs.length }) + ': ' + errs.slice(0, 3).join('; '), 'err');
  }

  // ---------- fixed-length name tables ----------
  function tables() {
    const o = App.game.offsets, g = App.game, t = [];
    if (o.speciesNames >= 0) t.push(['species', 'Pokémon names', o.speciesNames, 11, 11, g.speciesCount]);
    if (o.moveNames >= 0) t.push(['moves', 'Move names', o.moveNames, 13, 13, g.movesCount]);
    if (o.abilityNames >= 0) t.push(['abilities', 'Ability names', o.abilityNames, 13, 13, g.abilitiesCount]);
    if (o.typeNames >= 0) t.push(['types', 'Type names', o.typeNames, 7, 7, g.typesCount]);
    if (o.items >= 0) t.push(['items', 'Item names', o.items, 44, 14, g.itemsCount]);
    if (o.trainers >= 0) t.push(['trainers', 'Trainer names', o.trainers + 4, 40, 12, g.trainerCount]);
    return t;
  }
  // Write Hebrew names from data/hebrew_names.js into every name table, matching the current English name.
  function applyNamePack(which) {
    const pack = window.HEBREW_NAMES, rom = App.rom, report = { applied: 0, already: 0, tooLong: [], noTranslation: [] };
    for (const [key, , base, stride, maxLen, count] of tables()) {
      if (!pack[key] || (which && !which.includes(key))) continue;
      for (let i = 0; i < count; i++) {
        const off = base + i * stride, en = Charmap.decode(rom.u8, off, maxLen).text;
        const he = pack[key][en];
        if (he == null) {
          if (/[א-ת]/.test(en)) report.already++;
          else if (!/^[?\-\s]*$/.test(en)) report.noTranslation.push(key + ' #' + i + ' ' + en);
          continue;
        }
        const bytes = Charmap.encode(he, { rtl: App.settings.rtl === 'none' ? 'engine' : App.settings.rtl });
        if (bytes.length > maxLen) { report.tooLong.push(`${key}: ${en} → ${he} (${bytes.length - 1}/${maxLen - 1})`); continue; }
        const pad = new Uint8Array(maxLen).fill(0xFF); pad.set(bytes); rom.write(off, pad);
        report.applied++;
      }
    }
    App.lists = null;
    return report;
  }

  // the name tables in the stage: fixed room, so a name cannot move; every change is a step in History
  function drawNames(main) {
    const ts = tables(), cur = ts.find(t => t[0] === state.table) || ts[0];
    if (!cur) { main.append(h('p', { class: 'wb-hint' }, T('No name tables found.'))); return; }
    const [, label, base, stride, maxLen, count] = cur;
    main.append(h('div', { class: 'tb-names-top' },
      h('div', { class: 'fr-seg tb-tables' }, ...ts.map(t => h('button', { class: t === cur ? 'on' : '', onclick: () => { state.table = t[0]; draw(); } }, T(t[1])))),
      window.HEBREW_NAMES ? h('button', { class: 'fr-btn', title: 'Pokémon (transliterated), moves, abilities, types, items (translated). Only names that are still in English are replaced.', onclick: namePack }, T('Apply Hebrew name pack')) : ''),
      h('p', { class: 'wb-hint' }, Tf('{n} names · each has room for {m} letters and cannot move', { n: count, m: maxLen - 1 })));
    const grid = h('div', { class: 'tb-names' });
    for (let i = 0; i < count; i++) {
      const off = base + i * stride, d = Charmap.decodeEditable(App.rom.u8, off, App.settings.rtl);
      const inp = h('input', { dir: 'auto', spellcheck: false }), st = h('small', {});
      inp.value = d.text;
      inp.onchange = () => {
        try {
          const bytes = Charmap.encode(inp.value, { rtl: App.settings.rtl });
          if (bytes.length > maxLen) throw new Error(Tf('Too long: {n} of {m} letters', { n: bytes.length - 1, m: maxLen - 1 }));
          const pad = new Uint8Array(maxLen).fill(0xFF); pad.set(bytes);
          History.step('Text · ' + T(label) + ': ' + d.text, () => App.rom.write(off, pad));
          App.lists = null; d.text = inp.value; st.className = 'ok'; st.textContent = '✓';
        } catch (x) { st.className = 'err'; st.textContent = x.message; }
      };
      grid.append(h('label', { class: 'tb-name' }, h('small', {}, String(i)), inp, st));
    }
    main.append(grid);
  }
  function namePack() {
    let r = null;
    History.step('Text · ' + T('Hebrew name pack'), () => { r = applyNamePack(); });
    toast(Tf('Hebrew names applied: {n}', { n: r.applied }) + (r.tooLong.length ? ' · ' + Tf('{n} too long (skipped)', { n: r.tooLong.length }) : ''));
    draw();
  }

  return { search: q => { state.q = q; state.tool = 'find'; state.only = 'all'; page = 0; }, render, preview, saveAt, layout, applyNamePack, applyTranslation, wrapText, scanRom,
    replaceAll, encodeDialogue, encodeOpts, widest, boxWidth: box, reset: () => { entries = null; UI = null; }, stale: () => { stale = true; },
    _test: { get entries() { return entries; }, sync, state, get scanning() { return scanning; } } };
})();
