-- Map icon, markers and the small choose list. Arrow keys change the choice, E takes it.
local EVENT = GetCurrentResourceName() .. ':'
local pick = {}

RegisterNetEvent(EVENT .. 'notify', function(text)
    BeginTextCommandThefeedPost('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandThefeedPostTicker(false, true)
end)

local function help(text)
    BeginTextCommandDisplayHelp('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandDisplayHelp(0, false, false, -1)
end

if Config.Blip then
    local b = Config.Blip
    local blip = AddBlipForCoord(b.coords.x, b.coords.y, b.coords.z)
    SetBlipSprite(blip, b.sprite)
    SetBlipColour(blip, b.colour)
    SetBlipScale(blip, 0.8)
    SetBlipAsShortRange(blip, true)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName(Config.Job.label)
    EndTextCommandSetBlipName(blip)
end

RegisterNetEvent(EVENT .. 'car', function(net, plate)
    local tries = 0
    while not NetworkDoesNetworkIdExist(net) and tries < 100 do Wait(50) tries = tries + 1 end
    if not NetworkDoesNetworkIdExist(net) then return end
    local car = NetToVeh(net)
    TaskWarpPedIntoVehicle(PlayerPedId(), car, -1)
    -- key scripts, when the server has one
    if GetResourceState('qb-vehiclekeys') == 'started' then TriggerEvent('vehiclekeys:client:SetOwner', plate) end
end)

local POINTS = {}
if Config.Cars then POINTS[#POINTS + 1] = { kind = 'car', place = Config.Cars, text = function(e) return e.label end } end
if Config.Supplies then POINTS[#POINTS + 1] = { kind = 'supply', place = Config.Supplies, text = function(e) return ('%dx %s'):format(e.count, e.label) end } end

CreateThread(function()
    while true do
        local wait, ped = 1000, PlayerPedId()
        local here = GetEntityCoords(ped)
        for _, point in ipairs(POINTS) do
            local c = point.place.coords
            local away = #(here - c)
            if away < 15.0 then
                wait = 0
                DrawMarker(1, c.x, c.y, c.z - 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.2, 1.2, 0.4, 11, 116, 114, 150, false, false, 2, false, nil, nil, false)
                if away < 1.8 and not IsPedInAnyVehicle(ped, false) then
                    local list = point.place.list
                    pick[point.kind] = pick[point.kind] or 1
                    if IsControlJustReleased(0, 174) then pick[point.kind] = (pick[point.kind] - 2) % #list + 1 end
                    if IsControlJustReleased(0, 175) then pick[point.kind] = pick[point.kind] % #list + 1 end
                    help(('%s\n~INPUT_CELLPHONE_LEFT~ %s ~INPUT_CELLPHONE_RIGHT~\n~INPUT_CONTEXT~ Take'):format(point.place.label, point.text(list[pick[point.kind]])))
                    if IsControlJustReleased(0, 38) then TriggerServerEvent(EVENT .. point.kind, pick[point.kind]) end
                end
            end
        end
        if Config.Cars and IsPedInAnyVehicle(ped, false) then
            local s = Config.Cars.spawn
            if #(here - s.xyz) < 6.0 and GetVehicleNumberPlateText(GetVehiclePedIsIn(ped, false)):find(Config.Cars.plate, 1, true) then
                wait = 0
                help('~INPUT_CONTEXT~ Put the work car away')
                if IsControlJustReleased(0, 38) then TriggerServerEvent(EVENT .. 'store') end
            end
        end
        Wait(wait)
    end
end)
