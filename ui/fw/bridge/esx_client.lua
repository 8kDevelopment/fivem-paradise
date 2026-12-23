-- Answers ESX scripts on the player's side.
ESX = { PlayerData = {}, PlayerLoaded = false, Math = { Round = Round, GroupDigits = GroupDigits, Trim = Trim }, Game = { Utils = {} }, UI = { HUD = {}, Menu = {} }, Streaming = {}, Scaleform = {} }
ESX.Round, ESX.Trim, ESX.GetRandomString = Round, Trim, RandomText

local function toEsx(name) return name == 'cash' and 'money' or name end

local function convert(d)
    local job = Config.Jobs[d.job.name]
    local g = job.grades[d.job.grade]
    local accounts, inventory = {}, {}
    for _, name in ipairs(Config.Accounts) do accounts[#accounts + 1] = { name = toEsx(name), money = d.accounts[name], label = name } end
    for name, item in pairs(Config.Items) do inventory[#inventory + 1] = { name = name, label = item.label, count = d.items[name] or 0, weight = item.weight, usable = true, canRemove = true } end
    return {
        identifier = d.id, name = d.name, firstName = d.first, lastName = d.last, dateofbirth = d.birth, sex = d.gender, dead = false, money = d.accounts.cash,
        accounts = accounts, inventory = inventory, loadout = {}, weight = d.weight, maxWeight = Config.MaxWeight, metadata = d.meta,
        job = { name = d.job.name, label = job.label, grade = d.job.grade, grade_name = g.name, grade_label = g.label, grade_salary = g.pay, onDuty = d.job.duty },
    }
end

function ESX.IsPlayerLoaded() return ESX.PlayerLoaded end
function ESX.GetPlayerData() return ESX.PlayerData end
function ESX.SetPlayerData(key, value) ESX.PlayerData[key] = value TriggerEvent('esx:setPlayerData', key, value) end
function ESX.GetConfig() return { Locale = 'en', MaxWeight = Config.MaxWeight } end
function ESX.TriggerServerCallback(name, cb, ...) Core.Call('esx:' .. name, cb, ...) end
function ESX.AwaitServerCallback(name, ...) return Core.Call('esx:' .. name, nil, ...) end
function ESX.ShowNotification(text, kind) Core.Notify(text, kind) end
function ESX.ShowAdvancedNotification(_, title, text) Core.Notify(('%s: %s'):format(title or '', text or '')) end
function ESX.ShowHelpNotification(text, frame, beep, time)
    BeginTextCommandDisplayHelp('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandDisplayHelp(0, false, beep ~= false, frame and -1 or time or -1)
end
function ESX.ShowFloatingHelpNotification(text, c)
    SetFloatingHelpTextWorldPosition(1, c.x, c.y, c.z)
    SetFloatingHelpTextStyle(1, 1, 2, -1, 3, 0)
    BeginTextCommandDisplayHelp('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandDisplayHelp(2, false, false, -1)
end
function ESX.TextUI(text) BeginTextCommandDisplayHelp('STRING') AddTextComponentSubstringPlayerName(text) EndTextCommandDisplayHelp(0, true, false, -1) end
function ESX.HideUI() ClearHelp(true) end
function ESX.Progressbar(text, time, o) Core.Notify(text) SetTimeout(time or 3000, function() if o and o.onFinish then o.onFinish() end end) end
function ESX.ShowInventory() ExecuteCommand('inventory') end
function ESX.SearchInventory(items, count)
    local one, out = type(items) == 'string', {}
    for _, name in ipairs(one and { items } or items) do out[name] = Core.data and Core.data.items[name] or 0 end
    if one then return count and out[items] or { name = items, count = out[items] } end
    return out
end
function ESX.GetAccount(name) for _, a in ipairs(ESX.PlayerData.accounts or {}) do if a.name == name then return a end end end

ESX.Game.GetVehicleProperties, ESX.Game.SetVehicleProperties, ESX.Game.DeleteVehicle, ESX.Game.DeleteObject = Veh.Read, Veh.Write, Veh.Delete, Veh.Delete
function ESX.Game.SpawnVehicle(model, c, heading, cb, networked) CreateThread(function() local v = Veh.Spawn(model, c, heading, networked) if cb then cb(v) end end) end
function ESX.Game.SpawnLocalVehicle(model, c, heading, cb) ESX.Game.SpawnVehicle(model, c, heading, cb, false) end
function ESX.Game.SpawnObject(model, c, cb, networked) CreateThread(function() model = Veh.Load(model) if not model then return end local o = CreateObject(model, c.x, c.y, c.z, networked ~= false, false, true) SetModelAsNoLongerNeeded(model) if cb then cb(o) end end) end
function ESX.Game.SpawnLocalObject(model, c, cb) ESX.Game.SpawnObject(model, c, cb, false) end
function ESX.Game.GetClosestPlayer(c) return Veh.ClosestPlayer(c) end
function ESX.Game.GetClosestVehicle(c) return Veh.Closest('CVehicle', c) end
function ESX.Game.GetClosestObject(c) return Veh.Closest('CObject', c) end
function ESX.Game.GetClosestPed(c) return Veh.Closest('CPed', c, PlayerPedId()) end
function ESX.Game.GetPlayersInArea(c, range) return Veh.PlayersNear(c, range) end
function ESX.Game.GetPlayers() return GetActivePlayers() end
function ESX.Game.GetVehicles() return GetGamePool('CVehicle') end
function ESX.Game.GetPeds() return GetGamePool('CPed') end
function ESX.Game.GetVehicleInDirection()
    local ped = PlayerPedId()
    local from, to = GetEntityCoords(ped), GetOffsetFromEntityInWorldCoords(ped, 0.0, 5.0, 0.0)
    local _, hit, at, _, entity = GetShapeTestResult(StartExpensiveSynchronousShapeTestLosProbe(from.x, from.y, from.z, to.x, to.y, to.z, 10, ped, 0))
    if hit == 1 and GetEntityType(entity) == 2 then return entity, at end
end
function ESX.Game.IsSpawnPointClear(c, range) local _, d = Veh.Closest('CVehicle', c) return d == -1 or d > range end
function ESX.Game.Teleport(entity, c, cb) SetEntityCoords(entity, c.x, c.y, c.z, false, false, false, false) if c.heading or c.w then SetEntityHeading(entity, (c.heading or c.w) + 0.0) end if cb then cb() end end
function ESX.Game.GetPedMugshot(ped) local id = RegisterPedheadshot(ped) while not IsPedheadshotReady(id) do Wait(0) end return id, GetPedheadshotTxdString(id) end
function ESX.Game.Utils.DrawText3D(c, text, size)
    SetDrawOrigin(c.x, c.y, c.z, 0)
    SetTextScale(0.0, 0.35 * (size or 1))
    SetTextFont(4)
    SetTextOutline()
    SetTextCentre(true)
    BeginTextCommandDisplayText('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandDisplayText(0.0, 0.0)
    ClearDrawOrigin()
end
function ESX.Streaming.RequestModel(model, cb) model = Veh.Load(model) if cb then cb(model) end return model end
function ESX.Streaming.RequestAnimDict(dict, cb) RequestAnimDict(dict) while not HasAnimDictLoaded(dict) do Wait(0) end if cb then cb(dict) end return dict end

-- menus come from a menu resource, such as esx_menu_default, that registers itself here
local types, opened = {}, {}
function ESX.UI.Menu.RegisterType(kind, open, close) types[kind] = { open = open, close = close } end
function ESX.UI.Menu.Close(kind, namespace, name)
    for i = #opened, 1, -1 do local m = opened[i] if m.type == kind and m.namespace == namespace and m.name == name then table.remove(opened, i) types[kind].close(namespace, name) end end
end
function ESX.UI.Menu.CloseAll() for i = #opened, 1, -1 do local m = table.remove(opened, i) types[m.type].close(m.namespace, m.name) end end
function ESX.UI.Menu.GetOpened(kind, namespace, name) for _, m in ipairs(opened) do if m.type == kind and m.namespace == namespace and m.name == name then return m end end end
function ESX.UI.Menu.GetOpenedMenus() return opened end
function ESX.UI.Menu.IsOpen(...) return ESX.UI.Menu.GetOpened(...) ~= nil end
function ESX.UI.Menu.Open(kind, namespace, name, data, submit, cancel, change, close)
    if not types[kind] then return Core.Notify(('Start esx_menu_%s to use this menu.'):format(kind), 'error') end
    local m = { type = kind, namespace = namespace, name = name, resourceName = GetInvokingResource() or GetCurrentResourceName(), data = data, submit = submit, cancel = cancel, change = change }
    function m.close() ESX.UI.Menu.Close(kind, namespace, name) if close then close() end end
    function m.refresh() types[kind].open(namespace, name, m.data) end
    function m.setElements(list) m.data.elements = list end
    function m.setElement(i, k, v) m.data.elements[i][k] = v end
    function m.setTitle(v) m.data.title = v end
    function m.update(q, new) for _, e in ipairs(m.data.elements) do local ok = true for k, v in pairs(q) do ok = ok and e[k] == v end if ok then for k, v in pairs(new) do e[k] = v end end end end
    opened[#opened + 1] = m
    types[kind].open(namespace, name, data)
    return m
end

for _, name in ipairs({ 'esx:playerLoaded', 'esx:onPlayerLogout', 'esx:setJob' }) do RegisterNetEvent(name) end
RegisterNetEvent('esx:showNotification', ESX.ShowNotification)
RegisterNetEvent('esx:showHelpNotification', ESX.ShowHelpNotification)

AddEventHandler(EVENT .. 'dataChanged', function(d, old)
    ESX.PlayerData = convert(d)
    ESX.PlayerLoaded = true
    if not old then return end
    TriggerEvent('esx:setPlayerData', 'inventory', ESX.PlayerData.inventory)
    TriggerEvent('esx:setPlayerData', 'accounts', ESX.PlayerData.accounts)
    for _, a in ipairs(ESX.PlayerData.accounts) do
        local name = a.name == 'money' and 'cash' or a.name
        if old.accounts[name] ~= a.money then TriggerEvent('esx:setAccountMoney', a) end
    end
    if old.job.name ~= d.job.name or old.job.grade ~= d.job.grade or old.job.duty ~= d.job.duty then
        TriggerEvent('esx:setPlayerData', 'job', ESX.PlayerData.job)
        TriggerEvent('esx:setJob', ESX.PlayerData.job, { name = old.job.name, label = old.job.label, grade = old.job.grade })
    end
end)
AddEventHandler(EVENT .. 'playerLoaded', function(_, isNew) TriggerEvent('esx:playerLoaded', ESX.PlayerData, isNew, nil) end)
AddEventHandler(EVENT .. 'spawned', function() TriggerEvent('esx:onPlayerSpawn') end)
AddEventHandler(EVENT .. 'playerLeft', function() ESX.PlayerLoaded, ESX.PlayerData = false, {} end)
AddEventHandler(EVENT .. 'died', function()
    local data = { killedByPlayer = false, deathCause = GetPedCauseOfDeath(PlayerPedId()) }
    TriggerEvent('esx:onPlayerDeath', data)
    TriggerServerEvent('esx:onPlayerDeath', data)
end)

AddEventHandler('esx:getSharedObject', function(cb) if cb then cb(ESX) end end)
Answer('es_extended', 'getSharedObject', function() return ESX end)
