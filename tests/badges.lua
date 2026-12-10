-- The gym badges of "Play from here" in the real game (mGBA). run_all.py puts the ROM's settings in P above this text:
--   P = { out, game = 'fr' | 'em', mode = 'surf' | 'obey' | 'own', badges = 1 (all) | 0 (none), g, n, x, y, face,
--         sb1, sb2, objs, badge (the first badge flag), flags (their place in save block 1), vars (the same for the
--         variables), party, inBattle, mons, script, loafLo, loafHi, avatar, state (own) }   (RAM addresses from the pret symbol files)
-- The test ROM (Emu.testRom(Emu.playSpec(...)) in tests/suite.js) gives the team, sets the badges chosen in 🏅 and
-- warps to (g.n, x, y) after the intro. As in Play from here (ember/tools.py, START_LUA) the player is then called
-- TEST. This script reads the eight badge flags from the save block, then
--   surf: faces the water and keeps pressing A: with the badges the player must be surfing, without them not;
--   obey: in the wild battle that starts on the map (a level 100 Pokémon that knows only Splash, against a level 2
--         one) it picks Splash every turn and counts the turns the game runs a "won't obey" battle script. The battle
--         began before the rename, so the team keeps the intro's trainer name: for the game it is another trainer's
--         Pokémon (traded), the kind the badges are about;
--   own:  goes on from the save state of the real Play from here start (run_all.py runs tools.startstate first), where
--         the team was given the player's name TEST too; it starts the battle by setting the variable: with no badges
--         the team must obey every turn, as the player's own Pokémon do.
local K = C.GBA_KEY
local LOG = io.open(P.out .. ".txt", "w")
local function L(s) LOG:write(s .. "\n") LOG:flush() end
local DIR = { up = K.UP, down = K.DOWN, left = K.LEFT, right = K.RIGHT }
local function ptr(a) local s = emu:read32(a) if s < 0x02000000 or s > 0x0203FFFF then return nil end return s end
local function loc()
  local s = ptr(P.sb1) if not s then return -1, -1, -1, -1 end
  return emu:read8(s + 4), emu:read8(s + 5), emu:read16(P.objs + 0x10) - 7, emu:read16(P.objs + 0x12) - 7
end
local function badgeBits()
  local s = ptr(P.sb1) if not s then return "?" end
  local out = ""
  for k = 0, 7 do local f = P.badge + k out = out .. ((emu:read8(s + P.flags + (f >> 3)) >> (f & 7)) & 1) end
  return out
end
local function bytes(a, n) local t = {} for i = 0, n - 1 do t[#t + 1] = string.format("%02X", emu:read8(a + i)) end return table.concat(t, " ") end
local function inBattle() return (emu:read8(P.inBattle) & 2) ~= 0 end
local function mon(b, o) return P.mons + b * 0x58 + o end         -- gBattleMons[b] (0 = the player's, 1 = the foe)
local function pp(b) local t = 0 for i = 0, 3 do t = t + emu:read8(mon(b, 0x24 + i)) end return t end
local held, holdUntil = nil, 0
local function press(key, frames) emu:clearKeys(0x3FF) emu:addKey(key) held = key holdUntil = emu:currentFrame() + frames end
local state, t0 = "intro", 0
local function go(s) state = s t0 = emu:currentFrame() L("-> " .. s .. " at " .. t0) end
local function finish(ok, why) emu:screenshot(P.out .. ".png") L((ok and "PASS" or "FAIL") .. ": " .. why) os.exit(ok and 0 or 1) end
local foe0, me0, disobey, inLoaf = nil, nil, 0, false

callbacks:add("frame", function()
  local f = emu:currentFrame()
  if held and f >= holdUntil then emu:clearKeys(0x3FF) held = nil end
  if f > 60 * 60 * 8 then finish(false, "timeout in " .. state) end
  local g, m, x, y = loc()
  if f % 600 == 0 then L(string.format("f=%d %s map=%d.%d pos=%d,%d", f, state, g, m, x, y)) end
  if state == "intro" and P.mode == "own" then
    if not emu:loadStateFile(P.state) then finish(false, "the save state did not load") end   -- at the first frame this script sees (about 30)
    state = "loading" return
  end
  if state == "loading" then go("loaded") return end                 -- count from the state's own frames
  if state == "intro" then
    -- obey: the battle starts as the map loads, before the player stands anywhere, so wait for the battle (the map
    -- alone is not enough: Emerald's Petalburg City is 0.0, as an empty save block reads before the game starts)
    if g == P.g and m == P.n and (P.mode == "obey" and inBattle() or x == P.x and y == P.y) and f > 1000 then emu:clearKeys(0x3FF) held = nil go("arrived") return end
    if not held and f > 120 and f % 20 == 0 then press((f % 300 == 140 and x < 0) and K.START or K.A, 3) end
    return
  end
  local d = f - t0
  if state == "loaded" then
    if d == 30 then
      local s2, s1 = ptr(P.sb2), ptr(P.sb1)
      if not s2 or not s1 then finish(false, "no save block after loading the state") end
      local who, ot, id, otid = bytes(s2, 7), bytes(P.party + 0x14, 7), bytes(s2 + 0x0A, 4), bytes(P.party + 4, 4)
      L(string.format("at %d.%d (%d,%d): player %s, trainer id %s; party 1: OT name %s, OT id %s, level %d", g, m, x, y, who, id, ot, otid, emu:read8(P.party + 0x54)))
      local b = badgeBits()
      L("badge flags 1-8 in save block 1: " .. b)
      if who ~= "CE BF CD CE FF FF FF" then finish(false, "the player is not called TEST") end
      if ot ~= who or otid ~= id then finish(false, "the test team still has another trainer's name or id") end
      if b ~= "00000000" then finish(false, "the badge flags are " .. b .. ", not 00000000") end
      emu:write16(s1 + P.vars + (0x40FC - 0x4000) * 2, 1)             -- the map's frame script starts the wild battle
      go("battle")
    end
  elseif state == "arrived" then
    if d == 30 then
      local s2 = ptr(P.sb2)
      local before = bytes(s2, 8)
      local name = { 0xCE, 0xBF, 0xCD, 0xCE, 0xFF, 0xFF, 0xFF, 0xFF }        -- TEST, as Play from here does
      for i = 1, 8 do emu:write8(s2 + i - 1, name[i]) end
      L("player name " .. before .. " -> TEST; trainer id " .. bytes(s2 + 0x0A, 4))
      L("party 1: OT name " .. bytes(P.party + 0x14, 7) .. ", OT id " .. bytes(P.party + 4, 4) .. ", level " .. emu:read8(P.party + 0x54))
      local b, want = badgeBits(), (P.badges == 1 and "11111111" or "00000000")
      L("badge flags 1-8 in save block 1: " .. b)
      if b ~= want then finish(false, "the badge flags are " .. b .. ", not " .. want) end
      go(P.mode == "surf" and "face" or "battle")
    end
  elseif state == "face" then
    if d == 1 then press(DIR[P.face], 2) elseif d > 30 then go("surf") end
  elseif state == "surf" then
    if not held and d % 30 == 0 and d < 600 then press(K.A, 3) end       -- A at the water, "yes" to Surf, the messages
    if d >= 780 then
      local fl = emu:read8(P.avatar)
      local surfing = (fl & 8) ~= 0                                     -- PLAYER_AVATAR_FLAG_SURFING
      L(string.format("after A at the water: at %d,%d (started at %d,%d), player avatar flags %02X", x, y, P.x, P.y, fl))
      if P.badges == 1 then finish(surfing, surfing and "with the badges the player surfs" or "with the badges the player could not surf")
      else finish(not surfing and x == P.x and y == P.y, (not surfing) and "without badges the player cannot surf" or "the player surfs without badges") end
    end
  elseif state == "battle" then
    if not inBattle() then if d > 900 then finish(false, "no battle") end return end
    if not foe0 then
      if emu:read8(mon(0, 0x2A)) == 100 and pp(0) > 0 and pp(1) > 0 then
        foe0, me0 = pp(1), pp(0)
        L(string.format("battle: level %d against level %d; my PP %d, the foe's %d; OT id %s", emu:read8(mon(0, 0x2A)), emu:read8(mon(1, 0x2A)), me0, foe0, bytes(mon(0, 0x54), 4)))
      end
    else
      local turns, used, sc = foe0 - pp(1), me0 - pp(0), emu:read32(P.script)
      local loaf = sc >= P.loafLo and sc < P.loafHi                     -- BattleScript_IgnoresWhileAsleep … BattleScript_IgnoresAndHitsItself
      if loaf and not inLoaf then disobey = disobey + 1 L(string.format("turn %d: won't obey (battle script %08X)", turns + 1, sc)) end
      inLoaf = loaf
      if turns >= 8 then
        L(string.format("%d turns: Splash used %d times; the game went into a won't-obey script %d times", turns, used, disobey))
        if P.mode == "own" then finish(disobey == 0 and used >= turns - 1, disobey == 0 and "without badges the test team obeys every turn (its trainer is the player)" or "the test team did not obey: the game takes it for another trainer's")
        elseif P.badges == 1 then finish(disobey == 0 and used >= turns - 1, disobey == 0 and "with the badges it obeys every turn" or "it did not obey, with all badges")
        else finish(disobey > 0, disobey > 0 and "without badges it does not obey" or "it obeyed every turn without badges") end
      end
    end
    if not held and d % 20 == 0 then press(K.A, 3) end                -- FIGHT, Splash, the messages
  end
end)
