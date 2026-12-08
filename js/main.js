// App shell: ROM loading, the screens (App.tabs, drawn inside the frame of js/frame.js), History, download as .gba / IPS.
'use strict';

const App = {
  rom: null, game: null, lists: null, tab: 'home',
  settings: Object.assign({ rtl: 'none', align: true, boxWidth: 0 }, JSON.parse(localStorage.getItem('gba-he-settings') || '{}')),
  saveSettings() { localStorage.setItem('gba-he-settings', JSON.stringify(this.settings)); },
  getLists() { return this.lists || (this.lists = Game.lists(this.rom, this.game)); },
  tabs: {
    home: ['Home', root => App.rom ? Frame.board(root) : Frame.start(root)],
    start: ['Open a game', root => Frame.start(root)],
    text: ['Text / Translation', root => TextTab.render(root)],
    hebrew: ['Hebrew & Fonts', root => Font.render(root)],
    pokemon: ['Pokémon', root => PokemonTab.render(root)],
    trainers: ['Trainers', root => TrainersTab.render(root)],
    items: ['Items & shops', root => ItemsTab.render(root)],
    moves: ['Moves', root => MovesTab.render(root)],
    maps: ['Maps & Wild', root => MapsTab.render(root)],
    story: ['📖 Story', root => StoryTab.render(root)],
    graphics: ['Graphics', root => Graphics.render(root)],
    music: ['Music', root => MusicTab.render(root)],
    doctor: ['🩺 Game check', root => Doctor.render(root)],
    hackreport: ['🔎 ROM report', root => HackScan.render(root)],
  },
  navIcons: { start: '📂', home: '🏠', maps: '🗺', story: '📖', text: '💬', pokemon: '🐾', trainers: '🧢', items: '🎒', moves: '⚔', graphics: '🎨', music: '🎵', hebrew: 'א', doctor: '🩺', hackreport: '🔎' },
  // with a game open the screens get pictures from that game: an item icon (or a Pokémon's menu icon) each, read from the
  // ROM itself, so no game art ships with the editor. A picture is used only if it is the one expected (FNV-1a of its
  // tiles; a hack may have put another item in that slot), else the next choice, else the emoji above
  navArt: { home: [[4, 0x2b49a749]], maps: [[376, 0x1da9609c], [361, 0x075608c4]], story: [[363, 0x55bb1968]], text: [[274, 0xf01f8646]],
    pokemon: [['mon', 25, 0x31ff20cf]], trainers: [[362, 0xc19c4461]], items: [[13, 0x06e01412]], moves: [[364, 0xcc3594ff]],
    graphics: [[132, 0xfddd9a6b]], music: [[350, 0x10f3ab62]], doctor: [[19, 0xe79da18b]], hackreport: [[261, 0xa2996e1a]],
    brand: [[95, 0xb82e17b6]] },                     // the Fire Stone: the editor's own mark, the tab icon and the window icon
  navArtCache: null,
  navArtLoad() {
    const out = {}, r = this.rom, g = this.game, o = g && g.offsets;
    const fnv = a => { let x = 0x811c9dc5; for (let i = 0; i < a.length; i++) x = Math.imul(x ^ a[i], 0x01000193) >>> 0; return x; };
    const draw = (px, w, hh, pal) => { const c = h('canvas', { width: w, height: hh }); c.getContext('2d').putImageData(Gfx.toImageData(px, w, hh, pal, true), 0, 0); return c; };
    const item = (i, want) => {
      if (!(o.itemIcons >= 0) || i >= (g.itemsCount || 0)) return null;
      const gd = LZ.decompress(r.u8, r.ptr(o.itemIcons + i * 8)), pd = LZ.decompress(r.u8, r.ptr(o.itemIcons + i * 8 + 4));
      if (!gd || !pd || gd.data.length < 288 || fnv(gd.data.subarray(0, 288)) !== want) return null;
      return draw(Gfx.tilesToPixels(gd.data, 24, 24), 24, 24, Gfx.readPal(pd.data, 0));
    };
    const mon = (sp, want) => {                       // the 32x32 menu icon, cut to its picture and centred in 24x24
      if (!(o.iconTable >= 0) || !(o.iconPalIdx >= 0) || !(o.iconPals >= 0)) return null;
      const p = r.ptr(o.iconTable + sp * 4); if (p < 0 || fnv(r.u8.subarray(p, p + 0x200)) !== want) return null;
      const px = Gfx.tilesToPixels(r.u8.subarray(p, p + 0x200), 32, 32), pal = Gfx.readPal(r.u8, o.iconPals + Math.min(2, r.u8[o.iconPalIdx + sp]) * 32);
      let x0 = 32, y0 = 32, x1 = -1, y1 = -1;
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (px[y * 32 + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (x1 < 0 || x1 - x0 > 23 || y1 - y0 > 23) return null;
      const c = h('canvas', { width: 24, height: 24 }), w = x1 - x0 + 1, hh = y1 - y0 + 1;
      c.getContext('2d').drawImage(draw(px, 32, 32, pal), x0, y0, w, hh, 12 - (w >> 1), 12 - (hh >> 1), w, hh);
      return c;
    };
    for (const [k, choices] of Object.entries(this.navArt)) {
      for (const c of choices) {
        let cv = null; try { cv = c[0] === 'mon' ? mon(c[1], c[2]) : item(c[0], c[1]); } catch (e) { cv = null; }
        if (cv) { out[k] = cv; break; }
      }
    }
    this.navArtCache = out;
  },
  // the icon of a screen: the game's picture (a fresh copy, for the side bar or the search list) or the emoji
  navIcon(k) {
    const cv = this.navArtCache && this.navArtCache[k];
    if (!cv) return this.navIcons[k] || '•';
    const c = h('canvas', { width: 24, height: 24, class: 'pixel nav-art' }); c.getContext('2d').drawImage(cv, 0, 0); return c;
  },
  navArtApply() {
    if (typeof Frame !== 'undefined') Frame.update(true);   // the areas pill draws the pictures
    // the browser tab and the EXE's window: the game's Fire Stone while a game is open
    const art = this.navArtCache && this.navArtCache.brand, fav = $('#favicon');
    let png = null;
    if (art) { const c = h('canvas', { width: 48, height: 48 }), x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(art, 0, 0, 48, 48); png = c.toDataURL('image/png'); }   // x2, sharp
    if (fav) fav.href = png || 'ember/icon.png';
    if (typeof Host !== 'undefined' && Host.ok) Host.json('POST', '/api/window-icon', { png: png ? png.split(',')[1] : '' }).catch(() => {});
  },
  show(tab) {
    if (!this.rom && tab !== 'home' && tab !== 'start') tab = 'home';
    if (tab !== this.tab) this.prev = this.tab;                       // where a workbench place's Back goes
    this.tab = tab;
    Frame.noteTab(tab); Frame.closePop(); Frame.context(null); Frame.update(true);
    if (typeof DataTable !== 'undefined') DataTable.leave(tab);
    if (typeof Workbench !== 'undefined') Workbench.close(true);
    const root = $('#main');
    const lock = this.rom && this.locked(tab);
    if (lock) {
      if (this.game.access === 'view' && typeof ExpView !== 'undefined' && ExpView.has(tab)) { ExpView.render(tab, root); return; }   // expansion: read only
      root.innerHTML = ''; root.append(lock); return;
    }
    try { this.tabs[tab][1](root); }
    catch (e) { console.error(e); root.innerHTML = ''; root.append(h('div', { class: 'panel err' }, 'Error: ' + e.message)); }
  },

  // a ROM open for viewing only (js/hackscan.js): a tab whose tables were not found safely shows why, not wrong data
  NEEDS: { pokemon: ['baseStats', 'speciesNames'], moves: ['moveData', 'moveNames'], items: ['items'], trainers: ['trainers', 'speciesNames'],
    maps: ['mapGroups'], story: ['mapGroups'], doctor: ['mapGroups'], graphics: ['frontPics'], hebrew: [null] },
  // the tables each tab can change (an editable ROM whose code for one of them was replaced locks that tab)
  EDITS: { pokemon: ['baseStats', 'speciesNames', 'learnsets', 'evolutions', 'tmCompat', 'tmMoves', 'tutors', 'dexEntries', 'frontPics', 'backPics', 'pals', 'shinyPals', 'iconTable'],
    trainers: ['trainers', 'trainerPics', 'trainerPals'], items: ['items', 'itemEffects', 'itemIcons'], moves: ['moveData', 'moveNames', 'moveDescs'], maps: ['mapGroups', 'wild'], story: ['mapGroups'],
    graphics: ['frontPics', 'backPics', 'pals', 'shinyPals'] },
  locked(tab) {
    const g = this.game, need = this.NEEDS[tab];
    if (!g || !need) return null;
    if (g.access !== 'view') {
      const repl = (this.EDITS[tab] || need).filter(k => k && g.replacedReaders && g.replacedReaders.has(k));
      if (!repl.length) return null;
      return h('div', { class: 'panel' }, h('h2', {}, '🔒 ' + T(this.tabs[tab][0].replace(/^\p{Extended_Pictographic}\S* /u, ''))),
        h('p', {}, T('The hack replaced the code of the game that reads these tables with its own code, so their layout may be new. This part of the editor stays off until it knows that layout.')),
        h('p', { class: 'muted' }, repl.join(', ')), h('button', { class: 'btn', onclick: () => this.show('hackreport') }, '🔎 ' + T('ROM report')));
    }
    const miss = need.filter(k => !k || !(g.offsets[k] >= 0));
    if (!miss.length) return null;
    return h('div', { class: 'panel' }, h('h2', {}, '🔒 ' + T(this.tabs[tab][0].replace(/^\p{Extended_Pictographic}\S* /u, ''))),
      h('p', {}, tab === 'hebrew' ? T('The Hebrew patch is made for the original game, and the code of this ROM was changed: the patch would not fit it.')
        : T('This part of the editor is off for this ROM: the tables it needs were not found in a way the editor can trust.')),
      miss.filter(Boolean).length ? h('p', { class: 'muted' }, T('Missing') + ': ' + miss.filter(Boolean).join(', ')) : null,
      h('button', { class: 'btn', onclick: () => this.show('hackreport') }, '🔎 ' + T('ROM report')));
  },

  romVersion: 0,
  isBuildOutput() { return this.rom && /kachollavan/i.test(this.rom.name); },
  async load(buffer, name, original, opts = {}) {
    const rom = new Rom(buffer, name);
    if (original) rom.original = new Uint8Array(original);
    if (!/^BP[EGR]/.test(rom.code) && !(await ask(Tf('Header code "{code}" is not a Gen 3 Pokémon game. Load anyway?', { code: rom.code })))) return;
    if (!opts.project && typeof Project !== 'undefined' && Project.cur) { Project.close(); this.projectUI(); }
    if (opts.project) History.detach();                 // Project.open attaches the history once the game is built
    this.rom = rom;
    this.game = Game.detect(rom);
    rom.readOnly = this.game.access === 'view';
    this.lists = null;
    if (this.game.rtl && Font.rtlStatus() === 'on') { this.settings.rtl = 'engine'; this.saveSettings(); }
    TextTab.reset(); MapsTab.reset(!!opts.fromDisk); Graphics.reset(); MusicTab.reset(); if (typeof Wild !== 'undefined') Wild.reset(); if (typeof Project !== 'undefined') Project.resetData();
    this.romVersion++;
    rom.onChange(() => { this.romVersion++; this.lastEdit = Date.now(); this.dirtyUI(); this.scheduleAutosave(); });
    try { this.navArtLoad(); } catch (e) { console.warn(e); this.navArtCache = null; }
    this.navArtApply();
    $$('.needrom').forEach(b => b.disabled = false);
    if (!opts.project) {
      const hr = await History.attach(rom, { path: opts.path });
      if (hr.restored) toast(Tf('{n} changes from last time are back (History)', { n: hr.restored }));
      else if (hr.archived) toast(T('This ROM is not the one its history was made on: the old history was put aside'), 'err');
    }
    if (opts.path) Frame.rememberRom(opts.path);
    Frame.scheduleCheck();
    if (typeof DataTable !== 'undefined') DataTable.reset();          // no ticks or sorting carried over from another game
    this.show(this.tab === 'start' ? 'home' : this.tab);
  },
  dirtyUI() { Frame.update(); },
  // something is not kept yet: a project with unsaved changes, or History still writing
  unsaved() { return !!this.rom && ((typeof Project !== 'undefined' && Project.cur && this.rom.dirty) || History.pendingSave); },
  // after History moved the game back or forward: forget what the screens read from the ROM and draw the screen again
  afterHistory() {
    if (!this.rom) return;
    this.lists = null; this.romVersion++;
    const g = this.game;
    try { if (g && g.offsets && g.offsets.mapGroups >= 0) g.mapGroups = Game.readMapGroups(this.rom, g.offsets.mapGroups); } catch (e) { console.warn(e); }
    TextTab.stale(); Graphics.reset(); MusicTab.stale();           // the text lines and the song are read again, not scanned again
    if (typeof Wild !== 'undefined' && Wild.sync) Wild.sync();      // a wild table that moved (a new area) may have moved back
    if (typeof MapsTab !== 'undefined' && MapsTab.clearCaches) MapsTab.clearCaches();
    if (typeof WorldTab !== 'undefined' && WorldTab.refresh) WorldTab.refresh();
    if (typeof Workbench !== 'undefined' && Workbench.on) { Workbench.refresh(); return; }   // the workbench stays open and reads the game again
    this.show(this.tab);
  },
  histUI() { Frame.update(); },
  // the name of a step in History: the screen, and the thing on it ('Pokémon · CHARIZARD', 'Maps & Wild · PALLET TOWN')
  stepLabel() {
    const t = this.tabs[this.tab]; if (!t || !this.rom) return null;
    const screen = t[0].replace(/^\p{Extended_Pictographic}\S* /u, ''), L = this.getLists();
    let what = null;
    if (this.tab === 'pokemon' && PokemonTab.sel) what = L.species[PokemonTab.sel];
    else if (this.tab === 'trainers' && TrainersTab.sel) what = TrainersTab.label(TrainersTab.sel);
    else if (this.tab === 'items' && ItemsTab.sel) what = L.items[ItemsTab.sel];
    else if (this.tab === 'items' && ItemsTab.selShop != null && typeof ShopBoard !== 'undefined') what = ShopBoard.title(ItemsTab.selShop);
    else if (this.tab === 'moves' && MovesTab.sel) what = (L.moves || [])[MovesTab.sel];
    else if (this.tab === 'story' && typeof StoryBoard !== 'undefined' && StoryBoard.cur) what = StoryBoard.cur;
    else if (this.tab === 'maps' && WorldTab.active && WorldTab.active()) { const [g, n] = String(WorldTab.active()).split('.').map(Number), hp = (this.game.mapGroups[g] || [])[n]; if (hp != null) what = typeof MapBoard !== 'undefined' ? MapBoard.label(g + '.' + n) : Game.mapName(this.rom, this.game, this.rom.u8[hp + 20]); }
    return what ? screen + ' · ' + what : screen;
  },
  // the browser only: the whole game, to continue without picking the file again (the program opens files by path)
  scheduleAutosave() {
    if (Host.ok) return;
    clearTimeout(this._as);
    this._as = setTimeout(() => DB.put(DB.LAST, { name: this.rom.name, data: this.rom.u8.buffer.slice(0), original: this.rom.original.buffer.slice(0), time: Date.now(), stamp: FileLink.stamp }).catch(e => console.warn(e)), 2000);
  },
  download() {
    const name = this.rom.name.replace(/\.gba$/i, '') + (/_he$/i.test(this.rom.name.replace(/\.gba$/i, '')) ? '' : '_he') + '.gba';
    download(this.rom.u8, name); this.rom.dirty = false; $('#dirty').textContent = '';
  },
  // Game settings › Turn on Hebrew: Hebrew fonts + the right-to-left engine + the keyboard (+ the translation, if there is
  // one), as one step in History. The game file comes out with Download as .gba, like every other change.
  async turnOnHebrew() {
    if (!this.rom) return;
    if (!this.game.rtl) { toast(T('Hebrew works with FireRed (US) v1.1 and Emerald (US). This ROM is') + ' ' + this.game.name, 'err'); return; }
    History.begin('Turn on Hebrew');
    try { await this.hebrewPatch(); } catch (e) { return; } finally { History.end(); }
    toast(T('Hebrew is on. To get the game: Download as .gba.'));
    this.show(this.tab);
  },
  patchToNewFile() { return this.turnOnHebrew(); },      // the button on the Game fonts screen
  // Play: the game as it is on screen now; a project is built first
  play() { return typeof Project !== 'undefined' && Project.cur ? Project.build(true) : Emu.playNow(); },
  async hebrewPatch() {
    try { Font.patchAll(); } catch (e) { toast(e.message, 'err'); throw e; }
    if (window.HEBREW_NAMES) TextTab.applyNamePack();
    const pack = (window.TRANSLATIONS || {})[this.game.patchKey];
    if (pack) {
      toast('Applying Hebrew translation (' + Object.keys(pack).length + ' strings)…');
      await new Promise(r => setTimeout(r, 50));
      const rep = await TextTab.applyTranslation(pack);
      toast('Translated ' + rep.applied + ' strings' + (rep.errors.length ? ', ' + rep.errors.length + ' errors (see console)' : ''));
      if (rep.errors.length) console.warn(rep.errors);
    }
  },
  downloadIPS() {
    try { download(this.rom.makeIPS(), this.rom.name.replace(/\.gba$/i, '') + '_he.ips'); }
    catch (e) { toast(e.message, 'err'); }
  },

  // busy overlay: App.busy('Building…') shows it, App.busy() hides it
  busy(msg) {
    let el = $('#busy');
    if (!msg) { if (el) el.remove(); return; }
    if (!el) { el = h('div', { id: 'busy', class: 'busy' }, h('div', { class: 'panel' }, h('div', { class: 'spinner' }), h('span'))); document.body.append(el); }
    el.querySelector('span').textContent = msg;
  },
  projectUI() {
    const p = Project.cur;
    document.title = (p ? p.pj.name + ' — ' : '') + 'Ember Studio';
    Frame.update();
  },

  // the browser's "continue where you left off": the whole game as it was, then its History finds its place
  async restoreLast(r) {
    await App.load(r.data, r.name, r.original);
    const a = new Uint8Array(r.data), b = new Uint8Array(r.original); let diff = a.length !== b.length;
    for (let i = 0; !diff && i < a.length; i += 4096) if (a[i] !== b[i]) diff = true;
    if (diff) { App.rom.dirty = true; App.dirtyUI(); }
    const hd = await DB.get('handle').catch(() => null);
    if (hd && hd.name === r.name && (await hd.requestPermission({ mode: 'read' })) === 'granted') { await FileLink.attach(hd, null, r.stamp); FileLink.check(); }
  },
  async openFile(file, handle) {
    if (this.rom && Project.cur && this.rom.dirty && !(await ask(T('Discard unsaved changes to the current ROM?'), { danger: true }))) return;
    await History.save();
    await this.load(await file.arrayBuffer(), file.name);
    if (handle) await FileLink.attach(handle, file); else FileLink.detach();
    toast('Loaded ' + file.name);
  },
};

App.dropFile = async function (e) {
  const it = e.dataTransfer.items && e.dataTransfer.items[0], file = e.dataTransfer.files[0];
  if (!file) return;
  if (HackScan.isPatchName(file.name) || PatchFmt.detect(new Uint8Array(await file.slice(0, 8).arrayBuffer()))) return HackScan.openPatch(file);
  let handle = null;
  try { if (it && it.getAsFileSystemHandle) handle = await it.getAsFileSystemHandle(); } catch (x) { handle = null; }
  App.openFile(file, handle && handle.kind === 'file' ? handle : null);
};

// ---------- tiny IndexedDB wrapper ----------
// the online beta (site/beta/) shares the browser storage with the stable version in site/app/: its own autosave
const DB = {
  LAST: /\/beta\//.test(location.pathname) ? 'last-beta' : 'last',
  open() { return this._db || (this._db = new Promise((res, rej) => { const r = indexedDB.open('gba-hebrew-editor', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); },
  async tx(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('kv', mode), s = t.objectStore('kv'), r = fn(s); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); },
  get(k) { return this.tx('readonly', s => s.get(k)); },
  put(k, v) { return this.tx('readwrite', s => s.put(v, k)); },
  del(k) { return this.tx('readwrite', s => s.delete(k)); },
};

window.addEventListener('DOMContentLoaded', async () => {
  // the bundled fonts (css/fonts) before anything is shown: the boards place their cards by measured size, and a font that
  // arrives later would move the text under them. Local files, so this is quick; never more than a second.
  const fontsIn = Promise.race([Promise.all([document.fonts.load('600 14px "Instrument Sans"'), document.fonts.load('600 14px Heebo', 'אב')]).catch(() => {}),
    new Promise(r => setTimeout(r, 1000))]);
  { const ql = new URLSearchParams(location.search).get('lang'); if (ql) I18N.lang = ql; }   // screenshots for the guide: language without saving it
  I18N.apply();
  Frame.init();
  window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && App.rom) { e.preventDefault(); Search.open(); } });
  $('#btnHelp').onclick = async () => {                // the PDF guide: the system viewer through the backend, or a new tab in a plain browser
    if (Host.ok) { try { await Host.json('POST', '/api/guide', { lang: I18N.lang }); } catch (e) { toast(e.message, 'err'); } }
    else window.open('docs/Ember-Studio-Guide-' + (I18N.lang === 'he' ? 'he' : 'en') + '.pdf', '_blank');
  };
  $('#btnLang').onclick = async () => { if (App.rom && Project.cur && App.rom.dirty && !(await ask(T('Switching the language reloads the editor. Your work is autosaved in the browser — continue?')))) return; await History.save(); I18N.set(I18N.lang === 'he' ? 'en' : 'he'); location.reload(); };
  // History: Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z) everywhere, unless a text field or an editor with its own undo has them
  History.onChange(() => App.histUI());
  window.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || !App.rom) return;
    const k = e.code, t = e.target, tag = t && t.tagName;
    if (k !== 'KeyZ' && k !== 'KeyY') return;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable) || (tag === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(t.type))) return;
    if (document.querySelector('.modal-back')) return;
    setTimeout(() => { if (e.defaultPrevented) return; if (k === 'KeyY' || e.shiftKey) History.forward(); else History.back(); }, 0);
  });
  await Host.init();
  window.addEventListener('beforeunload', e => { if (App.unsaved()) { History.save(); e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => { e.preventDefault(); App.dropFile(e); });
  await fontsIn;
  App.projectUI();
  App.show('home');
  const q = new URLSearchParams(location.search);
  if (q.get('testsuite') || q.get('docshot') || q.get('selftest') || q.get('nohistory')) History.persist = false;   // tests and guide pictures start from the clean ROM
  if (q.get('testsuite') || q.get('selftest')) Frame.autoCheck = false;            // the Check badge runs only when the tests ask
  if (q.get('selftest')) selfTest(q.get('selftest'), q.get('rom'));
  if (q.get('docshot')) DocShot.run(q);
  if (q.get('testsuite')) { const t = document.createElement('script'); t.src = 'tests/suite.js'; t.onload = () => TestSuite.run(q); document.body.append(t); }   // tests/run_all.py
});

// EmberStudio.exe --selftest out.json [--rom x.gba]: what works inside the program window (WebView2)
async function selfTest(out, romPath) {
  const r = { time: new Date().toISOString(), ua: navigator.userAgent, host: Host.ok, info: Host.info, isolated: window.crossOriginIsolated, sab: typeof SharedArrayBuffer !== 'undefined', lang: I18N.lang };
  try {
    if (romPath) {
      const bytes = await Host.readFile(romPath);
      await App.load(bytes.slice().buffer, 'selftest.gba');
      r.romLoaded = App.game ? App.game.name : null;
      await Emu.run(bytes, { name: 'selftest' });
      await new Promise(res => setTimeout(res, 6000));
      const m = Emu._mod(), p = m.filePaths();
      r.emuScreenshot = !!m.screenshot('selftest.png');                 // the emulator's own screenshot (a WebGL canvas cannot be read back)
      const png = m.FS.readFile(p.screenshotsPath + '/selftest.png');
      r.screenshot = 'data:image/png;base64,' + btoa(Array.from(png, c => String.fromCharCode(c)).join(''));
    }
  } catch (e) { r.error = e.message; }
  await Host.writeJSON(out, r);
}
