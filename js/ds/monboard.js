// Ember Studio DS: Cast › Pokémon as a board, one Pokémon (the 0.7 design, the GBA js/monboard.js; the "Family" stop
// of the ladder). The Pokémon is the node in the middle (its front picture, animated as in battle); round it Basics
// and the evolution line on the start side, Moves and "Appears in" on the end side, the pictures under it. Stats,
// abilities, catch rate, types, the name, the level moves and the evolution levels are edited in place, each change
// one Undo step named after the Pokémon. The rest (every field, TMs & HMs, the evolution methods) is in the Editor,
// the ladder's last stop: the Card of js/ds/app.js. Not here yet: the Pokédex card (the DS games keep it apart, not
// read yet), "Test in battle" (no battle test in DS).
// Loaded after js/ds/app.js and js/ds/monsboard.js: it takes over the Pokémon tab's Board view (Game · All Pokémon ·
// Family · Editor), the Table stays as it is, with the ladder under it.
'use strict';

const DSMonBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const G = () => DS.g;
  const ltr = s => '⁦' + s + '⁩';
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const p3 = n => String(n).padStart(3, '0');
  const CHEV = '<svg class="i" viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';
  const M = () => DSMonsBoard;

  const P = Board.keeper();
  let B = null, mode = 'all';                                   // 'all' | 'board' | 'editor'
  const name = sp => G().species[sp] || '#' + sp;
  const pic = (kind, ...a) => { try { const c = DSGfx[kind](...a); return c && !c.classList.contains('none') ? c : null; } catch (e) { console.error(e); return null; } };
  // an edit: one Undo step with the Pokémon's name, then the board drawn again (it keeps where it was looking)
  const edit = (sp, what, fn) => DS.step(T('Pokémon') + ' · ' + name(sp) + ': ' + what, fn, true);
  const numEdit = Board.numEdit, textEdit = Board.textEdit;

  // the frame's colour: the front picture's main bright colour (the GBA Board.ring, read from the DS picture)
  function ring(sp) {
    let m = null; try { m = DSGfx.mon(G(), sp); } catch (e) { return null; }
    if (!m) return null;
    const n = new Array(16).fill(0); for (let i = 0; i < m.px.length; i++) n[m.px[i]]++;
    let best = null, score = 0;
    for (let k = 1; k < 16; k++) {
      if (!n[k]) continue;
      const v = m.pal[k], r = v & 255, g = v >> 8 & 255, b = v >> 16 & 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510, s = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
      if (s < 0.35 || l < 0.28 || l > 0.8) continue;
      const sc = n[k] * s; if (sc > score) { score = sc; best = [r, g, b]; }
    }
    return best;
  }

  // ---------- the node: picture, name, number, types, buttons ----------
  function node(sp) {
    const g = G(), m = g.mon(sp), t1 = m.type1, t2 = m.type2, rg = ring(sp);
    const c = pic('monCanvas', sp, { size: 240 });
    const tile = h('div', { class: 'bd-tile' }, c || '');
    if (c) { try { DSGfx.player(c, ...DSGfx.animFrames(g, sp, {}), DSGfx.animation(g, sp, false), 3); } catch (e) { console.error(e); } }
    const bank = g.def.banks.species;
    const nm = textEdit('name', g.species[sp] || '', { cls: 'bd-name g', max: g.maxLen(bank), title: 'Click to rename',
      set: v => { const was = name(sp); edit(sp, Tf('Name {a}', { a: ltr(was + ' → ' + v.toUpperCase()) }), () => g.setLine(bank, sp, v.toUpperCase())); } });
    const ids = DS.monIds(), step = d => ids[(ids.indexOf(sp) + d + ids.length) % ids.length];
    const typeMenu = (el, slot) => Board.menu(el, [
      ...(slot === 1 ? [{ label: 'One type only', on: t1 === t2, go: () => t1 !== t2 && edit(sp, T('Types'), () => g.setMon(sp, 'type2', t1)) }, { sep: true }] : []),
      ...g.types.map((t, i) => t && i !== 9 ? { label: t, game: true, dot: TYPE_COLORS[i], on: slot ? t2 !== t1 && t2 === i : t1 === i,
        go: () => edit(sp, T('Types'), () => { if (slot) g.setMon(sp, 'type2', i); else { const single = t1 === t2; g.setMon(sp, 'type1', i); if (single) g.setMon(sp, 'type2', i); } }) } : null).filter(Boolean)]);
    const pill = (t, slot) => { const el = h('button', { class: 'bd-type', type: 'button', style: { background: TYPE_COLORS[t] || '#666' }, title: 'Change the type' }, txt(g.types[t] || '?'), svg(DOWN)); el.onclick = () => typeMenu(el, slot); return el; };
    const add2 = h('button', { class: 'bd-type add', type: 'button', title: 'Add a second type' }, Frame.icon('plus')); add2.onclick = () => typeMenu(add2, 1);
    const more = h('button', { class: 'bd-btn sq', type: 'button', title: 'More' }, '⋯');
    more.onclick = () => Board.menu(more, [{ label: 'Full editor', sub: T('every field, TMs & HMs, evolutions'), go: () => goMode('editor') }]);
    // History of this Pokémon: the steps named after it, here and in the full editor (a click goes back to one)
    const hist = h('button', { class: 'bd-btn', type: 'button', 'data-hist': sp, title: T('The changes to this Pokémon: click one to go back to it') }, Frame.icon('hist'), T('History of this Pokémon'));
    hist.onclick = () => {
      const all = g.steps(), now = g.undo.length, pre = T('Pokémon') + ' · ' + name(sp) + ': ';
      const mine = all.map((st, i) => ({ st, i })).filter(x => x.st.label.startsWith(pre));
      Board.menu(hist, mine.length ? mine.map(({ st, i }) => ({ label: st.label.slice(pre.length), game: true, sub: i >= now ? T('greyed: not in the game you see now') : '',
        end: new Date(st.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), on: i === now - 1, go: () => DS.goTo(i + 1) }))
        : [{ label: 'No changes to this Pokémon yet', go: () => {} }]);
    };
    const el = h('div', { class: 'bd-node', 'data-sp': sp },
      tile, h('div', { class: 'bd-nmrow' }, nm),
      h('div', { class: 'bd-idrow' },
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The one before', onclick: () => go(step(-1)) }, svg(CHEV)),
        h('span', { class: 'bd-dex' }, txt('#' + p3(sp))),
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The next one', onclick: () => go(step(1)) }, svg(CHEV)),
        pill(t1, 0), t2 !== t1 ? pill(t2, 1) : add2),
      h('div', { class: 'bd-acts' }, hist, more));
    if (rg) { el.style.setProperty('--ring', 'rgb(' + rg.join(',') + ')'); el.style.setProperty('--ring-rgb', rg.join(',')); }
    return el;
  }

  // ---------- Basics: stats edited in place (type, Tab, or drag the bar), total, abilities, catch rate ----------
  // what a total usually is, by the place in the family (all Pokémon of the game, kept per game)
  const avgKeep = new WeakMap();
  function averages() {
    const g = G(); if (avgKeep.has(g)) return avgKeep.get(g);
    const sum = {}, cnt = {};
    for (const s of DS.monIds()) { const k = stageOf(s), m = g.mon(s), t = m.hp + m.atk + m.def + m.spe + m.spa + m.spd; sum[k] = (sum[k] || 0) + t; cnt[k] = (cnt[k] || 0) + 1; }
    const out = {}; for (const k in sum) out[k] = Math.round(sum[k] / cnt[k] / 5) * 5;
    avgKeep.set(g, out); return out;
  }
  // '0' a first stage, '1' a second, '2' a third; 'f' when nothing comes after it
  function stageOf(sp) {
    let d = 0, s = sp; const seen = new Set([s]);
    for (let p = M().preEvo(s); p && !seen.has(p) && d < 3; p = M().preEvo(s)) { seen.add(p); s = p; d++; }
    return Math.min(d, 2) + (G().evolutions(sp).some(e => e.species >= 1 && e.species <= 493) ? '' : 'f');
  }
  function basics(sp) {
    const g = G(), m = g.mon(sp), ab = g.abilities;
    const rows = STATS.map(([k, n], i) => {
      const v = m[k], fill = h('i', { style: { width: Math.min(100, v / 2) + '%' } }), bar = h('div', { class: 'bd-bar', title: 'Drag to change' }, fill);
      const set = (c, o) => edit(sp, T(n) + ' ' + ltr(o + ' → ' + c), () => g.setMon(sp, k, c));
      const num = numEdit('stat' + i, v, { min: 1, max: 255, set, next: back => 'stat' + ((i + (back ? 5 : 1)) % 6) });
      dragBar(bar, fill, num, v, c => set(c, v));
      return h('div', { class: 'bd-stat' }, h('span', {}, T(n)), bar, num);
    });
    const st = stageOf(sp), avg = averages()[st], t = m.hp + m.atk + m.def + m.spe + m.spa + m.spd;
    const usual = avg ? Tf('≈{n} is usual for {what}', { n: avg, what: T(['a first stage', 'a second stage', 'a third stage'][+st[0]] + (st.endsWith('f') ? ' that does not evolve' : '')) }) : '';
    const abBtn = (key, none) => {
      const a = m[key], el = h('button', { class: 'bd-txt' + (a ? ' g' : ' dim'), type: 'button', title: 'Change the ability' }, a ? h('bdi', { dir: 'auto' }, txt(ab[a] || '#' + a)) : T(none));
      el.onclick = () => Board.menu(el, [
        ...(key === 'ab2' ? [{ label: 'None', on: !a, go: () => a && edit(sp, T('Abilities'), () => g.setMon(sp, 'ab2', 0)) }, { sep: true }] : []),
        ...ab.map((x, k) => k && x && !/^-+$/.test(x.trim()) ? { label: x, game: true, on: k === a, go: () => edit(sp, T('Abilities'), () => g.setMon(sp, key, k)) } : null).filter(Boolean)], { find: true });
      return el;
    };
    const cr = m.catch, hard = cr <= 3 ? 'like a legendary' : cr <= 75 ? 'hard to catch' : cr <= 150 ? 'medium' : cr <= 200 ? 'common' : 'very easy';
    return Board.card('Basics', '',
      ...rows,
      h('div', { class: 'bd-total' + (avg && Math.abs(t - avg) > 130 ? ' off' : '') }, h('span', {}, T('Total')), h('b', {}, txt(t)), h('small', {}, usual)),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Abilities')), abBtn('ab1', 'None'), h('span', { class: 'bd-sep' }, '·'), abBtn('ab2', 'None')),
      h('div', { class: 'bd-kv' }, h('span', {}, T('Catch rate')), h('small', {}, T(hard)),
        numEdit('cr', cr, { min: 1, max: 255, set: (c, o) => edit(sp, T('Catch rate') + ' ' + ltr(o + ' → ' + c), () => g.setMon(sp, 'catch', c)) })),
      h('button', { class: 'bd-more', type: 'button', onclick: () => goMode('editor') }, Frame.icon('plus'), T('More'), h('small', {}, T('growth, eggs, gender, EXP, held items'))));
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
  function moves(sp) {
    const g = G(), ls = g.learnset(sp), mv = g.moveNames, nMoves = g.moveCount;
    const info = m => { try { return m > 0 && m < nMoves ? g.move(m) : null; } catch (e) { return null; } };
    let drop = Math.max(0, ls.filter(x => x.level === 1).length - 4);   // the game keeps the last 4 moves of level 1
    const save = (what, list) => edit(sp, T('Moves') + ': ' + what, () => g.setLearnset(sp, list));
    const pick = (el, curMove, done) => Board.menu(el, mv.map((n, m) => m && m < nMoves && n && !/^-+$/.test(n.trim()) ? (() => { const i = info(m); return { label: n, game: true, dot: i ? TYPE_COLORS[i.type] : null, end: i && i.power > 1 ? i.power : '', on: m === curMove, go: () => done(m) }; })() : null).filter(Boolean), { find: true });
    const rows = ls.map((x, i) => {
      const inf = info(x.move), dropped = x.level === 1 && drop-- > 0;
      const lv = numEdit('mv' + i, x.level, { min: 1, max: 100, cls: 'lv', set: c => { const l = ls.map(y => ({ ...y })); l[i].level = c; save(ltr(mv[x.move] + ' ' + T('Lv') + ' ' + x.level + ' → ' + c), l); },
        next: back => 'mv' + ((i + (back ? ls.length - 1 : 1)) % ls.length) });
      const nmb = h('button', { class: 'bd-txt mn g', type: 'button', title: 'Change the move' }, h('bdi', { dir: 'auto' }, txt(mv[x.move] || '#' + x.move)));
      nmb.onclick = () => pick(nmb, x.move, v => { const l = ls.map(y => ({ ...y })); l[i].move = v; save(ltr(mv[x.move] + ' → ' + mv[v]), l); });
      return h('div', { class: 'bd-mv' + (dropped ? ' bd-drop' : ''), title: dropped ? T('The game keeps only the last 4 moves of level 1: this one is dropped') : '' },
        lv, nmb, inf ? h('span', { class: 'bd-tp', style: { background: TYPE_COLORS[inf.type] || '#666' } }, txt(g.types[inf.type] || '?')) : h('span'),
        h('span', { class: 'bd-pw' }, txt(inf && inf.power > 1 ? inf.power : '—')),
        h('button', { class: 'bd-x', type: 'button', title: 'Remove', onclick: () => save(Tf('{move} removed', { move: mv[x.move] }), ls.filter((y, k) => k !== i)) }, Frame.icon('x')));
    });
    const add = h('button', { class: 'bd-add', type: 'button' }, Frame.icon('plus'), T('Add a move'));
    add.onclick = () => pick(add, 0, v => {
      const lvl = ls.length ? Math.min(100, ls[ls.length - 1].level) : 1;
      Board.next('mv' + ls.length);                                   // the new move is the last one: its level opens to be typed
      save(Tf('{move} added', { move: mv[v] }), [...ls, { level: lvl, move: v }]);
    });
    const tms = g.mon(sp).tm.filter(k => k < 100).length;            // 92 TMs and 8 HMs
    return Board.card('Moves', Tf('{n} by level', { n: ls.length }),
      ls.length ? h('div', { class: 'bd-scroll' }, ...rows) : h('div', { class: 'bd-empty' }, T('No moves by level.')),
      h('div', { class: 'bd-foot' }, add, h('button', { class: 'bd-link', type: 'button', onclick: () => goMode('editor') }, h('b', {}, txt(tms)), ' ', T('TMs and HMs'), svg(CHEV))));
  }

  // ---------- the evolution line as one flow; a level is typed in its pill, a member opens its own board ----------
  function family(sp) {
    const g = G(), ok = s => s >= 1 && s <= 493;
    let root = sp; const up = new Set([sp]);
    for (let k = 0; k < 4; k++) { const p = M().preEvo(root); if (!p || up.has(p)) break; up.add(p); root = p; }
    const seen = new Set();
    const member = s => h('button', { class: 'bd-mem' + (s === sp ? ' on' : ''), type: 'button', 'data-sp': s, title: s === sp ? '' : T('Open its board'), onclick: () => { if (s !== sp) go(s); } },
      h('span', { class: 'bx' }, pic('monCanvas', s, { size: 64 }) || ''), h('bdi', { dir: 'auto', class: 'g' }, txt(name(s))));
    const arrow = (s, e, k) => {
      let p;
      if (M().LEVEL.includes(e.method)) p = numEdit('evo' + s + '_' + k, e.param, { min: 1, max: 100, cls: 'bd-lv', fmt: v => T('Lv') + ' ' + v + M().qual(e),
        parse: raw => Math.round(+raw.replace(/[^\d]/g, '')), title: 'The level it evolves at',
        set: (c, o) => edit(s, Tf('evolves at level {a}', { a: ltr(o + ' → ' + c) }), () => { const l = g.evolutions(s); l[k].param = c; g.setEvolutions(s, l); }) });
      else p = h('button', { class: 'bd-lv other', type: 'button', title: T((DSGame.EVO[e.method] || ['?'])[0]), onclick: () => goMode('editor', s) }, txt(M().short(e)));
      return h('span', { class: 'bd-ar' }, h('i', { class: 'ln' }), p, h('i', { class: 'ln' }), svg(CHEV));
    };
    function tree(s, depth) {
      seen.add(s);
      const el = h('div', { class: 'bd-fam-n' }, member(s));
      const kids = depth < 4 ? g.evolutions(s).map((e, k) => ({ e, k })).filter(({ e }) => ok(e.species) && !seen.has(e.species)) : [];
      if (kids.length) {
        const col = h('div', { class: 'bd-fam-k' });
        for (const { e, k } of kids) if (!seen.has(e.species)) col.append(h('div', { class: 'bd-fam-e' }, arrow(s, e, k), tree(e.species, depth + 1)));
        el.append(col);
      }
      return el;
    }
    const line = tree(root, 0), alone = !line.querySelector('.bd-fam-k'), many = [...line.querySelectorAll('.bd-fam-k')].some(k => k.children.length > 2);
    return h('div', { class: 'bd-fam' + (many ? ' many' : '') },
      h('div', { class: 'bd-fam-line' }, line,
        alone ? h('button', { class: 'bd-add dashed', type: 'button', onclick: () => goMode('editor') }, Frame.icon('plus'), T('Add an evolution')) : ''),
      h('div', { class: 'bd-cap' }, T(alone ? 'Does not evolve' : 'Evolution line')));
  }

  // ---------- Appears in: the wild areas and the trainers that have it ----------
  const usedKeep = new WeakMap();
  // per game state: species -> { areas: [area numbers], trainers: [trainer numbers] } (read again after any change)
  function uses() {
    const g = G(), last = g.undo[g.undo.length - 1], k = g.undo.length + ':' + (last ? last.at + last.label : ''), old = usedKeep.get(g);
    if (old && old.k === k) return old.m;
    const m = new Map(), at = sp => { let u = m.get(sp); if (!u) m.set(sp, u = { areas: [], trainers: [] }); return u; };
    for (let a = 0; a < g.encCount; a++) {
      let e; try { e = g.encounters(a); } catch (err) { continue; }
      const here = new Set(); for (const gr of e.groups) for (const s of gr.slots) if (s.species) here.add(s.species);
      for (const s of here) at(s).areas.push(a);
    }
    for (let t = 1; t < g.trainerCount; t++) {
      let tr; try { tr = g.trainer(t); } catch (err) { continue; }
      for (const s of new Set(tr.team.map(x => x.species))) at(s).trainers.push(t);
    }
    usedKeep.set(g, { k, m });
    return m;
  }
  function appears(sp) {
    const g = G(), u = uses().get(sp) || { areas: [], trainers: [] }, names = g.areaNames ? g.areaNames() : null;
    const places = names ? [...new Set(u.areas.flatMap(a => names.get(a) || []))] : [];
    const pre = M().preEvo(sp), how = pre ? g.evolutions(pre).find(e => e.species === sp) : null;
    const row = (label, n, go) => h('button', { class: 'bd-kv bd-go', type: 'button', onclick: go }, h('span', {}, T(label)), h('b', {}, txt(n)), svg(CHEV));
    const trRow = row('Trainers', u.trainers.length, e => {
      if (!u.trainers.length) return;
      Board.menu(e.currentTarget, u.trainers.map(t => ({ label: (g.trClasses[g.trainer(t).cls] || '') + ' ' + (g.trainerName(t) || ''), end: '#' + t, go: () => DS.open('trainers', t) })), { find: u.trainers.length > 12 });
    });
    return Board.card('Appears in', '',
      h('div', { class: 'bd-say' },
        u.areas.length ? h('span', {}, places.length ? [Tf('In the wild in {n} places', { n: places.length }) + ': ', h('bdi', { dir: 'auto', class: 'g' }, txt(places.slice(0, 3).join(', ') + (places.length > 3 ? '…' : '')))]
          : u.areas.length === 1 ? T('In the wild in 1 area') : Tf('In the wild in {n} areas', { n: u.areas.length })) : h('span', {}, T('Not in the wild.')),
        how ? h('span', {}, ' ', T('Evolves from'), ' ', h('bdi', { dir: 'auto', class: 'g' }, txt(name(pre))), ' ', M().LEVEL.includes(how.method) ? Tf('at level {n}', { n: how.param }) : txt(M().short(how))) : ''),
      row('Wild areas', u.areas.length, () => { DS.sel.wild = u.areas[0] || DS.sel.wild; DS.show('wild'); }),
      trRow);
  }

  // ---------- Pictures: the four battle pictures, the icon, and (HeartGold / SoulSilver) the Pokémon following you ----------
  // a battle picture or the menu icon opens the pixel workbench on it (js/ds/monpix.js, as 0.7); the follower the Editor
  function pictures(sp) {
    const g = G(), pix = typeof DSMonPix !== 'undefined';
    const cell = (c, label, o) => {
      const k = o && pix ? (o.back ? 'back' : 'front') + (o.shiny ? 'S' : '') : null;
      const ic = !o && pix && label === 'Menu icon', fo = !o && pix && label === 'Following' && fid != null;
      return h('button', { class: 'bd-pic', type: 'button', 'data-pic': k || (ic ? 'icon' : fo ? 'follow' : ''), title: T(k || ic || fo ? 'Draw on it in the workbench' : 'In the Editor: every picture, its animation, Save as PNG'),
        onclick: () => { if (k) { DSMonPix.open(sp, k); return; } if (ic) { DSMonPix.openIcon(sp); return; }
          if (fo) { DSMonPix.openSprite(fid, { back: 'Pokémon', area: 'Pokémon', name: (g.species[sp] || '#' + sp) + ' (following)', onClose: () => DS.show('pokemon') }); return; }
          if (o) Object.assign(DSGfx.view, o); goMode('editor'); } }, h('span', { class: 'bx' }, c || ''), h('span', {}, T(label)));
    };
    // six pictures (with the follower) in the width of 0.7's five: smaller cells
    let fid = null; try { fid = g.key !== 'pt' ? DSGfx.followerId(g, sp) : null; } catch (e) { console.error(e); }
    const follow = fid != null ? pic('owCanvas', fid, { size: 52 }) : null, px = follow ? 52 : 64;
    const big = o => pic('monCanvas', sp, Object.assign({ size: px }, o));
    return Board.card('Pictures', pix ? h('button', { class: 'bd-link', type: 'button', onclick: () => DSMonPix.open(sp, 'front') }, T('Pixel editor'), svg(CHEV)) : '',
      h('div', { class: 'bd-pics' + (follow ? ' ds-six' : '') },
        cell(big({}), 'Front', { back: false, shiny: false }), cell(big({ back: true }), 'Back', { back: true, shiny: false }),
        cell(big({ shiny: true }), 'Shiny front', { back: false, shiny: true }), cell(big({ back: true, shiny: true }), 'Shiny back', { back: true, shiny: true }),
        cell(pic('iconCanvas', sp, follow ? 40 : 48), 'Menu icon'),
        follow ? cell(follow, 'Following') : ''));
  }

  // ---------- Find on the context pill: type a name or a number, Enter opens the first ----------
  function finder() {
    let first = 0;
    const inp = DataTable.find('', q => {
      q = q.trim().toLowerCase(); first = 0;
      if (!q) { Board.closeMenu(); return; }
      const hits = [];
      for (const s of DS.monIds()) { if (hits.length >= 12) break; if (name(s).toLowerCase().includes(q) || String(s) === q || p3(s) === q) hits.push(s); }
      first = hits[0] || 0;
      Board.menu(inp, hits.map(s => ({ label: name(s), game: true, pic: pic('iconCanvas', s, 24), end: '#' + p3(s), go: () => go(s) })), { focus: false });
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && first) { e.preventDefault(); Board.closeMenu(); go(first); } });
    return inp;
  }

  // ---------- Pokédex: category and entry edited in place, height and weight as the Pokédex prints them ----------
  function dex(sp) {
    const g = G(), d = typeof DSDex !== 'undefined' ? DSDex.read(g, sp) : null;
    if (!d) return Board.card('Pokédex', '', h('div', { class: 'bd-empty' }, T('No Pokédex page for this Pokémon.')));
    const L = DSDex.limits(g);
    const fixed = (label, text, v, unit) => h('div', { title: T('As the Pokédex prints it (read only here)') }, h('small', {}, T(label)),
      h('span', { class: 'bd-dexv' }, h('bdi', { dir: 'ltr' }, txt(text)), v != null ? h('small', {}, ltr((v / 10).toFixed(1) + ' ' + unit)) : ''));
    return Board.card('Pokédex', Tf('No. {n}', { n: p3(sp) }) + (d.form ? ' · ' + T(d.form) : ''),
      h('div', { class: 'bd-dexrow' },
        h('div', {}, h('small', {}, T('Category')), textEdit('cat', d.cat, { cls: 'g', max: L.cat, title: 'Click to change',
          set: v => edit(sp, T('Category') + ' ' + ltr(d.cat + ' → ' + v), () => DSDex.setCategory(g, sp, v)) })),
        fixed('Height', d.height, d.dm, 'm'), fixed('Weight', d.weight, d.hg, 'kg')),
      textEdit('desc', d.entry, { cls: 'bd-desc', lines: L.lines, title: Tf('Click to change (Ctrl+Enter keeps it). {n} lines of {w} letters at most', { n: L.lines, w: L.width }),
        set: v => edit(sp, T('Pokédex entry'), () => DSDex.setEntry(g, sp, v)) }));
  }

  // ---------- the board of one Pokémon ----------
  function render(root, sp) {
    const g = G(), ids = DS.monIds();
    if (!ids.includes(sp)) sp = ids[0];
    DS.sel.pokemon = sp;
    Board.closeMenu();
    DSFrame.context([...viewSeg(), DataTable.dv(), finder(), ...M().placeButtons()]);
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, g.name + ':' + sp);
    const nd = node(sp); B.put(nd, 0, 0);
    const box = { x: 0, y: 0, w: nd.offsetWidth, h: nd.offsetHeight };
    const cBasics = basics(sp), cFam = family(sp), cDex = dex(sp), cMoves = moves(sp), cApp = appears(sp), cPics = pictures(sp);
    // the Pokédex card goes under the shorter column (as 0.7)
    const hs = el => { B.world.append(el); return el.offsetHeight + 18; };
    const startH = hs(cBasics) + hs(cFam), endH = hs(cMoves) + hs(cApp);
    B.column('start', startH <= endH ? [cBasics, cFam, cDex] : [cBasics, cFam], box);
    B.column('end', startH <= endH ? [cMoves, cApp] : [cMoves, cApp, cDex], box);
    B.row('below', [cPics], box);
    for (const c of [cBasics, cDex, cMoves, cApp, cPics]) B.link(c, nd);
    B.link(cFam, nd, 'relation', nd.style.getPropertyValue('--ring') || 'var(--acc)');
    B.view.append(Board.ladder(steps('board'), B));
    Board.show(B);
  }

  // ---------- the ladder: Game · All Pokémon · Family · Editor ----------
  function goMode(m, sp) { mode = m; if (sp) DS.sel.pokemon = sp; DS.view('pokemon'); DS.views.pokemon = 'card'; delete DS.peekView.pokemon; DS.show('pokemon'); }
  function go(sp) { DS.sel.pokemon = sp; goMode('board'); }
  const steps = on => [
    { name: 'Game', go: () => DS.show('home') },
    { name: 'All Pokémon', on: on === 'all', title: on === 'all' ? '' : T('Every Pokémon of the game, in families'), go: () => goMode('all') },
    { name: 'Family', on: on === 'board', title: on === 'board' ? '' : T('The board of the Pokémon you opened last'), go: () => goMode('board') },
    { name: 'Editor', on: on === 'editor', title: on === 'editor' ? '' : T('Every field of the Pokémon you opened last'), go: () => goMode('editor') }];
  // the ladder over the table and under the full editor (no board under them, so no − and +)
  const fixedLadder = on => h('div', { class: 'bd-ladder-fixed' }, Board.ladder(steps(on), null));
  function viewSeg() {
    const v = DS.view('pokemon'), set = to => {
      delete DS.peekView.pokemon; DS.views.pokemon = to;
      try { localStorage.setItem(VIEWS_KEY, JSON.stringify(DS.views)); } catch (e) { /* private mode */ }
      DS.show('pokemon');
    };
    return [h('span', { class: 'lab' }, T('View')), h('div', { class: 'seg' },
      h('button', { class: v === 'card' ? 'on' : '', title: 'All Pokémon in families, one Pokémon with everything round it', onclick: () => set('card') }, Frame.icon('board'), T('Board')),
      h('button', { class: v === 'table' ? 'on' : '', title: 'All of them in rows: compare, sort, change many at once', onclick: () => set('table') }, Frame.icon('table'), T('Table')))];
  }

  // ---------- into the DS app (loaded after js/ds/app.js and js/ds/monsboard.js) ----------
  const old = DS.screens.pokemon, oldSwitch = DS.viewSwitch, oldOpen = DS.open, oldView = DS.view;
  // the Pokémon open on the board, as 0.7 (the other places keep the table first)
  DS.view = function (p) { const v = oldView.call(this, p); return p === 'pokemon' && !this.peekView.pokemon && !(this.views && this.views.pokemon) ? 'card' : v; };
  DS.screens.pokemon = function (root) {
    if (this.view('pokemon') === 'table') { old.call(this, root); root.append(fixedLadder('all')); return; }
    if (mode === 'editor' || this.peekView.pokemon) { old.call(this, root); root.append(fixedLadder('editor')); return; }
    if (mode === 'all') { M().render(root, { go, steps, viewSeg }); return; }
    render(root, this.sel.pokemon);
  };
  DS.viewSwitch = function (p) { return p === 'pokemon' ? viewSeg() : oldSwitch.call(this, p); };
  // a Pokémon opened from elsewhere (a table name, Search, a trainer's team) opens on its board
  DS.open = function (place, id) {
    if (place !== 'pokemon') return oldOpen.call(this, place, id);
    this.view('pokemon');                               // reads the kept views (this.views is null until then)
    this.sel.pokemon = id; mode = 'board'; delete this.peekView.pokemon; this.views.pokemon = 'card'; this.show('pokemon'); scrollTo(0, 0);
  };

  return { render, go, steps, viewSeg, get board() { return B; }, get mode() { return mode; } };
})();
