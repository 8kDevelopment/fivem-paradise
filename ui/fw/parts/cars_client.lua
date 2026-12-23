-- Putting cars away, keeping their paint and tuning, and the lock key
AddEventHandler(EVENT .. 'beforeOpen', function(id)
    local vehicle = GetVehiclePedIsIn(PlayerPedId(), false)
    if vehicle ~= 0 and Config.Places[id].kind == 'garage' then TriggerServerEvent(EVENT .. 'storeCar', Veh.Read(vehicle)) end
end)

RegisterNetEvent(EVENT .. 'carReady', function(netId, props)
    local stop = GetGameTimer() + 5000
    while not NetworkDoesNetworkIdExist(netId) do
        if GetGameTimer() > stop then return end
        Wait(50)
    end
    local vehicle = NetworkGetEntityFromNetworkId(netId)
    Veh.Write(vehicle, props)
    SetVehicleOnGroundProperly(vehicle)
    SetVehicleEngineOn(vehicle, true, true, false)
end)

RegisterCommand('lockcar', function()
    local vehicle = GetVehiclePedIsIn(PlayerPedId(), false)
    local dist = 0.0
    if vehicle == 0 then vehicle, dist = Veh.Closest('CVehicle') end
    if vehicle > 0 and dist < 20.0 then TriggerServerEvent(EVENT .. 'lockCar', NetworkGetNetworkIdFromEntity(vehicle)) end
end, false)
RegisterKeyMapping('lockcar', 'Lock or unlock your car', 'keyboard', Config.LockKey)
