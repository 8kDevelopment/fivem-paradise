RegisterNetEvent(EVENT .. 'starving', function()
    local ped = PlayerPedId()
    if IsEntityDead(ped) then return end
    SetEntityHealth(ped, GetEntityHealth(ped) - 10)
    Core.Notify('You need food or water.', 'error')
end)
