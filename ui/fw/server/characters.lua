-- Joining, choosing a character, saving and leaving.
local waiting = {}

local function clean(text)
    if type(text) ~= 'string' then return nil end
    text = text:gsub('%s+', ' '):gsub('^ ', ''):gsub(' $', '')
    if #text < 2 or #text > 24 or text:find("[^%a\128-\255' %-]") then return nil end
    return text
end

local function newId()
    local set, id = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', {}
    for i = 1, 8 do
        local n = math.random(#set)
        id[i] = set:sub(n, n)
    end
    return table.concat(id)
end

local function pack(p)
    local at = p.at
    return {
        id = p.id, first = p.first, last = p.last, birth = p.birth, gender = p.gender,
        accounts = p.accounts, job = p.job, items = p.items, meta = p.meta, log = p.log, at = at and { x = at.x, y = at.y, z = at.z, w = at.w } or nil,
    }
end

function Core.Save(p)
    local ped = GetPlayerPed(p.src)
    if ped and ped ~= 0 and p.spawned then
        local c = GetEntityCoords(ped)
        if #(c - vec3(0.0, 0.0, 0.0)) > 5.0 then p.at = vec4(c.x, c.y, c.z, GetEntityHeading(ped)) end
    end
    p.dirty = false
    Store.save(p.license, p.slot, pack(p))
end

local function enter(src, license, slot, data, isNew)
    waiting[src] = nil
    if not GetPlayerName(src) or Core.players[src] then return end
    local p = { src = src, license = license, slot = slot, id = data.id, first = data.first, last = data.last, birth = data.birth, gender = data.gender, accounts = {}, items = {}, meta = data.meta or {}, log = data.log or {}, at = data.at }
    for _, name in ipairs(Config.Accounts) do
        p.accounts[name] = math.max(0, math.floor(tonumber((data.accounts or {})[name]) or Config.StartMoney[name] or 0))
    end
    for name, count in pairs(data.items or {}) do
        if Config.Items[name] then p.items[name] = count end
    end
    local job = data.job and Config.Jobs[data.job.name]
    if job and job.grades[data.job.grade] then
        p.job = { name = data.job.name, grade = data.job.grade, duty = data.job.duty ~= false }
    else
        p.job = { name = Config.StartJob, grade = 0, duty = true }
    end
    Core.players[src] = p
    if isNew then Core.Save(p) end
    local at = p.at or Config.Spawn
    TriggerClientEvent(EVENT .. 'enter', src, Core.Copy(p), { x = at.x, y = at.y, z = at.z, w = at.w }, isNew)
    TriggerEvent(EVENT .. 'playerLoaded', src, isNew)
end

local function make(src, license, slot, first, last, birth, gender)
    enter(src, license, slot, { id = newId(), first = first, last = last, birth = birth, gender = gender }, true)
end

local function showList(src)
    local list, w = {}, waiting[src]
    for slot = 1, Config.Slots do
        local c = w.list[slot]
        if c then list[#list + 1] = { slot = slot, name = Core.Name(c), birth = c.birth, job = Config.Jobs[c.job.name] and Config.Jobs[c.job.name].label or '', cash = c.accounts.cash } end
    end
    TriggerClientEvent(EVENT .. 'choose', src, list, Config.Slots)
end

RegisterNetEvent(EVENT .. 'ready', function()
    local src = source
    if Core.players[src] or waiting[src] then return end
    local license = GetPlayerIdentifierByType(src, 'license')
    if not license then return DropPlayer(src, 'No Rockstar licence was found.') end
    for _, p in pairs(Core.players) do
        if p.license == license then return DropPlayer(src, 'You are already on this server.') end
    end
    local w = { license = license, busy = true }
    waiting[src] = w
    Store.wait()
    w.list = Store.list(license)
    if waiting[src] ~= w then return end
    w.busy = false
    if Config.Slots == 1 and w.list[1] then return enter(src, license, 1, w.list[1], false) end
    if not Config.AskName then
        local name = clean((GetPlayerName(src) or ''):gsub("[^%a' %-]", '')) or 'New Player'
        local first, last = name:match('^(%S+) (.+)$')
        return make(src, license, 1, first or name, last or '', '1990-01-01', 'm')
    end
    showList(src)
end)

RegisterNetEvent(EVENT .. 'pick', function(slot)
    local src = source
    local w = waiting[src]
    if not w or w.busy or not w.list[slot] then return end
    enter(src, w.license, slot, w.list[slot], false)
end)

RegisterNetEvent(EVENT .. 'create', function(form)
    local src = source
    local w = waiting[src]
    if not w or w.busy or type(form) ~= 'table' then return end
    local first, last = clean(form.first), clean(form.last)
    if not first or not last then return Core.Notify(src, 'Names need 2 to 24 letters.', 'error') end
    local year = type(form.birth) == 'string' and tonumber(form.birth:match('^(%d%d%d%d)%-%d%d%-%d%d$'))
    if not year or year < 1920 or year > 2008 then return Core.Notify(src, 'Pick a date of birth from 1920 to 2008.', 'error') end
    for slot = 1, Config.Slots do
        if not w.list[slot] then return make(src, w.license, slot, first, last, form.birth, form.gender == 'f' and 'f' or 'm') end
    end
end)

RegisterNetEvent(EVENT .. 'delete', function(slot)
    local src = source
    local w = waiting[src]
    if not w or w.busy or not w.list[slot] then return end
    w.busy = true
    Store.remove(w.license, slot)
    w.list[slot] = nil
    w.busy = false
    if waiting[src] == w then showList(src) end
end)

RegisterNetEvent(EVENT .. 'spawned', function()
    local p = Core.Find(source)
    if not p then return end
    p.spawned = true
    for name, ammo in pairs(p.meta.weapons or {}) do GiveWeaponToPed(GetPlayerPed(p.src), joaat(name), ammo, false, false) end
    TriggerEvent(EVENT .. 'playerSpawned', p.src)
end)

function Core.Leave(src)
    local p = Core.players[src]
    if not p then return end
    TriggerEvent(EVENT .. 'playerLeaving', src)
    Core.Save(p)
    Core.players[src] = nil
end

function Core.Logout(src)
    if not Core.players[src] then return end
    Core.Leave(src)
    TriggerClientEvent(EVENT .. 'left', src)
end

AddEventHandler('playerDropped', function()
    local src = source
    waiting[src] = nil
    Core.Leave(src)
    Core.Forget(src)
end)

local function saveAll()
    for _, p in pairs(Core.players) do Core.Save(p) end
end
Core.SaveAll = saveAll

CreateThread(function()
    while true do
        Wait(Config.SaveMinutes * 60000)
        for src, p in pairs(Core.players) do
            if Core.players[src] == p then Core.Save(p) end
            Wait(50)
        end
    end
end)

AddEventHandler('onResourceStop', function(name)
    if name == GetCurrentResourceName() then saveAll() end
end)
AddEventHandler('txAdmin:events:serverShuttingDown', saveAll)
