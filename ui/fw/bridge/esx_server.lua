-- Answers ESX scripts on the server. ESX calls cash "money".
ESX = { Items = {}, Jobs = {}, Math = { Round = Round, GroupDigits = GroupDigits, Trim = Trim }, OneSync = {} }
ESX.Round, ESX.Trim, ESX.GetRandomString = Round, Trim, RandomText

local function toCore(name) return name == 'money' and 'cash' or name end
local function toEsx(name) return name == 'cash' and 'money' or name end
local LABELS = { cash = 'Cash', bank = 'Bank', black_money = 'Dirty money' }

for name, item in pairs(Config.Items) do ESX.Items[name] = { name = name, label = item.label, weight = item.weight, rare = false, canRemove = true } end
local function addJob(name, job)
    local grades = {}
    for i, g in pairs(job.grades) do grades[tostring(i)] = { job_name = name, grade = i, name = g.name, label = g.label, salary = g.pay } end
    ESX.Jobs[name] = { name = name, label = job.label, grades = grades }
end
for name, job in pairs(Config.Jobs) do addJob(name, job) end
AddEventHandler(EVENT .. 'jobAdded', addJob)

function ESX.CreateJob(name, label, grades, kind)
    local list = {}
    for _, g in pairs(grades or {}) do list[tonumber(g.grade) or -1] = { name = g.name, label = g.label, pay = g.salary } end
    return Core.AddJob(name, { label = label, kind = kind, grades = list })
end

local function jobOf(p)
    local job = Config.Jobs[p.job.name]
    local g = job.grades[p.job.grade]
    return { id = p.job.name, name = p.job.name, label = job.label, grade = p.job.grade, grade_name = g.name, grade_label = g.label, grade_salary = g.pay, onDuty = p.job.duty, skin_male = {}, skin_female = {} }
end

local function accountOf(p, name)
    local money = p.accounts[toCore(name)]
    return money and { name = name, money = money, label = LABELS[toCore(name)] or name, round = true } or nil
end

local function itemOf(p, name)
    local item = Config.Items[name]
    if not item then return nil end
    return { name = name, count = p.items[name] or 0, label = item.label, weight = item.weight, usable = Core.usable[name] ~= nil or item.heal ~= nil, rare = false, canRemove = true }
end

local made = {}
local function player(p)
    if not p then return nil end
    local src = p.src
    local x = made[src]
    if not x then
        x = { variables = {} }
        made[src] = x
        function x.getName() return Core.Name(p) end
        function x.setName(name) p.first, p.last = tostring(name):match('^(%S+)%s*(.*)$') Core.Changed(p) end
        function x.getIdentifier() return p.id end
        function x.getSource() return src end
        function x.getGroup() return IsPlayerAceAllowed(src, 'command') and 'admin' or 'user' end
        function x.isAdmin() return x.getGroup() == 'admin' end
        function x.setGroup() end
        function x.get(k) return x.variables[k] end
        function x.set(k, v) x.variables[k] = v end
        function x.getMeta(k, sub) local v = Core.GetMeta(src, k) if sub and type(v) == 'table' then return v[sub] end return v end
        function x.setMeta(k, v) Core.SetMeta(src, k, v) end
        function x.clearMeta(k) Core.SetMeta(src, k, nil) end
        function x.triggerEvent(name, ...) TriggerClientEvent(name, src, ...) end
        function x.kick(reason) DropPlayer(src, reason or 'Kicked') end
        function x.showNotification(text, kind) Core.Notify(src, text, kind) end
        function x.showHelpNotification(...) TriggerClientEvent('esx:showHelpNotification', src, ...) end
        function x.showAdvancedNotification(_, title, text) Core.Notify(src, ('%s: %s'):format(title or '', text or '')) end
        function x.setCoords(c) SetEntityCoords(GetPlayerPed(src), c.x, c.y, c.z, false, false, false, false) if c.heading or c.w then SetEntityHeading(GetPlayerPed(src), (c.heading or c.w) + 0.0) end end
        function x.getCoords(vector) local c = GetEntityCoords(GetPlayerPed(src)) if vector then return c end return { x = c.x, y = c.y, z = c.z, heading = GetEntityHeading(GetPlayerPed(src)) } end
        -- money
        function x.getMoney() return p.accounts.cash end
        function x.addMoney(n, why) Core.AddMoney(src, 'cash', Round(n), why) end
        function x.removeMoney(n, why) return Core.RemoveMoney(src, 'cash', Round(n), why) end
        function x.setMoney(n) Core.SetMoney(src, 'cash', Round(n)) end
        function x.getAccount(name) return accountOf(p, name) end
        function x.getAccounts(small)
            local list = {}
            for _, name in ipairs(Config.Accounts) do
                if small then list[toEsx(name)] = p.accounts[name] else list[#list + 1] = accountOf(p, toEsx(name)) end
            end
            return list
        end
        function x.addAccountMoney(name, n, why) Core.AddMoney(src, toCore(name), Round(n), why) end
        function x.removeAccountMoney(name, n, why) return Core.RemoveMoney(src, toCore(name), Round(n), why) end
        function x.setAccountMoney(name, n, why) Core.SetMoney(src, toCore(name), Round(n), why) end
        -- job
        function x.getJob() return jobOf(p) end
        function x.setJob(name, grade, duty) if Core.SetJob(src, name, grade) and duty ~= nil then Core.SetDuty(src, duty) end end
        -- items
        function x.getInventory(small)
            local list = {}
            for name in pairs(Config.Items) do
                if small then if p.items[name] then list[name] = p.items[name] end else list[#list + 1] = itemOf(p, name) end
            end
            return list
        end
        function x.getInventoryItem(name) return itemOf(p, name) end
        function x.addInventoryItem(name, n) return Core.AddItem(src, name, n or 1) end
        function x.removeInventoryItem(name, n) return Core.RemoveItem(src, name, n or 1) end
        function x.setInventoryItem(name, n)
            local diff = math.floor(tonumber(n) or 0) - (p.items[name] or 0)
            if diff > 0 then Core.AddItem(src, name, diff) elseif diff < 0 then Core.RemoveItem(src, name, -diff) end
        end
        function x.hasItem(name) local item = itemOf(p, name) return item and item.count > 0 and item or false, item and item.count end
        function x.canCarryItem(name, n) return Core.CanCarry(src, name, n or 1) end
        function x.canSwapItem(a, an, b, bn)
            local first, second = Config.Items[a], Config.Items[b]
            return first ~= nil and second ~= nil and (p.items[a] or 0) >= an and Core.Weight(p) - first.weight * an + second.weight * bn <= Config.MaxWeight
        end
        function x.getWeight() return Core.Weight(p) end
        function x.getMaxWeight() return Config.MaxWeight end
        -- weapons are saved with the character
        local function guns() p.meta.weapons = p.meta.weapons or {} return p.meta.weapons end
        function x.addWeapon(name, ammo) name = name:upper() guns()[name] = ammo or 0 GiveWeaponToPed(GetPlayerPed(src), joaat(name), ammo or 0, false, false) Core.Changed(p) end
        function x.removeWeapon(name) name = name:upper() guns()[name] = nil RemoveWeaponFromPed(GetPlayerPed(src), joaat(name)) Core.Changed(p) end
        function x.hasWeapon(name) return guns()[name:upper()] ~= nil end
        function x.getWeapon(name) local ammo = guns()[name:upper()] if ammo then return 1, { name = name:upper(), ammo = ammo, label = name, components = {} } end end
        function x.addWeaponAmmo(name, n) name = name:upper() if guns()[name] then guns()[name] = guns()[name] + n SetPedAmmo(GetPlayerPed(src), joaat(name), guns()[name]) end end
        function x.updateWeaponAmmo(name, n) name = name:upper() if guns()[name] then guns()[name] = n end end
        function x.getLoadout() local list = {} for name, ammo in pairs(guns()) do list[#list + 1] = { name = name, ammo = ammo, label = name, components = {} } end return list end
    end
    x.source, x.playerId, x.identifier, x.license, x.name, x.group, x.job = src, src, p.id, p.license, x.getName(), x.getGroup(), jobOf(p)
    x.accounts, x.inventory, x.loadout, x.weight, x.maxWeight = x.getAccounts(), x.getInventory(), x.getLoadout(), Core.Weight(p), Config.MaxWeight
    x.metadata, x.variables.firstName, x.variables.lastName, x.variables.dateofbirth, x.variables.sex = p.meta, p.first, p.last, p.birth, p.gender
    return x
end

function ESX.GetPlayerFromId(src) return player(Core.Find(src)) end
function ESX.GetPlayerFromIdentifier(id) return player(Core.FindById(id)) end
function ESX.GetPlayerIdFromIdentifier(id) local p = Core.FindById(id) return p and p.src or nil end
function ESX.GetIdentifier(src) local p = Core.Find(src) return p and p.id or (GetPlayerIdentifierByType(src, 'license') or ''):gsub('license:', '') end
function ESX.IsPlayerLoaded(src) return Core.Find(src) ~= nil end
function ESX.GetPlayers() local list = {} for src in pairs(Core.players) do list[#list + 1] = src end return list end
function ESX.GetExtendedPlayers(key, value)
    local list = {}
    for _, p in pairs(Core.players) do
        local ok = key == nil
        if key == 'job' then
            if type(value) == 'table' then for _, name in pairs(value) do ok = ok or p.job.name == name end else ok = p.job.name == value end
        elseif key == 'group' then
            ok = player(p).getGroup() == value
        elseif key then
            ok = player(p)[key] == value
        end
        if ok then list[#list + 1] = player(p) end
    end
    return list
end
function ESX.GetNumPlayers(key, value) return #ESX.GetExtendedPlayers(key, value) end
function ESX.RegisterServerCallback(name, handler) Core.callbacks['esx:' .. name] = handler end
function ESX.DoesServerCallbackExist(name) return Core.callbacks['esx:' .. name] ~= nil end
function ESX.RegisterUsableItem(name, handler) Core.RegisterUsable(name, function(src, item) handler(src, item, itemOf(Core.Find(src), item)) end) end
function ESX.UseItem(src, name) Core.UseItem(src, name) end
function ESX.GetUsableItems() local list = {} for name in pairs(Core.usable) do list[name] = true end return list end
function ESX.GetItemLabel(name) return Config.Items[name] and Config.Items[name].label or nil end
function ESX.GetItems() return ESX.Items end
function ESX.GetJobs() return ESX.Jobs end
function ESX.DoesJobExist(name, grade) return Config.Jobs[name] ~= nil and Config.Jobs[name].grades[tonumber(grade)] ~= nil end
function ESX.SavePlayer(x, cb) local p = x and Core.Find(x.source) if p then Core.Save(p) end if cb then cb() end end
function ESX.SavePlayers(cb) Core.SaveAll() if cb then cb() end end
function ESX.Trace(text) print(text) end
function ESX.DiscordLog() end
function ESX.DiscordLogFields() end
function ESX.TriggerClientEvent(name, list, ...) for _, src in pairs(type(list) == 'table' and list or { list }) do TriggerClientEvent(name, src, ...) end end
function ESX.GetConfig(key)
    local c = { Locale = 'en', MaxWeight = Config.MaxWeight, MaxPlayers = GetConvarInt('sv_maxclients', 48), Accounts = {}, EnablePVP = true, Multichar = Config.Slots > 1 }
    for _, name in ipairs(Config.Accounts) do c.Accounts[toEsx(name)] = { label = LABELS[name] or name, round = true } end
    if key then return c[key] end
    return c
end

function ESX.OneSync.SpawnVehicle(model, coords, heading, props, cb)
    CreateThread(function()
        local vehicle = CreateVehicleServerSetter(type(model) == 'number' and model or joaat(model), 'automobile', coords.x, coords.y, coords.z, heading or 0.0)
        local limit = GetGameTimer() + 5000
        while not DoesEntityExist(vehicle) do if GetGameTimer() > limit then return end Wait(50) end
        if type(props) == 'table' and props.plate then SetVehicleNumberPlateText(vehicle, props.plate) end
        if cb then cb(NetworkGetNetworkIdFromEntity(vehicle)) end
    end)
end

-- ESX commands turn ids into players and check who may use them
function ESX.RegisterCommand(name, group, handler, fromConsole, info)
    if type(name) == 'table' then for _, n in ipairs(name) do ESX.RegisterCommand(n, group, handler, fromConsole, info) end return end
    local open = group == 'user' or (type(group) == 'table' and (function() for _, g in pairs(group) do if g == 'user' then return true end end end)())
    RegisterCommand(name, function(src, args)
        local x = src > 0 and ESX.GetPlayerFromId(src) or nil
        local function fail(text) if src > 0 then Core.Notify(src, text, 'error') else print(text) end end
        if src > 0 and not x or src == 0 and not fromConsole then return end
        local values = {}
        for i, a in ipairs(info and info.arguments or {}) do
            local v = args[i]
            if a.type == 'number' then v = tonumber(v) elseif a.type == 'player' or a.type == 'playerId' then
                local id = v == 'me' and src or tonumber(v)
                v = id and Core.Find(id) and (a.type == 'player' and ESX.GetPlayerFromId(id) or id) or nil
            elseif a.type == 'item' then v = Config.Items[v] and v or nil elseif a.type == 'merge' then v = table.concat(args, ' ', i) end
            if v == nil and (info.validate or args[i]) then return fail(('Check "%s".'):format(a.name)) end
            values[a.name] = v
        end
        if not (info and info.arguments) then values = args end
        handler(x or false, values, fail)
    end, not open)
end

AddEventHandler(EVENT .. 'playerLoaded', function(src, isNew)
    made[src] = nil
    local x = ESX.GetPlayerFromId(src)
    TriggerEvent('esx:playerLoaded', src, x, isNew)
end)
AddEventHandler(EVENT .. 'playerLeaving', function(src) TriggerEvent('esx:playerDropped', src, 'left') TriggerClientEvent('esx:onPlayerLogout', src) TriggerEvent('esx:playerLogout', src) SetTimeout(0, function() made[src] = nil end) end)
AddEventHandler(EVENT .. 'jobChanged', function(src, _, _, oldName, oldGrade)
    local old = Config.Jobs[oldName]
    TriggerEvent('esx:setJob', src, jobOf(Core.Find(src)), { name = oldName, label = old.label, grade = oldGrade, grade_name = old.grades[oldGrade].name, grade_label = old.grades[oldGrade].label })
end)
AddEventHandler(EVENT .. 'moneyChanged', function(src, account, amount, what, reason)
    TriggerEvent(what == 'add' and 'esx:addAccountMoney' or what == 'remove' and 'esx:removeAccountMoney' or 'esx:setAccountMoney', src, toEsx(account), amount, reason)
end)
AddEventHandler(EVENT .. 'itemChanged', function(src, name, _, what)
    TriggerEvent(what == 'add' and 'esx:onAddInventoryItem' or 'esx:onRemoveInventoryItem', src, name, Core.CountItem(src, name))
end)

AddEventHandler('esx:getSharedObject', function(cb) if cb then cb(ESX) end end)
Answer('es_extended', 'getSharedObject', function() return ESX end)
