-- Answers Qbox scripts on the player's side.
local function hasGroup(filter)
    local job = Core.data and Core.data.job
    if not job then return false end
    if type(filter) == 'string' then return job.name == filter end
    for k, v in pairs(filter) do
        if type(k) == 'number' and v == job.name or k == job.name and job.grade >= v then return true end
    end
    return false
end
Answer('qbx_core', 'GetPlayerData', function() return QBCore.PlayerData end)
Answer('qbx_core', 'Notify', QBCore.Functions.Notify)
Answer('qbx_core', 'HasPrimaryGroup', hasGroup)
Answer('qbx_core', 'HasGroup', hasGroup)
Answer('qbx_core', 'GetGroups', function() local job = Core.data and Core.data.job return job and { [job.name] = job.grade } or {} end)
Answer('qbx_core', 'GetJobs', function() return QBCore.Shared.Jobs end)
