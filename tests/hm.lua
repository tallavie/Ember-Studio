-- Every HM in the real game (mGBA): does the game let the player use it outside battle with the badges of this run?
-- run_all.py puts the ROM's settings in P above this text:
--   P = { out, game = 'fr' | 'em', set, badges (8 characters, badge 1 first: 1 = the player has it), g, n, x, y,
--         sb1, objs, badge (the first badge flag), flags (their place in save block 1), party,
--         tasks (gTasks), menu (sMenu of menu.c), pmi (sPartyMenuInternal), pm (gPartyMenu), printers (sTextPrinters),
--         fChoose, fSelect, fRefused, fCant (party menu task functions), fieldMoves (sFieldMoves) and badgeText
--         (gText_CantUseUntilNewBadge) in the ROM,
--         tries = { { mon, pos, move, name, badge }, ... }, field = { { kind, dir, x, y, move, name, badge }, ... },
--         strengthFlag (FLAG_SYS_USE_STRENGTH) }   (addresses from the pret symbol files)
-- The test ROM (tests/suite.js) gives two Pokémon that know the HMs, sets the badges of P.badges and warps to a free
-- square in the player's room. This script opens START > POKéMON and, for each HM, picks the Pokémon, moves the
-- cursor to the move (checked against the game's own field-move list) and presses A. party_menu.c
-- (CursorCb_FieldMove) then either refuses with "This can't be used until a new BADGE is obtained."
-- (task Task_ReturnToChooseMonAfterText) or lets the move go on to its own check, which in a room says it can't be
-- used here (Task_CancelAfterAorBPress). Each answer goes to the log as "move <id> <name> ...: allowed | refused".
-- Then the field (data/scripts/field_moves.inc, the scripts of the game's own trees, rocks and boulders): the ROM
-- has a tree left of the player, a rock above and a boulder on the right. The player faces each and presses A
-- (A also answers YES): Cut and Rock Smash are allowed when the tree / rock is gone, Strength when its flag is on -
-- and then a push moves the boulder. "field <id> <name> ...: allowed | refused".
-- run_all.py puts the runs together and names the badge each HM asks for.
local K = C.GBA_KEY
local LOG = io.open(P.out .. ".txt", "w")
local function L(s) LOG:write(s .. "\n") LOG:flush() end
local function finish(ok, why) emu:screenshot(P.out .. ".png") L((ok and "PASS" or "FAIL") .. ": " .. why) os.exit(ok and 0 or 1) end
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
local function s8(v) return v >= 128 and v - 256 or v end
local function task(fn)                                               -- an active task (gTasks: 16 of 0x28 bytes) runs fn
  for t = 0, 15 do local a = P.tasks + t * 0x28 if emu:read8(a + 4) ~= 0 and emu:read32(a) == (fn | 1) then return true end end
  return false
end
local function wait(n) for i = 1, n do coroutine.yield() end end
local function press(key) emu:addKey(key) wait(4) emu:clearKeys(0x3FF) wait(14) end
local function tap(key, n) emu:addKey(key) wait(n) emu:clearKeys(0x3FF) end
local DIR, FACE = { down = K.DOWN, up = K.UP, left = K.LEFT, right = K.RIGHT }, { down = 1, up = 2, left = 3, right = 4 }
local function facing() return emu:read8(P.objs + 0x18) & 0xF end    -- the player's object: facingDirection
local function face(d)                                                -- a short tap turns the player without a step
  for k = 1, 4 do
    if facing() == FACE[d] then return end
    tap(DIR[d], 2) wait(24)
    if facing() ~= FACE[d] then press(K.B) wait(30) end               -- a menu or a message was still open
  end
  if facing() ~= FACE[d] then finish(false, "the player does not turn " .. d) end
end
local function objectAt(x, y)                                         -- an active object (gObjectEvents, 0x24 each) on the square
  for i = 1, 15 do local a = P.objs + i * 0x24 if (emu:read8(a) & 1) ~= 0 and emu:read16(a + 0x10) == x + 7 and emu:read16(a + 0x12) == y + 7 then return true end end
  return false
end
local function flagOn(f) local s = ptr(P.sb1) return ((emu:read8(s + P.flags + (f >> 3)) >> (f & 7)) & 1) == 1 end
local function waitFor(cond, n, what) for i = 1, n do if cond() then return end coroutine.yield() end finish(false, "no " .. what) end
local idx = {}                                                        -- move -> its place in the game's field-move list
for j = 15, 0, -1 do idx[emu:read16(P.fieldMoves + 2 * j)] = j end

local function main()
  -- the intro at full speed, as Play from here runs it, until the player stands on the square with the team
  while true do
    local f = emu:currentFrame()
    local g, m, x, y = loc()
    if g == P.g and m == P.n and x == P.x and y == P.y and f > 1000 and (emu:read8(P.party + 100 + 0x13) & 2) ~= 0 then break end
    if f > 60 * 60 * 5 then finish(false, "the player did not reach the square") end
    if f > 120 and f % 20 == 0 then emu:addKey((f % 300 == 140 and x < 0) and K.START or K.A) wait(3) emu:clearKeys(0x3FF) end
    coroutine.yield()
  end
  wait(180)                                                           -- the warp's fade
  local b = badgeBits()
  L("badge flags 1-8 in save block 1: " .. b .. " (set " .. P.set .. ": " .. P.badges .. ")")
  if b ~= P.badges then finish(false, "the badge flags are " .. b .. ", not " .. P.badges) end
  local x0, y0 = P.x, P.y
  face("down")                                                        -- nothing in front: no HM can be used from the menu
  do local g, m, x, y = loc() if x ~= x0 or y ~= y0 then finish(false, "the player moved while turning") end end
  press(K.START) wait(20)
  press(K.A)                                                          -- POKéMON (no Pokédex yet: the first line)
  waitFor(function() return task(P.fChoose) end, 300, "party menu after START > POKéMON")
  wait(30)
  local FM = nil                                                      -- the first field-move action number
  for _, t in ipairs(P.tries) do
    for k = 1, 6 do if s8(emu:read8(P.pm + 9)) == t.mon then break end press(K.DOWN) end
    if s8(emu:read8(P.pm + 9)) ~= t.mon then finish(false, "the cursor did not reach Pokémon " .. (t.mon + 1)) end
    press(K.A)
    waitFor(function() return task(P.fSelect) end, 120, "action menu for " .. t.name)
    wait(10)
    for k = 1, t.pos do press(K.DOWN) end
    wait(6)
    local cur, act = s8(emu:read8(P.menu + 2)), emu:read8(ptr(P.pmi) + 15 + t.pos)   -- sMenu.cursorPos, sPartyMenuInternal->actions[]
    FM = FM or act - idx[t.move]
    if cur ~= t.pos or act - FM ~= idx[t.move] then finish(false, string.format("%s: the cursor is on line %d (action %d), not on the move", t.name, cur, act)) end
    press(K.A)
    waitFor(function() return task(P.fRefused) or task(P.fCant) end, 120, "answer for " .. t.name)
    local refused = task(P.fRefused)
    wait(40)
    if refused then                                                   -- a text printer is in that message (it prints from the ROM)
      local shown = false
      for a = P.printers, P.printers + 0x480 - 4, 4 do local v = emu:read32(a) if v >= P.badgeText and v <= P.badgeText + 0x34 then shown = true end end
      if not shown then finish(false, t.name .. ": refused, but not with the badge message") end
    end
    L(string.format("move %d %s (field move %d, the editor says badge %d): %s", t.move, t.name, idx[t.move], t.badge,
      refused and "refused - This can't be used until a new BADGE is obtained." or "allowed - can't be used here"))
    for k = 1, 8 do if task(P.fChoose) then break end press(K.A) wait(20) end
    if not task(P.fChoose) then finish(false, "the party menu did not come back after " .. t.name) end
    wait(10)
  end
  L(string.format("the field-move actions start at %d", FM))
  for k = 1, 3 do press(K.B) wait(60) end                             -- out of the party menu and the start menu
  for _, t in ipairs(P.field) do
    face(t.dir)
    if not objectAt(t.x, t.y) then finish(false, "no " .. t.kind .. " object at " .. t.x .. "," .. t.y) end
    for k = 1, 16 do press(K.A) wait(30) end                          -- the script, its question (YES), the messages (at the game's text speed)
    for k = 1, 4 do press(K.B) wait(40) end                           -- close what is still open; the tree / rock goes away
    wait(120)
    local allowed, how
    if t.kind == "strength" then
      allowed = flagOn(P.strengthFlag)
      tap(DIR[t.dir], 12) wait(60)                                    -- push
      local moved = not objectAt(t.x, t.y)
      how = "Strength is " .. (allowed and "on" or "off") .. ", the boulder " .. (moved and "moved" or "did not move")
      if moved ~= allowed then finish(false, "Strength: " .. how) end
    else
      allowed = not objectAt(t.x, t.y)
      how = "the " .. (t.kind == "cut" and "tree" or "rock") .. (allowed and " is gone" or " is still there")
    end
    L(string.format("field %d %s (the editor says badge %d): %s - %s", t.move, t.name, t.badge, allowed and "allowed" or "refused", how))
    do local g, m, x, y = loc() if x ~= x0 or y ~= y0 then finish(false, "the player left the square at " .. t.name) end end
  end
  finish(true, #P.tries .. " HMs answered in the menu, " .. #P.field .. " on the field")
end

local co = coroutine.create(main)
callbacks:add("frame", function()
  if coroutine.status(co) == "dead" then return end
  local ok, err = coroutine.resume(co)
  if not ok then finish(false, "script error: " .. tostring(err)) end
end)
