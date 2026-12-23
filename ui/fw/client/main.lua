-- The player's side: spawning, money display, inventory and messages.
EVENT = GetCurrentResourceName() .. ':'
Core = { data = nil, calls = {} }

function Core.Notify(text, kind)
    SendNUIMessage({ action = 'notify', text = tostring(text), kind = kind })
end
RegisterNetEvent(EVENT .. 'notify', Core.Notify)

-- jobs that other resources added on the server
local function addJobs(jobs)
    for name, job in pairs(jobs or {}) do
        if not Config.Jobs[name] then
            local grades = {}
            for i, g in pairs(job.grades) do grades[tonumber(i)] = g end
            job.grades = grades
            Config.Jobs[name] = job
            TriggerEvent(EVENT .. 'jobAdded', name, job)
        end
    end
end
AddStateBagChangeHandler(EVENT .. 'jobs', 'global', function(_, _, jobs) addJobs(jobs) end)
CreateThread(function() addJobs(GlobalState[EVENT .. 'jobs']) end)

-- ask the server. Without a function it waits and returns the answer
local nextCall = 0
function Core.Call(name, cb, ...)
    nextCall = nextCall + 1
    local wait = not cb and promise.new() or nil
    Core.calls[nextCall] = cb or function(...) wait:resolve({ n = select('#', ...), ... }) end
    TriggerServerEvent(EVENT .. 'call', nextCall, name, ...)
    if wait then
        local r = Citizen.Await(wait)
        return table.unpack(r, 1, r.n)
    end
end

RegisterNetEvent(EVENT .. 'answer', function(id, ...)
    local cb = Core.calls[id]
    Core.calls[id] = nil
    if cb then cb(...) end
end)

local function setData(data)
    local old = Core.data
    Core.data = data
    SendNUIMessage({ action = 'data', data = data })
    TriggerEvent(EVENT .. 'dataChanged', data, old)
end

-- spawning ---------------------------------------------------------
local function spawnAt(c, first)
    exports.spawnmanager:spawnPlayer({ x = c.x, y = c.y, z = c.z, heading = c.w, model = Core.data.gender == 'f' and 'mp_f_freemode_01' or 'mp_m_freemode_01' }, function()
        local ped = PlayerPedId()
        if first or GetPedDrawableVariation(ped, 3) == 0 then SetPedDefaultComponentVariation(ped) end
        TriggerServerEvent(EVENT .. 'spawned')
        TriggerEvent(EVENT .. 'spawned')
    end)
end

RegisterNetEvent(EVENT .. 'enter', function(data, at, isNew)
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'enter', config = { currency = Config.Currency, hud = Config.Hud, hudPlace = Config.HudPlace, needs = Config.HungerPerMinute ~= nil, items = Config.Items, max = Config.MaxWeight, accounts = Config.Accounts } })
    setData(data)
    TriggerEvent(EVENT .. 'playerLoaded', data, isNew)
    spawnAt(at, true)
    -- after dying, wake up at the closest hospital
    exports.spawnmanager:setAutoSpawnCallback(function()
        local pos, best, dist = GetEntityCoords(PlayerPedId()), Config.Hospitals[1], 1e9
        for _, h in ipairs(Config.Hospitals) do
            local d = #(pos - vec3(h.x, h.y, h.z))
            if d < dist then best, dist = h, d end
        end
        spawnAt(best)
    end)
end)

RegisterNetEvent(EVENT .. 'data', setData)

RegisterNetEvent(EVENT .. 'choose', function(list, slots)
    exports.spawnmanager:setAutoSpawn(false)
    ShutdownLoadingScreen()
    ShutdownLoadingScreenNui()
    DoScreenFadeIn(0)
    SetNuiFocus(true, true)
    SendNUIMessage({ action = 'choose', name = Config.Name, currency = Config.Currency, list = list, slots = slots })
end)

RegisterNetEvent(EVENT .. 'left', function()
    TriggerEvent(EVENT .. 'playerLeft')
    Core.data = nil
    exports.spawnmanager:setAutoSpawn(false)
    SendNUIMessage({ action = 'left' })
    TriggerServerEvent(EVENT .. 'ready')
end)

RegisterNetEvent(EVENT .. 'heal', function(amount)
    local ped = PlayerPedId()
    SetEntityHealth(ped, math.min(GetEntityMaxHealth(ped), GetEntityHealth(ped) + amount))
end)

CreateThread(function()
    while not NetworkIsSessionStarted() do Wait(100) end
    exports.spawnmanager:setAutoSpawn(false)
    TriggerServerEvent(EVENT .. 'ready')
end)

-- death is reported once, so other scripts can react -----------------
CreateThread(function()
    local dead = false
    while true do
        Wait(500)
        local now = Core.data ~= nil and IsEntityDead(PlayerPedId())
        if now ~= dead then
            dead = now
            TriggerEvent(EVENT .. (dead and 'died' or 'revived'))
        end
    end
end)

-- screens ------------------------------------------------------------
for _, name in ipairs({ 'pick', 'create', 'delete' }) do
    RegisterNUICallback(name, function(data, cb)
        TriggerServerEvent(EVENT .. name, name == 'create' and data or data.slot)
        cb(true)
    end)
end

local open = false
local function inventory(state)
    if state and not Core.data then return end
    open = state
    SetNuiFocus(state, state)
    SendNUIMessage({ action = 'inventory', open = state })
end
RegisterCommand('inventory', function() inventory(not open) end, false)
RegisterKeyMapping('inventory', 'Open inventory', 'keyboard', Config.InventoryKey)
RegisterNUICallback('close', function(_, cb) inventory(false) cb(true) end)
RegisterNUICallback('item', function(data, cb)
    if data.what == 'use' then
        inventory(false)
        TriggerServerEvent(EVENT .. 'use', data.name)
    elseif data.what == 'give' or data.what == 'throw' then
        TriggerServerEvent(EVENT .. data.what, data.name, data.count)
    end
    cb(true)
end)

exports('GetPlayerData', function() return Core.data end)
exports('IsLoaded', function() return Core.data ~= nil end)
exports('Call', Core.Call)
exports('Notify', Core.Notify)
