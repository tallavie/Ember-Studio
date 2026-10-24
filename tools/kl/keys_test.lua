-- From where a test ROM puts the player: presses a list of keys at set frames and takes pictures.
-- P = { out, g, n, x, y, seq = { {frame, "KEY", hold frames (default 4)} ... }, shots = { frame, ... }, stop = frame }
local K = C.GBA_KEY
local SB1 = 0x03005008
local function sb() local s = emu:read32(SB1) if s < 0x02000000 or s > 0x0203FFFF then return nil end return s end
local function loc()
  local s = sb() if not s then return -1, -1, 0, 0 end
  return emu:read8(s + 4), emu:read8(s + 5), emu:read16(0x02036E38 + 0x10) - 7, emu:read16(0x02036E38 + 0x12) - 7
end
local state, t0 = "intro", 0
local function tap(key) emu:clearKeys(0x3FF) emu:addKey(key) end
local shotset = {} for i, f in ipairs(P.shots) do shotset[f] = i end
callbacks:add("frame", function()
  local f = emu:currentFrame()
  if f > 60 * 60 * 6 then emu:screenshot(P.out .. "_timeout.png") os.exit(1) end
  if state == "intro" then
    local g, m, x, y = loc()
    if g == P.g and m == P.n and x == P.x and y == P.y and f > 1000 then state = "go" t0 = f emu:clearKeys(0x3FF) return end
    if f > 120 and f % 20 == 0 then tap((f % 300 == 140) and K.START or K.A) elseif f % 20 == 3 then emu:clearKeys(0x3FF) end
  else
    local d = f - t0
    for _, s in ipairs(P.seq) do
      local hold = s[3] or 4
      if d == s[1] then tap(K[s[2]]) elseif d == s[1] + hold then emu:clearKeys(0x3FF) end
    end
    if shotset[d] then emu:screenshot(string.format("%s_%03d.png", P.out, shotset[d])) end
    if d >= P.stop then os.exit(0) end
  end
end)
