-- Answers QBCore scripts on the server.
local F = QBCore.Functions

local function dataOf(p)
    local d = Core.Copy(p)
    d.license = p.license
    local out = QBData(d)
    local at = p.at or Config.Spawn
    out.position = { x = at.x, y = at.y, z = at.z, w = at.w }
    return out
end

local extra = {}
local function player(p)
    if not p then return nil end
    local src, x = p.src, { PlayerData = dataOf(p), Functions = {} }
    local M = x.Functions
    local function fresh() if Core.players[src] == p then x.PlayerData = dataOf(p) end end
    function M.UpdatePlayerData() Core.Changed(p) end
    function M.GetName() return Core.Name(p) end
    function M.Notify(text, kind) Core.Notify(src, text, kind) end
    function M.AddMoney(kind, n, why) local ok = Core.AddMoney(src, tostring(kind):lower(), n, why) fresh() return ok end
    function M.RemoveMoney(kind, n, why) local ok = tonumber(n) == 0 or Core.RemoveMoney(src, tostring(kind):lower(), n, why) fresh() return ok end
    function M.SetMoney(kind, n, why) local ok = Core.SetMoney(src, tostring(kind):lower(), n, why) fresh() return ok end
    function M.GetMoney(kind) return p.accounts[tostring(kind):lower()] or false end
    function M.SetJob(name, grade) local ok = Core.SetJob(src, tostring(name):lower(), grade) fresh() return ok end
    function M.SetJobDuty(on) Core.SetDuty(src, on) fresh() end
    function M.SetGang(name, grade) Core.SetMeta(src, 'gang', { name = name, label = name, isboss = false, grade = { name = tostring(grade or 0), level = tonumber(grade) or 0 } }) fresh() return true end
    function M.SetMetaData(k, v) Core.SetMeta(src, k, v) fresh() end
    function M.GetMetaData(k) return x.PlayerData.metadata[k] end
    function M.SetPlayerData(k, v) if k == 'metadata' then for a, b in pairs(v) do Core.SetMeta(src, a, b) end fresh() end end
    function M.AddItem(name, n) local ok = Core.AddItem(src, tostring(name):lower(), n or 1) fresh() return ok end
    function M.RemoveItem(name, n) local ok = Core.RemoveItem(src, tostring(name):lower(), n or 1) fresh() return ok end
    function M.GetItemByName(name) fresh() for _, i in ipairs(x.PlayerData.items) do if i.name == tostring(name):lower() then return i end end end
    function M.GetItemsByName(name) local i = M.GetItemByName(name) return i and { i } or {} end
    function M.GetItemBySlot(slot) fresh() return x.PlayerData.items[tonumber(slot)] end
    function M.HasItem(name, n) return F.HasItem(src, name, n) end
    function M.ClearInventory() for name, n in pairs(Core.Copy(p).items) do Core.RemoveItem(src, name, n) end fresh() end
    function M.Save() Core.Save(p) end
    function M.Logout() Core.Logout(src) end
    for name, handler in pairs(extra) do M[name] = handler end
    return x
end

function F.GetPlayer(src) return player(Core.Find(src)) end
function F.GetPlayerByCitizenId(id) return player(Core.FindById(id)) end
function F.GetPlayerByLicense(license) for _, p in pairs(Core.players) do if p.license == license then return player(p) end end end
function F.GetPlayers() local list = {} for src in pairs(Core.players) do list[#list + 1] = src end return list end
function F.GetQBPlayers() local list = {} for src, p in pairs(Core.players) do list[src] = player(p) end return list end
function F.GetPlayersOnDuty(name) local n, list = Core.CountOnDuty(name) return list, n end
function F.GetDutyCount(name) return (Core.CountOnDuty(name)) end
function F.GetIdentifier(src, kind) return GetPlayerIdentifierByType(src, kind or 'license') end
function F.GetSource(id) for src, p in pairs(Core.players) do if p.license == id or p.id == id then return src end end return 0 end
function F.GetCoords(entity) local c = GetEntityCoords(entity) return vec4(c.x, c.y, c.z, GetEntityHeading(entity)) end
function F.CreateCallback(name, handler) Core.callbacks['qb:' .. name] = handler end
function F.CreateUseableItem(name, data)
    local handler = IsCall(data) and data or type(data) == 'table' and (data.cb or data.callback)
    if not handler then return end
    Core.RegisterUsable(name, function(src, item)
        local p = F.GetPlayer(src)
        handler(src, p and p.Functions.GetItemByName(item) or { name = item, slot = 1, info = {}, amount = 1 })
    end)
end
function F.CanUseItem(name) return Core.usable[name] end
function F.UseItem(src, item) Core.UseItem(src, type(item) == 'table' and item.name or item) end
function F.HasItem(src, items, n)
    if type(items) ~= 'table' then return Core.CountItem(src, items) >= (n or 1) end
    for k, v in pairs(items) do
        local name, need = v, n or 1
        if type(k) == 'string' then name, need = k, v end
        if Core.CountItem(src, name) < need then return false end
    end
    return true
end
function F.HasPermission(src, list)
    if IsPlayerAceAllowed(src, 'command') then return true end
    for _, name in pairs(type(list) == 'table' and list or { list }) do if name == 'user' or IsPlayerAceAllowed(src, name) then return true end end
    return false
end
function F.GetPermission(src) return IsPlayerAceAllowed(src, 'command') and { god = true, admin = true } or {} end
function F.AddPlayerMethod(_, name, handler) extra[name] = handler end
function F.AddPlayerField() end
function F.Notify(src, text, kind) Core.Notify(src, type(text) == 'table' and text.text or text, kind) end
function F.Kick(src, reason) DropPlayer(src, reason or 'Kicked') end
function F.SetMethod(name, handler) F[name] = handler return true end
function F.SetField(name, value) QBCore[name] = value return true end
function F.CreateVehicle(_, model, kind, c)
    local vehicle = CreateVehicleServerSetter(type(model) == 'number' and model or joaat(model), kind or 'automobile', c.x, c.y, c.z, c.w or 0.0)
    local limit = GetGameTimer() + 5000
    while not DoesEntityExist(vehicle) and GetGameTimer() < limit do Wait(0) end
    return vehicle
end
function F.SpawnVehicle(src, model, c, warp)
    c = c or F.GetCoords(GetPlayerPed(src))
    local vehicle = F.CreateVehicle(src, model, 'automobile', c)
    if warp then TaskWarpPedIntoVehicle(GetPlayerPed(src), vehicle, -1) end
    return vehicle
end

QBCore.Commands = { List = {} }
function QBCore.Commands.Add(name, help, arguments, needed, handler, permission)
    RegisterCommand(name, function(src, args, raw)
        if needed and #args < #arguments then return Core.Notify(src, ('Use: /%s %s'):format(name, (function() local t = {} for i, a in ipairs(arguments) do t[i] = '[' .. a.name .. ']' end return table.concat(t, ' ') end)()), 'error') end
        handler(src, args, raw)
    end, permission ~= nil and permission ~= 'user')
    QBCore.Commands.List[name:lower()] = { name = name, help = help, arguments = arguments, permission = permission }
end
function QBCore.Commands.Refresh() end

AddEventHandler(EVENT .. 'playerLoaded', function(src)
    Player(src).state:set('isLoggedIn', true, true)
    TriggerEvent('QBCore:Server:PlayerLoaded', F.GetPlayer(src))
end)
AddEventHandler(EVENT .. 'playerLeaving', function(src)
    Player(src).state:set('isLoggedIn', false, true)
    TriggerEvent('QBCore:Server:OnPlayerUnload', src)
    TriggerClientEvent('QBCore:Client:OnPlayerUnload', src)
end)
AddEventHandler(EVENT .. 'moneyChanged', function(src, account, amount, what, reason)
    TriggerEvent('QBCore:Server:OnMoneyChange', src, account, amount, what, reason)
    TriggerClientEvent('QBCore:Client:OnMoneyChange', src, account, amount, what, reason)
    if what ~= 'set' then TriggerClientEvent('hud:client:OnMoneyChange', src, account, amount, what == 'remove') end
end)
AddEventHandler(EVENT .. 'jobChanged', function(src) TriggerEvent('QBCore:Server:OnJobUpdate', src, F.GetPlayer(src).PlayerData.job) end)

AddEventHandler('QBCore:GetObject', function(cb) if cb then cb(QBCore) end end)
Answer('qb-core', 'GetCoreObject', function() return QBCore end)
Answer('qb-core', 'GetShared', function(name) return name and QBCore.Shared[name] or QBCore.Shared end)
for _, name in ipairs({ 'GetPlayer', 'GetPlayerByCitizenId', 'GetPlayers', 'GetQBPlayers', 'AddPlayerMethod', 'SetMethod', 'SetField', 'HasPermission' }) do Answer('qb-core', name, F[name]) end

-- qb-inventory's calls, so shops and jobs written for it can hand out items
for _, resource in ipairs({ 'qb-inventory', 'ps-inventory' }) do
    Answer(resource, 'AddItem', function(src, name, n) return Core.AddItem(src, tostring(name):lower(), n or 1) end)
    Answer(resource, 'RemoveItem', function(src, name, n) return Core.RemoveItem(src, tostring(name):lower(), n or 1) end)
    Answer(resource, 'HasItem', F.HasItem)
    Answer(resource, 'CanAddItem', function(src, name, n) local ok = Core.CanCarry(src, name, n or 1) return ok, not ok and 'weight' or nil end)
    Answer(resource, 'GetItemCount', Core.CountItem)
    Answer(resource, 'GetItemByName', function(src, name) local p = F.GetPlayer(src) return p and p.Functions.GetItemByName(name) end)
end

-- new jobs in QBCore's shape
function QBAddJob(name, job)
    if type(job) ~= 'table' or type(job.grades) ~= 'table' then return false, 'invalid_job' end
    local grades = {}
    for i, g in pairs(job.grades) do grades[tonumber(i) or -1] = { name = g.name, label = g.name, pay = g.payment } end
    if Core.AddJob(name, { label = job.label, kind = job.type, grades = grades }) then return true, 'success' end
    return false, 'job_exists'
end
QBCore.Functions.AddJob = QBAddJob
Answer('qb-core', 'AddJob', QBAddJob)
