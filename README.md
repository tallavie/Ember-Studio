# Ember Studio DS (experimental)

**This branch is an experimental edition of Ember Studio for the Nintendo DS games:**
- **Pokémon Platinum**, **HeartGold** and **SoulSilver** (US versions);
- in the same Board design as Ember Studio 0.7, with an English interface.

> ⚠ **Experimental.** This is work in progress, not a release.
> - There is no download for it yet: you run it from the source (see below).
> - Things change often, and not everything is checked inside the games yet (see [What is checked](#what-is-checked)).
> - Keep a copy of your ROM, and test your game before you share it.

Looking for the FireRed editor? See Ember Studio on the [`main` branch](https://github.com/tallavie/Ember-Studio) and the [website](https://tallavie.github.io/Ember-Studio/).

## What it edits

- **Maps:**
  - The real map, read from the game's 3D map files: ground, buildings and textures, on the region board and in the map editor.
  - Layers for walls and ground types, with each tile's value written on it.
  - People, doors and triggers: drag them, choose a sprite, set where a door leads, and add new ones (+ Person, + Trigger).
  - Item balls and hidden items, + Item ball, and + Trainer. A double battle is always added as a pair.
  - Drag Pokémon, items and trainers onto the map. Add a Pokémon that stands on the map, like the legendaries.
  - Where a map meets its neighbours, and **Move borders**: a map takes a cell next to it on the region.
- **Pokémon:**
  - Stats, evolutions, the moves they learn, and the Pokédex entry.
  - Battle pictures (front, back, shiny, animation) and menu icons, also for Pokémon with forms.
  - A pixel workbench, as in 0.7, with PNG import and export. It also draws the overworld sprites and the trainer class pictures.
  - *History of this Pokémon*: every change to it.
- **Trainers:**
  - Their teams, their battle lines and the AI flags, by name.
  - Double battles, and new battle lines. New lines go to the end of the table, so no other trainer's lines move.
  - The board warns when a trainer on a map lacks what its battle needs.
- **Items, TMs and moves:**
  - Items: prices, what an item does, and the icon, with an icon editor on the item card.
  - The *All items* board, with Highlight and search, which also shows the items lying on the maps.
  - Shops: editable in Platinum, read only in HeartGold and SoulSilver.
  - TMs and HMs: the move each one teaches and who can learn it.
  - Moves: power, type, effect, and who learns them (level, TM, HM or tutor).
  - Move tutors: in Platinum, the move and who can learn it; in HeartGold and SoulSilver, who can learn it.
- **Wild Pokémon:** grass, water and fishing for every area.
- **Text:** every text file in the game.
- **History and Play:**
  - Every edit is one step in History, which you can undo.
  - **Play** opens the game as it is now in melonDS.
  - **Download as .nds** writes a new ROM. Your original file is never overwritten.

**Not in this version yet:** scripts, music, the starters (they live in the game code), and Hebrew text inside the game.

## How the ROM is written

- The ROM stays a read-only image, and only the files you changed are written back.
- A file that grew moves to the free space at the end of the ROM. The file table and the header checksum are then rewritten.
- Everything you did not change stays byte for byte as it was: the tests rebuild each game with every archive rewritten and check that the result is identical.

## What is checked

- **Automated tests:** all of them pass on Platinum, HeartGold and SoulSilver.
- **In the game (melonDS):** the editor's changes are played and checked in Platinum, starting from a save in the first town:
  - maps: people, triggers, item balls, borders, weather and Pokémon on the map;
  - trainers, double battles and new battle lines;
  - item icons, battle pictures, menu icons, overworld sprites and trainer pictures;
  - TMs and shops.
- **Not checked in the game yet:**
  - Most of the editor in HeartGold and SoulSilver. A text edit was played in HeartGold.
  - The rival's first battle.

## Running it

You need your own ROM of Pokémon Platinum, HeartGold or SoulSilver (US). ROMs are not part of this repository.

- **In a browser:** `python ember/server.py`, then open http://localhost:8765/ds.html in Chrome or Edge.
- **In its own window**, like the EXE: `python ember/app.py --ds` (needs `pip install pywebview pillow`).
- **Play needs melonDS**, which is not bundled. Put `melonDS.exe` in one of these folders:
  - `%LOCALAPPDATA%\EmberStudio\melonds`;
  - `melonds` or `tools\melonds` next to the EXE;
  - `tools\melonds` one or two folders above the EXE.

### Building the EXE

```
python -m venv .venv-ember
.venv-ember\Scripts\pip install pyinstaller pywebview pillow==12.3.0
.venv-ember\Scripts\python ember\build_exe.py --ds --no-mgba     # -> dist\EmberStudio-DS-<version>.exe
```

An EXE whose file name contains `DS` (or the `--ds` switch) opens the DS editor.

## Tests

```
node tests/ds/<test>.js <Platinum.nds> <HeartGold.nds> <SoulSilver.nds>
```

Each file in `tests/ds/` reads and rewrites one part of the games: identity, text, game data, graphics, item icons, items, maps, map drawing, shops, trainers, tutors, the Pokédex and gift Pokémon. `identity.js` rebuilds each ROM with every archive rewritten and checks that the bytes are identical.

## Files

- `ds.html`: the DS editor.
- `js/ds/`: its code:
  - the ROM image and its archives (`nds.js`, `nitro.js`, `blz.js`);
  - the game data (`game.js`, `text.js`, `trainers.js`, `items.js` and others);
  - the screens (`app.js`, `frame.js`, the `*board.js` files, `maps.js`).
- `css/ds*.css`, plus `app.css`, `frame.css` and `board.css` from Ember Studio.
- `ember/server.py`, `ember/app.py`, `ember/build_exe.py`: the backend, the window and the EXE build, shared with Ember Studio.

## Thanks

The names of the overworld sprites and much of what is known about these games' files come from the [pret](https://github.com/pret) decompilations ([pokeplatinum](https://github.com/pret/pokeplatinum), [pokeheartgold](https://github.com/pret/pokeheartgold)). Only names and layouts are used: nothing of the games' own data is in this repository.

## Licence

GPL-3.0 (`LICENSE`).
