// Music: the tracks workbench (spec 5.3, mockup b8b). The song's layers on top, each with where in the song it plays;
// under them the chosen layer's piano roll (or its events, or the song's instruments). The layer, the song, the tracks
// and the imports are cards in the inspector. Every finished edit (a note, a layer setting, an import) is written into
// the game at once as one step in History, so there is no "Write song to ROM" any more; writing the song again gives
// back the room this editor took for it the time before. Music time always runs left to right (also in Hebrew).
// The song data, the synth and the imports are in music.js.
'use strict';

const MusicTab = {
  song: null, songs: null, sel: 0, selNote: null, mute: new Set(), solo: new Set(), grid: 12, zoom: 0.6, page: 0,
  cache: new Map(), musicOnly: true, filter: '', loopPlay: true, tool: 'draw', view: 'roll', want: null, mine: new Map(), ui: null,
  // a new game: forget everything
  reset() { this.stop(); this.song = null; this.songs = null; this.cache.clear(); this.want = null; this.mine = new Map(); this.ui = null; },
  // History moved the game: the same song is read again (the workbench refreshes, or the next visit loads it)
  stale() { this.stop(); this.cache.clear(); this.songs = null; if (this.song) this.want = this.song.index; this.song = null; },

  ICONS: {
    select: '<path d="M4 2.5v10l2.8-2.6L8.6 13.5l1.7-.8-1.8-3.6 3.7-.2z"/>',
    draw: '<path d="M3 13h2.5l7-7L10 3.5l-7 7z"/><path d="m8.8 4.7 2.5 2.5"/>',
    erase: '<path d="m6.5 13.5-3.4-3.4a1.2 1.2 0 0 1 0-1.7l5.8-5.8a1.2 1.2 0 0 1 1.7 0l2.8 2.8a1.2 1.2 0 0 1 0 1.7L8 13.5zM13 13.5H8M5.3 6.6l4.1 4.1"/>',
    roll: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M5 6h3M7 8.5h4M4.5 11h2.5"/>',
    events: '<path d="M3 4.5h10M3 8h10M3 11.5h10"/><circle cx="3" cy="4.5" r=".3"/>',
    inst: '<path d="M4 2.5v11M8 2.5v11M12 2.5v11"/><circle cx="4" cy="10" r="1.3"/><circle cx="8" cy="5.5" r="1.3"/><circle cx="12" cy="8.5" r="1.3"/>',
  },
  svg(k) { const t = document.createElement('template'); t.innerHTML = '<svg class="i" viewBox="0 0 16 16">' + this.ICONS[k] + '</svg>'; return t.content.firstChild; },
  TIPS: {
    select: 'Click a note to choose it, drag it to move it, drag its right edge to make it longer. Delete removes it.',
    draw: 'Click an empty place to add a note and drag to make it longer. Drag a note to move it; right-click removes it.',
    erase: 'Click a note or drag over notes to remove them.',
  },

  render(root) {
    const rom = App.rom;
    root.innerHTML = '';
    if (M4A.songTable(rom) < 0) { root.append(h('div', { class: 'panel err' }, 'Song table not found in this ROM.')); return; }
    if (!this.songs) this.songs = M4A.songList(rom, App.game);
    if (!this.song) this.load((this.songs.find(s => s.index === this.want) || this.songs.find(s => s.index === 300 && s.tracks > 0) || this.songs.find(s => s.player === 0 && s.tracks > 0) || this.songs[0]).index);
    this.root = root;
    const prev = App.prev && App.prev !== 'music' && App.tabs[App.prev] ? App.prev : 'graphics';
    const back = prev === 'home' ? 'Game' : App.tabs[prev][0].replace(/^\p{Extended_Pictographic}\S* /u, '');
    const ui = this.ui = { crumb: h('span', {}), stage: h('div', { class: 'mu-wb', dir: 'ltr' }), play: h('button', { class: 'wb-act', onclick: () => this.src ? this.stop() : this.play() }) };
    const tool = (k, name) => h('button', { 'data-tool': k, onclick: () => { this.tool = k; this.drawTray(); this.layerCard(); } }, this.svg(k), h('span', {}, T(name)));
    const view = (k, name, icon) => h('button', { 'data-view': k, onclick: () => { this.view = k; this.drawTray(); this.drawBottom(); } }, this.svg(icon), h('span', {}, T(name)));
    ui.tray = h('div', {}, tool('select', 'Select'), tool('draw', 'Draw notes'), tool('erase', 'Erase'),
      h('div', { class: 'tsep' }), h('div', { class: 'cap' }, T('Show')), view('roll', 'Piano roll', 'roll'), view('events', 'Events', 'events'), view('instruments', 'Instruments', 'inst'));
    ui.layerCard = Workbench.card('Layer', ''); ui.songCard = Workbench.card('Song', ''); ui.tracksCard = Workbench.card('Tracks', ''); ui.fileCard = Workbench.card('Bring music in', '');
    [ui.layerCard, ui.songCard, ui.tracksCard, ui.fileCard].forEach(c => c.classList.add('mu-card'));
    Workbench.open({ back, crumb: [T('Music'), ui.crumb, T('Tracks')], status: '', action: ui.play, tray: ui.tray, stage: ui.stage,
      inspector: [ui.layerCard, ui.songCard, ui.tracksCard, ui.fileCard],
      onClose: () => { this.stop(); this.ui = null; App.show(prev); }, refresh: () => this.reread() });
    this.draw();
  },
  load(index) {
    this.stop(); this.song = M4A.readSong(App.rom, index); this.sel = 0; this.selNote = null; this.mute.clear(); this.solo.clear(); this.cache.clear(); this.page = 0; this._fill = null;
    this.song.tracks.forEach((t, i) => t.name = t.name || this.trackName(t, i));
    this.want = index;
  },
  // the game changed under the song (History): read it again, keep the layer, the mutes and where the view is
  reread() {
    const keep = { sel: this.sel, mute: new Set(this.mute), solo: new Set(this.solo) };
    this.stop(); this.cache.clear(); this.songs = M4A.songList(App.rom, App.game);
    this.load(this.song ? this.song.index : this.want);
    this.sel = Math.min(keep.sel, Math.max(0, this.song.tracks.length - 1)); this.mute = keep.mute; this.solo = keep.solo;
    this.draw();
  },
  go(index) { if (index == null || isNaN(index) || (this.song && index === this.song.index)) return; this.load(index); this.draw(); },
  songName(s) {
    const maps = s.maps.slice(0, 3).map(([g, m, sec]) => Game.mapName(App.rom, App.game, sec) + ' ' + g + '.' + m).join(', ');
    return '#' + s.index + (s.player === 0 ? ' ♪' : ' · ' + T('sound')) + ' · ' + Tf('{n} layers', { n: s.tracks }) + (maps ? ' · ' + maps + (s.maps.length > 3 ? '…' : '') : '');
  },
  trackName(t) {
    const v = t.events.find(e => e.type === 'cmd' && e.op === 0xBD);
    const slot = v ? v.args[0] : 0, e = this.song.vg[slot];
    if (e.sampleId != null) return 'Recording';
    return e[0] === 0x80 ? 'Drums' : M4A.GM[slot];
  },
  length() { return M4A.songLength(this.song); },
  loopTick() { const t = this.song.tracks.find(t => t.loopTick != null); return t ? t.loopTick : null; },
  tempo() { for (const t of this.song.tracks) for (const e of t.events) if (e.type === 'cmd' && e.op === 0xBB) return e; return null; },
  changed(track) { if (track == null) this.cache.clear(); else this.cache.delete(track); this.stop(); },

  // ---------- writing: every finished edit is a step in History ----------
  commit(what) {
    const s = this.song; if (!s) return false;
    const label = 'Music · ' + T('Song') + ' ' + s.index + ': ' + T(what), before = History.info().cur;
    try { History.step(label, () => this.write(), true); }
    catch (e) {
      console.error(e); toast(e.message, 'err');
      if (History.info().cur > before) History.back(); else this.reread();          // nothing half-written stays in the game
      return false;
    }
    App.rom._catalog = null; this.songs = M4A.songList(App.rom, App.game);
    this.drawStatus(); this.songCard();
    return true;
  },
  // `mine` keeps a copy of every block this editor wrote; a block is given back (0xFF) only while it still holds exactly
  // those bytes, so a song that History put back, or room someone else took since, is never touched
  write() {
    const rom = App.rom, s = this.song, table = M4A.songTable(rom), mine = this.mine;
    const ours = p => { const b = p >= 0 && mine.get(p); if (!b) return 0; for (let i = 0; i < b.length; i++) if (rom.u8[p + i] !== b[i]) return 0; return b.length; };
    const free = p => { const n = ours(p); if (n) rom.u8.fill(0xFF, p, p + n); };
    const keep = (p, n) => mine.set(p, rom.u8.slice(p, p + n));
    const h0 = rom.ptr(table + s.index * 8), vg0 = s.vgOffset;
    if (ours(h0)) {
      const tracks = []; for (let i = 0, n = rom.u8[h0]; i < n; i++) tracks.push(rom.ptr(h0 + 8 + 4 * i));
      tracks.forEach(free); free(h0);
    }
    const length = M4A.songLength(s), lens = s.tracks.map(t => M4A.encodeTrack(t, t.endTick || length).bytes.length);
    const hd = M4A.writeSong(rom, s);
    keep(hd, 8 + 4 * lens.length);
    lens.forEach((n, i) => keep(rom.ptr(hd + 8 + 4 * i), n));
    if (s.vgOffset !== vg0) { free(vg0); keep(s.vgOffset, 128 * 12); }
    rom.changed(); this.cache.clear(); this._fill = null;
  },

  // ---------- the workbench ----------
  draw() {
    const ui = this.ui; if (!ui || !this.song) return;
    const sc = $('#mu-scroll'), keep = sc ? [sc.scrollLeft, sc.scrollTop] : null;
    this.song.tracks.forEach(t => { if (!t.name) t.name = this.trackName(t); });
    ui.crumb.textContent = T('Song') + ' ' + this.song.index;
    this.drawTray(); this.drawStatus(); this.drawPlay();
    ui.stage.replaceChildren(h('div', { id: 'mu-import' }), this.tracksPanel(), h('div', { class: 'mu-cap' }), h('div', { class: 'mu-bottom' }));
    this.drawCaption(); this.drawBottom(keep);
    this.layerCard(); this.songCard(); this.tracksCard(); this.fileCard();
  },
  drawTray() {
    if (!this.ui) return;
    this.ui.tray.querySelectorAll('button[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === this.tool));
    this.ui.tray.querySelectorAll('button[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === this.view));
  },
  statusText(bar) {
    const s = this.song, len = Math.max(this.length(), 96), bars = Math.ceil(len / 96), tp = this.tempo(), lt = this.loopTick();
    return [bar ? Tf('bar {n} of {m}', { n: bar, m: bars }) : Tf('{n} bars', { n: bars }), (tp ? tp.args[0] * 2 : 150) + ' bpm', Synth.tempoMap(s).sec(len).toFixed(1) + ' s',
      lt != null ? Tf('loops to bar {n}', { n: +(lt / 96 + 1).toFixed(2) }) : T('no loop')].map(x => '⁨' + x + '⁩').join(' · ');
  },
  live() { return !!(this.ui && this.ui.stage.isConnected); },
  drawStatus(bar) { if (this.live() && this.song) Workbench.status(this.statusText(bar)); },
  drawPlay() {
    const b = this.live() && this.ui.play; if (!b) return;
    const t = document.createElement('template'); t.innerHTML = this.src ? '<svg viewBox="0 0 10 10"><rect x="2" y="2" width="6" height="6"/></svg>' : '<svg viewBox="0 0 10 10"><path d="M2 1v8l7-4z"/></svg>';
    b.replaceChildren(t.content.firstChild, T(this.src ? 'Stop' : 'Play'));
  },
  pick(i) {
    if (i < 0 || i >= this.song.tracks.length) return;
    this.sel = i; this.selNote = null; this.page = 0;
    this.ui.stage.querySelectorAll('.mu-trk').forEach((r, k) => r.classList.toggle('on', k === i));
    this.drawCaption(); this.drawBottom(); this.layerCard();
  },
  toggle(set, i) { set.has(i) ? set.delete(i) : set.add(i); this.ui.stage.querySelectorAll('.mu-trk').forEach((r, k) => { r.querySelector('[data-ms=m]').classList.toggle('on', this.mute.has(k)); r.querySelector('[data-ms=s]').classList.toggle('on', this.solo.has(k)); }); this.drawStrips(); this.restartIfPlaying(); },

  // the layers: a name with Mute / Solo, and one block per bar (brighter = more notes); click a row to edit that layer
  tracksPanel() {
    const s = this.song;
    const names = h('div', { class: 'mu-names' }, ...s.tracks.map((tr, i) => {
      const voices = new Set(tr.events.filter(e => e.type === 'cmd' && e.op === 0xBD).map(e => e.args[0]));
      return h('div', { class: 'mu-trk' + (i === this.sel ? ' on' : ''), onclick: () => this.pick(i) },
        h('span', { class: 'mu-dot', style: { background: this.color(i) } }), h('span', { class: 'nm' }, document.createTextNode(tr.name + (voices.size > 1 ? ' (+' + (voices.size - 1) + ')' : ''))),
        h('button', { class: 'mu-ms' + (this.mute.has(i) ? ' on' : ''), 'data-ms': 'm', title: 'Mute', onclick: ev => { ev.stopPropagation(); this.toggle(this.mute, i); } }, 'M'),
        h('button', { class: 'mu-ms' + (this.solo.has(i) ? ' on' : ''), 'data-ms': 's', title: 'Solo', onclick: ev => { ev.stopPropagation(); this.toggle(this.solo, i); } }, 'S'));
    }), s.tracks.length < 16 ? h('button', { class: 'mu-add', onclick: () => this.addLayer() }, '+ ' + T('Add a layer')) : '');
    const strip = h('canvas', { class: 'mu-strips', onclick: ev => this.pick(Math.floor((ev.offsetY - 16) / 32)) });
    const box = h('div', { class: 'mu-stripbox' }, strip, h('div', { class: 'mu-head', id: 'mu-head2' }));
    this.ui.strip = strip; this.ui.stripBox = box;
    return h('div', { class: 'mu-tracks' }, names, box);
  },
  drawStrips() {
    const cv = this.ui && this.ui.strip; if (!cv) return;
    const s = this.song, len = Math.max(this.length(), 96), bars = Math.ceil(len / 96), lt = this.loopTick();
    const PX = this.PX || Math.min(this.zoom, 30000 / len), BW = 96 * PX, RH = 26, TOP = 16;
    cv.width = Math.ceil(len * PX) + 40; cv.height = TOP + s.tracks.length * 32;
    const c = cv.getContext('2d');
    c.fillStyle = '#676D74'; c.font = '10px sans-serif';
    const every = Math.max(1, Math.ceil(26 / BW));
    for (let b = 0; b < bars; b += every) { c.fillRect(Math.round(b * BW), 2, 1, 10); c.fillText(String(b + 1), Math.round(b * BW) + 4, 11); }
    s.tracks.forEach((tr, i) => {
      const per = new Array(bars).fill(0);
      for (const e of tr.events) if (e.type === 'note') { const b = Math.floor(e.t / 96); if (b < bars) per[b]++; }
      const max = Math.max(1, ...per), y = TOP + i * 32, off = this.solo.size ? !this.solo.has(i) : this.mute.has(i);
      c.fillStyle = this.color(i);
      per.forEach((n, b) => {
        c.globalAlpha = (n ? 0.4 + 0.6 * n / max : 0.1) * (off ? 0.3 : 1);
        const x = b * BW + 1, w = Math.max(1, BW - 2);
        if (c.roundRect) { c.beginPath(); c.roundRect(x, y, w, RH, Math.min(4, w / 2)); c.fill(); } else c.fillRect(x, y, w, RH);
      });
      if (i === this.sel) { c.globalAlpha = 1; c.strokeStyle = '#ECECEC'; c.lineWidth = 1; c.strokeRect(0.5, y - 2.5, len * PX, RH + 5); }
    });
    c.globalAlpha = 1;
    if (lt != null) { c.fillStyle = '#4DAA74'; c.fillRect(Math.round(lt * PX), TOP - 4, 2, cv.height); }
    c.fillStyle = '#E0483C'; c.fillRect(Math.round(len * PX), TOP - 4, 2, cv.height);
    const sc = $('#mu-scroll'); if (sc && this.ui.stripBox) this.ui.stripBox.scrollLeft = sc.scrollLeft;
  },
  drawCaption() {
    const el = this.ui && this.ui.stage.querySelector('.mu-cap'); if (!el) return;
    const tr = this.song.tracks[this.sel]; if (!tr) { el.replaceChildren(); return; }
    const notes = tr.events.filter(e => e.type === 'note'); let lo = 127, hi = 0;
    for (const e of notes) { lo = Math.min(lo, e.key); hi = Math.max(hi, e.key); }
    el.replaceChildren(h('span', { class: 'mu-dot', style: { background: this.color(this.sel) } }), h('b', {}, document.createTextNode(tr.name)),
      h('span', {}, Tf('{n} notes', { n: notes.length }) + (notes.length && !this.drums() ? ', ⁦' + M4A.noteName(lo) + '–' + M4A.noteName(hi) + '⁩' : '') + ' · ' + T('the other layers in grey')));
  },
  drums() { const tr = this.song.tracks[this.sel], v = tr && tr.events.find(e => e.type === 'cmd' && e.op === 0xBD); return !!v && this.song.vg[v.args[0]][0] === 0x80; },
  drawBottom(was) {
    const b = this.ui && this.ui.stage.querySelector('.mu-bottom'); if (!b) return;
    const sc = $('#mu-scroll'), keep = was || (sc ? [sc.scrollLeft, sc.scrollTop] : null);
    if (this.view === 'events') { b.replaceChildren(this.tablePanel()); this.fillTable(); this.drawStrips(); }
    else if (this.view === 'instruments') { b.replaceChildren(this.instrumentPanel()); this.drawStrips(); }
    else {
      b.replaceChildren(this.rollPanel()); this.drawRoll();
      const n = $('#mu-scroll'); if (n && keep) { n.scrollLeft = keep[0]; n.scrollTop = keep[1]; }
    }
  },

  // ---------- the inspector ----------
  row(label, control, unit) { return h('label', { class: 'wb-row' }, h('span', {}, T(label)), control, unit ? h('small', {}, unit) : ''); },
  layerCard() {
    const c = this.ui && this.ui.layerCard; if (!c) return;
    const s = this.song, tr = s.tracks[this.sel];
    c.querySelector('.wb-ct b').replaceChildren(...(tr ? [h('span', { class: 'mu-dot', style: { background: this.color(this.sel) } }), Tf('Layer {n}', { n: this.sel + 1 })] : [T('Layer')]));
    const add = h('button', { class: 'fr-btn', disabled: s.tracks.length >= 16, onclick: () => this.addLayer() }, '+ ' + T('Add a layer'));
    if (!tr) { c.replaceChildren(c.firstChild, h('div', { class: 'wb-hint' }, T('This song has no layers.')), add); return; }
    const first = op => tr.events.find(e => e.type === 'cmd' && e.op === op && e.t === 0);
    const setFirst = (op, v, what) => { let e = first(op); if (!e) { e = { t: 0, type: 'cmd', op, args: [0] }; tr.events.unshift(e); } e.args[0] = v & 255; this.changed(this.sel); this.commit(what); };
    const voice = h('select', { class: 'mu-voice', dir: 'ltr', onchange: ev => { setFirst(0xBD, +ev.target.value, 'Instrument'); tr.name = this.trackName(tr); this.draw(); } },
      ...s.vg.map((e, slot) => h('option', { value: slot }, document.createTextNode(slot + ': ' + this.slotLabel(slot)))));
    voice.value = first(0xBD) ? first(0xBD).args[0] : 0;
    const val = (op, def) => { const e = first(op); return !e ? def : op === 0xBC ? (e.args[0] << 24) >> 24 : e.args[0]; };
    const num = (op, def, lo, hi, what) => h('input', { type: 'number', min: lo, max: hi, value: val(op, def),
      onchange: ev => { const v = Math.max(lo, Math.min(hi, Math.round(+ev.target.value) || 0)); ev.target.value = v; setFirst(op, v, what); } });
    c.replaceChildren(c.firstChild, voice,
      this.row('Volume', num(0xBE, 100, 0, 127, 'Volume')),
      this.row('Left or right', num(0xBF, 64, 0, 127, 'Left or right'), T('64 = middle')),
      this.row('Shift pitch', num(0xBC, 0, -64, 63, 'Shift pitch'), T('half steps')),
      h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } },
        h('button', { class: 'fr-btn', onclick: () => { s.tracks.splice(this.sel, 1); this.sel = Math.max(0, this.sel - 1); this.changed(); this.commit('Delete a layer'); this.draw(); } }, T('Delete layer')), add),
      h('div', { class: 'wb-hint' }, T(this.TIPS[this.tool])));
  },
  songCard() {
    const c = this.ui && this.ui.songCard; if (!c || !this.songs) return;
    const s = this.song, me = this.songs.find(x => x.index === s.index) || { maps: [] };
    const list = this.songs.filter(x => x.index === s.index || (x.tracks > 0 && (!this.musicOnly || x.player === 0) && (!this.filter || this.songName(x).toLowerCase().includes(this.filter.toLowerCase()))));
    const sel = h('select', { class: 'mu-songsel', dir: 'ltr', onchange: () => this.go(+sel.value) }, ...list.map(x => h('option', { value: x.index }, document.createTextNode(this.songName(x)))));
    sel.value = s.index;
    const step = d => { const i = list.findIndex(x => x.index === s.index), n = list[i + d]; if (n) this.go(n.index); };
    const tp = this.tempo(), len = this.length(), lt = this.loopTick(), poly = this.polyphony();
    const num = (v, f, attrs = {}) => h('input', Object.assign({ type: 'number', value: v, onchange: e => f(e.target.value === '' ? NaN : +e.target.value) }, attrs));
    const set = (what, fn) => { fn(); this.changed(); this.commit(what); this.draw(); };
    const plays = me.maps.map(([g, m, sec]) => Game.mapName(App.rom, App.game, sec)).filter((x, i, a) => a.indexOf(x) === i);
    c.replaceChildren(c.firstChild,
      h('div', { class: 'mu-songpick' }, h('button', { class: 'fr-btn', title: 'Previous song', onclick: () => step(-1) }, '‹'), sel, h('button', { class: 'fr-btn', title: 'Next song', onclick: () => step(1) }, '›')),
      h('div', { class: 'mu-songfind' }, h('input', { type: 'search', placeholder: 'Find a song (a map, a number)', value: this.filter,
        oninput: e => { this.filter = e.target.value; clearTimeout(this._ft); this._ft = setTimeout(() => { this.songCard(); const f = $('.mu-songfind input'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }, 350); } }),
        h('label', {}, h('input', { type: 'checkbox', checked: this.musicOnly, onchange: e => { this.musicOnly = e.target.checked; this.songCard(); } }), T('music only'))),
      this.row('Speed', num(tp ? tp.args[0] * 2 : 150, v => { if (isNaN(v)) return; set('Speed', () => { const t = this.tempo(), n = Math.max(1, Math.min(255, Math.round(v / 2))); if (t) t.args[0] = n; else this.song.tracks[0].events.unshift({ t: 0, type: 'cmd', op: 0xBB, args: [n] }); }); }), 'bpm'),
      this.row('Length', num(+(len / 96).toFixed(2), v => { if (isNaN(v)) return; set('Length', () => { const n = Math.max(1, Math.round(v * 96)); this.song.tracks.forEach(t => t.endTick = n); }); }, { min: 1 }), T('bars')),
      this.row('Loop from bar', num(lt == null ? '' : +(lt / 96 + 1).toFixed(2), v => set('Loop', () => { const n = isNaN(v) || v <= 0 ? null : Math.round((v - 1) * 96); this.song.tracks.forEach(t => t.loopTick = n); }), { placeholder: T('none'), min: 0 })),
      this.row('Priority', num(s.priority, v => set('Priority', () => { s.priority = v & 255; }))),
      this.row('Echo', num(s.reverb, v => set('Echo', () => { s.reverb = v & 255; }))),
      h('div', { class: 'wb-hint' + (poly > M4A.MAX_DIRECT ? ' warn' : ''), title: Tf('The game mixes at most {n} sampled notes at a time (square, wave and noise layers are extra). Beyond that, notes get cut.', { n: M4A.MAX_DIRECT }) },
        Tf('Up to {n} sampled notes at once (the game mixes {m})', { n: poly, m: M4A.MAX_DIRECT })),
      s.tracks.length > M4A.MAX_TRACKS ? h('div', { class: 'wb-hint warn' }, Tf('More than {n} layers: the game ignores the rest', { n: M4A.MAX_TRACKS })) : '',
      plays.length ? h('div', { class: 'wb-hint' }, T('Plays on') + ': ', document.createTextNode(plays.slice(0, 6).join(', ') + (plays.length > 6 ? '…' : ''))) : '',
      h('div', { class: 'wb-hint' }, Tf('Instruments at {a}, shared by {n} songs', { a: s.vgOffset >= 0 ? hex(s.vgOffset) : '—', n: this.songs.filter(x => x.vg === s.vgOffset).length })));
  },
  tracksCard() {
    const c = this.ui && this.ui.tracksCard; if (!c) return;
    c.replaceChildren(c.firstChild,
      this.row('Grid', makeSelect2([['1/32', 3], ['1/16', 6], ['1/8', 12], ['1/4', 24], ['1/2', 48], ['bar', 96]], this.grid, v => this.grid = v)),
      this.row('Zoom', h('input', { type: 'range', min: 0.1, max: 3, step: 0.05, value: this.zoom, oninput: e => { this.zoom = +e.target.value; if (this.view === 'roll') this.drawRoll(); else { this.PX = 0; this.drawStrips(); } } })),
      this.row('Loop while playing', h('input', { type: 'checkbox', checked: this.loopPlay, onchange: e => this.loopPlay = e.target.checked })),
      h('div', { class: 'wb-hint' }, T('M mutes a layer, S plays it alone. The green line is where the song loops back to, the red line is its end.')));
  },
  fileCard() {
    const c = this.ui && this.ui.fileCard; if (!c) return;
    const file = (label, accept, fn) => h('label', { class: 'fr-btn' }, T(label), h('input', { type: 'file', accept, hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) fn(f); } }));
    c.replaceChildren(c.firstChild,
      h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } },
        file('Import MIDI…', '.mid,.midi', f => this.importMidi(f)), file('Import WAV or MP3…', 'audio/*,.wav,.mp3,.ogg', f => this.importAudio(f)),
        file('Import .song.json', '.json', f => this.importJson(f)), h('button', { class: 'fr-btn', onclick: () => this.exportJson() }, T('Export .song.json'))),
      h('div', { class: 'wb-hint' }, T('An import takes the place of this song in the game, as one step in History.')));
  },

  polyphony() {
    const s = this.song, iv = [];
    s.tracks.forEach(tr => {
      let voice = 0;
      [...tr.events].sort((a, b) => a.t - b.t).forEach(e => {
        if (e.type === 'cmd' && e.op === 0xBD) voice = e.args[0];
        if (e.type !== 'note') return;
        let t = s.vg[voice][0];
        if (t === 0x80 || t === 0x40) t = 0;
        if (M4A.isDirect(t)) iv.push([e.t, 1], [e.t + Math.min(e.dur, 96 * 8), -1]);
      });
    });
    iv.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let n = 0, m = 0; for (const [, d] of iv) { n += d; m = Math.max(m, n); }
    return m;
  },
  addLayer() {
    const s = this.song, len = this.length();
    s.tracks.push({ events: [{ t: 0, type: 'cmd', op: 0xBD, args: [0] }, { t: 0, type: 'cmd', op: 0xBE, args: [100] }, { t: 0, type: 'cmd', op: 0xBF, args: [64] }], loopTick: this.loopTick(), endTick: len || 96 * 4, offset: -1 });
    this.sel = s.tracks.length - 1; s.tracks[this.sel].name = this.trackName(s.tracks[this.sel]); this.changed(); this.commit('Add a layer'); this.draw();
  },
  color(i) { return 'hsl(' + ((i * 47 + 200) % 360) + ',70%,55%)'; },
  filler() {
    if (this._fill) return this._fill;
    const m = new Map(); this.song.vg.forEach(x => { const k = M4A.hexOf(x); m.set(k, (m.get(k) || 0) + 1); });
    return this._fill = [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
  },
  slotLabel(slot) {
    const e = this.song.vg[slot];
    if (e.sampleId != null) return 'imported recording';
    if (M4A.hexOf(e) === this.filler()) return '—';
    return M4A.entryLabel(e, slot);
  },

  // ---------- piano roll ----------
  rollPanel() {
    return h('div', { class: 'mu-rollwrap' }, h('div', { class: 'mu-keys' }, h('canvas', { id: 'mu-keys' })),
      h('div', { class: 'mu-scroll', id: 'mu-scroll', onscroll: e => { const k = $('.mu-keys'); if (k) k.scrollTop = e.target.scrollTop; if (this.ui && this.ui.stripBox) this.ui.stripBox.scrollLeft = e.target.scrollLeft; } },
        h('div', { class: 'mu-canvasbox' }, h('canvas', { id: 'mu-roll', tabindex: 0, oncontextmenu: e => e.preventDefault() }), h('div', { id: 'mu-head', class: 'mu-head' }))));
  },
  range() {
    let lo = 127, hi = 0;
    for (const t of this.song.tracks) for (const e of t.events) if (e.type === 'note') { lo = Math.min(lo, e.key); hi = Math.max(hi, e.key); }
    if (lo > hi) { lo = 48; hi = 84; }
    lo = Math.max(0, lo - 5); hi = Math.min(127, hi + 5);
    while (hi - lo < 36) { if (lo > 0) lo--; if (hi < 127) hi++; if (lo === 0 && hi === 127) break; }
    return [lo, hi];
  },
  drawRoll() {
    const cv = $('#mu-roll'); if (!cv) { this.drawStrips(); return; }
    const s = this.song, len = Math.max(this.length(), 96);
    let PX = this.zoom; if (len * PX > 30000) PX = 30000 / len;
    this.PX = PX;
    const [lo, hi] = this.range(), box = $('#mu-scroll');
    const RH = Math.max(8, Math.min(16, Math.floor(((box && box.clientHeight) || 400) - 16) / (hi - lo + 1) | 0));
    this.lo = lo; this.hi = hi; this.RH = RH;
    const W = Math.ceil(len * PX) + 40, H = (hi - lo + 1) * RH;
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    c.fillStyle = '#17191C'; c.fillRect(0, 0, W, H);
    for (let k = lo; k <= hi; k++) if ([1, 3, 6, 8, 10].includes(k % 12)) { c.fillStyle = '#131517'; c.fillRect(0, (hi - k) * RH, W, RH); }
    for (let k = lo; k <= hi; k++) if (k % 12 === 0) { c.fillStyle = '#2E3338'; c.fillRect(0, (hi - k) * RH + RH - 1, W, 1); }
    for (let t = 0; t <= len; t += 24) { c.fillStyle = t % 96 ? '#202428' : '#353B41'; c.fillRect(Math.round(t * PX), 0, 1, H); }
    const lt = this.loopTick();
    if (lt != null) { c.fillStyle = '#4DAA74'; c.fillRect(Math.round(lt * PX), 0, 2, H); }
    c.fillStyle = '#E0483C'; c.fillRect(Math.round(len * PX), 0, 2, H);
    s.tracks.forEach((tr, i) => {
      if (i === this.sel) return;
      c.fillStyle = 'rgba(160,170,190,.16)';
      for (const e of tr.events) if (e.type === 'note') c.fillRect(e.t * PX, (hi - e.key) * RH + 1, Math.max(2, Math.min(e.dur, len - e.t) * PX), RH - 2);
    });
    const tr = s.tracks[this.sel];
    if (tr) for (const e of tr.events) if (e.type === 'note') {
      const x = e.t * PX, w = Math.max(3, Math.min(e.dur, len - e.t) * PX), y = (hi - e.key) * RH;
      c.fillStyle = e === this.selNote ? '#E8742A' : this.color(this.sel); c.globalAlpha = 0.5 + 0.5 * e.vel / 127;
      c.fillRect(x, y + 1, w, RH - 2); c.globalAlpha = 1;
      if (e === this.selNote) { c.strokeStyle = '#ECECEC'; c.lineWidth = 1; c.strokeRect(x + .5, y + 1.5, w - 1, RH - 3); }
    }
    const kc = $('#mu-keys'); kc.width = 38; kc.height = H; const k2 = kc.getContext('2d');
    const drums = this.drums();
    for (let k = lo; k <= hi; k++) {
      const black = [1, 3, 6, 8, 10].includes(k % 12), y = (hi - k) * RH;
      k2.fillStyle = black ? '#2B2F33' : '#C9CDD2'; k2.fillRect(0, y, 38, RH);
      k2.fillStyle = '#101214'; k2.fillRect(0, y + RH - 1, 38, 1);
      const label = drums ? M4A.DRUM_NAMES[k] : (k % 12 === 0 ? M4A.noteName(k) : null);
      if (label) { k2.fillStyle = black ? '#ECECEC' : '#1D2023'; k2.font = '7px sans-serif'; k2.fillText(label.slice(0, 9), 1, y + RH - 2); }
    }
    this.bindRoll(cv);
    this.drawStrips();
  },
  hit(x, y) {
    const tr = this.song.tracks[this.sel]; if (!tr) return null;
    const key = this.hi - Math.floor(y / this.RH), len = this.length();
    for (let i = tr.events.length - 1; i >= 0; i--) {
      const e = tr.events[i];
      if (e.type !== 'note' || e.key !== key) continue;
      const right = (e.t + Math.min(e.dur, len - e.t)) * this.PX;
      if (x >= e.t * this.PX && x <= Math.max(right, e.t * this.PX + 3)) return { e, edge: right - x < 5 };
    }
    return null;
  },
  // a finished change to the notes: one step in History
  done(what) { this.changed(this.sel); this.commit(what); this.drawRoll(); this.fillTable(); this.drawCaption(); },
  bindRoll(cv) {
    if (cv._bound) return; cv._bound = true;
    const snap = t => Math.max(0, Math.round(t / this.grid) * this.grid);
    const remove = e => { const tr = this.song.tracks[this.sel], i = tr.events.indexOf(e); if (i >= 0) tr.events.splice(i, 1); if (this.selNote === e) this.selNote = null; };
    cv.addEventListener('mousedown', ev => {
      cv.focus();
      const tr = this.song.tracks[this.sel]; if (!tr) return;
      const x = ev.offsetX, y = ev.offsetY, hit = this.hit(x, y);
      if (ev.button === 2 || this.tool === 'erase') {
        let gone = 0;
        if (hit) { remove(hit.e); gone++; this.drawRoll(); }
        if (ev.button === 2) { if (gone) this.done('Remove a note'); return; }
        const move = m => { const h2 = this.hit(m.offsetX, m.offsetY); if (h2) { remove(h2.e); gone++; this.drawRoll(); } };
        const up = () => { cv.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); if (gone) this.done(gone > 1 ? 'Remove notes' : 'Remove a note'); };
        cv.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
        return;
      }
      let drag;
      if (hit) { this.selNote = hit.e; drag = { e: hit.e, mode: hit.edge ? 'size' : 'move', x, y, t: hit.e.t, k: hit.e.key, d: hit.e.dur }; this.preview(hit.e.key); }
      else if (this.tool === 'draw') {
        const key = this.hi - Math.floor(y / this.RH), t = Math.floor(x / this.PX / this.grid) * this.grid;
        const e = { t, type: 'note', key, vel: 100, dur: this.grid };
        tr.events.push(e); this.selNote = e; drag = { e, mode: 'size', x, y, t, k: key, d: this.grid, added: true };
        this.preview(key);
      } else { this.selNote = null; this.drawRoll(); this.fillTable(); return; }
      this.drawRoll();
      const move = m => {
        const dx = (m.offsetX - drag.x) / this.PX, dy = Math.round((m.offsetY - drag.y) / this.RH);
        if (drag.mode === 'move') { drag.e.t = snap(drag.t + dx); drag.e.key = Math.max(0, Math.min(127, drag.k - dy)); }
        else drag.e.dur = Math.max(1, snap(drag.t + drag.d + dx) - drag.e.t || this.grid);
        drag.moved = true; this.drawRoll();
      };
      const up = () => {
        cv.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
        if (drag.added) this.done('Add a note'); else if (drag.moved) this.done(drag.mode === 'size' ? 'Note length' : 'Move a note'); else this.fillTable();
      };
      cv.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    });
    cv.addEventListener('keydown', ev => {
      if ((ev.key === 'Delete' || ev.key === 'Backspace') && this.selNote) { remove(this.selNote); this.done('Remove a note'); ev.preventDefault(); }
    });
    cv.addEventListener('mousemove', ev => { if (ev.buttons) return; const hit = this.hit(ev.offsetX, ev.offsetY); cv.style.cursor = this.tool === 'erase' ? (hit ? 'pointer' : 'default') : hit ? (hit.edge ? 'ew-resize' : 'move') : this.tool === 'draw' ? 'crosshair' : 'default'; });
  },

  // ---------- events of the layer ----------
  tablePanel() {
    const opSel = h('select', {}, ...M4A.EDITABLE_OPS.map(op => h('option', { value: op }, M4A.OPS[op][0])));
    return h('div', { class: 'mu-tablep' },
      h('div', { class: 'row wrap mu-tbar' }, h('b', {}, Tf('Events of layer {n}', { n: this.sel + 1 })),
        h('button', { class: 'fr-btn', onclick: () => this.addEvent('note') }, '+ ' + T('note')), opSel, h('button', { class: 'fr-btn', onclick: () => this.addEvent('cmd', +opSel.value) }, '+ ' + T('command')),
        h('span', { id: 'mu-pager', class: 'row' })),
      h('div', { class: 'mu-tablebox' }, h('table', { class: 'grid compact mu-table' },
        h('thead', {}, h('tr', {}, ...['Tick', 'Bar:beat', 'Type', 'Note / value', 'Length', 'Vel', ''].map(x => h('th', {}, x)))),
        h('tbody', { id: 'mu-tbody' }))));
  },
  addEvent(type, op) {
    const tr = this.song.tracks[this.sel]; if (!tr) return;
    const t = this.selNote ? this.selNote.t + Math.min(this.selNote.dur, 96 * 64) : 0;
    const e = type === 'note' ? { t, type, key: this.selNote ? this.selNote.key : 60, vel: 100, dur: this.grid }
      : { t, type, op, args: [op === 0xBB ? 60 : op === 0xBF || op === 0xC0 ? 64 : op === 0xBE ? 100 : 0] };
    tr.events.push(e); if (type === 'note') this.selNote = e;
    this.done(type === 'note' ? 'Add a note' : 'Add an event');
  },
  fillTable() {
    const tb = $('#mu-tbody'); if (!tb) return;
    const tr = this.song.tracks[this.sel]; tb.innerHTML = ''; if (!tr) return;
    const evs = [...tr.events].sort((a, b) => a.t - b.t || (b.type === 'cmd') - (a.type === 'cmd'));
    const PAGE = 150, pages = Math.max(1, Math.ceil(evs.length / PAGE));
    if (this.selNote) { const i = evs.indexOf(this.selNote); if (i >= 0) this.page = Math.floor(i / PAGE); }
    this.page = Math.min(this.page, pages - 1);
    const pg = $('#mu-pager'); pg.innerHTML = '';
    pg.append(h('button', { class: 'fr-btn', disabled: this.page === 0, onclick: () => { this.selNote = null; this.page--; this.fillTable(); } }, '‹'),
      h('span', { class: 'muted' }, ' ' + (this.page + 1) + '/' + pages + ' (' + evs.length + ') '),
      h('button', { class: 'fr-btn', disabled: this.page >= pages - 1, onclick: () => { this.selNote = null; this.page++; this.fillTable(); } }, '›'));
    const inp = (v, f, w = 52) => h('input', { value: v, style: { width: w + 'px' }, onchange: e => { f(e.target.value); this.done('Events'); } });
    for (const e of evs.slice(this.page * PAGE, this.page * PAGE + PAGE)) {
      const bar = Math.floor(e.t / 96) + 1, beat = (e.t % 96) / 24 + 1;
      const isNote = e.type === 'note', name = isNote ? 'note' : (M4A.OPS[e.op] || ['?'])[0];
      const valueCell = isNote ? inp(M4A.noteName(e.key), v => { const k = M4A.parseNote(v); if (k != null) e.key = k; }, 48)
        : (e.op === 0xB9 || e.op === 0xCD) ? h('span', { class: 'muted' }, e.args.join(' '))
        : inp(e.op === 0xBC || e.op === 0xC8 ? (e.args[0] << 24) >> 24 : e.op === 0xBB ? e.args[0] * 2 : e.args[0], v => { let n = parseInt(v) || 0; if (e.op === 0xBB) n = Math.round(n / 2); e.args[0] = n & 255; }, 48);
      const note2 = !isNote && e.op === 0xBB ? ' bpm' : !isNote && e.op === 0xBD ? ' ' + this.slotLabel(e.args[0]).slice(0, 22) : '';
      tb.append(h('tr', { class: e === this.selNote ? 'sel' : '', onclick: ev => { if (/INPUT|BUTTON/.test(ev.target.tagName)) return; if (isNote) { this.selNote = e; this.fillTable(); } } },
        h('td', {}, inp(e.t, v => e.t = Math.max(0, parseInt(v) || 0), 56)),
        h('td', { class: 'muted' }, bar + ':' + (+beat.toFixed(2))),
        h('td', {}, name),
        h('td', {}, valueCell, note2 ? h('span', { class: 'muted' }, document.createTextNode(note2)) : null),
        h('td', {}, isNote ? (e.dur >= M4A.HELD ? 'held' : inp(e.dur, v => e.dur = Math.max(1, parseInt(v) || 1), 44)) : ''),
        h('td', {}, isNote ? inp(e.vel, v => e.vel = Math.max(1, Math.min(127, parseInt(v) || 1)), 38) : ''),
        h('td', {}, h('button', { class: 'mu-x', title: 'delete', onclick: () => { tr.events.splice(tr.events.indexOf(e), 1); if (this.selNote === e) this.selNote = null; this.done('Remove an event'); } }, '✕'))));
    }
  },
  scrollTo(e) { const sc = $('#mu-scroll'); if (!sc) return; sc.scrollLeft = Math.max(0, e.t * this.PX - sc.clientWidth / 3); sc.scrollTop = Math.max(0, (this.hi - e.key) * this.RH - sc.clientHeight / 2); },

  // ---------- instruments (voicegroup) ----------
  instrumentPanel() {
    const s = this.song, used = new Map();
    s.tracks.forEach((t, i) => t.events.forEach(e => { if (e.type === 'cmd' && e.op === 0xBD) { if (!used.has(e.args[0])) used.set(e.args[0], new Set()); used.get(e.args[0]).add(i + 1); } }));
    const slots = this.showAll ? [...Array(128).keys()].filter(sl => used.has(sl) || this.slotLabel(sl) !== '—') : [...used.keys()].sort((a, b) => a - b);
    const cat = M4A.catalog(App.rom);
    const options = () => {
      const groups = new Map();
      cat.items.forEach((it, i) => { const g = M4A.GM[it.slot]; if (!groups.has(g)) groups.set(g, []); groups.get(g).push([i, it]); });
      return h('select', {}, h('option', { value: '' }, T('replace with…')),
        h('optgroup', { label: T('Drum kits') }, ...cat.kits.map((k, i) => h('option', { value: 'k' + i }, document.createTextNode(Tf('Drum kit {n}', { n: i + 1 }) + ' (' + Tf('{n} songs', { n: k.songs.length }) + ')')))),
        ...[...groups.entries()].map(([g, list]) => h('optgroup', { label: g }, ...list.map(([i, it]) => h('option', { value: 'i' + i }, document.createTextNode(g + ' · ' + M4A.typeName(it.entry[0]) + ' · ' + it.songs.slice(0, 4).join(',') + (it.songs.length > 4 ? '…' : '')))))));
    };
    const rows = slots.map(sl => {
      const e = s.vg[sl], t = e[0], sample = (t & 0xC7) === 0, cgb = (t & 7) && !(t & 0xC0);
      let info = '';
      if (sample && e.sampleId == null) {
        const p = new DataView(e.buffer, e.byteOffset).getUint32(4, true) & 0x1FFFFFF, dv = new DataView(App.rom.u8.buffer);
        if (p + 16 < App.rom.size) info = (dv.getUint32(p + 12, true) / 1024).toFixed(1) + ' KB, ' + Math.round(dv.getUint32(p + 4, true) / 1024) + ' Hz' + (dv.getUint32(p, true) & 0x40000000 ? ', ' + T('loops') : '');
      }
      if (e.sampleId != null) { const sm = s.samples[e.sampleId]; info = sm ? (sm.pcm.length / 1024).toFixed(0) + ' KB, ' + sm.rate + ' Hz' : T('recording'); }
      const adsr = [8, 9, 10, 11].map((b, j) => h('input', { type: 'number', min: 0, max: cgb ? (j === 2 ? 15 : 7) : 255, value: e[b], title: ['attack', 'decay', 'sustain', 'release'][j], style: { width: '52px' },
        onchange: ev => { e[b] = +ev.target.value & 255; this.changed(); this.commit('Instruments'); } }));
      const rep = options();
      rep.onchange = () => {
        const v = rep.value; if (!v) return;
        const src = v[0] === 'k' ? cat.kits[+v.slice(1)].entry : cat.items[+v.slice(1)].entry;
        s.vg[sl] = new Uint8Array(src); this._fill = null;
        s.tracks.forEach(t2 => t2.name = this.trackName(t2));
        this.changed(); this.commit('Instrument'); this.draw();
      };
      return h('tr', {}, h('td', {}, sl), h('td', {}, document.createTextNode(this.slotLabel(sl))), h('td', { class: 'muted' }, used.has(sl) ? Tf('layers {list}', { list: [...used.get(sl)].join(', ') }) : ''),
        h('td', { class: 'muted' }, document.createTextNode(info)), h('td', {}, t === 0x40 || t === 0x80 ? h('span', { class: 'muted' }, T('per key')) : adsr),
        h('td', {}, h('button', { class: 'fr-btn', title: 'Listen', onclick: () => this.preview(t === 0x80 ? 38 : 60, sl) }, '▶')), h('td', {}, rep));
    });
    return h('div', { class: 'mu-tablep' },
      h('div', { class: 'row wrap mu-tbar' }, h('b', {}, T('Instruments of this song')),
        h('label', {}, h('input', { type: 'checkbox', checked: !!this.showAll, onchange: e => { this.showAll = e.target.checked; this.drawBottom(); } }), ' ' + T('show all slots')),
        h('span', { class: 'muted' }, T('A changed set of instruments is written as a new copy for this song only. Attack, decay, sustain, release: samples 0-255, square and wave 0-7 (sustain 0-15).'))),
      h('div', { class: 'mu-tablebox' }, h('table', { class: 'grid compact' }, h('thead', {}, h('tr', {}, ...['Slot', 'Instrument', 'Used by', 'Sample', 'Attack / decay / sustain / release', '', ''].map(x => h('th', {}, x)))), h('tbody', {}, ...rows))));
  },

  // ---------- audio ----------
  ctx() { return this._ctx || (this._ctx = new (window.AudioContext || window.webkitAudioContext)()); },
  preview(key, slot) {
    const s = this.song;
    if (slot == null) { const tr = s.tracks[this.sel]; const v = tr && tr.events.find(e => e.type === 'cmd' && e.op === 0xBD); slot = v ? v.args[0] : 0; }
    const sig = Synth.noteSignal(App.rom, s, slot, key, 0.5, 110); if (!sig) return;
    const ctx = this.ctx(), b = ctx.createBuffer(1, sig.length, Synth.SR); b.copyToChannel(sig.map(v => v * 0.4), 0);
    const src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination); ctx.resume(); src.start();
  },
  mix() {
    const s = this.song, tm = Synth.tempoMap(s), len = this.length(), endSec = tm.sec(len);
    const n = Math.ceil(endSec * Synth.SR) + 1, L = new Float32Array(n), R = new Float32Array(n);
    s.tracks.forEach((tr, i) => {
      if (this.solo.size ? !this.solo.has(i) : this.mute.has(i)) return;
      if (!this.cache.has(i)) this.cache.set(i, Synth.renderTrack(App.rom, s, tr, tm, endSec));
      const r = this.cache.get(i), m = Math.min(n, r.L.length); for (let j = 0; j < m; j++) { L[j] += r.L[j]; R[j] += r.R[j]; }
    });
    let peak = 0; for (let j = 0; j < n; j++) { const a = Math.abs(L[j]), b = Math.abs(R[j]); if (a > peak) peak = a; if (b > peak) peak = b; }
    const g = peak > 0 ? Math.min(0.35, 0.95 / peak) : 0;
    for (let j = 0; j < n; j++) { L[j] *= g; R[j] *= g; }
    return { L, R, tm, endSec };
  },
  play() {
    this.stop(); if (!this.live()) return;
    Workbench.status(T('rendering…'));
    setTimeout(() => {
      const { L, R, tm, endSec } = this.mix(), ctx = this.ctx();
      const b = ctx.createBuffer(2, L.length, Synth.SR); b.copyToChannel(L, 0); b.copyToChannel(R, 1);
      const src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination);
      const lt = this.loopTick(), held = this.heldSample();
      if (this.loopPlay && held && held.looped) { src.loop = true; src.loopStart = held.loop / held.rate; src.loopEnd = Math.min(endSec, (held.pcm.length - 1) / held.rate); }
      else if (this.loopPlay && !held && lt != null && lt < this.length()) { src.loop = true; src.loopStart = tm.sec(lt); src.loopEnd = endSec; }
      ctx.resume(); src.start(); this.src = src; this.t0 = ctx.currentTime; this.drawPlay();
      const loopS = src.loop ? [src.loopStart, endSec] : null;
      src.onended = () => { if (this.src === src) this.stop(); };
      let lastBar = 0;
      const tick = () => {
        if (this.src !== src) return;
        if (!this.live()) { this.stop(); return; }                                  // the workbench was closed: the song stops
        let sec = ctx.currentTime - this.t0;
        if (loopS && sec > loopS[1]) sec = loopS[0] + (sec - loopS[0]) % (loopS[1] - loopS[0]);
        const t = tm.tick(sec);
        for (const id of ['#mu-head', '#mu-head2']) { const hd = $(id); if (hd) { hd.style.left = (t * (this.PX || this.zoom)) + 'px'; hd.style.display = 'block'; } }
        const bar = Math.floor(t / 96) + 1; if (bar !== lastBar) { lastBar = bar; this.drawStatus(bar); }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, 20);
  },
  // a song that is one held recording (imported WAV): the sample's own loop decides how it repeats
  heldSample() {
    for (const tr of this.song.tracks) {
      const n = tr.events.find(e => e.type === 'note' && e.dur >= M4A.HELD && e.t === 0); if (!n) continue;
      const v = tr.events.find(e => e.type === 'cmd' && e.op === 0xBD);
      return Synth.sampleInfo(App.rom, this.song, v ? v.args[0] : 0);
    }
    return null;
  },
  stop() {
    const was = !!this.src;
    if (this.src) { const s = this.src; this.src = null; try { s.stop(); } catch (e) { } }
    for (const id of ['#mu-head', '#mu-head2']) { const hd = $(id); if (hd) hd.style.display = 'none'; }
    if (was) { this.drawPlay(); this.drawStatus(); }
  },
  restartIfPlaying() { if (this.src) this.play(); },

  // ---------- imports and export: an import takes the place of the song in the game, as one step ----------
  async importMidi(file) {
    try {
      const midi = MusicImport.parseMidi(await file.arrayBuffer());
      const { song, warnings } = MusicImport.midiToSong(App.rom, this.song, midi);
      this.song = song; this.sel = 0; this.selNote = null; this.mute.clear(); this.solo.clear(); this.cache.clear(); this._fill = null;
      if (this.commit('Import MIDI')) toast(Tf('Imported {name}: {n} layers', { name: file.name, n: song.tracks.length }));
      warnings.forEach(w => toast(w, 'err'));
      this.draw();
    } catch (e) { console.error(e); toast(T('MIDI import failed') + ': ' + e.message, 'err'); this.reread(); }
  },
  async importAudio(file) {
    let buf;
    try { buf = await this.ctx().decodeAudioData(await file.arrayBuffer()); }
    catch (e) { toast(Tf('Could not read {name}', { name: file.name }) + ' (' + (e && e.message) + ')', 'err'); return; }
    this.audioDialog(buf, file.name);
  },
  largestFree() {
    const rom = App.rom; let n = 0, best = 0;
    for (let i = rom.freeStart; i < rom.freeEnd; i++) { if (rom.u8[i] === 0xFF) { if (++n > best) best = n; } else n = 0; }
    return best;
  },
  audioDialog(buf, name) {
    const box = $('#mu-import'); if (!box) return; box.innerHTML = '';
    const dur = buf.duration, rom = App.rom;
    const f = { start: 0, end: +dur.toFixed(2), rate: M4A.MIXER_RATE, loop: true, loopAt: 0, gain: 1 };
    let free = this.largestFree();
    const info = h('span', { class: 'muted' });
    const upd = () => {
      const bytes = Math.round((f.end - f.start) * f.rate) + 64;
      info.textContent = Tf('Size {a} MB · largest free block {b} MB', { a: (bytes / 1048576).toFixed(2), b: (free / 1048576).toFixed(2) }) + (bytes > free ? ' · ' + T('not enough space: make the ROM bigger') : '');
      info.className = bytes > free ? 'err' : 'muted';
    };
    const num = (k, step, w = 70) => h('input', { type: 'number', step, value: f[k], style: { width: w + 'px' }, oninput: e => { f[k] = +e.target.value; upd(); } });
    const rateSel = h('select', { onchange: e => { f.rate = +e.target.value; upd(); } }, ...[[13379, '13379 Hz (the game\'s mixer rate, best)'], [10512, '10512 Hz'], [8000, '8000 Hz (smallest)']].map(([v, l]) => h('option', { value: v }, l)));
    box.append(h('div', { class: 'mu-audio' },
      h('b', {}, Tf('A recording for song {n}', { n: this.song.index }) + ': ', document.createTextNode(name)),
      h('p', { class: 'wb-hint' }, Tf('The recording becomes 8-bit mono at the chosen rate (the format of the game\'s own samples) and plays as one long note, so in the game it sounds like the recording at lower quality. {d} s, {r} Hz, {c} channel(s).', { d: dur.toFixed(1), r: buf.sampleRate, c: buf.numberOfChannels })),
      h('div', { class: 'row wrap' }, h('label', {}, T('Start (s)') + ' ', num('start', 0.1)), h('label', {}, T('End (s)') + ' ', num('end', 0.1)), h('label', {}, T('Rate') + ' ', rateSel),
        h('label', {}, h('input', { type: 'checkbox', checked: f.loop, onchange: e => f.loop = e.target.checked }), ' ' + T('loop, from (s)') + ' '), num('loopAt', 0.1),
        h('label', {}, T('Volume') + ' ', num('gain', 0.05, 60))),
      h('div', { class: 'row wrap', style: { marginTop: '8px' } }, info,
        rom.size < 0x2000000 ? h('button', { class: 'fr-btn', onclick: ev => { History.step('Music · ' + T('ROM made bigger (32 MB)'), () => this.expandRom()); free = this.largestFree(); upd(); ev.target.remove(); } }, T('Make the ROM 32 MB')) : null,
        h('button', { class: 'fr-btn pri', onclick: () => {
          if (f.end <= f.start) { toast(T('The end must be after the start'), 'err'); return; }
          const bytes = Math.round((f.end - f.start) * f.rate) + 64;
          if (bytes > free) { toast(T('Not enough free space: make the ROM bigger first'), 'err'); return; }
          const pcm = this.toPcm(buf, f.start, f.end, f.rate);
          const loopStart = Math.max(0, Math.min(pcm.length - 2, Math.round((f.loopAt - f.start) * f.rate)));
          this.song = MusicImport.audioToSong(this.song, pcm, f.rate, loopStart, f.loop, Math.max(0, Math.min(1, f.gain)));
          this.song.tracks[0].name = 'Recording';
          this.sel = 0; this.selNote = null; this.mute.clear(); this.solo.clear(); this.cache.clear(); this._fill = null; box.innerHTML = '';
          if (this.commit('Import a recording')) toast(T('The recording is in the game. Press Play to hear the 8-bit version.'));
          this.draw();
        } }, T('Put it in the game')),
        h('button', { class: 'fr-btn', onclick: () => box.innerHTML = '' }, T('Cancel')))));
    upd();
  },
  // mono mix, box-filter resample to `rate`, normalize, TPDF dither -> signed 8-bit
  toPcm(buf, start, end, rate) {
    const sr = buf.sampleRate, a = Math.floor(start * sr), b = Math.min(buf.length, Math.floor(end * sr));
    const ch = [...Array(buf.numberOfChannels).keys()].map(i => buf.getChannelData(i));
    const n = Math.max(2, Math.floor((b - a) / sr * rate)), out = new Int8Array(n), mono = new Float32Array(n), step = sr / rate;
    let peak = 1e-6;
    for (let i = 0; i < n; i++) {
      const s0 = a + Math.floor(i * step), s1 = Math.max(s0 + 1, a + Math.floor((i + 1) * step));
      let acc = 0, cnt = 0; for (let j = s0; j < s1 && j < b; j++) { for (const c of ch) acc += c[j]; cnt += ch.length; }
      mono[i] = cnt ? acc / cnt : 0; if (Math.abs(mono[i]) > peak) peak = Math.abs(mono[i]);
    }
    const g = 0.98 / peak;
    for (let i = 0; i < n; i++) out[i] = Math.max(-128, Math.min(127, Math.round(mono[i] * g * 127 + (Math.random() - Math.random()) * 0.5)));
    return out;
  },
  expandRom() {
    const rom = App.rom; if (rom.size >= 0x2000000) return;
    const n = new Uint8Array(0x2000000).fill(0xFF); n.set(rom.u8);
    rom.u8 = n; rom.freeStart = 0x1000010; rom.freeEnd = 0x2000000; rom._hint = 0; rom.changed();
    toast('ROM expanded to 32 MB. IPS patches only cover 16 MB, so share the full ROM.');
  },
  exportJson() {
    const s = this.song;
    const b64 = a => { let str = ''; const u = new Uint8Array(a.buffer, a.byteOffset, a.length); for (let i = 0; i < u.length; i += 0x8000) str += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(str); };
    const out = { format: 'kl-song-1', index: s.index, priority: s.priority, reverb: s.reverb,
      voicegroup: s.vg.map(e => e.sampleId != null ? { sample: e.sampleId, entry: M4A.hexOf(e) } : M4A.hexOf(e)),
      samples: Object.fromEntries(Object.entries(s.samples).map(([k, v]) => [k, { rate: v.rate, loopStart: v.loopStart, looped: v.looped, pcm: b64(v.pcm) }])),
      tracks: s.tracks.map(t => ({ name: t.name, loopTick: t.loopTick, endTick: t.endTick, events: t.events.map(e => e.type === 'note' ? [e.t, e.key, e.vel, e.dur] : [e.t, 'cmd', e.op, ...e.args]) })) };
    download(JSON.stringify(out), 'song_' + s.index + '.song.json', 'application/json');
  },
  async importJson(file) {
    try {
      const j = JSON.parse(await file.text()); if (j.format !== 'kl-song-1') throw new Error(T('not a .song.json file'));
      const s = this.song;
      s.priority = j.priority; s.reverb = j.reverb;
      s.samples = Object.fromEntries(Object.entries(j.samples || {}).map(([k, v]) => [k, { rate: v.rate, loopStart: v.loopStart, looped: v.looped, pcm: new Int8Array(Uint8Array.from(atob(v.pcm), c => c.charCodeAt(0)).buffer) }]));
      s.vg = j.voicegroup.map(x => { const hx = typeof x === 'string' ? x : x.entry; const e = Uint8Array.from(hx.match(/../g).map(v => parseInt(v, 16))); if (typeof x !== 'string') e.sampleId = x.sample; return e; });
      s.vgOffset = -1;
      s.tracks = j.tracks.map(t => ({ name: t.name, loopTick: t.loopTick, endTick: t.endTick, offset: -1,
        events: t.events.map(e => e[1] === 'cmd' ? { t: e[0], type: 'cmd', op: e[2], args: e.slice(3) } : { t: e[0], type: 'note', key: e[1], vel: e[2], dur: e[3] }) }));
      this.sel = 0; this.selNote = null; this.cache.clear(); this._fill = null;
      if (this.commit('Import .song.json')) toast(Tf('{name} is in the game as song {n}', { name: file.name, n: s.index }));
      this.draw();
    } catch (e) { toast(e.message, 'err'); this.reread(); }
  },
};
function makeSelect2(pairs, value, onchange) {
  const s = h('select', { onchange: () => onchange(+s.value) }, ...pairs.map(([l, v]) => h('option', { value: v }, l)));
  s.value = value; return s;
}
