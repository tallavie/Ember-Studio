// Cast › Pokémon as a board (spec 5.1, b9 / b3): one Pokémon as a node, its cards round it (Basics, Family, Pokédex on
// the start side, Moves and "Appears in" on the end side, Pictures under it), lines from each card to the node.
// Everything is edited in place and each change is one History step named after the Pokémon. What the board does not
// show (TM / HM grid, advanced fields, the wild areas one by one, animation, the menu icon) is in the full editor, the
// ladder's last stop. Pictures open the pixel workbench.
'use strict';

const MonBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const A = () => PokemonTab._api, R = () => App.rom, O = () => App.game.offsets, L = () => App.getLists(), N = () => App.game.speciesCount;
  const ltr = s => '⁦' + s + '⁩';          // numbers and arrows keep their order in Hebrew ("84 → 90")
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const CHEV = '<svg class="i" viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';
  const LEVEL_METHODS = [4, 8, 9, 10, 11, 12, 13, 14];

  let B = null, cur = 0, rom = null, refocus = null, nav = null;   // the board, the Pokémon on it, the game it was drawn for, a field to open again
  const name = sp => L().species[sp] || '#' + sp;
  const lab = (sp, what) => 'Pokémon · ' + name(sp) + ': ' + what;
  // an edit: one History step with the Pokémon's name, then the board drawn again (it keeps where it was looking)
  function edit(sp, what, fn) {
    try { History.step(lab(sp, what), fn); } catch (e) { toast(e.message, 'err'); }
    nav.rerender();
  }

  // a number shown as text; a click turns it into a field: Enter or leaving keeps it, Tab keeps it and opens the next, Esc leaves
  function numEdit(key, value, o) {
    const show = v => o.fmt ? o.fmt(v) : String(v);
    const el = h('button', { class: 'bd-num' + (o.cls ? ' ' + o.cls : ''), type: 'button', 'data-edit': key, title: o.title || 'Click to change' }, txt(show(value)));
    el.addEventListener('click', e => { e.stopPropagation(); open(); });
    function open() {
      const inp = h('input', { class: 'bd-in', type: 'text', inputmode: 'decimal', value: show(value), 'data-edit': key, spellcheck: 'false' });
      inp.style.width = Math.max(4, String(show(o.max)).length + 2) + 'ch';
      let done = false;
      const finish = (keep, next) => {
        if (done) return; done = true;
        const raw = inp.value.trim().replace(',', '.'), v = o.parse ? o.parse(raw) : Math.round(+raw);
        if (keep && raw !== '' && Number.isFinite(v)) {
          const c = Math.max(o.min, Math.min(o.max, v));
          if (c !== value) { refocus = next || null; o.set(c, value); return; }     // set() draws the board again, then `next` opens
        }
        inp.replaceWith(el);
        if (next) openKey(next);
      };
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
        else if (e.key === 'Tab' && o.next) { e.preventDefault(); finish(true, o.next(e.shiftKey)); }
      });
      inp.addEventListener('blur', () => finish(true));
      el.replaceWith(inp); inp.focus(); inp.select();
    }
    return el;
  }
  const openKey = k => { const el = B && B.world.querySelector('button[data-edit="' + k + '"]'); if (el) el.click(); };
  // game text shown as it is stored; a click turns it into a field (or a box for several lines)
  function textEdit(key, value, o) {
    const el = h('button', { class: 'bd-txt' + (o.cls ? ' ' + o.cls : ''), type: 'button', 'data-edit': key, title: o.title || 'Click to change', dir: o.lines ? 'auto' : null }, h('bdi', { dir: 'auto' }, txt((o.show ? o.show(value) : value) || '—')));
    el.addEventListener('click', e => {
      e.stopPropagation();
      const inp = o.lines ? h('textarea', { class: 'bd-in bd-area', dir: 'auto', rows: o.lines, spellcheck: 'false' }) : h('input', { class: 'bd-in bd-tin', dir: 'auto', spellcheck: 'false', maxlength: o.max || 40 });
      inp.value = value;
      const count = o.max ? h('small', { class: 'bd-count' }) : null, upd = () => { if (count) count.textContent = ltr(inp.value.length + '/' + o.max); };
      let done = false;
      const finish = keep => {
        if (done) return; done = true;
        if (keep && inp.value !== value) { o.set(inp.value); return; }
        wrap.replaceWith(el);
      };
      inp.addEventListener('input', upd);
      inp.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
        else if (e.key === 'Enter' && (!o.lines || e.ctrlKey)) { e.preventDefault(); finish(true); }
      });
      inp.addEventListener('blur', () => finish(true));
      const wrap = h('span', { class: 'bd-tedit' }, inp, count || ''); upd();
      el.replaceWith(wrap); inp.focus(); inp.select();
    });
    return el;
  }

  // the colour of the Pokémon (spec 9: the focused node has a ring in its own colour): its most used lively colour
  function ringColour(m) {
    if (!m) return null;
    const n = new Array(16).fill(0); for (let i = 0; i < 4096; i++) n[m.px[i]]++;
    let best = null, score = 0;
    for (let k = 1; k < 16; k++) {
      if (!n[k]) continue;
      const [r, g, b] = Gfx.toRGB(m.pal[k]), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510, s = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
      if (s < 0.35 || l < 0.28 || l > 0.8) continue;
      const sc = n[k] * s; if (sc > score) { score = sc; best = [r, g, b]; }
    }
    return best;
  }

  // ---------- the node: picture, name, number, types, buttons ----------
  function node(sp) {
    const r = R(), b = A().base(sp), types = L().types, TC = A().TYPE_COLORS;
    const front = A().picture(sp, 'front', false), ring = ringColour(front);
    const tile = h('div', { class: 'bd-tile' }, front ? A().spriteCanvas(front.px, front.pal, 64, 64, 4) : '');
    const nm = textEdit('name', L().species[sp] || '', { cls: 'bd-name g', max: 10, title: 'Click to rename',
      set: v => { const was = name(sp); edit(sp, Tf('Name {a}', { a: ltr(was + ' → ' + v) }), () => A().setName(sp, v)); } });
    const valid = A().valid, step = d => { let s = sp; for (let k = 0; k < N(); k++) { s = (s + d + N()) % N(); if (valid(s)) return s; } return sp; };
    const dex = A().dexNum(sp);
    const t1 = r.u8[b + 6], t2 = r.u8[b + 7];
    const typeMenu = (el, slot) => Board.menu(el, [
      ...(slot === 1 ? [{ label: 'One type only', on: t1 === t2, go: () => t1 !== t2 && edit(sp, T('Types'), () => r.w8(b + 7, t1)) }, { sep: true }] : []),
      ...types.map((t, i) => t && !/^\?+$/.test(t.trim()) ? { label: t, game: true, dot: TC[i], on: (slot ? t2 !== t1 && t2 === i : t1 === i),
        go: () => edit(sp, T('Types'), () => { if (slot) r.w8(b + 7, i); else { const single = t1 === t2; r.w8(b + 6, i); if (single) r.w8(b + 7, i); } }) } : null).filter(Boolean)]);
    const pill = (t, slot) => { const el = h('button', { class: 'bd-type', type: 'button', style: { background: TC[t] || '#666' }, title: 'Change the type' }, txt(types[t] || '?'), svg(DOWN)); el.onclick = () => typeMenu(el, slot); return el; };
    const add2 = h('button', { class: 'bd-type add', type: 'button', title: 'Add a second type' }, Frame.icon('plus')); add2.onclick = () => typeMenu(add2, 1);
    const more = h('button', { class: 'bd-btn sq', type: 'button', title: 'More' }, '⋯');
    more.onclick = () => Board.menu(more, [
      { label: 'Full editor', sub: T('every field, TMs & HMs, animation'), go: () => nav.editor() },
      { label: 'Start from template…', go: () => A().templateDialog(sp, nav.rerender) },
      { label: 'Show on the world map', go: () => { WorldTab.highlight(sp); MapsTab.api.openWorld(); } },
    ]);
    const el = h('div', { class: 'bd-node', 'data-sp': sp },
      tile, h('div', { class: 'bd-nmrow' }, nm),
      h('div', { class: 'bd-idrow' },
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The one before', onclick: () => nav.go(step(-1)) }, svg(CHEV)),
        h('span', { class: 'bd-dex' }, txt('#' + String(dex || sp).padStart(3, '0'))),
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The next one', onclick: () => nav.go(step(1)) }, svg(CHEV)),
        pill(t1, 0), t2 !== t1 ? pill(t2, 1) : add2),
      h('div', { class: 'bd-acts' },
        h('button', { class: 'bd-btn', type: 'button', onclick: () => Tester.battle(sp) }, Frame.icon('play'), T('Test in battle')),
        h('button', { class: 'bd-btn', type: 'button', onclick: () => Frame.historyOf('Pokémon · ' + name(sp), name(sp)) }, Frame.icon('hist'), T('History of this Pokémon')),
        more));
    if (ring) { el.style.setProperty('--ring', 'rgb(' + ring.join(',') + ')'); el.style.setProperty('--ring-rgb', ring.join(',')); }
    return el;
  }

  // ---------- Basics: stats edited in place (type, Tab, or drag the bar), total, abilities, catch rate ----------
  function basics(sp, warn) {
    const r = R(), b = A().base(sp), STATS = A().STATS, ab = L().abilities;
    const rows = STATS.map((n, i) => {
      const v = r.u8[b + i], fill = h('i', { style: { width: Math.min(100, v / 2) + '%' } }), bar = h('div', { class: 'bd-bar', title: 'Drag to change' }, fill);
      const set = (c, o) => edit(sp, T(n) + ' ' + ltr(o + ' → ' + c), () => r.w8(b + i, c));
      const num = numEdit('stat' + i, v, { min: 1, max: 255, set, next: back => 'stat' + ((i + (back ? 5 : 1)) % 6) });
      dragBar(bar, fill, num, v, c => set(c, v));
      return h('div', { class: 'bd-stat' }, h('span', {}, T(n)), bar, num);
    });
    const st = A().stageOf(sp), avg = A().averages()[st.stage + (st.final ? 'f' : '')], t = A().total(sp);
    const usual = avg ? Tf('≈{n} is usual for {what}', { n: avg, what: T(['a first stage', 'a second stage', 'a third stage'][st.stage] + (st.final ? ' that does not evolve' : '')) }) : '';
    const abBtn = (off, none) => {
      const a = r.u8[b + off], el = h('button', { class: 'bd-txt' + (a ? ' g' : ' dim'), type: 'button', title: 'Change the ability' }, a ? h('bdi', { dir: 'auto' }, txt(ab[a] || '#' + a)) : T(none));
      el.onclick = () => Board.menu(el, [
        ...(off === 23 ? [{ label: 'None', on: !a, go: () => a && edit(sp, T('Abilities'), () => r.w8(b + off, 0)) }, { sep: true }] : []),
        ...ab.map((x, k) => k && x && !/^-+$/.test(x.trim()) ? { label: x, game: true, on: k === a, go: () => edit(sp, T('Abilities'), () => r.w8(b + off, k)) } : null).filter(Boolean)], { find: true });
      return el;
    };
    const cr = r.u8[b + 8], hard = cr <= 3 ? 'like a legendary' : cr <= 75 ? 'hard to catch' : cr <= 150 ? 'medium' : cr <= 200 ? 'common' : 'very easy';
    return Board.card('Basics', '',
      warn.length ? h('div', { class: 'bd-warn' }, Frame.icon('warn'), h('span', {}, ...warn.map(w => h('div', {}, T(w))))) : '',
      ...rows,
      h('div', { class: 'bd-total' + (avg && Math.abs(t - avg) > 130 ? ' off' : '') }, h('span', {}, T('Total')), h('b', {}, txt(t)), h('small', {}, usual)),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Abilities')), abBtn(22, 'None'), h('span', { class: 'bd-sep' }, '·'), abBtn(23, 'None')),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Catch rate')), h('small', {}, T(hard)),
        numEdit('cr', cr, { min: 1, max: 255, set: (c, o) => edit(sp, T('Catch rate') + ' ' + ltr(o + ' → ' + c), () => r.w8(b + 8, c)) })),
      h('button', { class: 'bd-more', type: 'button', onclick: () => nav.editor('basics', { advanced: true }) }, Frame.icon('plus'), T('More'), h('small', {}, T('growth, eggs, gender, EXP, held items'))));
  }
  // drag along a stat bar: the bar and the number follow, the game is written once, when you let go
  function dragBar(bar, fill, num, v0, write) {
    bar.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      const at = ev => { const rc = bar.getBoundingClientRect(), f = (B.rtl ? rc.right - ev.clientX : ev.clientX - rc.left) / rc.width; return Math.max(1, Math.min(255, Math.round(Math.max(0, Math.min(1.275, f)) * 200))); };
      let v = at(e);
      const show = () => { fill.style.width = Math.min(100, v / 2) + '%'; num.textContent = v; };
      show();
      const mv = ev => { v = at(ev); show(); };
      const up = ev => { if (ev && ev.clientX != null) v = at(ev); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (v !== v0) write(v); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
  }

  // ---------- Moves: the level list (level, move, type, power); TMs and HMs are in the full editor ----------
  function moves(sp, warn) {
    const ls = A().learnset(sp), mv = L().moves, types = L().types, TC = A().TYPE_COLORS, can = O().learnsets >= 0;
    const lvl1 = ls.filter(m => m.lvl === 1).length;
    let drop = Math.max(0, lvl1 - 4);           // the game keeps the last 4 moves of level 1
    const save = (what, list) => edit(sp, T('Moves') + ': ' + what, () => A().writeLearnset(sp, list));
    const pick = (el, curMove, go) => Board.menu(el, mv.map((n, m) => m && n ? (() => { const i = A().moveInfo(m); return { label: n, game: true, dot: i ? TC[i.type] : null, end: i && i.power > 1 ? i.power : '', on: m === curMove, go: () => go(m) }; })() : null).filter(Boolean), { find: true });
    const rows = ls.map((m, i) => {
      const info = A().moveInfo(m.move), dropped = m.lvl === 1 && drop-- > 0;
      const lv = can ? numEdit('mv' + i, m.lvl, { min: 1, max: 100, cls: 'lv', set: c => { const l = ls.map(x => ({ ...x })); l[i].lvl = c; save(ltr(mv[m.move] + ' ' + T('Lv') + ' ' + m.lvl + ' → ' + c), l); },
        next: back => 'mv' + ((i + (back ? ls.length - 1 : 1)) % ls.length) }) : h('span', { class: 'bd-num lv' }, txt(m.lvl));
      const nmb = h('button', { class: 'bd-txt mn g', type: 'button', disabled: !can, title: 'Change the move' }, h('bdi', { dir: 'auto' }, txt(mv[m.move] || '#' + m.move)));
      nmb.onclick = () => pick(nmb, m.move, v => { const l = ls.map(x => ({ ...x })); l[i].move = v; save(ltr(mv[m.move] + ' → ' + mv[v]), l); });
      return h('div', { class: 'bd-mv' + (dropped ? ' bd-drop' : ''), title: dropped ? T('The game keeps only the last 4 moves of level 1: this one is dropped') : '' },
        lv, nmb, info ? h('span', { class: 'bd-tp', style: { background: TC[info.type] || '#666' } }, txt(types[info.type] || '?')) : h('span'),
        h('span', { class: 'bd-pw' }, txt(info && info.power > 1 ? info.power : '—')),
        can ? h('button', { class: 'bd-x', type: 'button', title: 'Remove', onclick: () => { const l = ls.filter((x, k) => k !== i); save(Tf('{move} removed', { move: mv[m.move] }), l); } }, Frame.icon('x')) : h('span'));
    });
    const add = h('button', { class: 'bd-add', type: 'button', disabled: !can }, Frame.icon('plus'), T('Add a move'));
    add.onclick = () => pick(add, 0, v => {
      const lvl = ls.length ? Math.min(100, ls[ls.length - 1].lvl) : 1;
      refocus = 'mv' + ls.length;                                     // the new move is the last one: its level opens to be typed
      save(Tf('{move} added', { move: mv[v] }), [...ls, { lvl, move: v }]);
    });
    const tms = O().tmCompat >= 0 ? (() => { let n = 0; for (let i = 0; i < 58; i++) n += A().tmBit(sp, i); return n; })() : 0;
    return Board.card('Moves', Tf('{n} by level', { n: ls.length }),
      warn.length ? h('div', { class: 'bd-warn' }, Frame.icon('warn'), h('span', {}, ...warn.map(w => h('div', {}, T(w))))) : '',
      ls.length ? h('div', { class: 'bd-scroll' }, ...rows) : h('div', { class: 'bd-empty' }, T('No moves by level.')),
      h('div', { class: 'bd-foot' }, add, O().tmCompat >= 0 ? h('button', { class: 'bd-link', type: 'button', onclick: () => nav.editor('moves') }, h('b', {}, txt(tms)), ' ', T('TMs and HMs'), svg(CHEV)) : ''));
  }

  // ---------- Family: the evolution line as one flow; a level is typed in its pill, a member opens its own board ----------
  function family(sp, warn) {
    const ev = A().evolutions, pre = A().preEvo, valid = s => s > 0 && s < N();
    let root = sp; const up = new Set([sp]);
    for (let k = 0; k < 4; k++) { const p = pre(root); if (!p || up.has(p)) break; up.add(p); root = p; }
    const seen = new Set();
    const member = s => {
      const m = A().picture(s, 'front', false);
      return h('button', { class: 'bd-mem' + (s === sp ? ' on' : ''), type: 'button', 'data-sp': s, title: s === sp ? '' : T('Open its board'), onclick: () => { if (s !== sp) nav.go(s); } },
        h('span', { class: 'bx' }, m ? A().spriteCanvas(m.px, m.pal, 64, 64, 1) : ''), h('bdi', { dir: 'auto', class: 'g' }, txt(name(s))));
    };
    const arrow = (s, e, k) => {
      const lvl = LEVEL_METHODS.includes(e.method);
      let p;
      if (lvl && O().evolutions >= 0) p = numEdit('evo' + s + '_' + k, e.param, { min: 1, max: 100, cls: 'bd-lv', fmt: v => T('Lv') + ' ' + v, parse: raw => Math.round(+raw.replace(/[^\d]/g, '')),
        title: 'The level it evolves at', set: (c, o) => edit(s, Tf('evolves at level {a}', { a: ltr(o + ' → ' + c) }), () => { const l = ev(s); l[k].param = c; A().writeEvolutions(s, l); }) });
      else p = h('button', { class: 'bd-lv other', type: 'button', title: A().describe(e), onclick: () => nav.editor('evo', { sp: s }) }, txt(short(e)));
      return h('span', { class: 'bd-ar' }, h('i', { class: 'ln' }), p, h('i', { class: 'ln' }), svg(CHEV));
    };
    function tree(s, depth) {
      seen.add(s);
      const el = h('div', { class: 'bd-fam-n' }, member(s));
      const kids = depth < 4 ? ev(s).map((e, k) => ({ e, k })).filter(({ e }) => valid(e.target) && !seen.has(e.target)) : [];
      if (kids.length) {
        const col = h('div', { class: 'bd-fam-k' });
        for (const { e, k } of kids) if (!seen.has(e.target)) col.append(h('div', { class: 'bd-fam-e' }, arrow(s, e, k), tree(e.target, depth + 1)));
        el.append(col);
      }
      return el;
    }
    const line = tree(root, 0), alone = !line.querySelector('.bd-fam-k'), many = [...line.querySelectorAll('.bd-fam-k')].some(k => k.children.length > 2);
    return h('div', { class: 'bd-fam' + (many ? ' many' : '') },
      warn.length ? h('div', { class: 'bd-warn' }, Frame.icon('warn'), h('span', {}, ...warn.map(w => h('div', {}, T(w))))) : '',
      h('div', { class: 'bd-fam-line' }, line,
        alone ? h('button', { class: 'bd-add dashed', type: 'button', disabled: O().evolutions < 0, onclick: () => nav.editor('evo') }, Frame.icon('plus'), T('Add an evolution')) : ''),
      h('div', { class: 'bd-cap' }, T(alone ? 'Does not evolve' : 'Evolution line')));
  }
  // what the pill on an evolution says when it is not a level
  function short(e) {
    const it = L().items;
    switch (e.method) {
      case 1: case 2: case 3: return T('Friendship') + (e.method === 2 ? ' ☀' : e.method === 3 ? ' ☾' : '');
      case 5: return T('Trade');
      case 6: return T('Trade') + ' · ' + (it[e.param] || e.param);
      case 7: case 16: case 17: return (it[e.param] || '#' + e.param) + (e.method === 16 ? ' ♂' : e.method === 17 ? ' ♀' : '');
      case 15: return T('Beauty') + ' ' + e.param;
      default: return A().describe(e);
    }
  }

  // ---------- Appears in: the wild, trainers, gifts; the details are in the full editor ----------
  function appears(sp) {
    const wf = Wild.whereFound(sp), tr = A().trainersWith(sp), gifts = (typeof Gifts !== 'undefined' ? Gifts.scan() : []).filter(x => x.species === sp);
    const pre = A().preEvo(sp), how = pre ? A().evolutions(pre).find(e => e.target === sp) : null;
    const areas = [...new Set(wf.map(f => A().areaName(f.g, f.n)))];
    const row = (label, n, go) => h('button', { class: 'bd-kv bd-go', type: 'button', onclick: go }, h('span', {}, T(label)), h('b', {}, txt(n)), svg(CHEV));
    return Board.card('Appears in', '',
      h('div', { class: 'bd-say' },
        wf.length ? h('span', {}, Tf('In the wild in {n} places', { n: areas.length }) + ': ', h('bdi', { dir: 'auto', class: 'g' }, txt(areas.slice(0, 3).join(', ') + (areas.length > 3 ? '…' : ''))))
          : h('span', {}, T('Not in the wild.')),
        how ? h('span', {}, ' ', T('Evolves from'), ' ', h('bdi', { dir: 'auto', class: 'g' }, txt(name(pre))), ' ', LEVEL_METHODS.includes(how.method) ? Tf('at level {n}', { n: how.param }) : txt(short(how))) : ''),
      row('Wild areas', areas.length, () => nav.editor('where')),
      row('Trainers', tr.length, () => nav.editor('usage')),
      gifts.length ? row('Gifts & fixed battles', gifts.length, () => nav.places('gifts')) : '',
      wf.length ? h('div', { class: 'bd-chips' }, Board.chip(T('Show on the world map'), () => { WorldTab.highlight(sp); MapsTab.api.openWorld(); }, App.navIcon ? h('span', { class: 'nav-ic' }, App.navIcon('maps')) : '')) : '');
  }

  // ---------- Pokédex: category, height, weight, the entry as the game shows it ----------
  function dex(sp) {
    const r = R(), e = A().dexEntry(sp), rtl = App.settings.rtl;
    if (e < 0) return Board.card('Pokédex', '', h('div', { class: 'bd-empty' }, T('No Pokédex entry for this Pokémon.')));
    const desc = r.ptr(e + 16), d = desc >= 0 ? Charmap.decodeEditable(r.u8, desc, rtl).text : '';
    const cat = Charmap.decode(r.u8, e, 12).text;
    const tenth = (off, unit, what) => numEdit('dex' + off, r.r16(e + off), { min: 0, max: 65535, fmt: v => (v / 10).toFixed(1), parse: raw => Math.round(+raw * 10), title: 'Click to change',
      set: (c, o) => edit(sp, T(what) + ' ' + ltr((o / 10).toFixed(1) + ' → ' + (c / 10).toFixed(1) + ' ' + unit), () => r.w16(e + off, c)) });
    return Board.card('Pokédex', Tf('No. {n}', { n: A().dexNum(sp) }),
      h('div', { class: 'bd-dexrow' },
        h('div', {}, h('small', {}, T('Category')), textEdit('cat', cat, { cls: 'g', max: 11, set: v => {
          const bts = Charmap.encode(v, { rtl }); if (bts.length > 12) { toast(T('Too long (max 11)'), 'err'); nav.rerender(); return; }
          const p = new Uint8Array(12).fill(0xFF); p.set(bts); edit(sp, T('Category'), () => r.write(e, p)); } })),
        h('div', {}, h('small', {}, T('Height (m)')), tenth(12, 'm', 'Height')),
        h('div', {}, h('small', {}, T('Weight (kg)')), tenth(14, 'kg', 'Weight'))),
      textEdit('desc', d, { cls: 'bd-desc', lines: 4, show: v => v.replace(/\\[nlp]\n?/g, '\n'), title: 'Click to change (Ctrl+Enter keeps it)', set: v => edit(sp, T('Pokédex entry'), () => r.wptr(e + 16, r.writeNew(Charmap.encode(v, { rtl })))) }));
  }

  // ---------- Pictures: the four battle pictures and the icon; a click opens the pixel workbench ----------
  function pictures(sp) {
    const cell = (k, sh, label) => {
      const m = A().picture(sp, k, sh);
      return h('button', { class: 'bd-pic', type: 'button', 'data-pic': k + (sh ? 'S' : ''), title: 'Draw on it in the workbench', onclick: () => PokemonTab.bench(sp, k, sh) },
        h('span', { class: 'bx' }, m ? A().spriteCanvas(m.px, m.pal, 64, 64, 1) : ''), h('span', {}, T(label)));
    };
    if (!A().picture(sp, 'front', false)) return Board.card('Pictures', '', h('div', { class: 'bd-empty' }, T('Picture tables not found.')));
    const ic = A().icon(sp);
    return Board.card('Pictures', h('button', { class: 'bd-link', type: 'button', onclick: () => PokemonTab.bench(sp, 'front', false) }, T('Pixel editor'), svg(CHEV)),
      h('div', { class: 'bd-pics' }, cell('front', false, 'Front'), cell('back', false, 'Back'), cell('front', true, 'Shiny front'), cell('back', true, 'Shiny back'),
        ic ? h('button', { class: 'bd-pic', type: 'button', 'data-pic': 'icon', title: 'The menu icon (in the full editor)', onclick: () => nav.editor('pics', { picKind: 'icon' }) },
          h('span', { class: 'bx' }, PokemonTab.iconCanvas(sp, 48)), h('span', {}, T('Menu icon'))) : ''));
  }

  // ---------- Find on the context pill: type a name or a number, Enter opens the first ----------
  function finder() {
    let first = 0;
    const inp = DataTable.find('', q => {
      q = q.trim().toLowerCase(); first = 0;
      if (!q) { Board.closeMenu(); return; }
      const hits = [];
      for (let s = 1; s < N() && hits.length < 12; s++) if (A().valid(s) && (name(s).toLowerCase().includes(q) || String(s) === q || String(A().dexNum(s)) === q)) hits.push(s);
      first = hits[0] || 0;
      Board.menu(inp, hits.length ? hits.map(s => ({ label: name(s), game: true, pic: PokemonTab.iconCanvas(s, 24), end: '#' + String(A().dexNum(s) || s).padStart(3, '0'), go: () => nav.go(s) })) : [], { focus: false });
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && first) { e.preventDefault(); Board.closeMenu(); nav.go(first); } });
    return inp;
  }

  // the room the frame's pills take: the top pills (and the context pill), the ladder at the bottom
  const pad = () => ({ t: parseFloat(getComputedStyle(document.body).getPropertyValue('--fr-top')) || 76, b: 64 });

  // draw the board of Pokémon sp in root. n: { go(sp), rerender(), editor(tab, o), table(), places(kind), placeButtons() }
  function render(root, sp, n) {
    nav = n;
    const keep = B && cur === sp && rom === App.rom ? B.state() : null;
    Board.closeMenu();
    Frame.context([...DataTable.viewSwitch('pokemon', { card: 'Board', icon: 'board' }), DataTable.dv(), finder(), DataTable.dv(), ...n.placeButtons()]);
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = Board.create(host, { pad }); cur = sp; rom = App.rom;
    // warnings pinned to the card that causes them
    const ws = A().warnings(sp, true), at = k => ws.filter(w => w.at === k).map(w => w.msg);
    const nd = node(sp); B.put(nd, 0, 0);
    const box = { x: 0, y: 0, w: nd.offsetWidth, h: nd.offsetHeight };
    const cBasics = basics(sp, at('basics')), cFam = family(sp, at('family')), cDex = dex(sp), cMoves = moves(sp, at('moves')), cApp = appears(sp), cPics = pictures(sp);
    const hs = el => { B.world.append(el); return el.offsetHeight + 18; };
    const startH = hs(cBasics) + hs(cFam), endH = hs(cMoves) + hs(cApp);
    B.column('start', startH <= endH ? [cBasics, cFam, cDex] : [cBasics, cFam], box);
    B.column('end', startH <= endH ? [cMoves, cApp] : [cMoves, cApp, cDex], box);
    B.row('below', [cPics], box);
    for (const c of [cBasics, cDex, cMoves, cApp, cPics]) B.link(c, nd);
    B.link(cFam, nd, 'relation', nd.style.getPropertyValue('--ring') || 'var(--acc)');
    B.view.append(Board.ladder([
      { name: 'Game', go: () => App.show('home') },
      { name: 'All Pokémon', title: T('Every Pokémon in a table'), go: () => n.table() },
      { name: 'Family', on: true },
      { name: 'Editor', title: T('Every field of this Pokémon'), go: () => n.editor() }], B));
    if (keep) B.setState(keep); else B.fit(null);
    if (refocus) { const k = refocus; refocus = null; openKey(k); }
  }
  // the ladder over the table and under the full editor (no board under them, so no − and +); on: the stop lit
  const fixedLadder = (n, on) => h('div', { class: 'bd-ladder-fixed' }, Board.ladder([
    { name: 'Game', go: () => App.show('home') }, { name: 'All Pokémon', on: on === 'All Pokémon', go: () => n.table() },
    { name: 'Family', title: on === 'All Pokémon' ? T('The board of the Pokémon you opened last') : '', go: () => n.board() },
    { name: 'Editor', on: on === 'Editor', go: () => n.editor() }], null));

  return { render, fixedLadder, get board() { return B; }, _test: { openKey } };
})();
