-- Players, money, jobs and items. Everything is checked here, never on the client.
Core = { players = {}, usable = {}, callbacks = {} }
EVENT = GetCurrentResourceName() .. ':'

local function whole(value)
    value = tonumber(value)
    if not value or value ~= value or value < 1 or value > 1e12 then return nil end
    return math.floor(value)
end
Core.whole = whole

function Core.Find(src)
    return Core.players[tonumber(src)]
end

function Core.FindById(id)
    for _, p in pairs(Core.players) do
        if p.id == id then return p end
    end
end

function Core.Name(p)
    return p.last ~= '' and (p.first .. ' ' .. p.last) or p.first
end

-- A copy that is safe to give to other scripts and to the player
function Core.Copy(p)
    local job = Config.Jobs[p.job.name]
    local grade = job.grades[p.job.grade]
    local accounts, items, meta = {}, {}, {}
    for k, v in pairs(p.accounts) do accounts[k] = v end
    for k, v in pairs(p.items) do items[k] = v end
    for k, v in pairs(p.meta) do meta[k] = v end
    return {
        source = p.src, id = p.id, slot = p.slot, name = Core.Name(p), first = p.first, last = p.last,
        birth = p.birth, gender = p.gender, accounts = accounts, items = items, meta = meta, weight = Core.Weight(p),
        job = { name = p.job.name, label = job.label, grade = p.job.grade, gradeLabel = grade.label, pay = grade.pay, duty = p.job.duty },
    }
end

-- Several changes in the same moment are sent to the player as one update
function Core.Changed(p, what, ...)
    p.dirty = true
    if what then TriggerEvent(EVENT .. what, p.src, ...) end
    if p.queued then return end
    p.queued = true
    SetTimeout(50, function()
        p.queued = false
        if Core.players[p.src] == p then TriggerClientEvent(EVENT .. 'data', p.src, Core.Copy(p)) end
    end)
end

function Core.Notify(src, text, kind)
    TriggerClientEvent(EVENT .. 'notify', src, tostring(text), kind)
end

-- money ------------------------------------------------------------
function Core.GetMoney(src, account)
    local p = Core.Find(src)
    return p and p.accounts[account or 'cash'] or 0
end

function Core.AddMoney(src, account, amount, reason)
    local p = Core.Find(src)
    amount = whole(amount)
    if not p or not amount or not p.accounts[account] then return false end
    p.accounts[account] = p.accounts[account] + amount
    Core.Changed(p, 'moneyChanged', account, amount, 'add', reason or 'unknown')
    return true
end

function Core.RemoveMoney(src, account, amount, reason)
    local p = Core.Find(src)
    amount = whole(amount)
    if not p or not amount or not p.accounts[account] or p.accounts[account] < amount then return false end
    p.accounts[account] = p.accounts[account] - amount
    Core.Changed(p, 'moneyChanged', account, amount, 'remove', reason or 'unknown')
    return true
end

function Core.SetMoney(src, account, amount, reason)
    local p = Core.Find(src)
    amount = tonumber(amount) == 0 and 0 or whole(amount)
    if not p or not amount or not p.accounts[account] then return false end
    p.accounts[account] = amount
    Core.Changed(p, 'moneyChanged', account, amount, 'set', reason or 'unknown')
    return true
end

-- jobs -------------------------------------------------------------
function Core.SetJob(src, name, grade)
    local p, job = Core.Find(src), Config.Jobs[name]
    grade = tonumber(grade) or 0
    if not p or not job or not job.grades[grade] then return false end
    local old = p.job
    p.job = { name = name, grade = grade, duty = true }
    Core.Changed(p, 'jobChanged', name, grade, old.name, old.grade)
    return true
end

-- other resources can add jobs while the server runs. Start them right after this resource
local addedJobs = {}
function Core.AddJob(name, job)
    if type(name) ~= 'string' or not name:match('^[%w_]+$') or type(job) ~= 'table' or type(job.grades) ~= 'table' then return false end
    if Config.Jobs[name] then return false end
    local grades = {}
    for i, g in pairs(job.grades) do
        i = math.tointeger(tonumber(i))
        if not i or i < 0 or type(g) ~= 'table' then return false end
        grades[i] = { name = tostring(g.name or i), label = tostring(g.label or g.name or i), pay = math.max(0, math.floor(tonumber(g.pay) or 0)) }
    end
    if not grades[0] then return false end
    Config.Jobs[name] = { label = tostring(job.label or name), kind = job.kind, open = job.open == true, bills = job.bills == true, grades = grades }
    addedJobs[name] = Config.Jobs[name]
    GlobalState[EVENT .. 'jobs'] = addedJobs
    TriggerEvent(EVENT .. 'jobAdded', name, Config.Jobs[name])
    return true
end

function Core.SetDuty(src, duty)
    local p = Core.Find(src)
    if not p then return false end
    p.job.duty = duty == true
    Core.Changed(p, 'dutyChanged', p.job.duty)
    return true
end

function Core.CountOnDuty(name)
    local count, list = 0, {}
    for src, p in pairs(Core.players) do
        if p.job.name == name and p.job.duty then
            count = count + 1
            list[count] = src
        end
    end
    return count, list
end

-- items ------------------------------------------------------------
function Core.Weight(p)
    local total = 0
    for name, count in pairs(p.items) do
        local item = Config.Items[name]
        if item then total = total + item.weight * count end
    end
    return total
end

function Core.CanCarry(src, name, count)
    local p, item = Core.Find(src), Config.Items[name]
    count = whole(count or 1)
    return p ~= nil and item ~= nil and count ~= nil and Core.Weight(p) + item.weight * count <= Config.MaxWeight + 0.0001
end

function Core.AddItem(src, name, count)
    count = whole(count or 1)
    if not Core.CanCarry(src, name, count) then return false end
    local p = Core.Find(src)
    p.items[name] = (p.items[name] or 0) + count
    Core.Changed(p, 'itemChanged', name, count, 'add')
    return true
end

function Core.RemoveItem(src, name, count)
    local p = Core.Find(src)
    count = whole(count or 1)
    if not p or not count or (p.items[name] or 0) < count then return false end
    local left = p.items[name] - count
    p.items[name] = left > 0 and left or nil
    Core.Changed(p, 'itemChanged', name, count, 'remove')
    return true
end

function Core.CountItem(src, name)
    local p = Core.Find(src)
    return p and p.items[name] or 0
end

-- handler(src, item) runs when a player uses the item. It decides whether the item is taken.
function Core.RegisterUsable(name, handler)
    Core.usable[name] = handler
end

function Core.UseItem(src, name)
    local item = Config.Items[name]
    if not item or Core.CountItem(src, name) < 1 then return false end
    if Core.usable[name] then
        Core.usable[name](src, name)
    elseif item.heal or item.food or item.drink then
        if not Core.RemoveItem(src, name, 1) then return false end
        if item.heal then TriggerClientEvent(EVENT .. 'heal', src, item.heal) end
        if Core.Feed then Core.Feed(src, item.food, item.drink) end
    else
        Core.Notify(src, 'You cannot use this.', 'error')
        return false
    end
    TriggerEvent(EVENT .. 'itemUsed', src, name)
    return true
end

-- extra values that are saved with the character
function Core.GetMeta(src, key)
    local p = Core.Find(src)
    if not p then return nil end
    if key == nil then return Core.Copy(p).meta end
    return p.meta[key]
end

function Core.SetMeta(src, key, value)
    local p = Core.Find(src)
    if not p or type(key) ~= 'string' then return false end
    p.meta[key] = value
    Core.Changed(p, 'metaChanged', key, value)
    return true
end

-- requests from players --------------------------------------------
local last = {}
function Core.TooFast(src, what, ms)
    local now, mine = GetGameTimer(), last[src]
    if not mine then mine = {} last[src] = mine end
    if mine[what] and now - mine[what] < ms then return true end
    mine[what] = now
    return false
end
function Core.Forget(src) last[src] = nil end

RegisterNetEvent(EVENT .. 'use', function(name)
    local src = source
    if type(name) ~= 'string' or Core.TooFast(src, 'use', 500) then return end
    Core.UseItem(src, name)
end)

RegisterNetEvent(EVENT .. 'throw', function(name, count)
    local src = source
    if type(name) ~= 'string' or Core.TooFast(src, 'throw', 300) then return end
    Core.RemoveItem(src, name, count)
end)

RegisterNetEvent(EVENT .. 'give', function(name, count)
    local src = source
    count = whole(count)
    if type(name) ~= 'string' or not count or Core.TooFast(src, 'give', 500) then return end
    local at, best, near = GetEntityCoords(GetPlayerPed(src)), nil, 3.0
    for other in pairs(Core.players) do
        local dist = other ~= src and #(at - GetEntityCoords(GetPlayerPed(other))) or 99.0
        if dist < near then best, near = other, dist end
    end
    if not best then return Core.Notify(src, 'Nobody is close enough.', 'error') end
    if Core.CountItem(src, name) < count then return end
    if not Core.CanCarry(best, name, count) then return Core.Notify(src, 'They cannot carry this.', 'error') end
    if Core.RemoveItem(src, name, count) then
        Core.AddItem(best, name, count)
        Core.Notify(best, ('You received %dx %s.'):format(count, Config.Items[name].label))
    end
end)

-- callbacks: the client asks, the server answers once --------------
RegisterNetEvent(EVENT .. 'call', function(id, name, ...)
    local src, handler, done = source, Core.callbacks[name], false
    if type(id) ~= 'number' or not handler then return end
    handler(src, function(...)
        if done then return end
        done = true
        TriggerClientEvent(EVENT .. 'answer', src, id, ...)
    end, ...)
end)

-- pay --------------------------------------------------------------
if Config.PayMinutes > 0 then
    CreateThread(function()
        while true do
            Wait(Config.PayMinutes * 60000)
            for src, p in pairs(Core.players) do
                local pay = Config.Jobs[p.job.name].grades[p.job.grade].pay
                if pay > 0 and p.job.duty and Core.AddMoney(src, 'bank', pay, 'pay') then
                    Core.Notify(src, ('Your pay of %s%d is in the bank.'):format(Config.Currency, pay), 'success')
                end
            end
        end
    end)
end

-- what other scripts can call --------------------------------------
exports('GetPlayer', function(src) local p = Core.Find(src) return p and Core.Copy(p) or nil end)
exports('GetPlayerById', function(id) local p = Core.FindById(id) return p and Core.Copy(p) or nil end)
exports('GetPlayers', function() local list = {} for src in pairs(Core.players) do list[#list + 1] = src end return list end)
exports('GetMoney', Core.GetMoney)
exports('AddMoney', Core.AddMoney)
exports('RemoveMoney', Core.RemoveMoney)
exports('SetMoney', Core.SetMoney)
exports('SetJob', Core.SetJob)
exports('SetDuty', Core.SetDuty)
exports('AddJob', Core.AddJob)
exports('GetOnDuty', Core.CountOnDuty)
exports('AddItem', Core.AddItem)
exports('RemoveItem', Core.RemoveItem)
exports('GetItemCount', Core.CountItem)
exports('CanCarryItem', Core.CanCarry)
exports('RegisterUsableItem', Core.RegisterUsable)
exports('GetMeta', Core.GetMeta)
exports('SetMeta', Core.SetMeta)
exports('Notify', Core.Notify)
-- cash first, then the bank
function Core.Pay(src, amount, reason)
    amount = whole(amount)
    if not amount then return false end
    return Core.RemoveMoney(src, 'cash', amount, reason) or Core.RemoveMoney(src, 'bank', amount, reason)
end
exports('Pay', Core.Pay)
exports('GetJobs', function() return Config.Jobs end)
exports('GetItems', function() return Config.Items end)
exports('RegisterCallback', function(name, handler) Core.callbacks[name] = handler end)
