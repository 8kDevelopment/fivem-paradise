-- Car dealer, garages and car keys. Cars belong to a character and are found by their plate.
local cars, out = {}, {}

local function list(id)
    if not cars[id] then
        local saved = Store.get('cars', id) or {}
        cars[id] = cars[id] or saved
    end
    return cars[id]
end
local function save(id) Store.set('cars', id, cars[id]) end
local function find(id, plate)
    for i, car in ipairs(list(id)) do if car.plate == plate then return car, i end end
end
local function info(model) for _, c in ipairs(Config.Cars) do if c.model == model then return c end end end
local function plateOf(vehicle) return (GetVehicleNumberPlateText(vehicle) or ''):gsub('^%s+', ''):gsub('%s+$', '') end
local function isOut(plate) local v = out[plate] return v ~= nil and DoesEntityExist(v) and plateOf(v) == plate end

local function newPlate()
    local set = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789'
    while true do
        local t = {}
        for i = 1, 8 do local n = math.random(#set) t[i] = set:sub(n, n) end
        local plate = table.concat(t)
        if not Store.get('plate', plate) then return plate end
    end
end

local function spawn(src, car, at)
    local vehicle = CreateVehicleServerSetter(joaat(car.model), car.type or 'automobile', at.x, at.y, at.z, at.w)
    local stop = GetGameTimer() + 5000
    while not DoesEntityExist(vehicle) do
        if GetGameTimer() > stop then return false end
        Wait(20)
    end
    SetVehicleNumberPlateText(vehicle, car.plate)
    out[car.plate] = vehicle
    SetPedIntoVehicle(GetPlayerPed(src), vehicle, -1)
    TriggerClientEvent(EVENT .. 'carReady', src, NetworkGetNetworkIdFromEntity(vehicle), car.props)
    return true
end

local buying, taking = {}, {}
Parts.dealer = {
    name = 'dealer',
    build = function(src, point)
        local rows = {}
        for i, c in ipairs(Config.Cars) do rows[i] = { title = c.label, text = c.class, right = Pages.Money(Company.Price(c.price)), button = { 'buy', 'Buy', i } } end
        return { title = point.info.label, stats = { { 'Cash', Pages.Money(Core.GetMoney(src, 'cash')) }, { 'Bank', Pages.Money(Core.GetMoney(src, 'bank')) } }, search = true, rows = rows }
    end,
    actions = {
        buy = function(src, index, _, point)
            local c, p = Config.Cars[tonumber(index)], Core.Find(src)
            if not c or buying[src] then return end
            if #list(p.id) >= Config.MaxCars then return ('You can own %d cars.'):format(Config.MaxCars), true end
            buying[src] = true
            local plate = newPlate()
            if Core.Find(src) ~= p or not Core.Pay(src, Company.Price(c.price), 'Car: ' .. c.label) then
                buying[src] = nil
                return 'You cannot afford this.', true
            end
            Company.Sale(c.price)
            local car = { plate = plate, model = c.model, type = c.type }
            table.insert(list(p.id), car)
            save(p.id)
            Store.set('plate', plate, p.id)
            Pages.Close(src)
            spawn(src, car, point.info.spawn)
            buying[src] = nil
            return ('The %s is yours. Plate %s.'):format(c.label, plate)
        end,
    },
}

Parts.garage = {
    name = 'garage',
    build = function(src, point)
        local p, rows = Core.Find(src), {}
        for i, car in ipairs(list(p.id)) do
            local c, away = info(car.model), isOut(car.plate)
            local lost = not away and car.away
            rows[i] = { title = c and c.label or car.model, text = car.plate .. (car.engine and (', engine %d%%'):format(math.max(0, car.engine) / 10) or ''), right = away and 'Outside' or lost and Pages.Money(Config.RecoverPrice) or nil, button = not away and { 'take', lost and 'Recover' or 'Take out', car.plate } or nil, second = not away and c and { 'sell', 'Sell for ' .. Pages.Money(c.price * Config.SellPercent / 100), car.plate, true } or nil }
        end
        return { title = point.info.label, note = 'To put a car away, drive it here and press E.', rows = rows, empty = 'You do not own a car yet.' }
    end,
    actions = {
        take = function(src, plate, _, point)
            local p = Core.Find(src)
            local car = find(p.id, plate)
            if not car or isOut(plate) or taking[plate] then return end
            if car.away and Config.RecoverPrice > 0 and not Core.Pay(src, Config.RecoverPrice, 'Car recovery') then return 'You cannot afford this.', true end
            taking[plate] = true
            car.away = true
            save(p.id)
            Pages.Close(src)
            local ok = spawn(src, car, point.info.spawn)
            taking[plate] = nil
            if not ok then return 'The car could not be delivered. Try again.', true end
        end,
        sell = function(src, plate)
            local p = Core.Find(src)
            local car, i = find(p.id, plate)
            local c = car and info(car.model)
            if not c or isOut(plate) or taking[plate] then return end
            if car.away then return 'Recover the car first.', true end
            table.remove(list(p.id), i)
            save(p.id)
            Core.AddMoney(src, 'bank', math.floor(c.price * Config.SellPercent / 100), 'Car sold')
            return ('You sold the %s.'):format(c.label)
        end,
    },
}

RegisterNetEvent(EVENT .. 'storeCar', function(props)
    local src = source
    local p, vehicle = Core.Find(src), GetVehiclePedIsIn(GetPlayerPed(src), false)
    if not p or vehicle == 0 or Core.TooFast(src, 'storeCar', 1500) then return end
    local close = false
    for _, place in ipairs(Config.Places) do close = close or place.kind == 'garage' and Pages.Near(src, place.at, 12.0) end
    if not close then return end
    local car = find(p.id, plateOf(vehicle))
    if not car or GetEntityModel(vehicle) ~= joaat(car.model) then return Core.Notify(src, 'This is not your car.', 'error') end
    if type(props) == 'table' and #json.encode(props) < 6000 then
        props.plate, props.model = nil, nil
        car.props = props
    end
    car.engine, car.away = math.floor(GetVehicleEngineHealth(vehicle)), nil
    save(p.id)
    out[car.plate] = nil
    DeleteEntity(vehicle)
    Core.Notify(src, 'The car is in the garage.', 'success')
end)

-- keys: only the owner can lock and unlock
RegisterNetEvent(EVENT .. 'lockCar', function(netId)
    local src = source
    if type(netId) ~= 'number' or Core.TooFast(src, 'lockCar', 600) then return end
    local vehicle, p = NetworkGetEntityFromNetworkId(netId), Core.Find(src)
    if not p or not vehicle or vehicle == 0 or not DoesEntityExist(vehicle) or #(GetEntityCoords(vehicle) - GetEntityCoords(GetPlayerPed(src))) > 25.0 then return end
    if not find(p.id, plateOf(vehicle)) then return Core.Notify(src, 'You do not have the keys.', 'error') end
    local locked = GetVehicleDoorLockStatus(vehicle) == 2
    SetVehicleDoorsLocked(vehicle, locked and 1 or 2)
    Core.Notify(src, locked and 'Unlocked.' or 'Locked.')
end)

exports('OwnsCar', function(src, plate) local p = Core.Find(src) return p ~= nil and find(p.id, plate) ~= nil end)
exports('GetCars', function(src) local p = Core.Find(src) return p and list(p.id) or {} end)
