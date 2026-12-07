// Story › Story as a board (spec 6, b6): the chapters of the game along the top, the beats of the open chapter on a
// line in the order they happen, and the beat you look at as the node on that line. Under it, its cards: where it
// happens and what it comes after (and how the game decides), what happens (the Pokémon, items and battles it gives,
// edited in place; skipping it; your own steps after it) and what is said (each line typed in place, measured against
// the message box). Every change is one History step named after the beat; skipping a beat puts the story into the
// game in the same step. The screen of before (the journey, the timeline, by place, the flowchart, your own chapters
// and characters) is the ladder's last stop, Editor.
'use strict';

const StoryBoard = (() => {
  const txt = s => document.createTextNode(s == null ? '' : String(s));
  const A = () => StoryTab._api, R = () => App.rom, G = () => App.game, L = () => App.getLists(), PA = () => PokemonTab._api;
  const ltr = s => '⁦' + s + '⁩';
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };
  const CHEV = '<svg class="i" viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
  const DOWN = '<svg class="i" viewBox="0 0 16 16"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';
  const KIND = { obj: 'Talking to someone', bg: 'Reading a sign', coord: 'Stepping on a spot', frame: 'Arriving on the map (a scene)', warpin: 'Arriving on the map' };
  const GAP = 46;                                            // the room between two beats on the line

  const P = Board.keeper();
  let B = null, nav = null, M = null, cur = null, filter = 'main', curIndex = -1, curLabel = null, skipSet = new Set(), focusLine = null, names = null;
  const mon = sp => L().species[sp] || '#' + sp, itName = i => L().items[i] || '#' + i;
  const mapName = (g, n) => { try { return Game.mapName(R(), G(), R().u8[G().mapGroups[g][n] + 20]); } catch (e) { return g + '.' + n; } };
  const first = b => b.events.slice().sort((x, y) => x.depth - y.depth)[0];
  const selOf = e0 => ['obj', 'bg', 'coord'].includes(e0.kind) ? { kind: e0.kind, i: e0.places[0].i } : null;
  const scaled = (cv, w, hh) => { const c = h('canvas', { width: cv.width, height: cv.height, class: 'pixel' }); c.getContext('2d').drawImage(cv, 0, 0); c.style.width = w + 'px'; c.style.height = (hh || w) + 'px'; return c; };
  const sw = (on, key, title, go) => h('button', { class: 'bd-sw' + (on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(on), 'data-sw': key, title, onclick: go });

  // a beat as History names it: its title, with the map when another beat has the same title (and a number on the same map)
  function label(b) {
    if (!names || names.m !== M) {
      const byT = new Map();
      for (const x of M.timeline) { if (!byT.has(x.title)) byT.set(x.title, []); byT.get(x.title).push(x); }
      names = { m: M, byT };
    }
    const same = names.byT.get(b.title) || [b];
    if (same.length < 2) return b.title;
    const here = same.filter(x => x.g === b.g && x.n === b.n);
    return b.title + ' · ' + mapName(b.g, b.n) + (here.length > 1 ? ' #' + (here.indexOf(b) + 1) : '');
  }
  const prefix = b => 'Story · ' + label(b);
  function edit(what, fn) {
    try { History.step(prefix(cur) + ': ' + what, fn); } catch (e) { toast(e.message, 'err'); }
    nav.rerender();
  }

  // ---------- what a beat is ----------
  // the same gift found on several paths of the script is one alternative (as the editor shows them)
  function alternatives(b) {
    const out = [], keys = new Set();
    for (const e of b.events) {
      const k = e.gives.map(x => x.k + x.at + ':' + (x.sp || x.item)).concat(e.battles.map(x => x.k + (x.id || x.sp))).join(',');
      if (!keys.has(k)) { keys.add(k); out.push(e); }
    }
    return out;
  }
  // in one word, for its card on the line
  function sort(b) {
    const ev = b.events;
    if (ev.some(e => e.battles.some(x => x.k === 'trainer'))) return 'Battle';
    if (ev.some(e => e.battles.length)) return 'Wild battle';
    if (ev.some(e => e.gives.length)) return 'Gift';
    if (ev.some(e => e.acts.some(a => a.k === 'answer'))) return 'Choice';
    const k = ev[0].kind; return k === 'frame' || k === 'warpin' ? 'Scene' : k === 'coord' ? 'A spot' : k === 'bg' ? 'Sign' : 'Talk';
  }
  const mineAfter = b => A().story().chapters.map((ch, ci) => ({ ch, ci })).filter(x => x.ch.anchor === b.id);
  const shown = b => filter === 'all' || b.main || b === cur || skipSet.has(b.id);
  const visible = () => M.timeline.filter(shown);

  function pickMon(el, v, go) {
    const items = [];
    for (let s = 1; s < App.game.speciesCount; s++) if (PA().valid(s)) items.push({ label: mon(s), game: true, end: '#' + String(PA().dexNum(s) || s).padStart(3, '0'), find: mon(s) + ' ' + s, on: s === v, go: () => s !== v && go(s) });
    Board.menu(el, items, { find: true });
  }
  function pickItem(el, v, go) {
    const items = L().items;
    Board.menu(el, items.map((x, i) => i && x && !/^\?+$/.test(x.trim()) ? { label: x, game: true, pic: ItemsTab._api.icon(i), on: i === v, go: () => i !== v && go(i) } : null).filter(Boolean), { find: true });
  }
  function monIcon(sp) {
    try { const ic = PA().icon(sp); if (ic) return PA().spriteCanvas(ic.px, ic.pal, 32, 32, 1); } catch (e) { /* no icon */ }
    return h('span');
  }

  // ---------- the chapters, along the top ----------
  function strip() {
    const vis = visible(), ci0 = cur.chapter;
    const list = M.chapters.map((c, ci) => ({ c, ci, n: vis.filter(b => b.chapter === ci).length })).filter(x => x.n);
    const k0 = list.findIndex(x => x.ci === ci0);
    const el = h('div', { class: 'bd-chs' });
    list.forEach((x, k) => {
      const wide = Math.abs(k - k0) <= 2, on = x.ci === ci0;   // the open chapter and two on each side by name, the others by number
      if (k) el.append(h('span', { class: 'bd-ch-ar' }, svg(CHEV)));
      el.append(h('button', { class: 'bd-ch' + (on ? ' on' : '') + (wide ? '' : ' dot'), type: 'button', 'data-ch': x.ci, title: x.c.title,
        onclick: () => { if (!on) nav.go(vis.find(b => b.chapter === x.ci).id); } },
        h('span', { class: 'no' }, txt(x.ci + 1)), wide ? h('bdi', { dir: 'auto', class: 't' }, txt(x.c.title)) : '', wide ? h('small', {}, txt(x.n)) : ''));
    });
    // your own story: the chapters that are not tied to a moment of the game
    const s = A().story(), free = s.chapters.filter(ch => !(ch.anchor && M.beats.some(b => b.id === ch.anchor)));
    el.append(h('button', { class: 'bd-ch mine', type: 'button', 'data-ch': 'mine', title: T('Your own chapters, in the full editor'), onclick: () => nav.editor() },
      Frame.icon('plus'), h('span', { class: 't' }, T('Your story')), h('small', {}, txt(free.reduce((a, ch) => a + ch.steps.length, 0)))));
    return el;
  }

  // ---------- the beats on the line ----------
  function beatCard(b) {
    const n = alternatives(b).length, mine = mineAfter(b).reduce((a, x) => a + x.ch.steps.length, 0), sk = skipSet.has(b.id);
    return h('button', { class: 'bd-beat' + (sk ? ' skipped' : '') + (b.main ? '' : ' side'), type: 'button', 'data-beat': b.id, title: T(KIND[b.events[0].kind] || ''), onclick: () => nav.go(b.id) },
      h('span', { class: 'k' }, txt(T(sort(b))), n > 1 ? h('small', {}, txt('×' + n)) : ''),
      h('bdi', { dir: 'auto', class: 't' }, txt(b.title)),
      sk ? h('span', { class: 'tag' }, T('skipped')) : mine ? h('span', { class: 'tag mine' }, txt(Tf('then {n} of your steps', { n: mine }))) : '');
  }
  const plus = b => h('button', { class: 'bd-plus', type: 'button', title: T('Add your own step right after this moment'), 'data-after': b.id, onclick: () => nav.addAfter(b) }, Frame.icon('plus'));
  function moreBtn(list, lbl) {
    const el = h('button', { class: 'bd-beat-more', type: 'button' }, txt(lbl));
    el.onclick = () => Board.menu(el, list.map(b => ({ label: b.title, game: true, sub: mapName(b.g, b.n), go: () => nav.go(b.id) })), { find: true });
    return el;
  }

  // ---------- the node: who or what you meet, what kind of moment, its name ----------
  function picture(b) {
    const r = R(), e0 = first(b);
    try {
      if (e0.kind === 'obj') {
        const evs = MapsTab.api.readEvents(r.ptr(G().mapGroups[b.g][b.n] + 4)), o = evs.obj[e0.places[0].i], cv = o && Objects.sprite(r.u8[o.off + 1], 'down');
        if (cv) return scaled(cv, cv.width * 4, cv.height * 4);
      }
      const tr = b.events.flatMap(e => e.battles).find(x => x.k === 'trainer');
      if (tr) { const TA = TrainersTab._api, cv = TA.picCanvas(r.u8[TA.base(tr.id) + 3]); if (cv) return scaled(cv, 128); }
      const gm = b.events.flatMap(e => e.gives).find(x => x.k === 'mon');
      if (gm) { const p = PA().picture(gm.sp, 'front', false); if (p) return PA().spriteCanvas(p.px, p.pal, 64, 64, 2); }
      const gi = b.events.flatMap(e => e.gives).find(x => x.k === 'item');
      if (gi) return ItemsTab._api.icon(gi.item, 4);
    } catch (e) { /* nothing to show */ }
    return h('span', { class: 'bd-bglyph' }, txt(StoryView.icon(b)));
  }
  function node(b) {
    const vis = visible(), i = vis.indexOf(b), inCh = vis.filter(x => x.chapter === b.chapter), e0 = first(b);
    const more = h('button', { class: 'bd-btn sq', type: 'button', title: 'More' }, '⋯');
    more.onclick = () => Board.menu(more, [
      { label: 'Full editor', sub: T('the journey, the timeline, by place, the flowchart'), go: () => nav.editor() },
      { label: 'Show on the map', go: () => MapsTab.api.open(b.g, b.n, selOf(e0)) },
      { label: 'Add your own step after it', go: () => nav.addAfter(b) }]);
    return h('div', { class: 'bd-node bd-bnode', 'data-beat': b.id },
      h('div', { class: 'bd-tile bd-btile' }, picture(b)),
      h('div', { class: 'bd-bkind' }, txt(T(KIND[e0.kind] || '')), txt(' · '), h('bdi', { dir: 'auto' }, txt(mapName(b.g, b.n)))),
      h('div', { class: 'bd-btitle' }, h('bdi', { dir: 'auto' }, txt(b.title))),
      h('div', { class: 'bd-idrow' },
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The one before', disabled: i <= 0, onclick: () => nav.go(vis[i - 1].id) }, svg(CHEV)),
        h('span', { class: 'bd-dex' }, txt(Tf('{n} of {all} in this chapter', { n: inCh.indexOf(b) + 1, all: inCh.length }))),
        h('button', { class: 'bd-step-btn', type: 'button', title: 'The next one', disabled: i >= vis.length - 1, onclick: () => nav.go(vis[i + 1].id) }, svg(CHEV))),
      h('div', { class: 'bd-acts' },
        h('button', { class: 'bd-btn', type: 'button', title: T('Starts the game at a spot you pick, right before this moment'), onclick: () => nav.test(b) }, Frame.icon('play'), T('Test from here')),
        h('button', { class: 'bd-btn', type: 'button', onclick: () => Frame.historyOf(prefix(b), label(b)) }, Frame.icon('hist'), T('History of this beat')),
        more));
  }

  // ---------- Where it happens, what comes before it, how the game decides ----------
  function whereCard(b) {
    const e0 = first(b), pin = () => App.navIcon ? h('span', { class: 'nav-ic' }, App.navIcon('maps')) : '';
    const before = b.after.map(id => M.beats.find(x => x.id === id)).filter(Boolean);
    const alts = alternatives(b), e = alts[0];
    const conds = [...new Set(e.conds.map(c => StoryView.condText(c, M, b)).filter(Boolean))], effs = [...new Set(alts.flatMap(x => x.eff.map(StoryView.effText)))];
    return Board.card('Where it happens', '',
      h('div', { class: 'bd-chips', style: { marginTop: 0 } }, Board.chip(mapName(b.g, b.n), () => MapsTab.api.open(b.g, b.n, selOf(e0)), pin())),
      h('div', { class: 'bd-say', style: { margin: '8px 0 0' } }, txt(T(KIND[e0.kind] || '') + ' · '), h('bdi', { dir: 'auto' }, txt(M.chapters[b.chapter].title))),
      before.length ? h('div', { class: 'bd-after' }, h('div', { class: 'bd-cap' }, T('Happens after')),
        h('div', { class: 'bd-chips' }, ...before.slice(0, 4).map(x => Board.chip(x.title, () => nav.go(x.id))))) : '',
      h('details', { class: 'bd-tech' }, h('summary', {}, T('How the game decides (flags and variables)')),
        h('div', {}, h('b', {}, T('It can happen when') + ': '), txt(conds.length ? conds.join(' · ') : T('always'))),
        h('div', {}, h('b', {}, T('It changes') + ': '), txt(effs.join(' · ') || '—')),
        h('div', { class: 'bd-cap' }, txt(T('Script') + ' 0x' + (e.entry >>> 0).toString(16).toUpperCase()))));
  }

  // ---------- What happens: what it gives, who you battle; skip it; your own steps after it ----------
  function give(x, k, j) {
    if (x.k === 'mon' && x.at >= 0) {
      const sp = h('button', { class: 'bd-txt g', type: 'button', 'data-pick': 'g' + k + '_' + j, title: 'Change the Pokémon' }, h('bdi', { dir: 'auto' }, txt(mon(x.sp))), svg(DOWN));
      sp.onclick = () => pickMon(sp, x.sp, v => edit(T('Gives') + ' ' + ltr(mon(x.sp) + ' → ' + mon(v)), () => R().w16(x.at, v)));
      const lv = x.lvlAt >= 0 ? Board.numEdit('glv' + k + '_' + j, x.lvl, { min: 1, max: 100, title: 'The level',
        set: (c, o) => edit(mon(x.sp) + ' ' + T('Lv') + ' ' + ltr(o + ' → ' + c), () => R().w8(x.lvlAt, c)) }) : txt(x.lvl);
      return h('div', { class: 'bd-hp' }, h('span', { class: 'ic' }, monIcon(x.sp)), h('span', { class: 'w' }, T('Gives')), sp, h('span', { class: 'lv' }, T('Lv'), lv));
    }
    if (x.k === 'item' && x.at >= 0) {
      const it = h('button', { class: 'bd-txt g', type: 'button', 'data-pick': 'g' + k + '_' + j, title: 'Change the item' }, h('bdi', { dir: 'auto' }, txt(itName(x.item))), svg(DOWN));
      it.onclick = () => pickItem(it, x.item, v => edit(T('Gives') + ' ' + ltr(itName(x.item) + ' → ' + itName(v)), () => R().w16(x.at, v)));
      const q = x.qtyAt >= 0 ? Board.numEdit('gq' + k + '_' + j, x.qty, { min: 1, max: 99, title: 'How many',
        set: (c, o) => edit(itName(x.item) + ' ' + ltr('×' + o + ' → ×' + c), () => R().w16(x.qtyAt, c)) }) : null;
      return h('div', { class: 'bd-hp' }, h('span', { class: 'ic' }, ItemsTab._api.icon(x.item)), h('span', { class: 'w' }, T(x.found ? 'Found' : 'Gives')), it, q ? h('span', { class: 'lv' }, '×', q) : '');
    }
    return h('div', { class: 'bd-hp' }, h('span', { class: 'ic' }, x.k === 'item' ? ItemsTab._api.icon(x.item) : monIcon(x.sp)), h('span', { class: 'w' }, T('Gives')),
      h('bdi', { dir: 'auto', class: 'g' }, txt(x.k === 'item' ? itName(x.item) : mon(x.sp))));
  }
  function battle(x, k, j) {
    if (x.k === 'trainer') {
      const t = Objects.trainer(x.id);
      return h('div', { class: 'bd-hp tr' }, h('span', { class: 'w' }, T('Battle')),
        Board.chip(t ? TrainersTab.plain(x.id) : '#' + x.id, () => { TrainersTab.select(x.id); App.show('trainers'); }),
        t && t.team.length ? h('small', { class: 'tm' }, h('bdi', { dir: 'auto' }, txt(t.team.map(p => mon(p.sp) + ' ' + p.lvl).join(', ')))) : '');
    }
    const sp = h('button', { class: 'bd-txt g', type: 'button', 'data-pick': 'w' + k + '_' + j, title: 'Change the Pokémon' }, h('bdi', { dir: 'auto' }, txt(mon(x.sp))), svg(DOWN));
    sp.onclick = () => pickMon(sp, x.sp, v => edit(T('Wild battle') + ' ' + ltr(mon(x.sp) + ' → ' + mon(v)), () => R().w16(x.at, v)));
    const lv = Board.numEdit('wlv' + k + '_' + j, x.lvl, { min: 1, max: 100, title: 'The level', set: (c, o) => edit(mon(x.sp) + ' ' + T('Lv') + ' ' + ltr(o + ' → ' + c), () => R().w8(x.lvlAt, c)) });
    return h('div', { class: 'bd-hp' }, h('span', { class: 'ic' }, monIcon(x.sp)), h('span', { class: 'w' }, T('Wild battle')), sp, h('span', { class: 'lv' }, T('Lv'), lv));
  }
  function happens(b) {
    const alts = alternatives(b), rows = [], SHOW = 6;
    alts.slice(0, SHOW).forEach((e, k) => {
      const parts = [...e.gives.map((x, j) => give(x, k, j)), ...e.battles.map((x, j) => battle(x, k, j))];
      const answer = e.acts.find(a => a.k === 'answer' && a.what === 'yesno');
      if (parts.length) rows.push(h('div', { class: 'bd-hap' }, alts.length > 1 ? h('span', { class: 'no' }, txt(k + 1)) : '',
        h('div', { class: 'b' }, answer ? h('small', { class: 'ans' }, T(answer.yes ? 'If they answer YES' : 'If they answer NO')) : '', ...parts)));
    });
    const sk = skipSet.has(b.id), TY = A().TYPES, meta = A().story().meta, missed = sk && meta && (meta.missed || []).includes(b.id);
    const can = sk || A().skippable(b, M);
    const mine = mineAfter(b).flatMap(x => x.ch.steps.map((st, si) => h('button', { class: 'bd-kv bd-go', type: 'button', onclick: () => nav.editor([x.ci, si]) },
      h('span', {}, txt((TY[st.type] || ['•'])[0] + ' '), h('bdi', { dir: 'auto' }, txt(st.title || T((TY[st.type] || ['', ''])[1])))), svg(CHEV))));
    const skip = () => {
      const why = nav.skip(b, !sk, prefix(b) + ': ' + T(sk ? 'plays again' : 'skipped'));
      if (why) toast(why, 'err');
      nav.rerender();
    };
    return h('div', { class: 'bd-card bd-hapc' }, h('div', { class: 'bd-ct' }, h('b', {}, T('What happens')), alts.length > 1 ? h('small', {}, txt(Tf('{n} alternatives', { n: alts.length }))) : ''),
      rows.length ? h('div', { class: 'bd-scroll' }, ...rows) : h('div', { class: 'bd-empty' }, T('Nothing is given and there is no battle: what it changes is under “How the game decides”.')),
      alts.length > SHOW ? h('button', { class: 'bd-link', type: 'button', onclick: () => nav.editor() }, txt(Tf('and {n} more', { n: alts.length - SHOW })), svg(CHEV)) : '',
      h('div', { class: 'bd-kv' + (can ? '' : ' off'), style: { marginTop: '10px' }, title: can ? '' : T('This moment cannot be skipped: its script is unusual.') },
        h('span', {}, T('Skip this beat')), h('small', { class: missed ? 'bad' : '' }, T(missed ? 'still plays: its script is unusual' : !can ? 'cannot be skipped' : sk ? 'it does not play' : 'it plays')),
        (() => { const el = sw(sk, 'skip', T('What it changes still happens, so the story goes on.'), skip); el.disabled = !can; return el; })()),
      mine.length ? h('div', { class: 'bd-cap', style: { margin: '8px 0 2px' } }, T('Then your own steps')) : '', ...mine,
      h('button', { class: 'bd-more', type: 'button', 'data-add': b.id, onclick: () => nav.addAfter(b) }, Frame.icon('plus'), T('Add your own step after it')));
  }

  // ---------- What is said: each line typed in place, as wide as the message box allows ----------
  const textOf = p => { try { return Charmap.decodeEditable(R().u8, p, App.settings.rtl).text; } catch (x) { return ''; } };
  function line(p, k) {
    const v0 = textOf(p), rows = v => Math.min(8, Math.max(2, v.split('\n').length));
    const ta = h('textarea', { class: 'bd-line', dir: 'auto', spellcheck: false, rows: rows(v0), 'data-line': k }); ta.value = v0;
    const fill = h('i'), note = h('small'), wrap = h('div', { class: 'bd-ln-row' }, ta, h('div', { class: 'bd-meter' }, h('span', { class: 'bar' }, fill), note));
    const measure = () => {
      try {
        const by = Charmap.encode(ta.value, TextTab.encodeOpts(ta.value)), w = TextTab.widest(by, 0), Bw = TextTab.boxWidth();
        fill.style.width = Math.min(100, w / Bw * 100) + '%'; wrap.classList.toggle('wide', w > Bw);
        note.textContent = w > Bw ? Tf('{n} px too wide for the box', { n: w - Bw }) : Tf('fits the {b} px box', { b: Bw });
      } catch (x) { note.textContent = x.message; wrap.classList.add('wide'); }
    };
    // Ctrl+Enter or leaving the field keeps the line (one History step); a click into the next line stays there after the redraw
    let kept = v0;
    const keep = to => {
      if (ta.value === kept) return;
      try { Charmap.encode(ta.value, TextTab.encodeOpts(ta.value)); } catch (x) { toast(x.message, 'err'); return; }
      const v = kept = ta.value;
      if (to != null) focusLine = to;
      edit(Tf('line {n}', { n: k + 1 }), () => { TextTab.saveAt(p, v); });
    };
    ta.oninput = () => { measure(); ta.rows = rows(ta.value); };
    ta.onkeydown = ev => {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); keep(null); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); ta.value = kept; measure(); ta.blur(); }
    };
    ta.onblur = ev => keep(ev.relatedTarget && ev.relatedTarget.dataset ? ev.relatedTarget.dataset.line : null);
    measure();
    return wrap;
  }
  function says(b) {
    const seen = new Set(), ps = [];
    for (const e of alternatives(b)) for (const t of e.texts) if (t.p >= 0 && !seen.has(t.p)) { seen.add(t.p); ps.push(t.p); }
    const SHOW = 10, plain = ps.length ? textOf(ps[0]).replace(/\{[^}]*\}|\\[pnl]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24) : '';
    const all = h('button', { class: 'bd-link', type: 'button', onclick: () => { TextTab.search(plain); App.show('text'); } }, T('Open all lines'), svg(CHEV));
    return h('div', { class: 'bd-card bd-says' }, h('div', { class: 'bd-ct' }, h('b', {}, T('What is said')), ps.length ? h('small', {}, txt(Tf('{n} lines', { n: ps.length }))) : ''),
      ps.length ? h('div', { class: 'bd-scroll' }, ...ps.slice(0, SHOW).map(line)) : h('div', { class: 'bd-empty' }, T('Nothing is said in this beat.')),
      ps.length ? h('div', { class: 'bd-foot' }, ps.length > SHOW ? h('small', { class: 'bd-cap' }, txt(Tf('and {n} more lines', { n: ps.length - SHOW }))) : h('small', { class: 'bd-cap' }, T('A line may be said in other places too.')), all) : '');
  }

  // ---------- the context pill: the main story or everything, and a find that knows beats and places ----------
  function finder() {
    let hit = null;
    const inp = DataTable.find('', q => {
      q = q.trim().toLowerCase(); hit = null;
      if (!q) { Board.closeMenu(); return; }
      const hits = M.timeline.filter(b => b.title.toLowerCase().includes(q) || mapName(b.g, b.n).toLowerCase().includes(q)).sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0));
      hit = hits[0] || null;
      Board.menu(inp, hits.slice(0, 14).map(b => ({ label: b.title, game: true, sub: mapName(b.g, b.n) + ' · ' + M.chapters[b.chapter].title, go: () => nav.go(b.id) })), { focus: false });
    });
    inp.placeholder = T('Search the story…');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && hit) { e.preventDefault(); Board.closeMenu(); nav.go(hit.id); } });
    return inp;
  }

  // draw the board in root: m is StoryMap.get(); n: { sel, setSel(id), go(id), rerender(), editor(path), board(), addAfter(b), test(b), skip(b, on, label) }
  function render(root, m, n) {
    nav = n; M = m;
    Board.closeMenu();
    skipSet = new Set(((A().story().original || {}).skip) || []);
    // the beat asked for; after the game was read again and it is gone, the one at the same place on the line; else the first of the story
    const want = n.sel && M.beats.find(b => b.id === n.sel);
    cur = want || (n.sel && curIndex >= 0 && M.timeline[Math.min(curIndex, M.timeline.length - 1)]) || M.timeline.find(b => b.main) || M.timeline[0];
    curIndex = M.timeline.indexOf(cur); n.setSel(cur.id);
    curLabel = label(cur);
    const pick = f => () => { filter = f; n.rerender(); };
    Frame.context([DataTable.lab('Show'), h('button', { class: filter === 'main' ? 'on' : '', onclick: pick('main') }, T('The main story')),
      h('button', { class: filter === 'all' ? 'on' : '', onclick: pick('all') }, T('Everything that happens')), DataTable.dv(), finder()]);
    const host = h('div', { class: 'bd-host' }); root.append(host);
    B = P.open(host, cur.id);
    // the line: the beat with up to two before it and the others after it, five in all, and the count of the rest at both ends
    const vis = visible(), inCh = vis.filter(b => b.chapter === cur.chapter), k = inCh.indexOf(cur);
    let a = Math.max(0, k - 2); const z = Math.min(inCh.length, a + 5); a = Math.max(0, Math.min(a, z - 5));
    const nd = node(cur), line = [];
    if (a > 0) line.push(moreBtn(inCh.slice(0, a), Tf('{n} before', { n: a })));
    inCh.slice(a, k).forEach(b => line.push(beatCard(b)));
    line.push(nd);
    inCh.slice(k + 1, z).forEach(b => line.push(beatCard(b)));
    if (z < inCh.length) line.push(moreBtn(inCh.slice(z), Tf('{n} after', { n: inCh.length - z })));
    // placed from the start: x grows to the end side (mirrored in Hebrew)
    const at = (el, x, y) => { if (!el.parentNode) B.world.append(el); B.put(el, B.rtl ? -x - el.offsetWidth : x, y); };
    const top = strip(); B.world.append(top);
    line.forEach(el => B.world.append(el));
    const tileH = nd.querySelector('.bd-btile').offsetHeight, yLine = top.offsetHeight + 56;
    at(top, 0, 0);
    let x = 0, xNode = 0; const beatEls = [];
    for (const el of line) {
      if (el === nd) xNode = x;
      at(el, x, el === nd ? yLine : yLine + (tileH - el.offsetHeight) / 2);
      if (el.dataset.beat) beatEls.push({ el, x: x + el.offsetWidth });
      x += el.offsetWidth + GAP;
    }
    for (let i = 0; i + 1 < beatEls.length; i++) B.link(beatEls[i].el, beatEls[i + 1].el, 'relation');
    // a plus on the line after each beat: your own step right after it
    for (const be of beatEls) { const b = M.beats.find(y => y.id === be.el.dataset.beat), p = plus(b); B.world.append(p); at(p, be.x + GAP / 2 - p.offsetWidth / 2, yLine + tileH / 2 - p.offsetHeight / 2); }
    // the cards under the node, centred on it as far as the line goes (so the board is no wider than the line)
    const cWhere = whereCard(cur), cHap = happens(cur), cSays = says(cur), cards = [cWhere, cHap, cSays], gapC = 22;
    cards.forEach(c => B.world.append(c));
    const wc = cards.reduce((t, c) => t + c.offsetWidth, 0) + gapC * (cards.length - 1), lineEnd = x - GAP;
    let cx = Math.max(0, Math.min(xNode + nd.offsetWidth / 2 - wc / 2, lineEnd - wc));
    const yCards = yLine + nd.offsetHeight + 44;
    for (const c of cards) { at(c, cx, yCards); cx += c.offsetWidth + gapC; }
    B.link(cWhere, nd); B.link(cHap, nd); B.link(cSays, nd);
    B.view.append(Board.ladder([
      { name: 'Game', go: () => App.show('home') },
      { name: 'All chapters', off: true },
      { name: 'Beat', on: true },
      { name: 'Editor', title: T('The journey, the timeline, by place, the flowchart and your own chapters'), go: () => n.editor() }], B));
    Board.show(B);
    if (focusLine != null) { const t = B.world.querySelector('textarea[data-line="' + focusLine + '"]'); focusLine = null; if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
  }
  const fixedLadder = n => h('div', { class: 'bd-ladder-fixed' }, Board.ladder([
    { name: 'Game', go: () => App.show('home') }, { name: 'All chapters', off: true },
    { name: 'Beat', go: () => n.board() }, { name: 'Editor', on: true }], null));

  return { render, fixedLadder, label, get board() { return B; }, get beat() { return cur; },
    // History's name for a step on this board (none while the screen of before is open)
    get cur() { return StoryTab.view === 'board' && B && B.view.isConnected ? curLabel : null; } };
})();
