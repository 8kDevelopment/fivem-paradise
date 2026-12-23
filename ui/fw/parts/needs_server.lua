-- Hunger and thirst, from 100 (full) to 0
local function set(p, key, value) Core.SetMeta(p.src, key, math.max(0, math.min(100, math.floor(value * 100 + 0.5) / 100))) end

function Core.Feed(src, food, drink)
    local p = Core.Find(src)
    if not p then return end
    if food then set(p, 'hunger', (p.meta.hunger or 100) + food) end
    if drink then set(p, 'thirst', (p.meta.thirst or 100) + drink) end
end
exports('Feed', Core.Feed)

AddEventHandler(EVENT .. 'playerLoaded', function(src)
    local p = Core.Find(src)
    p.meta.hunger, p.meta.thirst = p.meta.hunger or 100, p.meta.thirst or 100
end)

CreateThread(function()
    while true do
        Wait(60000)
        for src, p in pairs(Core.players) do
            if p.spawned then
                set(p, 'hunger', (p.meta.hunger or 100) - Config.HungerPerMinute)
                set(p, 'thirst', (p.meta.thirst or 100) - Config.ThirstPerMinute)
                if p.meta.hunger == 0 or p.meta.thirst == 0 then TriggerClientEvent(EVENT .. 'starving', src) end
            end
        end
    end
end)
