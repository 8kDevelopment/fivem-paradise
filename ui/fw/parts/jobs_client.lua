-- The current delivery stop
local stop, blip
RegisterNetEvent(EVENT .. 'delivery', function(at)
    if blip then RemoveBlip(blip) blip = nil end
    stop = at and vec3(at.x, at.y, at.z) or nil
    if not stop then return end
    blip = AddBlipForCoord(stop.x, stop.y, stop.z)
    SetBlipSprite(blip, 478)
    SetBlipRoute(blip, true)
end)
CreateThread(function()
    while true do
        local pause = 800
        if stop then
            local d = #(GetEntityCoords(PlayerPedId()) - stop)
            if d < 25.0 then
                pause = 0
                DrawMarker(1, stop.x, stop.y, stop.z - 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 3.0, 3.0, 1.0, 255, 255, 255, 110, false, false, 2, false, nil, nil, false)
                if d < 4.0 and IsControlJustReleased(0, 51) then TriggerServerEvent(EVENT .. 'delivered') end
            end
        end
        Wait(pause)
    end
end)
