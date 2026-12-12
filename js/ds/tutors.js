// Ember Studio DS: the move tutors, read only (the data: js/ds/tutordata.js). Under Things › TMs & HMs a Show switch
// (TMs & HMs · Move tutors) shows the moves the tutors teach as a table or one at a time, like the TMs: the move, which
// tutor teaches it, what it costs (Platinum: shards, by their icons; HeartGold / SoulSilver: Battle Points) and who
// can learn it. The Pokémon card lists the tutor moves it can learn, the Move card the tutor that teaches it.
// Loaded after js/ds/items.js. Nothing here writes.
'use strict';

const DSTutorsUI = (() => {
  const Tu = DSTutors, I = DSItems;
  const CATS = ['Physical', 'Special', 'Status'];
  let showing = 'tms';

  const tutorName = t => Tf('Tutor {n}', { n: t + 1 });
  const costSum = m => m.cost ? m.cost.reduce((a, c) => a + c, 0) : m.bp;
  function cost(g, m) {
    if (!m.cost) return h('span', { class: 'ds-tucost' }, m.bp ? D(Tf('{n} BP', { n: m.bp })) : T('Free'));
    return h('span', { class: 'ds-tucost' }, ...m.cost.flatMap((c, j) => c ? [h('span', { class: 'ds-shard', title: g.itemNames[Tu.SHARDS[j]] || '' },
      I.iconImg(g, Tu.SHARDS[j]) || '', h('b', {}, D('×' + c)))] : []));
  }
  const costWords = (g, m) => m.cost ? m.cost.map((c, j) => c ? c + ' ' + (g.itemNames[Tu.SHARDS[j]] || '') : '').filter(Boolean).join(', ') : m.bp ? Tf('{n} BP', { n: m.bp }) : T('Free');

  // ---------- the Show switch, on the TMs & HMs screen (js/ds/items.js puts it first) ----------
  DS.tutorSeg = function () {
    if (!Tu.ok(DS.g)) return [];
    const go = v => { showing = v; DS.show('tms'); };
    return [h('span', { class: 'lab' }, T('Show')), h('div', { class: 'seg' },
      h('button', { class: showing !== 'tutors' ? 'on' : '', onclick: () => go('tms') }, T('TMs & HMs')),
      h('button', { class: showing === 'tutors' ? 'on' : '', onclick: () => go('tutors') }, T('Move tutors'))), DataTable.dv()];
  };
  const hint = () => h('span', { class: 'lab ds-hint', title: T('The tutors\' moves are in the game\'s field overlay: changing them is not built yet') }, T('Read only'));
  const openTutor = k => { showing = 'tutors'; DS.sel.tutors = k; DS.peekView.tms = 'card'; DS.show('tms'); scrollTo(0, 0); };

  // ---------- the screen ----------
  function render(root) {
    const g = this.g, mv = g.moveNames, all = Tu.moves(g), M = k => g.move(all[k].move), nm = k => mv[all[k].move] || '?';
    const counts = new Map(), who = k => { if (!counts.has(k)) counts.set(k, Tu.learners(g, k).length); return counts.get(k); };
    if (this.view('tms') === 'table') {
      const def = {
        key: 'ds-tutors', place: T('Move tutors'), ids: () => all.map(m => m.k), sort: ['tutor', 1], name: nm,
        show: k => { const q = (this.q.tutorsT || '').trim().toLowerCase(); return !q || nm(k).toLowerCase().includes(q) || (g.types[M(k).type] || '').toLowerCase() === q || tutorName(all[k].tutor).toLowerCase() === q; },
        what: n => Tf('{n} tutor moves', { n }), count: (n, a) => Tf('{n} of {all} tutor moves', { n, all: a }),
        cols: [
          { k: 'tutor', name: 'Tutor', w: 76, get: k => all[k].tutor * 1000 + k, cell: k => h('b', { class: 'ds-tmno' }, D(tutorName(all[k].tutor))) },
          { k: 'move', name: 'Move', w: 160, get: nm, cell: k => DataTable.nameLink(nm(k), () => openTutor(k)) },
          { k: 'type', name: 'Type', w: 96, get: k => g.types[M(k).type] || '', sortv: k => M(k).type, cell: k => this.typePill(M(k).type) },
          { k: 'cat', name: 'Category', w: 86, get: k => T(CATS[M(k).cat] || '?'), cell: k => h('span', { class: M(k).cat === 2 ? 'dim' : '' }, T(CATS[M(k).cat] || '?')) },
          { k: 'power', name: 'Power', num: true, w: 62, get: k => M(k).power },
          { k: 'acc', name: 'Accuracy', num: true, w: 76, get: k => M(k).acc },
          { k: 'pp', name: 'PP', num: true, w: 48, get: k => M(k).pp },
          { k: 'cost', name: 'Cost', w: 170, get: k => costSum(all[k]), cell: k => cost(g, all[k]) },
          ...(Tu.hasLearners(g) ? [{ k: 'who', name: 'Pokémon that can learn it', head: 'Learners', num: true, w: 80, get: who }] : []),
        ],
      };
      const t = DataTable.mount(root, def);
      DSFrame.context([...DS.tutorSeg(), ...this.viewSwitch('tms'), DataTable.dv(), DataTable.find(this.q.tutorsT, v => { this.q.tutorsT = v; t.refresh(); }), t.count, hint()]);
      return;
    }
    DSFrame.context([...DS.tutorSeg(), ...this.viewSwitch('tms'), hint()]);
    const cur = Math.max(0, Math.min(all.length - 1, this.sel.tutors | 0)), m = all[cur], Mv = g.move(m.move);
    const items = all.map(x => [x.k, mv[x.move] || '?', tutorName(x.tutor) + ' · ' + costWords(g, x)]);
    const learners = Tu.hasLearners(g) ? Tu.learners(g, cur) : null;
    const cardEl = this.card(h('bdi', {}, D(mv[m.move] || '?')), h('span', { class: 'ds-sub' }, this.typePill(Mv.type), D(' '), T(CATS[Mv.cat] || '')),
      h('div', { class: 'fields ds-tufields' },
        this.field('Taught by', h('div', { class: 'ds-ro' }, D(tutorName(m.tutor))), Tf('{n} moves', { n: all.filter(x => x.tutor === m.tutor).length }) + ' · ' + T('the tutors are numbered as the game numbers them')),
        this.field('Cost', h('div', { class: 'ds-ro' }, cost(g, m)), m.cost ? 'Shards, in the order of the shard items (not checked in the game)' : 'Battle Points'),
        h('div', { class: 'field' }, T('The move'), h('div', { class: 'ds-itrow' },
          h('span', { class: 'muted' }, D(Tf('Power {p} · Accuracy {a} · PP {pp}', { p: Mv.power || '—', a: Mv.acc || '—', pp: Mv.pp }))),
          this.mini('Open the move', () => this.open('moves', m.move))))),
      h('p', { class: 'muted ds-help' }, T('Read only: the tutors\' moves and costs are in the game\'s field overlay, and who can learn them next to it. Changing them is not built yet.')),
      learners ? this.sec('Who can learn it', h('div', { class: 'ds-lhead' }, h('span', { class: 'ds-lcount' }, Tf('{n} Pokémon can learn it', { n: learners.length })), h('span', { class: 'muted' }, T('Click one to open it.'))),
        h('div', { class: 'mv-who' }, ...learners.map(s => h('button', { class: 'chip', onclick: () => this.open('pokemon', s) }, D(g.species[s]))))) : null);
    root.append(this.split(this.list(items, cur, k => { this.sel.tutors = k; this.show('tms'); }, 'tutors', true), cardEl));
  }

  const old = DS.screens.tms;
  DS.screens.tms = function (root) { if (showing === 'tutors' && Tu.ok(this.g)) { render.call(this, root); return; } old.call(this, root); };
  const oldOpen = DS.open;
  DS.open = function (place, id) { if (place === 'tms') showing = 'tms'; return oldOpen.call(this, place, id); };

  // ---------- the Pokémon card: the tutor moves it can learn ----------
  const monTms0 = DS.monTms;
  DS.monTms = function (sp) {
    const el = monTms0 ? monTms0.call(this, sp) : null, g = this.g;
    if (!Tu.ok(g) || !Tu.hasLearners(g) || sp < 1 || sp > 493) return el;
    const all = Tu.moves(g), ks = Tu.ofMon(g, sp);
    const sec = this.sec('Move tutors', h('div', { class: 'ds-lhead' }, h('span', { class: 'ds-lcount' }, Tf('{n} of {all}', { n: ks.length, all: all.length })),
        h('span', { class: 'muted' }, T('Read only for now.')), this.mini('Open Move tutors', () => { showing = 'tutors'; DS.peekView.tms = 'table'; DS.show('tms'); })),
      ks.length ? h('div', { class: 'mv-who' }, ...ks.map(k => h('button', { class: 'chip', title: tutorName(all[k].tutor) + ' · ' + costWords(g, all[k]), onclick: () => openTutor(k) }, D(g.moveNames[all[k].move] || '?'))))
        : h('p', { class: 'muted' }, T('No tutor teaches it a move.')));
    return el ? h('div', {}, el, sec) : sec;
  };
  // ---------- the Move card: the tutor that teaches it ----------
  const moveTms0 = DS.moveTms;
  DS.moveTms = function (mv) {
    const el = moveTms0 ? moveTms0.call(this, mv) : null, g = this.g;
    if (!Tu.ok(g)) return el;
    const ks = Tu.moves(g).filter(m => m.move === mv);
    if (!ks.length) return el;
    const rows = ks.flatMap(m => {
      const who = Tu.hasLearners(g) ? Tu.learners(g, m.k) : [];
      return [h('div', { class: 'muted ds-itrow' }, D(Tf('By {tutor} ({n}):', { tutor: tutorName(m.tutor) + ', ' + costWords(g, m), n: who.length })), this.mini('Open the tutor move', () => openTutor(m.k))),
        h('div', { class: 'mv-who' }, ...who.map(s => h('button', { class: 'chip', onclick: () => this.open('pokemon', s) }, D(g.species[s]))))];
    });
    return h('div', {}, el || '', ...rows);
  };

  // the Moves table's "Taught by" column (0.7's moves table: TM / HM / Tutor): the discs that teach a move, then the tutors
  if (typeof DS !== 'undefined') (DS.moveCols = DS.moveCols || []).push(g => {
    const by = new Map(), add = (mv, x) => { if (!(mv > 0)) return; if (!by.has(mv)) by.set(mv, []); if (!by.get(mv).includes(x)) by.get(mv).push(x); };
    try { if (DSItems.ok(g)) DSItems.tmMoves(g).forEach((mv, k) => add(mv, DSItems.tmName(k))); } catch (e) { console.error(e); }
    try { DSTutors.moves(g).forEach(m => add(m.move, T('Tutor'))); } catch (e) { console.error(e); }
    const of = i => by.get(i) || [];
    return [{ k: 'taught', name: 'Taught by', w: 120, get: i => of(i).join(' · '),
      cell: i => { const l = of(i); return l.length ? h('span', {}, D(l.join(' · '))) : h('span', { class: 'dim' }, '—'); } }];
  });

  return { get showing() { return showing; }, render };
})();
