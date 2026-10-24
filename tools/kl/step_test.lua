-- Steps once in a direction from where a test ROM puts the player, then keeps pressing A, with pictures.
-- P = { out, g, n, x, y, dir, frames, every }
local K = C.GBA_KEY
local SB1 = 0x03005008
local function sb() local s = emu:read32(SB1) if s < 0x02000000 or s > 0x0203FFFF then return nil end return s end
local function loc()
  local s = sb() if not s then return -1, -1, 0, 0 end
  return emu:read8(s + 4), emu:read8(s + 5), emu:read16(0x02036E38 + 0x10) - 7, emu:read16(0x02036E38 + 0x12) - 7
end
local state, t0, shot = "intro", 0, 0
local function tap(key) emu:clearKeys(0x3FF) emu:addKey(key) end
callbacks:add("frame", function()
  local f = emu:currentFrame()
  local g, m, x, y = loc()
  if f > 60 * 60 * 6 then emu:screenshot(P.out .. "_timeout.png") os.exit(1) end
  if state == "intro" then
    if g == P.g and m == P.n and x == P.x and y == P.y and f > 1000 then state = "go" t0 = f emu:clearKeys(0x3FF) return end
    if f > 120 and f % 20 == 0 then tap((f % 300 == 140) and K.START or K.A) elseif f % 20 == 3 then emu:clearKeys(0x3FF) end
  else
    local d = f - t0
    if d >= 30 and d < 50 then emu:addKey(K[P.dir]) elseif d == 50 then emu:clearKeys(0x3FF) end
    if d > 120 and d % 40 == 0 then tap(K.A) elseif d > 120 and d % 40 == 4 then emu:clearKeys(0x3FF) end
    if d % P.every == 0 then shot = shot + 1 emu:screenshot(string.format("%s_%03d.png", P.out, shot)) end
    if d >= P.frames then
      local f2 = io.open(P.out .. ".txt", "w") f2:write(string.format("end %d.%d (%d,%d)\n", g, m, x, y)) f2:close()
      os.exit(0)
    end
  end
end)
