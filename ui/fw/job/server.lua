-- Work cars and supplies. Every request is checked here: job, grade, distance and time.
local EVENT = GetCurrentResourceName() .. ':'
local cars, taken, last = {}, {}, {}

local function notify(src, text) TriggerClientEvent(EVENT .. 'notify', src, text) end

local function near(src, coords, range)
    local ped = GetPlayerPed(src)
    return ped ~= 0 and #(GetEntityCoords(ped) - coords.xyz) <= range
end

local function limited(src)
    local now = GetGameTimer()
    if last[src] and now - last[src] < 1000 then return true end
    last[src] = now
    return false
end

-- the player's grade when they have this job, or nil
local function gradeOf(src)
    local player = Framework.getPlayer and Framework.getPlayer(src)
    if not player or player.job ~= Config.Job.name then return nil end
    return tonumber(player.grade) or 0
end

local function allowed(src, place, entry)
    if not place or not entry or limited(src) or not near(src, place.coords, 6.0) then return false end
    local grade = gradeOf(src)
    if not grade then notify(src, ('This is only for: %s.'):format(Config.Job.label)) return false end
    if grade < (entry.grade or 0) then notify(src, 'Your grade is too low for this.') return false end
    return true
end

local function remove(src)
    local car = cars[src]
    cars[src] = nil
    if car and DoesEntityExist(car) then DeleteEntity(car) return true end
    return false
end

RegisterNetEvent(EVENT .. 'car', function(index)
    local src, place = source, Config.Cars
    local entry = place and math.type(index) == 'integer' and place.list[index]
    if not allowed(src, place, entry) then return end
    if cars[src] and DoesEntityExist(cars[src]) then return notify(src, 'Bring your other work car back first.') end
    local c = place.spawn
    local car = CreateVehicleServerSetter(joaat(entry.model), entry.kind or 'automobile', c.x, c.y, c.z, c.w)
    local tries = 0
    while not DoesEntityExist(car) and tries < 50 do Wait(50) tries = tries + 1 end
    if not DoesEntityExist(car) then return notify(src, 'The car could not be made. Check its model name in config.lua.') end
    if not GetPlayerName(src) then return DeleteEntity(car) end -- left while the car was loading
    cars[src] = car
    SetVehicleNumberPlateText(car, (place.plate .. math.random(100, 999)):sub(1, 8))
    TriggerClientEvent(EVENT .. 'car', src, NetworkGetNetworkIdFromEntity(car), GetVehicleNumberPlateText(car))
end)

RegisterNetEvent(EVENT .. 'store', function()
    local src = source
    if not Config.Cars or limited(src) or not near(src, Config.Cars.spawn, 12.0) then return end
    notify(src, remove(src) and 'Work car put away.' or 'You have no work car out.')
end)

RegisterNetEvent(EVENT .. 'supply', function(index)
    local src, place = source, Config.Supplies
    local entry = place and math.type(index) == 'integer' and place.list[index]
    if not allowed(src, place, entry) then return end
    local id = Framework.getPlayer(src).id
    taken[id] = taken[id] or {}
    local wait = (taken[id][index] or -1e9) + place.minutes * 60000 - GetGameTimer()
    if wait > 0 then return notify(src, ('Come back in %d minutes.'):format(math.ceil(wait / 60000))) end
    if not Framework.giveItem(src, entry.item, entry.count) then return notify(src, 'You cannot carry this.') end
    taken[id][index] = GetGameTimer()
    notify(src, ('You took %dx %s.'):format(entry.count, entry.label))
end)

AddEventHandler('playerDropped', function() remove(source) last[source] = nil end)
AddEventHandler('onResourceStop', function(name)
    if name == GetCurrentResourceName() then for src in pairs(cars) do remove(src) end end
end)
