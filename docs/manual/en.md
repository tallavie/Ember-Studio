# Welcome

**Ember Studio** is a free, open-source program for making your own Pokémon game. You start from a copy of *Pokémon FireRed (US) v1.1*. From there you change whatever you want: the maps, the people in them, the story, the Pokémon, the trainers, the items, the text, the graphics and the music. The result is a new GBA game that plays on any emulator or flash cart.

You don't need to know programming, hex editing or assembly. Everything is done with forms, a map painter and **blocks**: little coloured cards that you stack to say what happens in the game ("say this", "give a Potion", "walk three steps left").

## What you can do with it

- **Start a new game in a few minutes** with the *New game* wizard. You choose the name, the language (English or Hebrew), the professor, the three starter Pokémon, the town names and the gym leaders.
- **Build maps**: paint blocks, mark where the player can walk, and place people, trainers, items and signs. You can also draw new blocks from any picture.
- **Write a story** as a list of steps: talk to someone, beat a trainer, reach a place, a scene, a yes/no choice, a rival battle. Ember Studio turns the steps into game scripts for you.
- **Change Pokémon** (stats, types, moves, evolutions), **wild encounters**, **trainers and gym leaders**, **items and shops**, and **moves, TMs and tutors**.
- **Translate** all the text, with full right-to-left Hebrew support.
- **Replace graphics**: a new hero or character from a picture, your own title screen, and new map blocks.
- **Play instantly** in the built-in emulator. Start from the beginning, or from any spot on any map with **▶ Play from here**.
- **Go back to any change** with **History**: every change is a step, and you can keep snapshots of moments you like.
- **Check the game** for common mistakes before you share it.

## How this guide is organised

1. **Installing** Ember Studio and starting it.
2. **Your first game** with the wizard.
3. **The game board**: the five areas, the pills at the top, boards and tables, search and the Game menu. Then **History**.
4. One chapter for each part of the game: maps and the world, objects and blocks, the story, Pokémon, trainers, items, moves, text, graphics and music.
5. **Check**, **testing and playing**, and **projects and sharing**.
6. **Troubleshooting**, and the licences.

> **Tip:** The pictures in this guide come from the example game *Ember Quest*, made with the wizard. Your screens will look the same, with your own names and Pokémon.

## Important: the ROM

Ember Studio does **not** include any Nintendo game. You need your own copy of **Pokémon FireRed (US) version 1.1** or **Pokémon Emerald (US)**, as a `.gba` file. Most of the editor works with both. Where something works only in one of them, this guide says so. The original file is never changed: your project stores only *your changes*. That means you can share a project, or a patch made from it, without sharing the game itself.

# Installing and starting

## What you need

- Windows 10 or 11, 64-bit.
- **Microsoft Edge WebView2**. It is part of Windows 10/11 and is almost always installed already.
- Your FireRed (US) v1.1 ROM.
- About 200 MB of free disk space.

## Installing

Ember Studio is a single file, for example **`EmberStudio-0.7.2-beta.exe`** (the version is in the name), so there is nothing to install. Download it from the project's *Releases* page on GitHub and put it in any folder, for example `Documents\Ember Studio`. Then double-click it.

### The "Windows protected your PC" message

The first time you run it, Windows SmartScreen may show a blue window saying the app is not recognised. This happens with new programs from small open-source projects, not because something is wrong.

1. Click **More info**.
2. Click **Run anyway**.

The EXE is signed, and you can see the certificate in *Properties → Digital Signatures*. Windows only trusts a new signature after many people have downloaded the program. If you prefer, you can also build the EXE yourself from the source code (see *Projects and sharing*).

## What happens on first start

- The editor opens in its own window.
- The built-in emulator (mGBA) is copied once to `%LOCALAPPDATA%\EmberStudio\mgba`.
- Your settings, the language, the autosave and a work folder are kept in `%LOCALAPPDATA%\EmberStudio`. Your projects themselves live wherever you choose, usually in `Documents`.

## Choosing the language

The button at the bottom of the window toggles between **English** and **עברית** (it is also in **Game settings…**). The whole interface switches immediately, and in Hebrew the layout runs right-to-left. The language of the *interface* has nothing to do with the language of *your game*: you can make an English game with the Hebrew interface, and the other way round.

## Running from the source code

If you are a developer, or you don't want to run an unsigned EXE:

```
python editor/ember/server.py      # opens the editor in your browser at http://localhost:8765
python editor/ember/app.py         # the same window as the EXE (pip install pywebview pillow)
```

# Your first game: the wizard

The quickest way to start is the **New game** wizard. It asks a few questions and then creates a complete, playable project.

![The home screen](img/en/home.png)

On the start screen you have five choices:

| Button | What it does |
|---|---|
| **New game** | Asks a few questions and creates a project. Start here. |
| **Open project** | Opens a project folder you made before. |
| **Turn a ROM into a project** | Takes an existing hack or translation (a `.gba` file) and turns it into a project, so you can keep working on it. |
| **Open a ROM file** | Edits a `.gba` file with no project and no building. The file itself is never changed: your changes are kept beside it, and **Download as .gba** makes a new file when you want one. Good for small fixes. |
| **Open a hack from a patch** | An IPS, UPS, BPS or xdelta patch and your own clean ROM: see what kind of hack it is and what it changed. |

Your recent projects are listed below the buttons. Click one to open it.

## Step 1: The basics

![Step 1 of the wizard](img/en/wizard-basics.png)

- **Game name**: shown in the title bar and saved in the project. You can change it later.
- **Game language**:
  - **English** keeps the game in English.
  - **עברית (Hebrew)** adds Hebrew letters, right-to-left writing, and a full Hebrew translation of the game.
- **Project folder**: everything you make is saved here. The folder is small (usually less than 1 MB) and is ideal for Git.
- **FireRed ROM**: your own FireRed (US) v1.1 file. Ember Studio checks that it's the right version. The ROM is never changed and never copied into the project.

## Step 2: The professor

Choose the professor's name. All of the professor's lines are updated to use the new name.

## Step 3: Starter Pokémon

![Choosing the starters](img/en/wizard-starters.png)

Choose the three Pokémon the player can pick at the start. You can choose any of the first 386 Pokémon. Ember Studio updates everything that depends on the choice:

- the Poké Balls on the professor's table;
- the professor's lines about them;
- the rival's team, which grows with the rival through the game.

## Step 4: Town names

Rename the towns and cities. The new names appear on signs, on the town map, in the "you arrived at…" pop-ups and in all dialogue.

## Step 5: Gym leaders & story

![Gym leaders](img/en/wizard-gyms.png)

For each of the eight gyms, choose the leader's name and the type of their Pokémon. The leader's whole team changes to Pokémon of that type, at the right levels.

The wizard also starts your **story**: one chapter for each badge, each with a step "Beat the gym leader". You fill in the rest later in **Story**.

## Step 6: Create

Ember Studio creates the project folder and builds the game. You land on the game board with your game open. Press **▶ Build & play** to try it straight away.

> **Tip:** Every answer in the wizard can be changed later in the editor, so don't worry about getting everything right the first time.

# The game board

When a game is open, Ember Studio shows the **game board**: the whole game on one page, in five areas.

![The game board](img/en/game-board.png)

| Area | Its places |
|---|---|
| **World** | **Maps & Wild**: every map, the people and doors on it, and the wild Pokémon. |
| **Story** | **Story**: what happens, in order. **Text / Translation**: every line the game says. |
| **Cast** | **Pokémon** and **Trainers**. |
| **Things** | **Items & shops** and **Moves**. |
| **Look & Sound** | **Graphics** and **Music**. |

Click a place to open it. The labels on the lines between the areas show how they meet: trainers stand on maps, shops sell items, songs play on maps. **Where did the screens go?** at the bottom says where each screen of older versions is now.

## The pills at the top

Two floating bars, the **pills**, are always at the top of the window.

**The areas pill** (at the start):

- **The Ember gem** goes back to the game board.
- **The five areas.** The area you are in opens up and shows its places.
- **🔍 Search** (<kbd>Ctrl</kbd>+<kbd>K</kbd>). See *Search* below.

**The game pill** (at the end):

- **↶ Undo** takes back the last change (<kbd>Ctrl</kbd>+<kbd>Z</kbd>). Hold the mouse over it to see what it will undo.
- **History** lists every change in a side panel. See the *History* chapter.
- **Check** looks for problems. A badge on it counts the things worth a look. See the *Check* chapter.
- **The game's name** opens the **Game menu**.
- **▶ Play** plays the game as it is now. In a project, the button is **▶ Build & play**.

**The place's pill.** A second, thinner pill under the first two belongs to the place you are in. It holds:

- how to view the place (**Board** or **Table**);
- filters and a search box;
- the place's other pages, for example **Starters & gift Pokémon** in Pokémon.

At the bottom of the window, **Guide** opens this guide, and **עברית / English** switches the language of the editor.

## Boards, tables and the editor

Most places open as a **board**: the thing you chose in the middle, with cards around it.

- **Change things on the cards.** Click a number and type, or pick a name from a menu. Lines join each card to what it belongs to.
- **Move around.** Drag the empty board to move it, and use the mouse wheel to zoom.
- **The ladder**, the orange bar in the middle at the bottom, moves in and out, for example *Game · All Pokémon · Family · Editor*. You can go from the whole game, to all things of one kind, to one of them, and then to its **Editor**: the full form with every detail, as in older versions.
- **Table**, in the place's pill, shows every thing in the place as a row (Pokémon, moves, items). See *Tables* below.

Some work needs the whole window: painting a map, drawing a picture, editing text or music. These open on a **workbench**. It is a large sheet with its tools on a tray at the top, the work in the middle, and cards on the side. The button at the top of the sheet, with the name of the place you came from, or <kbd>Esc</kbd>, takes you back.

## Tables

![The table of Pokémon, three of them ticked](img/en/mon-table.png)

- **Sort** by clicking a column's title. Click it again to reverse the order.
- **Change a number** by clicking it and typing:
  - <kbd>Enter</kbd> keeps the new number;
  - <kbd>Tab</kbd> and the arrow keys move to the next cell;
  - <kbd>Esc</kbd> cancels.
- **An orange dot** marks a value that is different from the original game. Hold the mouse over it to see what it was.
- **Change many rows at once.** Tick rows in the first column (<kbd>Shift</kbd>+click ticks a run of rows). A bar appears at the bottom.
  - Its **Change…** button adds to a column, takes away from it, multiplies it or sets it, with a preview first.
  - The whole change is **one step** in History, so one Undo takes it all back.

## Search

**🔍 Search** (<kbd>Ctrl</kbd>+<kbd>K</kbd>) finds anything in the game: a map, a Pokémon, a legendary, a trainer, an item, a move or a place in the editor.

- Type a few letters, move with the arrows and press <kbd>Enter</kbd> to go there.
- Things of the place you are in come first.
- *Search "…" in the game's text* finds a line of dialogue.

On the board of all Pokémon, the search opens as a small box under its button. As you move through the list, the board flies to each Pokémon.

![Search over the board of all Pokémon](img/en/search.png)

## The Game menu

![The Game menu](img/en/game-menu.png)

Click the game's name in the game pill. The menu shows the game's name, where your changes are kept, and these commands:

| Command | What it does |
|---|---|
| **History** | Opens the History panel. It shows how many steps and snapshots there are. |
| **Download as .gba** | Makes a new game file with all your changes. The ROM you opened is never changed. |
| **Download as IPS** | Makes a small patch file. Share this instead of the ROM. |
| **Save project** (<kbd>Ctrl</kbd>+<kbd>S</kbd>), **Build** | Only in a project. **Build** makes `out/game.gba` in the project folder. |
| **Game settings…** | The game's language and fonts, and the editor's language. |
| **About this game** | What kind of ROM it is, its tables, and what changed. |
| **Open another game…** | Goes back to the start screen. |

## Saving and building, in short

- **Every change is in the game at once.** No screen has a "write" or "save" button, and every change becomes a step in History.
- **A ROM file stays as it was.** Your changes are kept next to it, in a file with the same name ending in `.history`. When you want the game, **Download as .gba** makes a new file.
- **A project** keeps its changes in the project folder:
  - **Save project** (<kbd>Ctrl</kbd>+<kbd>S</kbd>) writes them. A dot on the game's name means there are changes that are not saved yet.
  - **Build** applies them to your original ROM and writes a complete game to `out/game.gba`.
  - **▶ Build & play** builds the game and plays it.
- **Opening the same game again brings its History back.**

# History

Every change you make is a **step** in History, like the History panel of a photo editor. You can go back to any step, and keep named **snapshots** of moments you like.

![The History panel, one step back](img/en/history.png)

- **Undo / redo:** **↶** in the game pill or <kbd>Ctrl</kbd>+<kbd>Z</kbd> takes back the last step. <kbd>Ctrl</kbd>+<kbd>Y</kbd> brings it back. Inside a text field, these keys undo your typing instead.
- **The panel:** **History** in the game pill opens the list of steps by day, newest at the bottom. Each step says what changed, for example *Pokémon · CHIKORITA: HP 45 → 55*.
- **Going back:** click any step, and the game is exactly as it was right after it.
  - The later steps turn grey, and a bar at the top says which moment you are looking at.
  - **Back to now** returns to the newest step.
  - Play and the downloads use the game as you see it.
- **A new edit after going back deletes the grey steps**, as in a photo editor. The panel warns you first. To keep them, go back to now and make a snapshot.
- **Snapshots:** **New snapshot** gives the current moment a name, for example *Before the gyms*. Click a snapshot to go back to it. **The game as you opened it** is always at the top.
- **Only here:** the buttons at the top of the panel show the steps of every place, or **only** the place you are in. On a Pokémon or trainer board, **History of this Pokémon** (or of this trainer) shows only its own steps.
- **Width:** drag the panel's edge to make it narrower or wider. Double-click the edge for the usual width. Boards and workbenches make room for the panel, so nothing hides under it.
- **Where History is kept:**
  - next to the ROM (`<name>.gba.history`);
  - in a project (`history.json`);
  - in the browser, in the online version.

  The bottom of the panel says where, and how much room it takes.

# Maps

**World › Maps & Wild** opens on the region: the **🌍 World view**, with all the maps that connect to each other laid out the way they are in the game.

- **The list** on the left has every map in the game.
- **The side panel** shows the selected map.
- **🧱 Blocks & tiles**, the second tab at the top, is for the blocks the maps are made of.

The ladder at the bottom has four steps:

1. **Game**: the game board.
2. **Region**: the world view.
3. **Map**: the board of one map.
4. **Editor**: the map workbench.

![The world view](img/en/world.png)

## Finding a map

The list on the left shows every map in the game, by number and name, for example *3.0 Pallet Town*. Type in the box above the list to filter it. The numbers are *group.map*: group 3 is the outdoor towns and routes, and the other groups are mostly buildings and caves.

- Click a map that is part of the world, and the view moves to it and selects it.
- Click a map that is not connected to the world (the inside of a house, a cave, a gym), and it is shown on its own. Pick a town or a route in the list to go back to the world.
- **◀** folds the list away to give the map more room, and **☰** brings it back.

Every tool works the same way whichever map you pick: painting, collision, objects, the header, wild Pokémon and ▶ Play from here.

## The map board

**Open the map** (in the side panel, or in the right-click menu of a map) shows the map as a board.

![The board of a map](img/en/map-board.png)

**In the middle** is the map itself, with its people drawn on it.

- **Click a person, a sign or a door** to open it on the workbench, ready to change.
- **Paint and build** opens the workbench.
- **▶ Play from here** waits for you to click a spot on the map, and the game starts there.

**On the cards beside the map:**

- **The map:**
  - its name as the game shows it;
  - the maps it joins (click one to go to its board);
  - its **song** (with **Listen**);
  - its **weather**;
  - **📖 Story here**.
- **People & doors:** everything on the map, filtered by kind. Click a row to open it on the workbench.
- **Wild:** the wild Pokémon of the grass and the water, with their chance in percent and their levels. Change them right there, and add or remove Pokémon.

**Under the map** are the rooms its doors lead to, in the order of the doors. A line joins each door to its room. Click a room to go to its board.

## The map workbench

The tools for changing a map open on the **workbench**, a large sheet over the window. You can reach it in several ways:

- **Paint and build** on the map board;
- the buttons **🖌 Blocks**, **🏠 Stamps**, **⛔ Collision** and **👤 Objects** in the side panel of the world view;
- the modes in the toolbar above the world (**🖌 Paint**, **⛔ Collision**, **👤 People & doors**).

![The map workbench: painting with blocks](img/en/map-bench.png)

- **The tray** on the side chooses the tool: **Paint blocks**, **Stamps**, **Collision**, **People & doors** and **Resize map**.
- **The map** is in the middle. The neighbouring maps around it can be painted too.
- **The cards** on the side hold the tool (the blocks, the collision brushes, the list of objects), plus **This map** and **View**.
- **Every stroke is one step** in History, so Undo takes back one stroke at a time.
- The button at the top of the sheet, or <kbd>Esc</kbd>, returns to where you came from (the world view or the map board), with the same view.

**⚙ Header** and **🌿 Wild** are small windows that float over the world view. Drag a window by its title bar, and close it with **✕**.

## Painting

1. Open the map workbench: **Paint and build** on the map board, or **🖌 Blocks** in the side panel of the world view. It opens on **Paint blocks**.
2. Click a block on the card.
3. Click or drag on the map to paint with it.

Some useful shortcuts:

- **Right-click** the map and choose to pick the block under the mouse, to use it as your brush. Dragging with the right button copies a whole area.
- **Zoom** with the mouse wheel, or on the **View** card. **Fit the map** shows the whole map.
- **Undo** with <kbd>Ctrl</kbd>+<kbd>Z</kbd>, one stroke at a time.
- **Stamps** paints a whole piece of a map at once, such as a house with its door or a Pokémon Center.

## Collision: where the player can walk

![Collision mode](img/en/map-collision.png)

Choose **Collision** on the tray, and every square shows whether the player can walk on it:

- **Free**: the player can walk here.
- **Blocked**: walls, trees and the edges of buildings.
- **Elevation**: for bridges and ledges.

Choose a brush on the card and paint over the map. If the player walks through walls or gets stuck on an empty floor, the collision is wrong. Fix it here.

## Objects

![People & doors on the workbench](img/en/map-objects.png)

Choose **People & doors** on the tray to see everything that *does* something on the map. (A click on someone on the map board lands here with them chosen.) The card has a button for each kind, with how many there are on the map:

- **People**: anyone the player can talk to. They can stand still, look around or walk in an area.
- **Trainers**: people who battle the player when they see them.
- **Item balls**: Poké Balls on the ground with an item inside.
- **Signs**: text that appears when the player reads the sign.
- **Hidden items**: items hidden on a square, found by pressing A there.
- **Doors**: where the player goes to another map.
- **Triggers**: invisible squares that start a script when the player steps on them.

Some useful actions:

- **Add an object** with the **+** buttons on the card. Then click on the map to place it.
- **🗑 Delete selected** removes the selected object.
- **Move an object** by dragging it on the map.
- **Select an object** by clicking it on the map, or in the card's list (the view moves to it). Its settings open on the same card.
- Hover over an object to see who it is and what it says.

The next chapter goes into objects in detail.

## Map settings

The **Map** card of the map board changes the map's name (as shown in the game), its song and its weather. The **⚙ Header** window of the world view has all the settings, including the **map type** (town, route, indoors, cave…).

## ▶ Play from here

**▶ Play from here** lets you test any spot in the game:

1. Press **▶ Play from here**: on the map board, at the top of the workbench, or in the toolbar of the world view (there, select a map first).
2. Click any square on the map (or right-click a square and choose **▶ Play from here**).
3. The game starts *right there*, with a test team, so you can walk around and talk to people at once.

This is the fastest way to check a change. The test team can be changed with the 🎒 button, and the gym badges the player has with 🏅 (see *The test team*).

# The world view

The world view is the region step of **Maps & Wild**. Here you can see the shape of your region, move maps relative to each other, and paint across map edges.

## What you can do here

- **Navigate**: the mouse wheel zooms in and out. Drag with the middle button, or hold Space and drag, to move around. The mini-map in the corner shows where you are.
- **🧭 General map management** (the first mode, and a button at the top of the side panel): click a map to select it, and drag it to move it anywhere. Connections to maps it moves away from are removed, and maps it touches after the move are connected. Ctrl+Z undoes it. A map that ends up connected to nothing stays where you put it, marked *not connected*.
- **A new map**: drag a rectangle on the black area. A form opens in the side panel: **Type** (city or route), the size, **Graphics like** (the map whose look it takes) and **Name in the game** (left empty, it is *NEW TOWN* or *NEW ROUTE*). **Create map** makes it. A city of at least 16×13 blocks gets a Pokémon Center and a Mart, and in FireRed also a Fly point. A new map that touches a map is connected to it, with a path between them.
- **The name tag** in the corner of every map moves the map when you drag it, in every mode, even while painting.
- **Deselect** with Esc, a click on the empty area (in management mode), or *Deselect* in the right-click menu.
- **Right click on a map** opens a menu with everything you can do with it: open the map (its board), select or deselect, paint, collision, people & doors, resize, connections, pick the block under the mouse, play from here, 📖 Story here, build the world from this map, and delete the map. Dragging with the right button still copies blocks.
- **Select a map** by clicking it. The side panel shows its name, size and connections, plus **Open the map**, **📖 Story here** and the buttons of the tools.
- **🖌 Paint** on any map. Painting works across the edges between maps.
- **↔ Resize** (in the toolbar or the right-click menu) opens the map on the workbench, in a thick yellow frame. Drag an edge or a corner to make the map bigger or smaller, like a window. Shrinking stops at the nearest person, door or sign.
- **🗑 Delete map** (right-click menu) removes all the map's connections, and the map leaves the world. It also leaves the game's map list only when it is the last map of its group and no door leads to it (for example a map you just made). Otherwise it stays in the list, because removing it from the middle would renumber the maps after it and break their doors. The question before deleting says which maps have doors to it.
- **🔗 Connections** shows and edits which maps lead to which.
- **🗺 Redraw town map** redraws the town map (the region map in the game) so that it follows your world.
- **💾 Export map changes** and **📂 Import edits** save your world edits to a file (`world_edits.json`) and load them into another copy of the game.

If two maps overlap, or their connections disagree, a warning appears above the map. Fix it before you share the game.

## The library and editing on the map

In **🧭 General map management** and **👤 People & doors**, the side panel has a **📚 Drag onto the map** library with three lists: Pokémon, items and trainers. Drag one onto any map:

- a **Pokémon** becomes a legendary standing there (talk to it to battle it; a sprite is made from its picture if it has none);
- an **item** becomes an item ball;
- a **trainer** stands there, ready to battle.

**Double-click a person or a sign** to edit what they say right on the map, in a speech bubble with a preview of the game's message box. Ctrl+Enter saves, Esc cancels.

When you move a map, a short animation shows what changed: edges that joined glow green, edges that came apart flash red.

## 👁 Player view

Tick **👁 Player view** (in the toolbar) to see a frame the size of the game screen, 15×10 squares, around the mouse: exactly what the player sees when standing there. Everything else gets darker.

## Going through doors

In **👤 People & doors** you can follow a door to the map it leads to, and come back:

- **Right click on a door** and choose *🚪 Go through the door to …*, or **double-click the door**.
- If the map behind the door is already in the world (for example a cave that comes out on another route), the view jumps to it. Otherwise the view shows that map on its own (for example the inside of a house).
- The door you arrive at is selected and centred, with its settings on the **People & doors** card.
- **↩ Back to …** (in the right-click menu and as a button in the toolbar) goes back one step, to the map you came from, with the door you left by selected.
- After going several steps in (town → house → upstairs), **🌍 Back to the world map** goes all the way back.
- Some doors send the player back to wherever they came from (the game decides). They lead to no fixed map, so they cannot be followed.

## 🧩 Where maps meet

The world view checks all the time that connected maps fit together where they meet, the way the player will see it. It learns from the original game which blocks stand next to which, and marks what the game never does:

- **half a tree, a fence or a cliff** cut off at the edge (orange);
- **water against land with no shore** (orange);
- **a road that runs into a wall** on the other map, or no way across at all (red).

A **!** on the line between two maps opens the problem, with a picture before and after the fix. The fix changes only the map you built: a few blocks, or the map grows by up to 4 rows toward its neighbour, and the new rows close the edge naturally. People, doors and connections move with the maps. The fix is one Ctrl+Z, and **Ignore this connection** stops checking it. The side panel lists everything under **🧩 Where maps meet**.

Only places you changed are marked: the game's own dead ends stay unmarked.

## Wild Pokémon

![Painting wild Pokémon](img/en/world-wild.png)

Choose a map and open the **🌿 Wild** window (a button in the side panel), or use the **Wild** card of the map board. For each kind of encounter (*grass / cave*, *surfing*, *fishing*, *rock smash*) you can:

- choose **how often** encounters happen (rare, normal, often…);
- add Pokémon with **+ add a Pokémon…**;
- set the **level range** of each Pokémon;
- set each one's **chance** in percent. The chances always add up to 100. Change one, and the others adjust. The 🔒 lock keeps a value fixed.

The real game picks encounters from fixed slots. The chances shown are therefore rounded to the nearest possible values (≈).

# Blocks and tiles

Maps are made of **blocks** of 16×16 pixels. Each block is made of four 8×8 **tiles**. The blocks of a map come from its **tileset**: the town tileset, the cave tileset and so on.

![Blocks and tiles](img/en/tiles.png)

In **Blocks & tiles** you can:

- see all the blocks of the current map's tileset;
- change what each block looks like, and whether it is walkable;
- choose where **wild Pokémon** appear: on every spot with a block, or only on the spots you choose (FireRed and LeafGreen);
- **import a picture as new blocks**.

## Wild Pokémon on a block (FireRed and LeafGreen)

In FireRed and LeafGreen, a block's **Behaviour** does not decide where wild Pokémon appear. A setting of its own does: **Wild Pokémon on this block**.

- **No wild Pokémon**: no encounters on this block.
- **Land**: the map's *Grass / cave* list. All the tall grass and cave floors of the game use it.
- **Water**: the map's *Surfing* list.

So sand, snow or a dirt path can work like tall grass. The map also needs a *Grass / cave* list. There are two ways:

- **Every spot with this block, in the whole game:** choose the block and set **Wild Pokémon on this block** to **Land**. A block of the shared (primary) tileset is used by many maps, and all of them get the change. Wild Pokémon still appear only on maps that have their own list.
- **Only some spots of this map:** click **📍 Only on spots I choose…**. The map opens: click the spots, or drag over many (**Every spot with block …** chooses all of them on this map). Choose **Land** and click **Apply**. Each chosen spot gets a copy of its block that looks the same, with the new setting, so other spots with the same block do not change. The copies go into this area's tileset, and spots that need the same copy share it.

In Emerald the behaviour itself decides, so this setting is not shown there.

## Importing a picture as new blocks

This is the easy way to add something new to your maps, such as a statue, a flag, a building or a sign.

1. Draw or find a picture. Width and height should be multiples of 16 pixels, for example 32×48.
2. Click **Import a picture as new blocks** and choose the file.
3. Ember Studio cuts the picture into blocks, matches the colours to the tileset's palette, and adds the blocks to the tileset.
4. Go back to the world view and paint with the new blocks (**🖌 Blocks**).

> **Tip:** Pictures with few colours and clear outlines look best. Every tileset has a limited number of colours, and Ember Studio chooses the closest ones it has.

# Objects in depth

Click an object on the map board, or on the map or in the list of the **People & doors** card on the workbench, to open its settings.

## People

- **Looks like**: the sprite. Click **🖼 Change sprite…** to choose from all the characters in the game.
- **Movement**: stands still, looks around, walks in an area, or walks up and down.
- **Script**: what happens when the player talks to them. See *Blocks* below.
- **Name**: a note for you, shown only in the editor.
- **💬 Open as a conversation** shows everything they say as a chat: their lines in bubbles, in the game's own font; the player's YES / NO answers as two threads side by side; conditions ("if you already beat this trainer") and what happens (a gift, a battle, a flag) as small notes between the bubbles. Click a bubble to edit it; the preview shows the game's message box as you type.

![Choosing a sprite](img/en/sprite-gallery.png)

## Trainers

![A trainer](img/en/object-trainer.png)

A trainer is a person who battles the player when they meet:

- **Trainer**: which trainer from **Trainers**. That decides the team, the class and the picture. The class, the name and the team can be changed right on the card.
- **Sight range**: how many squares away they notice the player.
- **Intro text and defeat text**: what they say before and after the battle.
- The trainer's own board (in **Cast › Trainers**) has everything else.

## Item balls

![An item ball](img/en/object-item.png)

- **Item**: what the player gets.
- **Flag**: remembers that the ball was picked up, so it doesn't come back. Ember Studio chooses a free flag for new balls automatically.

## Signs and triggers

- **Signs** show text when the player faces them and presses A.
- **Triggers** are invisible squares that start a script when the player steps on them. They are used for scenes like "the professor stops you at the edge of town". Most of the time you will make triggers through **Story**, which does it for you.

# Blocks

A **script** is what happens when the player talks to someone, reads a sign or steps on a trigger. In Ember Studio you write scripts with **blocks**. You stack them from top to bottom, and the game runs them in that order.

![The blocks editor](img/en/object-blocks.png)

To edit a script:

1. Click **Write it with blocks** (or **Edit the blocks**) on a person, sign or trigger.
2. Click **+ Add a block** to choose a block.
3. Fill in its fields.
4. Drag blocks to change their order. **⧉** copies a block and **✕** deletes it.
5. Press **💾 Write to the game**.

![Choosing a block](img/en/block-palette.png)

## All the blocks

| Group | Block | What it does |
|---|---|---|
| **Talk** | 💬 Say | Shows a message. Press Enter in the text for a new line. |
| | ❓ Ask yes / no | Asks a question. You put different blocks under *yes* and under *no*. |
| **Give & take** | 🎁 Give an item | Gives the player an item (and a quantity). |
| | ➖ Take an item | Takes an item away. |
| | 🐾 Give a Pokémon | Gives a Pokémon at a level, with an optional message. |
| | ❤ Heal the Pokémon | Heals the whole team, like a Pokémon Center. |
| | 🛒 Open a shop | Opens a shop with the items you choose. |
| **Battle** | 🌿 Battle a wild Pokémon | Starts a battle with a wild Pokémon. |
| | ⚔ Battle a trainer | Battles a trainer, with intro and defeat text. |
| **Movement** | 🚶 Walk | Moves the player or a person, step by step, at normal, slow or fast speed. |
| | ↻ Turn | Turns someone in a direction. |
| | 🙂 Look at the player | The person turns to face the player. |
| | ❗ Emote | Shows ❗, ❓ or ♥ above someone's head. |
| | ⏱ Wait | Waits a number of seconds. |
| | 👻 Disappear / ✨ Appear | Hides or shows a person. This is remembered. |
| **Story & conditions** | 🚩 If flag | Runs different blocks depending on a flag. |
| | 🎒 If the player has | Runs different blocks depending on whether the player has an item. |
| | 🚩 Set flag / 🏳 Clear flag | Remembers (or forgets) that something happened. |
| **Effects** | 🎵 Play music | Changes the music. |
| | 🔔 Play a sound | Plays a sound effect. |
| | 🌑 Fade the screen | Fades to black, or back in. |
| | 🚪 Warp to a map | Sends the player to another map. |

> **What is a flag?** A flag is an on/off switch that the game remembers in the save file. For example "the player already got the Potion from Mom". With flags, people say something new the second time you talk to them, and items don't come back. **Story** takes care of most flags for you.

## Picking places and people

Fields like *who walks*, *who* or *where* have a **👆 Pick on the map** button (*Pick the person on the map*, *Pick the spot on the map*). Click it, then click on the map. You never need to type coordinates.

## Preview

In the story editor, **▶ Play the preview** shows a quick animation of the walking and messages in a scene, right in the editor. It's a sketch: the real result is in the game. Use **▶ Play from here** or **Test from this step** to see that.

# The story

**Story › Story** is where you write the plot of your game: what the player must do, in what order, and what people say along the way. You don't write scripts and flags by hand. You make a list of **steps**, and Ember Studio builds everything else.

It opens on the **story board**. The ladder's **Editor** step opens the full **story editor**, described in the rest of this chapter.

![The story board](img/en/story-board.png)

## The story board

**The chapters** of the game's story run along the top, from the first town on. **Your story**, at the end, holds the chapters you wrote. Click a chapter to go to it.

**The line** under the chapters shows the moments of a chapter in order. The moment you chose is big, with the ones before and after it beside it. Click a moment to choose it.

**The cards** under the chosen moment:

- **Where it happens:** the map, and what has to happen first. *How the game decides* (its flags and variables) is folded away.
- **What happens:**
  - the Pokémon or item it gives (change the Pokémon, its level or how many right there);
  - the battle;
  - **Skip this beat:** the moment does not play, but what it changes still happens, so the story goes on. A few moments that the rest of the game needs cannot be skipped.
- **What is said:** every line, in a box you can type in. A bar under each box shows how much of the game's message box the line fills. Click outside the box (or press <kbd>Ctrl</kbd>+<kbd>Enter</kbd>) to keep the change. <kbd>Esc</kbd> cancels it.

More on the board:

- **+** after a moment (or **Add your own step after it**) adds a step of your own right after it. The step opens in the editor.
- **▶ Test from here** plays the game right before the moment.
- **Show**, in the place's pill, switches between **The main story** and **Everything that happens**.

![The story editor](img/en/story.png)

## 🧭 The journey

**🧭 The journey** (the first button above the story) shows the whole game on one line, from the first town to the league. Every stop shows:

- the place and the chapter of the story;
- the badge won there, with the gym leader's picture and the level of their strongest Pokémon (click to open the trainer);
- the HMs and the Pokémon you get there, and the legendaries waiting there (click to open them);
- the main moments: click one to open it in the story.

At the top, a small curve shows the leaders' levels in order. A red dot is a leader weaker than the one before.

## How it works

- The story is a list of **chapters** (on the side). Each chapter is a list of **steps**.
- Steps happen **in order**. Each step opens the next one.
- The game remembers how far the player got in one number, the **story stage**. You don't need to manage it, but you can see which variable it uses at the top of the editor.

Click a step to edit it. Its settings open on the right.

## Kinds of steps

![Adding a step](img/en/story-add.png)

| Step | What happens |
|---|---|
| 💬 **Talk to someone** | The player talks to a person, and the blocks you write run. Example: "Mom gives you running shoes". |
| ⚔ **Beat a trainer** | The player must beat a trainer or gym leader. You can add blocks that run right after the win. |
| 📍 **Reach a place** | Something happens when the player steps on a spot. Example: the professor stops you at the edge of town. |
| 🎬 **A scene when you arrive** | A scene runs as soon as the player arrives on a map, for example a cutscene in a new town. |
| ❓ **A choice (yes / no)** | Someone asks a question, and the story splits into two paths. |
| 🥊 **Rival battle** | A battle with your rival, whose team depends on the starter the player chose. |
| 🎞 **An animated scene** | A scene you build like an animation, with a timeline. See *Animated scenes*. |

## Writing a step

For most steps you fill in:

1. **Title (only for you)**: a short name that appears in the list.
2. **Who** or **Where**: the person, or the map and spot. Use **👆 Pick on the map**.
3. **What happens**: blocks, exactly like in the blocks editor.

Each step has a **Test from this step** button (▶). It puts the whole story into the game first (also steps you added since the last time), then starts the game right before that step, with the story stage already set. The steps after it follow as they would in the game. You see exactly what a player sees at that point, without playing the whole game up to it.

## Choices and endings

![A choice](img/en/story-choice.png)

A **choice** step asks a yes/no question. Under it there are two columns:

- **✔ If they answer yes** has its own steps.
- **✘ If they answer no** has different steps.

Each path can have its own steps, its own scenes and even its own ending. After the paths, the story continues together.

## Roadblocks (guards)

Often the player must not go somewhere yet: "You can't leave town without a Pokémon!". In a **Reach a place** step or a **Talk** step you can add a **guard**: a person who stands in the way until the step is done, and then disappears. Ember Studio takes care of hiding them at the right moment.

## Characters who change over time

Under **Characters: lines that change with the story**, a person can say different lines at different points in the story. For example, a villager says "I heard about a strange Pokémon…" at the start, and "You beat the gym leader!" after the first badge. You add a line and choose **after "…"**, the step after which it starts.

## Applying the story

Press **✨ Apply the story to the game**. Ember Studio writes all the scripts, triggers and scenes into the game. You can change the story and apply it again at any time: the old version is removed first, so nothing is left behind.

> **Tip:** Work in small pieces. Write one or two steps, apply, and try them with **Test from this step**.

## The game's own story

The story editor also shows the story that is **already in the game**: Oak stopping you at the tall grass, choosing your first Pokémon, the rival battle, the parcel, every gym leader, Team Rocket, the Elite Four… Ember Studio finds it by following every script in the game, so it works for FireRed and for hacks built on it. FireRed's own moments have proper names. In a hack, whatever still matches keeps its name, and anything new is named after what it does.

![The game's own story, with a moment open](img/en/story-original.png)

The moments of the game are the grey cards under **The story of the game**, in chapters by place: Pallet Town, Viridian City, Pewter City and so on. Your own steps are in colour.

### Three ways to look at it

The buttons at the top switch between three views:

- **📜 Timeline**: the whole story, chapter by chapter, in the order of the game.
- **📍 By place**: one map at a time, with everything that happens there in order. For example, in Oak's lab: arriving, choosing a Pokémon, the rival battle, then the parcel and the Pokédex. On the Maps screen, **📖 Story here** opens this view for the map you are on.
- **🔀 Flowchart**: boxes and arrows. An arrow means "this has to happen first".

The menu next to them switches between **The main story** and **Everything that happens**, which adds side events such as gifts, fishing rods and Team Rocket grunts. The search box finds a moment by name or by place.

![One place: Oak's lab](img/en/story-place.png)

![The flowchart](img/en/story-flow.png)

### Changing a moment

Click a moment to open it on the right:

- **Happens after**: the moments that have to come first. Click one to jump to it.
- **What happens**: the Pokémon or item it gives, and the battle. You can change the Pokémon, its level, the item and how many. **Edit the team** opens the trainer's board. When a moment has alternatives, each one is listed: one per starter, or a different rival team for each starter.
- **What they say**: every line of the moment. Click a line to edit it; the preview shows the message box.
- **▶ Test from here**: starts the game on a spot you choose, with the flags and variables set as they are right before this moment.
- **How the game decides** (closed by default): the flags and variables behind it, for those who want to know.

Changes to lines, Pokémon, items and teams go straight into the game, like any other edit.

### Skipping a moment

Tick **⏭ Skip this moment** to cut a moment out, for example "Oak stops you at the tall grass". It no longer plays, but what it changes still happens, so the rest of the story does not get stuck. Its gifts are given quietly. The skip goes into the game when you press **✨ Apply the story to the game**, and you can untick it at any time.

### Your steps between two moments

The **+** next to a moment (or **+ Add a step after this**) starts a chapter of your own right after it. Use it for something like a new scene between choosing the starter and the rival battle:

1. Click **+** next to **Choose your first Pokémon**.
2. Add your steps, exactly as in your other chapters.
3. Under the chapter's title, choose which moment of the game waits for it: by default the next one, here **First battle with the rival**. Or choose *the game goes on as usual*.
4. Press **✨ Apply the story to the game**.

Now the rival battle does not start until your steps are done. Each such chapter has its own story variable, so a chapter after the rival does not wait for one after Brock.

> **Tip:** Undo is exact. Untick a skip or delete your chapter, put the story into the game again, and the game's scripts are back byte for byte.

# Animated scenes

An **🎞 animated scene** is a story step built like an animation: a legendary that lands in town, the rival who runs up to you, the professor who calls you back. Every character gets a row on a **timeline**, and you put on each row what they do and when. The map above shows the scene at the moment under the playhead.

![The scene editor](img/en/scene.png)

## Making a scene

1. In **📖 Story**, add a step and choose **🎞 An animated scene**.
2. Choose when it **starts**: when the player arrives on the map, steps on a square, or talks to someone. Then choose the map.
3. Press **🎞 Open the scene editor**. It opens over the whole window.

An empty scene offers four **📋 templates**: *a legendary arrives*, *the rival appears*, *the professor calls you* and *someone blocks the way*. A template places the characters around the player, has them come in from the edge of the map by a free way, and fills the timeline. Then change whatever you like.

## The timeline

- Time is counted in **steps**: one step is the time it takes to walk one square. So what you see in the editor is what the game does.
- **+ Add** (next to *Characters*) adds the player, a person who is already on the map, a new character for the scene, or a Pokémon or legendary.
- **Double-click a row** (or right-click it) to add an action at that time. A character's panel on the side has the same buttons.
- **Drag a clip** to move it in time, or to another character's row. Drag its right edge to make it longer.
- **Click the ruler** to move the playhead and see that moment on the map. **Space** plays the scene at the game's speed.
- **Ctrl+Z** / **Ctrl+Y** undo and redo. **Ctrl+C**, **Ctrl+V** and **Ctrl+D** copy, paste and duplicate. **Delete** removes the selected clip. **Ctrl + wheel** zooms the timeline.
- Two movements of the same character at the same time, or a walk into a wall, are marked in red, and the story's check lists them.

## Walking

**Drag from a character on the map to where they should go.** The way goes around walls, trees, water, ledges and people by itself, with as few turns as it can. Drag the yellow square at the end of a walk to make it longer. If there is no way there, the line turns red and nothing changes.

A Pokémon or a new character can **🪽 fly**: then the way goes straight over everything.

**How it arrives** (in the character's panel) adds a ready-made arrival at the playhead: *walks in from the edge*, *appears in a flash*, *lands from above* (the ground shakes, a Pokémon cries) or *comes out of a door*.

## What characters can do

| Action | |
|---|---|
| 🚶 Walk, ⤴ Jump, ↻ Turn, ⏱ Wait | Moving around. Walking can be normal, running or slow. |
| ❗ Emote | ! ? or ♥ above the head. |
| 💬 Say | The game's message box with the speaker's name. The scene waits until the player presses A. |
| ❓ Ask yes / no | YES goes on. For NO choose: go on the same, jump to a step of the scene, end the scene, or stop it so it comes again next time. The menu at the top chooses the answer the preview takes. |
| 👻 Disappear, ✨ Appear | Someone who appears later is not there at first. |
| ⚔ Battle | On a Pokémon's row: a battle with it, with legendary music and its cry. Won or caught, it is gone for good. Ran away, it stays there, and talking to it starts the battle again. Lost, the player blacks out and the scene comes again. On a person's row: a trainer battle. |
| 🎁 Give | On the player's row: a Pokémon or an item. |
| 🔊 Cry | On a Pokémon's row (choose which Pokémon it is in its panel). |

The **🎬 The whole scene** row holds what belongs to no one: **📳 shaking** (a little, medium or strong), **⚡ a flash**, **🌑 darkness** and coming back from it, **🌦 weather**, **🎵 music**, **🔔 a sound**, **🔇 silence**, and **🧱 blocks of the map that change**: take a block from the map (ground, an open door), then click the squares. They can stay changed after the scene.

Shaking, cries, music and weather go on while everyone moves. Text, questions, battles, gifts, flashes and darkness stop the scene until they are done.

## After the scene

In each character's panel, **After the scene** says what happens next: *stays where it ended* (also when the player comes back), *goes back to its place* (people of the map) or *is gone for good*.

## Trying it

**🎮 Play in the game** (in the editor and in the step) puts the story into the game and starts it right before the scene. Text the editor writes for you, such as a template's lines, is in Hebrew only when your game shows Hebrew.

Scenes work in FireRed and in Emerald.

# Pokémon

**Cast › Pokémon** opens on the board of **all Pokémon** (see *All Pokémon* below). Click one to open its own **board**.

![The board of a Pokémon](img/en/pokemon.png)

**In the middle** are its picture, name, number and types:

- click the name to rename it;
- click a type to change it;
- **‹ ›** go to the Pokémon before or after it.

Its evolution line runs under it. Click a level there to change when it evolves.

**The cards** around it can all be changed in place:

- **Basics:**
  - the base stats (drag a bar, or click a number), and their total;
  - abilities and catch rate;
  - **More** holds growth, eggs, gender, experience and held items.
- **Moves:** what it learns at each level. Change a level or a move, or **Add a move**. The line at the bottom opens the TMs and HMs it can learn.
- **Appears in:** the wild areas and the trainers that have it.
- **Pokédex:** category, height, weight and the entry text.
- **Pictures:** front, back, the shiny ones and the menu icon. Click one to draw on it on the pixel workbench (see *Graphics*).

Under the name, **▶ Test in battle** starts a battle with this Pokémon. **History of this Pokémon** shows only its own steps in History.

**Warnings next to their cause.** A change of yours can cause a problem, for example a Pokémon that learns five moves at level 1. Then a warning appears on the card where the problem is, and **Check** lists it too. Odd things that the original game already had are only notes: *the game came like this*.

## All Pokémon

The place opens here, and the ladder's **All Pokémon** step comes back here: every Pokémon on one board, in families, by region (Kanto, Johto, Hoenn).

![The board of all Pokémon](img/en/mon-all.png)

- **Hold the mouse over a family** to see its evolution tree with pictures. Click a Pokémon to open its board.
- **The type dots and Find**, in the place's pill, dim the Pokémon that don't match.
- **Highlight** marks the gift Pokémon or the legendaries.
- **🔍 Search** (<kbd>Ctrl</kbd>+<kbd>K</kbd>) flies the board to a Pokémon (see *Search*).

## The table and the editor

- **Table**, in the place's pill, lists every Pokémon with its types, stats, total, catch rate and abilities. You can sort it, change numbers in place, and change many Pokémon at once (see *Tables*).
- **Editor**, the ladder's last step, is the full form of a Pokémon. It has every field, including evolutions, egg groups, TM/HM compatibility and, in Emerald, the animation.

## Starters, gift Pokémon and fixed battles

![Gift Pokémon](img/en/gifts.png)

**🎁 Starters & gift Pokémon** (in the place's pill) lists every place in the game where the player gets a Pokémon or meets a fixed one:

- the starters;
- gifts, like the Lapras in Silph Co.;
- fixed battles, like Snorlax or the legendary birds.

Change the Pokémon or the level, and Ember Studio changes the script and the picture shown with it.

## Legendaries in the world

**🐉 Legendaries in the world** (in the place's pill) lists every Pokémon that stands on a map and is battled once: Mewtwo, the legendary birds, Lugia, Ho-Oh, Deoxys, Snorlax, the Electrode in the Power Plant, and the ones you added. Choose one to see its card:

![Legendaries in the world](img/en/legends.png)

- **Which Pokémon**, its **level** and what it **holds** (the player gets the item when catching it).
- **👁 How it looks on the map:** the sprite standing in the world. **🖼 Choose a sprite…** picks another one from the gallery. **✨ Make it from the Pokémon's picture** shrinks its battle picture to a 32×32 sprite, in the game palette that fits it best, and opens it in the pixel editor so you can touch it up before saving. When you change a legendary to a Pokémon that has no sprite of its own (for example Moltres to Kyogre), the card suggests making one.
- **📍 Where it stands:** the map, its x and y, and **Show on the map**, where you can also drag it somewhere else.

**➕ New legendary** puts a new one on any map: choose the Pokémon, the level, the map and the spot. The player talks to it, hears its cry and battles it; afterwards it is gone, caught or not. If the Pokémon has no sprite of its own, one is made from its picture.

**💾 Export Pokémon changes** saves your Pokémon edits as a file you can share or import into another project.

## Animation (Emerald)

In Emerald, every Pokémon moves when it appears in battle. The **Animation** tab of the Pokémon editor changes it:

- **The frames**: the front picture has two (up to four in the game). A slider moves between them in the same pixel editor, so you can touch up one frame against the other. *Show the other frame faintly* draws it under the one you edit. You can import a picture into a frame, copy the other frame, swap them, and save both at once.
- **The sequence**: which frame shows, and for how long.
- **The motion** when it appears, the **delay** before it, and the motion **from behind** (when it is the player's Pokémon).

The preview plays it beside the editor, and **Test in battle** shows it in the game.

# Trainers

**Cast › Trainers** opens on **all trainers**. Click one to open their own **board**.

## All trainers

The place opens here, and the ladder's **All trainers** step comes back here: every trainer of the game on one board, with their battle picture.

![The board of all trainers](img/en/trainers-all.png)

- **One picture per person.** A trainer you meet more than once, like the rival or a gym leader with rematches, is one picture. The number in its corner says how many times you meet them.
- **The groups** are the places of their first battle. **The bands** end at the gym leaders: *Badge 1* ends with Brock. In a game whose story order the program does not know, like Emerald, the bands go by level: *Up to level 15* ends with Roxanne.
- Gym leaders have a gold ring, the Elite Four and the champion a purple one, and the rival a blue one.
- **Hold the mouse over a trainer** to see their picture, place and team. For someone you meet again, it shows the team of the first battle and of the last one. Click to open their board.
- **The filters** in the place's pill dim the trainers they leave out, and **Find** looks for a name, class, number or map.
- **Not on any map** has the trainers whose battle no map starts, as far as the program can read. **Free slots** are trainer numbers with no name: click one to make a new trainer there.

## A trainer's board

![The board of a trainer](img/en/trainers.png)

**In the middle** are the trainer's battle picture, name and class. Click the name to rename the trainer, and the class to change it (Youngster, Lass, Leader…). **‹ ›** go to the trainer before or after, among the ones the place's pill shows.

**The place's pill** filters the trainers:

- **On the maps**;
- **Leaders & Elite Four**;
- **Rival**;
- **All**;
- **Free slots**.

It also has a search box, and **Difficulty along the story** (see below).

**The cards:**

- **In battle:**
  - the **items** the trainer uses (up to four);
  - **how smart** they are;
  - the **music** when they spot you;
  - **Double battle** (two Pokémon at once);
  - **Female trainer** (a pink name in battle).
- **Where they battle:** the maps they stand on (click to go there) and their battle picture. A battle that the map's story starts, like the rival's, shows the map too. **More** holds what they say and how far they see.
- **The team**, up to six Pokémon. Each card has:
  - the Pokémon (click its picture to open its board);
  - its level and strength;
  - **↑ ↓** to change the order, and **✕** to remove it.

  **Add a Pokémon** adds one more.
  - **Moves chosen here** lets you pick four moves for each Pokémon. When it is off, they use the moves they know at their level (shown in grey).
  - **Held items** gives each Pokémon an item to hold.

**History of this trainer** shows only this trainer's steps. The ladder's **Editor** step is the full form of before.

## A trainer you meet again

The rival, a gym leader with rematches, or a trainer you battle again later has a strip over the board: **Every time you meet them**. It shows each battle in order, with its map and level, and **Rematch** where no map starts it. Click a battle to open it.

The rival's battles come in three versions, one for each starter he can take. **Their starter** switches between them. When you go to another battle, the board keeps the same starter. In FireRed, the rival has nine battles: from his first Pokémon in the professor's lab to his team of six in the league, and the rematch after it.

## Difficulty along the story

The **📈 Difficulty along the story** chart shows every trainer as a point: how strong their strongest Pokémon is, from the start of the game to the end. Gym leaders are gold, rivals are blue, and trainers who are much stronger or weaker than the trainers around them are red.

- Click a point to open that trainer.
- **Fit them to the curve** fixes the trainers that stand out.
- **All trainers on the map… %** makes all the trainers of a map stronger or weaker by a percentage.

# Items and shops

**Things › Items & shops** opens on **all items**. Click an item to open its **card**. The place's pill has:

- **Board** or **Table** (see *Tables*);
- **Show**: **Items**, **Shops** and **Gym badges**;
- **Highlight** and a search box.

## All items

The place opens here, and the **All items** step of the ladder comes back here: every item of the game on one board, by its icon.

![The board of all items](img/en/items-all.png)

- **The bands** are the pockets of the bag, in the bag's order. The **Items** pocket is in groups: medicine, in battle, evolution stones, held by Pokémon, and other items.
- **Point at an item** to see it closer: its price, its description, what it does (for a TM, the move it teaches) and where it comes from: the towns whose shops sell it, the maps it lies on (with how many are hidden) and the maps where a script gives it. Click it to open its card.
- **Highlight** lights up the items sold in shops, lying on the maps, given in the story, or none of these, and dims the rest. An item in *None of these* may still come from somewhere the program can't read, such as a prize, a berry tree or what a wild Pokémon holds.
- **Search** finds an item by its name or number. Enter opens the first one.
- **⋯** has the full editor (every item in a list) and the kinds of **new item** (see *New items*).

## An item

![An item](img/en/items.png)

The card of one item, with the list of all items on the side. **All items** on the ladder goes back to the board.

For each item:

- **Name**, **price** and **description**, where it is sold, where it lies on the maps and where it is given in the story.
- **Pocket** (items, key items, Poké Balls, TMs, berries).

## ✨ What it does

At the top of the card, a few short sentences say what the item does, for example *Restores 20 HP* or *Catch chance ×2*. Below them are fields for what you can change:

- **Poké Balls:** the catch bonus of the Ultra, Great, Poké and Safari Balls (×2 = twice as easy as a Poké Ball). The rules of the special balls (Net, Nest, Timer…) are part of the game's code: they are explained but not editable.
- **Medicine:** how much HP it heals (an amount, all, or half), which status problems it cures (sleep, poison, burn, freeze, paralysis, confusion), whether it revives a fainted Pokémon, whether it works on the whole party, how much PP it restores, and the effort points of vitamins.
- **Battle items** (X Attack and the like): how many stages each stat goes up.
- **Evolution stones:** the list of Pokémon that evolve with the stone. Add a new pair (from → into) or remove one.
- **Repels:** for how many steps they work.
- **When a Pokémon holds it:** the effect chosen from a list in words (for example *Restores HP every turn* or *Boosts Fire moves*), its strength with a label that says what the number means, and an explanation.

The raw numbers are still under **Advanced**.

## 🎨 How it looks

Open **How it looks (icon)** to draw the 24×24 icon:

![Drawing an item's icon](img/en/item-icon.png)

- a pixel editor with a pen, fill, colour picker and undo;
- double-click a colour to change it, and the whole icon changes with it (colour 0 is transparent);
- **🖼 Import a picture…** fits a picture into 24×24 with 15 colours of its own;
- **Copy the icon of another item** starts from an existing icon;
- **💾 Save icon** saves it. Icons are often shared between items: saving gives this item a copy of its own, so the others do not change.

## ➕ New items

**➕ New item…** at the top of the list makes a new item in one of the game's unused slots (named *????????*). Choose what it is like: heals HP (like Potion), cures status, revives, restores PP, raises a stat for good, raises a stat in battle, an evolution stone, a held item, a repel, or something to sell. The new item copies that item's behaviour, effect and icon. Then give it a name, an icon and a description, and put it in a shop or on a map.

New Poké Balls and new berries are not possible: the game recognises them by their number.

## 🏅 Gym badges

**Gym badges** (in the place's pill) holds the pictures of the eight badges on the trainer card, 16×16 each (FireRed). Draw on them or import a picture. The badges share one palette of 16 colours and use only five of them, so there is room for colour: an imported picture takes colours no other badge uses, and the others stay as they are.

## All shops

**Show › Shops** opens **all shops**: every shop of the game on one board, in groups by town.

![The board of all shops](img/en/shops-all.png)

- **The towns** come in the story's order (FireRed and Emerald; in other games, from the cheapest shelf to the dearest). A town with more than one shop, like a department store, has a numbered card for each counter.
- **A shop's card** shows its seller and its shelf, in the order the shop shows it. Point at an item to see it closer. Click a shop to open its board.
- **Search** finds the shops of a town, or the shops that sell an item: the item lights up on their shelves.

## A shop

![A shop](img/en/shops.png)

Every shop, each Poké Mart counter and each special shop, has a board. **All shops** on the ladder goes back to all of them.

**In the middle** is the shop's clerk, named after the town.

**On the shelf** is what it sells, in the order the shop shows it:

- **the item**: click its icon to open the item, or its name to swap it for another item;
- **in how many shops it is sold**;
- **its price**. A price belongs to the item, so changing it here changes it in every shop that sells it.

**Add an item** puts one more on the shelf.

**Where it stands** and **The other shops** are on the other side. Click a shop to go to its board.

You can also create a new shop anywhere with the **🛒 Open a shop** block.

# Moves

**Things › Moves** opens on the **table** of all 354 moves: type, category, power, accuracy, PP, the chance of the extra effect, priority, what it does and who teaches it. Sort it, change numbers in place and change many moves at once (see *Tables*).

![The table of moves](img/en/moves.png)

**Card**, in the place's pill, shows one move at a time with all its settings, and **TMs, HMs & tutors** is there too.

![The card of a move](img/en/move-card.png)

For each move:

- **Name** and **description**.
- **Type**, **power**, **accuracy** and **PP**.
- **Category**: physical or special (as in FireRed, decided by the type).
- **Effect** and its chance, plus **priority**.
- **Advanced**: contact, Protect and the other flags. For an HM (Cut, Fly, Surf, Strength, Flash, Rock Smash, Waterfall, and Dive in Emerald) it also lists the eight gym badges, with the one the game asks for before the move works outside battle ticked. It is one badge, not a number of gyms: in FireRed, Surf needs badge 5, whatever the others.

## 🎬 Animation

An animation in the game is a small program of sprites, effects and sounds, not a list of pictures. The **Animation** part of a move's card lets you work with it:

- **▶ Show it in a real battle**: the move runs in the game and every second frame is photographed. A slider walks through them. (Needs the program on your computer, not the online version.)
- **🎬 Open on the timeline**: a window built like the scene editor, with a stage above and layers below. The times are measured in a real battle.
  - **Drag a clip** to move it in time. Drag the end of a background to change how long it stays. **Ctrl+Z** undoes.
  - **Add a layer**: a GIF or a picture, a background, a sound, a shake or a flash.
  - **Click a clip** to change it. A GIF layer has a pixel editor for each frame with a time for each, turning, size at the start and at the end, and where it is shown. You can drag it on the stage too.
  - **💾 Save and show in a real battle** writes the animation and runs it right away. Until then the stage is a sketch: the game's own sprites appear only as small pictures.
  - A two-turn move such as Fly has a timeline for each turn. 21 moves branch in ways that cannot be laid on one line: their timeline starts empty and replaces the animation.
  - **↶ Back to the original animation** undoes it all.
- **The graphics of this animation**: the sprite sheets it uses. Many moves share a sheet (114 share the hit star), and the card tells you how many.
- **Sounds of this animation**: listen to each sound, replace it with another game sound or upload your own (WAV, MP3, OGG: mono, 13 kHz, up to 6 seconds). The change is for this move only.

Good to know: a GIF has one palette of 15 colours for all its frames, up to 60 frames, and each frame of 64×64 takes 2 KB of the ROM. An uploaded background is 240×160 with 15 colours. The game loads eight sheets at most in one animation, and it waits for a sound to end before the battle goes on.

## TMs, HMs and move tutors

![TMs and tutors](img/en/tms.png)

- **TMs and HMs**: which move each TM teaches. The TM's name and description follow the move.
- **Move tutors**: which move each tutor in the game teaches.

Which Pokémon can learn each TM is set on each Pokémon's board (the TMs and HMs line under its moves), or in the Pokémon editor.

# Text and translation

**Story › Text / Translation** shows every piece of text in the game on a workbench: dialogue, signs, menus and names. That is more than 9,000 strings.

![Text and translation](img/en/text.png)

- **The lists** on the side:
  - all the text;
  - what is said in the message box;
  - what is still in English;
  - what has Hebrew;
  - what you changed;
  - what is too wide for the box.

  Names of Pokémon, moves and items have a list of their own.
- **Each line** shows the text as the game came, and the text in the game now. Type the new text in the box. Every line you change is one step in History, so there is nothing to save.
- **A bar under each line** shows how much of the message box it fills.
- **The tray** has **Edit lines**, **Find**, and **Find and replace**. A whole replace is one step in History.
- **The cards** on the side:
  - a preview of the line in the game's message box;
  - where the line lives in the ROM;
  - how text is written (its direction, right-aligning, and the width of the message box);
  - the translation file. **Export translations** and **Import translations…** move all the text to and from a file, so you can translate in another program or with friends.

## The built-in Hebrew translation

Ember Studio comes with a full Hebrew translation of FireRed (more than 7,000 lines). It does not contain the original English text, which belongs to Nintendo. Instead, each line carries only a short fingerprint (a hash) of the English line, and Ember Studio compares it with the text in your own ROM. A line that does not match your ROM is skipped.

## Line width

A line that is too wide for the message box is marked, and listed under **Too wide for the box**. Break it with a new line, or make it shorter. **Check** also finds these lines.

# Hebrew and fonts

Open **Game settings…** from the Game menu (click the game's name in the game pill).

![Game settings](img/en/settings.png)

**Game language** shows whether Hebrew is in the game. **Turn on Hebrew** does it all as one step in History, so one Undo takes it back. It:

- adds **Hebrew letters** to the game's fonts (the English letters stay);
- patches the game to write **right-to-left**, including mixed lines with numbers and English names;
- gives the naming screen a **Hebrew keyboard**.

**Show the steps** does the same work one step at a time.

A Hebrew game made with the wizard also gets the complete Hebrew translation of the original game (see *Text and translation*), which you can then change.

**Game fonts** opens the fonts of the game:

- **The font sheet** shows all the letters. You can redraw any letter pixel by pixel, for example to make the Hebrew letters match your style.
- **The naming-screen keyboard** is there too.

![The fonts and the Hebrew steps](img/en/hebrew.png)

**Editor language**, at the bottom of Game settings, switches the editor between English and עברית.

# Graphics

**Look & Sound › Graphics** has three parts:

- **Pokémon sprites**: the pictures of every Pokémon. Click one to draw on it.
- **All compressed graphics**: the title, the intro, menus and more.
- **🧍 Characters & title screen**: described below.

![Graphics](img/en/graphics.png)

## The pixel workbench

Every picture you draw on, from Graphics or from a Pokémon's **Pictures** card, opens on the **pixel workbench**.

![The pixel workbench](img/en/pixel-bench.png)

- **The tools** are on the tray:
  - pen, eraser and fill;
  - pick a colour;
  - line, rectangle, ellipse and select;
  - replace a colour everywhere;
  - flip and turn;
  - undo and redo.
- **The other pictures** of the same Pokémon (front, back, shiny front, shiny back) are along the bottom. Click one to switch to it.
- **The colours** card, with **Normal** or **Shiny**: click a colour to draw with it, and double-click it to change it. The first colour is see-through in the game.
- **Import PNG…** brings a picture in, **Export PNG** takes it out, and **See it in a battle** shows it in the game.
- **Every stroke is already in the game**, one step in History.

## A character from a picture

![A character from a picture](img/en/character.png)

Make a new character, for example a new hero, from one picture:

1. Click **Choose a picture…** and pick any image with a transparent background (PNG or WebP).
2. Ember Studio makes the **battle picture** (64×64, up to 15 colours plus transparency) and the **map sprite** (16×32), in the colours of the character it replaces.
3. Choose which character to replace, and fix single pixels if you want. The editor has a pen, fill, a colour picker (Pick) and undo.
4. Write it to the game.

## The title screen

Under **🎬 Title screen**:

- **Logo picture** replaces the Pokémon logo (up to 60 colours, fitted to the logo area).
- **Subtitle** is one or two lines under the logo.
- **Hero picture** is a large character on the title screen.
- **Background**: keep the original, or a new one.

Press **✨ Write the title screen**. **👁 Show the title screen** runs the game in the background and shows you the result.

# Music

**Look & Sound › Music** opens the songs of the game on a workbench.

![Music](img/en/music.png)

- **The layers** are at the top: every part of the song (an instrument), with its bars. Click a layer to work on it. **M** mutes a layer, and **S** plays it alone.
- **Under the layers** are three views of the chosen layer:
  - the **piano roll**: click an empty place to add a note, drag a note to move it, and right-click a note to remove it;
  - its **events**;
  - the **instruments**.
- **The song** card:
  - choose a song, or find one by the name of a map;
  - its speed, length, loop and echo;
  - the maps it plays on.
- **▶ Play** listens to the song inside the editor.
- **Every finished edit is in the game at once**, as one step in History.
- **Import MIDI…** or **Import WAV or MP3…** puts a new song in the place of the one that is open, as one step in History.

**Which song plays where** is chosen on each map: the **Map** card of the map board, or the **⚙ Header** window.

# Check

**Check**, in the game pill, looks for problems in the whole game.

- The badge on it counts the things worth a look.
- After you change something, the badge dims. When you stop for a few seconds, the check runs again by itself (it takes a fraction of a second).
- Click **Check** to open the list in a side panel, by category.

![Check, over the board of a Pokémon](img/en/check.png)

| Problem | Why it matters |
|---|---|
| A map that can't be loaded | The game would crash there. |
| A door that leads to a map that doesn't exist, or to a door number the map doesn't have | The player gets stuck or the game crashes. |
| An item ball with no flag, or two balls sharing a flag | The item comes back every time, or picking one hides the other. |
| The same trainer used twice | Beating one counts for both. |
| A line too wide for the message box | The text gets cut off. |
| A line still in English (in a Hebrew game) | Something was left untranslated. |
| A Pokémon you changed in a way the game can't use (too many moves at one level, an evolution that can't happen…) | The game behaves oddly, or the evolution never comes. |
| A gym leader weaker than the one before | The difficulty goes backwards. |
| Almost no free space left in the ROM | New scripts and pictures may not fit. |

- **Show** takes you to the right place.
- **Check again** runs it now.
- **Also noted** folds away things that are usually fine, for example someone standing outside the map who walks in during a scene, or odd things the original game already had.
- **Open the full check** shows the whole list on a page of its own.

![The full check](img/en/doctor.png)

## 🧭 Can the game be finished?

**Check the path**, at the bottom of the panel, walks the whole world from the player's room, the way a player can, and tells you whether the league can be reached.

- **What it follows:**
  - walls, ledges, one-way tiles and heights;
  - doors, map edges, water and waterfalls;
  - Cut trees, Rock Smash rocks and Strength boulders;
  - doors and gates that the map's own scripts open;
  - ferries and teleports done by scripts.
- **HMs:** each HM opens up once the place that gives it is reached **and** the badge that allows it is won.
- **The result** lists:
  - in order, every badge and HM the player gets, and where;
  - the badges and HMs that can never be got;
  - the places of the main story that can't be reached.

  Each comes with a **Show** button.
- **Not checked:** people standing in the way and story roadblocks (guards, a sleeping Snorlax…). Test those in the game.

# Playing and testing

![The built-in emulator](img/en/emulator.png)

Ember Studio has the **mGBA** emulator built in. It opens in a window inside the editor.

## Ways to play

| Button | Where the game starts |
|---|---|
| **▶ Play** (game pill, a ROM file) | From the beginning, as the game is right now. |
| **▶ Build & play** (game pill, a project) | Builds `out/game.gba`, then plays it from the beginning. |
| **▶ Play from here** (map board, map workbench, world view) | On the spot you click, with a test team. |
| **▶ Test from here** (story board), **▶ Test from this step** (story editor) | Right before that moment of the story, with the story stage set. |
| **▶ Test in battle** (the board of a Pokémon) | In a battle with that Pokémon. |
| **🎮 Play in the game** (an animated scene) | Right before the scene. |

A test starts right on the spot: the intro and choosing a name run quickly in the background first. In a test the player is called **TEST**, and so is the trainer of the test team: the team is the player's own and obeys at any level, with or without badges.

## Keys

| Keyboard | GBA |
|---|---|
| Arrow keys | D-pad |
| <kbd>X</kbd> | A |
| <kbd>Z</kbd> | B |
| <kbd>Enter</kbd> | Start |
| <kbd>Backspace</kbd> | Select |
| <kbd>A</kbd> / <kbd>S</kbd> | L / R |

Click the game picture first so it gets the keys.

## The emulator window

- **⏸** pauses and resumes.
- **×1 / ×2 / ×4 ⏩** is fast forward. It's great for walking long distances or skipping the intro.
- **🔊** turns the sound on or off.
- **💾 / 📂** save and load a state, a snapshot of the exact moment.
- **↻** restarts.
- **✕** closes.

## The test team

**▶ Play from here** and **Test from this step** give the player a test team, so you can battle right away. By default it is **one random Pokémon at level 50**, a new one in every test. To choose your own, press **🎒**, untick *A random Pokémon at level 50*, and choose Pokémon and levels.

**🏅**, next to it, chooses the gym badges the player has in the test (none by default; **All badges** and **No badges** tick them at once). With a badge, its HM works outside battle (a Pokémon in the team must know the move), and badges 2, 4, 6 and 8 make Pokémon of another trainer obey up to level 30, 50, 70 and all of them. The choice is kept with the test team.

> **Tip:** The test only changes a copy of the game in memory. Your project is not touched.

# Projects and sharing

## What is inside a project folder

```
My Game/
  project.json        name, language, base ROM, build steps
  rom/patch.bin       your changes to the ROM (small)
  data/*.json         the story, scripts, test team, Pokémon edits, map moves (readable)
  history.json        History: every step and snapshot
  out/game.gba        the built game (not saved in Git)
  README.md, .gitignore
```

- The project **never contains the original ROM**. When you open a project on another computer, Ember Studio asks for your own FireRed ROM once, and checks that it's the right one.
- Everything except `out/` is small and readable, which makes it perfect for **Git**: you can see what changed and go back to any version.

## Using Git

```
cd "My Game"
git init
git add .
git commit -m "First version"
```

The `.gitignore` that Ember Studio creates already leaves out `out/` and save files. You can put the project on GitHub and work on it with friends. Each person needs their own ROM.

## Sharing your game

You must not share the ROM itself (`out/game.gba`), because it contains Nintendo's game. Share one of these instead:

- **The project folder** (or its Git repository). Others open it in Ember Studio with their own ROM.
- **A patch** that turns the original FireRed into your game. **Download as IPS** in the Game menu makes one for you. Players apply it to their own ROM with a free tool such as *Floating IPS (Flips)*.

## Turning an existing ROM into a project

**📥 Turn a ROM into a project** takes a finished hack or translation and makes a project from it:

1. Choose the `.gba` file.
2. Choose the original FireRed (US) v1.1.
3. Ember Studio saves the difference as `rom/patch.bin`.

From then on, you work on it like any other project.

## Build steps (advanced)

A project can run its own **build steps**: Python scripts that run during the build and change the game further. A game can use one, for example, for its title screen and graphics. Steps are listed in `project.json`. Ember Studio runs them only when their files change, so builds stay fast.

# Troubleshooting

**Windows says the app is not recognised.**
Click *More info → Run anyway*. See *Installing*.

**"This is not FireRed (US) v1.1".**
Ember Studio only works with that version: game code BPRE, revision 1. Other versions (v1.0, European, Japanese) have the data in different places.

**The emulator window stays black.**
Wait a few seconds: the first start copies the emulator. If it stays black, close the window with ✕ and press Play again.

**▶ Play from here does nothing.**
In the world view, first click a map to select it. The button is grey until a map is selected.

**I changed the story, but nothing changed in the game.**
Press **✨ Apply the story to the game** after changing steps, then test again.

**The game crashes when entering a door.**
Open **Check** in the game pill. It finds doors that lead nowhere.

**The text is cut off.**
The line is too wide. Break it into two lines. **Text / Translation** lists these lines under **Too wide for the box**.

**I want to undo everything.**
Open **History** and click **The game as you opened it** at the top, or one of your snapshots. If you use Git, you can also go back to an older commit.

**Where are my settings?**
In `%LOCALAPPDATA%\EmberStudio`. Delete that folder to reset Ember Studio. Your projects are not there, so they are safe.

# Licences and thanks

- **Ember Studio** is free software under the **GNU General Public License v3.0** (GPL-3.0). You can use, change and share it. If you share a changed version of the program, you must share its source code too.
- **Games you make** with Ember Studio are yours. The GPL applies to the editor, not to your game. Pokémon and FireRed belong to Nintendo, Game Freak and The Pokémon Company. Share patches or projects, not ROMs.
- **mGBA** (the built-in emulator) is by Vicki Pfau and contributors, under the Mozilla Public License 2.0. The WebAssembly build is by thenick775.
- **pywebview**, **Pillow** and **PyInstaller** are used under their own licences.

This guide was made from the program itself: all the pictures are taken automatically from Ember Studio. Corrections and translations are welcome on GitHub.
