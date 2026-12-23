-- For scripts that load '@es_extended/imports.lua'
ESX = exports['es_extended']:getSharedObject()
OnPlayerData = function() end

if not IsDuplicityVersion() then
    AddEventHandler('esx:setPlayerData', function(key, value)
        local last = ESX.PlayerData[key]
        ESX.PlayerData[key] = value
        OnPlayerData(key, value, last)
    end)
    RegisterNetEvent('esx:playerLoaded', function(data)
        ESX.PlayerData = data
        ESX.PlayerLoaded = true
    end)
    RegisterNetEvent('esx:onPlayerLogout', function()
        ESX.PlayerData = {}
        ESX.PlayerLoaded = false
    end)
end
