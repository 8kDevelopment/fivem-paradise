-- Every cash machine in the game works. /atm opens the closest one, and so does E.
local MODELS = { `prop_atm_01`, `prop_atm_02`, `prop_atm_03`, `prop_fleeca_atm` }

local function machine()
    local pos = GetEntityCoords(PlayerPedId())
    for _, model in ipairs(MODELS) do
        if DoesObjectOfTypeExistAtCoords(pos.x, pos.y, pos.z, 1.3, model, false) then return true end
    end
    return false
end

RegisterCommand('atm', function()
    if Core.data and machine() then TriggerServerEvent(EVENT .. 'atm') else Core.Notify('Stand in front of a cash machine.', 'error') end
end, false)

CreateThread(function()
    while true do
        local pause = 1000
        if Core.data and not IsPedInAnyVehicle(PlayerPedId(), false) and machine() then
            local stop = GetGameTimer() + 1000
            while GetGameTimer() < stop do
                if not IsNuiFocused() then
                    BeginTextCommandDisplayHelp('STRING')
                    AddTextComponentSubstringPlayerName('~INPUT_CONTEXT~ Cash machine')
                    EndTextCommandDisplayHelp(0, false, true, -1)
                    if IsControlJustReleased(0, 51) then TriggerServerEvent(EVENT .. 'atm') end
                end
                Wait(0)
            end
            pause = 0
        end
        Wait(pause)
    end
end)
