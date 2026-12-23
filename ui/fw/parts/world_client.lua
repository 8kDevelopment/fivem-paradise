-- Shows the places from config.lua: a map icon, a marker when close, and E to open.
local points = {}

local function add(kind, at, label, icon)
    points[#points + 1] = { at = vec3(at.x, at.y, at.z), label = label }
    if not icon then return end
    local blip = AddBlipForCoord(at.x, at.y, at.z)
    SetBlipSprite(blip, icon[1])
    SetBlipColour(blip, icon[2])
    SetBlipScale(blip, 0.75)
    SetBlipAsShortRange(blip, true)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName(label)
    EndTextCommandSetBlipName(blip)
end

-- the same order as places_server.lua, because the server knows them by number
for _, place in ipairs(Config.Places) do add(place.kind, place.at, place.label, place.icon) end

local busy = false
RegisterNetEvent(EVENT .. 'page', function(page)
    busy = page ~= nil
    SetNuiFocus(busy, busy)
    SendNUIMessage({ action = 'page', page = page or false })
end)
RegisterNUICallback('act', function(data, cb)
    TriggerServerEvent(EVENT .. 'act', data.page, data.action, data.value, data.extra)
    cb(true)
end)
RegisterNUICallback('closePage', function(_, cb)
    busy = false
    SetNuiFocus(false, false)
    TriggerServerEvent(EVENT .. 'closed')
    cb(true)
end)

CreateThread(function()
    while true do
        local pause = 700
        if Core.data and not busy then
            local pos, best, near = GetEntityCoords(PlayerPedId()), nil, 12.0
            for i = 1, #points do
                local d = #(pos - points[i].at)
                if d < near then best, near = i, d end
            end
            if best then
                pause = 0
                local c = points[best].at
                DrawMarker(2, c.x, c.y, c.z, 0.0, 0.0, 0.0, 0.0, 180.0, 0.0, 0.3, 0.3, 0.3, 255, 255, 255, 160, false, true, 2, false, nil, nil, false)
                if near < (IsPedInAnyVehicle(PlayerPedId(), false) and 5.0 or 1.8) then
                    BeginTextCommandDisplayHelp('STRING')
                    AddTextComponentSubstringPlayerName('~INPUT_CONTEXT~ ' .. points[best].label)
                    EndTextCommandDisplayHelp(0, false, true, -1)
                    if IsControlJustReleased(0, 51) then
                        TriggerEvent(EVENT .. 'beforeOpen', best)
                        TriggerServerEvent(EVENT .. 'open', best)
                    end
                end
            end
        end
        Wait(pause)
    end
end)
