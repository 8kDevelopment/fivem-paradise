-- Answers QBCore scripts on the player's side.
local F = QBCore.Functions
QBCore.PlayerData = {}

local function onData(d, old)
    local before = QBCore.PlayerData
    QBCore.PlayerData = QBData(d)
    TriggerEvent('QBCore:Player:SetPlayerData', QBCore.PlayerData)
    if not old then return end
    local a, b = old.job, d.job
    if a.name ~= b.name or a.grade ~= b.grade then TriggerEvent('QBCore:Client:OnJobUpdate', QBCore.PlayerData.job) end
    if a.duty ~= b.duty then TriggerEvent('QBCore:Client:SetDuty', b.duty) end
    if before.gang and before.gang.name ~= QBCore.PlayerData.gang.name then TriggerEvent('QBCore:Client:OnGangUpdate', QBCore.PlayerData.gang) end
end
for _, name in ipairs({ 'QBCore:Client:OnPlayerLoaded', 'QBCore:Client:OnPlayerUnload', 'QBCore:Client:OnMoneyChange', 'QBCore:Client:OnJobUpdate', 'QBCore:Player:SetPlayerData', 'hud:client:OnMoneyChange' }) do RegisterNetEvent(name) end
AddEventHandler(EVENT .. 'dataChanged', onData)
AddEventHandler(EVENT .. 'spawned', (function()
    local told
    AddEventHandler(EVENT .. 'playerLeft', function() told = nil QBCore.PlayerData = {} end)
    return function()
        if told then return end
        told = true
        TriggerEvent('QBCore:Client:OnPlayerLoaded')
        TriggerServerEvent('QBCore:Server:OnPlayerLoaded')
    end
end)())

function F.GetPlayerData(cb) if cb then return cb(QBCore.PlayerData) end return QBCore.PlayerData end
function F.TriggerCallback(name, ...)
    if IsCall((...)) then return Core.Call('qb:' .. name, ...) end
    return Core.Call('qb:' .. name, nil, ...)
end
function F.Notify(text, kind) Core.Notify(type(text) == 'table' and (text.text or text.caption) or text, kind) end
RegisterNetEvent('QBCore:Notify', F.Notify)
function F.HasItem(items, n)
    local have = Core.data and Core.data.items or {}
    if type(items) ~= 'table' then return (have[items] or 0) >= (n or 1) end
    for k, v in pairs(items) do
        local name, need = v, n or 1
        if type(k) == 'string' then name, need = k, v end
        if (have[name] or 0) < need then return false end
    end
    return true
end
function F.GetCoords(entity) local c = GetEntityCoords(entity) return vec4(c.x, c.y, c.z, GetEntityHeading(entity)) end
function F.GetVehicles() return GetGamePool('CVehicle') end
function F.GetObjects() return GetGamePool('CObject') end
function F.GetPeds() return GetGamePool('CPed') end
function F.GetPlayers() return GetActivePlayers() end
function F.GetPlayersFromCoords(c, range) return Veh.PlayersNear(c, range) end
function F.GetClosestPlayer(c) return Veh.ClosestPlayer(c) end
function F.GetClosestPed(c) return Veh.Closest('CPed', c, PlayerPedId()) end
function F.GetClosestVehicle(c) return Veh.Closest('CVehicle', c) end
function F.GetClosestObject(c) return Veh.Closest('CObject', c) end
function F.LoadModel(model) Veh.Load(model) end
function F.RequestAnimDict(dict) RequestAnimDict(dict) while not HasAnimDictLoaded(dict) do Wait(0) end end
function F.LoadAnimSet(set) RequestAnimSet(set) while not HasAnimSetLoaded(set) do Wait(0) end end
function F.PlayAnim(dict, name, upper, time) F.RequestAnimDict(dict) TaskPlayAnim(PlayerPedId(), dict, name, 8.0, 1.0, time or -1, upper and 49 or 0, 0.0, false, false, false) end
function F.SpawnVehicle(model, cb, c, networked, warp)
    c = c or F.GetCoords(PlayerPedId())
    local vehicle = Veh.Spawn(model, c, c.w or c.h or 0.0, networked)
    if warp then TaskWarpPedIntoVehicle(PlayerPedId(), vehicle, -1) end
    if cb then cb(vehicle) end
end
F.DeleteVehicle, F.GetVehicleProperties, F.SetVehicleProperties = Veh.Delete, Veh.Read, Veh.Write
function F.GetPlate(vehicle) return vehicle ~= 0 and Trim(GetVehicleNumberPlateText(vehicle)) or nil end
function F.GetVehicleLabel(vehicle) return vehicle and vehicle ~= 0 and GetLabelText(GetDisplayNameFromVehicleModel(GetEntityModel(vehicle))) or nil end
function F.SpawnClear(c, range) local _, d = Veh.Closest('CVehicle', c) return d == -1 or d > range end
function F.DrawText3D(x, y, z, text)
    SetDrawOrigin(x, y, z, 0)
    SetTextScale(0.35, 0.35)
    SetTextFont(4)
    SetTextOutline()
    SetTextCentre(true)
    BeginTextCommandDisplayText('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandDisplayText(0.0, 0.0)
    ClearDrawOrigin()
end
-- uses the progressbar resource when it runs, otherwise waits and finishes
function F.Progressbar(name, label, time, whileDead, canCancel, controls, anim, prop, prop2, done, cancel)
    if GetResourceState('progressbar') ~= 'started' then
        Core.Notify(label)
        return SetTimeout(time, function() if done then done() end end)
    end
    exports.progressbar:Progress({ name = name:lower(), duration = time, label = label, useWhileDead = whileDead, canCancel = canCancel, controlDisables = controls, animation = anim, prop = prop, propTwo = prop2 }, function(stopped)
        if stopped then if cancel then cancel() end elseif done then done() end
    end)
end

AddEventHandler('QBCore:GetObject', function(cb) if cb then cb(QBCore) end end)
Answer('qb-core', 'GetCoreObject', function() return QBCore end)
Answer('qb-core', 'GetShared', function(name) return name and QBCore.Shared[name] or QBCore.Shared end)
Answer('qb-core', 'DrawText', function(text) BeginTextCommandDisplayHelp('STRING') AddTextComponentSubstringPlayerName(text) EndTextCommandDisplayHelp(0, true, false, -1) end)
Answer('qb-core', 'HideText', function() ClearHelp(true) end)
Answer('qb-core', 'KeyPressed', function() ClearHelp(true) end)
Answer('qb-inventory', 'HasItem', F.HasItem)
