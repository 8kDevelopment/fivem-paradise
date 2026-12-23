-- Vehicle helpers shared by the client bridges
Veh = {}

function Veh.Load(model)
    model = type(model) == 'number' and model or joaat(model)
    if not IsModelInCdimage(model) then return nil end
    RequestModel(model)
    local limit = GetGameTimer() + 10000
    while not HasModelLoaded(model) do
        if GetGameTimer() > limit then return nil end
        Wait(0)
    end
    return model
end

function Veh.Spawn(model, coords, heading, networked)
    model = Veh.Load(model)
    if not model then return 0 end
    local vehicle = CreateVehicle(model, coords.x, coords.y, coords.z, heading or 0.0, networked ~= false, false)
    if networked ~= false then
        SetNetworkIdCanMigrate(NetworkGetNetworkIdFromEntity(vehicle), true)
        SetEntityAsMissionEntity(vehicle, true, true)
    end
    SetVehicleHasBeenOwnedByPlayer(vehicle, true)
    SetVehicleNeedsToBeHotwired(vehicle, false)
    SetModelAsNoLongerNeeded(model)
    return vehicle
end

function Veh.Delete(vehicle)
    if not DoesEntityExist(vehicle) then return end
    SetEntityAsMissionEntity(vehicle, true, true)
    DeleteEntity(vehicle)
end

function Veh.Closest(pool, coords, skip)
    coords = coords and vec3(coords.x, coords.y, coords.z) or GetEntityCoords(PlayerPedId())
    local best, dist = -1, -1
    for _, entity in ipairs(GetGamePool(pool)) do
        if entity ~= skip then
            local d = #(coords - GetEntityCoords(entity))
            if dist == -1 or d < dist then best, dist = entity, d end
        end
    end
    return best, dist
end

function Veh.ClosestPlayer(coords)
    coords = coords and vec3(coords.x, coords.y, coords.z) or GetEntityCoords(PlayerPedId())
    local best, dist = -1, -1
    for _, player in ipairs(GetActivePlayers()) do
        if player ~= PlayerId() then
            local d = #(coords - GetEntityCoords(GetPlayerPed(player)))
            if dist == -1 or d < dist then best, dist = player, d end
        end
    end
    return best, dist
end

function Veh.PlayersNear(coords, range)
    local list = {}
    coords = coords and vec3(coords.x, coords.y, coords.z) or GetEntityCoords(PlayerPedId())
    for _, player in ipairs(GetActivePlayers()) do
        if #(coords - GetEntityCoords(GetPlayerPed(player))) <= (range or 5.0) then list[#list + 1] = player end
    end
    return list
end

-- paint, wheels and tuning in the shape both ESX and QBCore scripts save
function Veh.Read(vehicle)
    if not DoesEntityExist(vehicle) then return nil end
    local main, second = GetVehicleColours(vehicle)
    local pearl, wheel = GetVehicleExtraColours(vehicle)
    local p = {
        model = GetEntityModel(vehicle), plate = Trim(GetVehicleNumberPlateText(vehicle)), plateIndex = GetVehicleNumberPlateTextIndex(vehicle),
        bodyHealth = Round(GetVehicleBodyHealth(vehicle), 1), engineHealth = Round(GetVehicleEngineHealth(vehicle), 1), tankHealth = Round(GetVehiclePetrolTankHealth(vehicle), 1),
        fuelLevel = Round(GetVehicleFuelLevel(vehicle), 1), dirtLevel = Round(GetVehicleDirtLevel(vehicle), 1),
        color1 = main, color2 = second, pearlescentColor = pearl, wheelColor = wheel, wheels = GetVehicleWheelType(vehicle), windowTint = GetVehicleWindowTint(vehicle),
        modTurbo = IsToggleModOn(vehicle, 18), modSmokeEnabled = IsToggleModOn(vehicle, 20), modXenon = IsToggleModOn(vehicle, 22), modLivery = GetVehicleLivery(vehicle),
        neonColor = table.pack(GetVehicleNeonLightsColour(vehicle)), tyreSmokeColor = table.pack(GetVehicleTyreSmokeColor(vehicle)), neonEnabled = {}, extras = {}, mods = {},
    }
    if GetIsVehiclePrimaryColourCustom(vehicle) then p.customPrimaryColor = { GetVehicleCustomPrimaryColour(vehicle) } end
    if GetIsVehicleSecondaryColourCustom(vehicle) then p.customSecondaryColor = { GetVehicleCustomSecondaryColour(vehicle) } end
    for i = 0, 3 do p.neonEnabled[i + 1] = IsVehicleNeonLightEnabled(vehicle, i) end
    for i = 0, 14 do if DoesExtraExist(vehicle, i) then p.extras[tostring(i)] = IsVehicleExtraTurnedOn(vehicle, i) == 1 or IsVehicleExtraTurnedOn(vehicle, i) == true end end
    for i = 0, 49 do local mod = GetVehicleMod(vehicle, i) if mod ~= -1 then p.mods[tostring(i)] = mod end end
    return p
end

function Veh.Write(vehicle, p)
    if not p or not DoesEntityExist(vehicle) then return end
    SetVehicleModKit(vehicle, 0)
    if p.plate then SetVehicleNumberPlateText(vehicle, p.plate) end
    if p.plateIndex then SetVehicleNumberPlateTextIndex(vehicle, p.plateIndex) end
    if p.color1 and type(p.color1) == 'number' then SetVehicleColours(vehicle, p.color1, p.color2 or 0) end
    if p.pearlescentColor then SetVehicleExtraColours(vehicle, p.pearlescentColor, p.wheelColor or 0) end
    if p.customPrimaryColor then SetVehicleCustomPrimaryColour(vehicle, p.customPrimaryColor[1], p.customPrimaryColor[2], p.customPrimaryColor[3]) end
    if p.customSecondaryColor then SetVehicleCustomSecondaryColour(vehicle, p.customSecondaryColor[1], p.customSecondaryColor[2], p.customSecondaryColor[3]) end
    if p.wheels then SetVehicleWheelType(vehicle, p.wheels) end
    if p.windowTint then SetVehicleWindowTint(vehicle, p.windowTint) end
    for k, mod in pairs(p.mods or {}) do SetVehicleMod(vehicle, tonumber(k), mod, false) end
    if p.modTurbo ~= nil then ToggleVehicleMod(vehicle, 18, p.modTurbo) end
    if p.modXenon ~= nil then ToggleVehicleMod(vehicle, 22, p.modXenon) end
    if p.modSmokeEnabled ~= nil then ToggleVehicleMod(vehicle, 20, p.modSmokeEnabled) end
    if p.modLivery and p.modLivery >= 0 then SetVehicleLivery(vehicle, p.modLivery) end
    for i, on in ipairs(p.neonEnabled or {}) do SetVehicleNeonLightEnabled(vehicle, i - 1, on) end
    if p.neonColor then SetVehicleNeonLightsColour(vehicle, p.neonColor[1], p.neonColor[2], p.neonColor[3]) end
    if p.tyreSmokeColor then SetVehicleTyreSmokeColor(vehicle, p.tyreSmokeColor[1], p.tyreSmokeColor[2], p.tyreSmokeColor[3]) end
    for k, on in pairs(p.extras or {}) do SetVehicleExtra(vehicle, tonumber(k), not on) end
    if p.bodyHealth then SetVehicleBodyHealth(vehicle, p.bodyHealth + 0.0) end
    if p.engineHealth then SetVehicleEngineHealth(vehicle, p.engineHealth + 0.0) end
    if p.tankHealth then SetVehiclePetrolTankHealth(vehicle, p.tankHealth + 0.0) end
    if p.fuelLevel then SetVehicleFuelLevel(vehicle, p.fuelLevel + 0.0) end
    if p.dirtLevel then SetVehicleDirtLevel(vehicle, p.dirtLevel + 0.0) end
end
