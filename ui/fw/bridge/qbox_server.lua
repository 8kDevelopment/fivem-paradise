-- Answers Qbox scripts on the server. Qbox accepts a server id or a character id.
local F = QBCore.Functions
local function find(id) return Core.Find(id) or Core.FindById(id) end
local function on(name, handler) Answer('qbx_core', name, handler) end
local function with(handler)
    return function(id, ...)
        local p = find(id)
        if not p then return false end
        return handler(p.src, ...)
    end
end

for _, name in ipairs({ 'GetPlayerByCitizenId', 'GetQBPlayers', 'CreateUseableItem', 'CanUseItem', 'HasPermission' }) do on(name, F[name]) end
on('GetPlayer', function(id) local p = find(id) return p and F.GetPlayer(p.src) or nil end)
on('GetPlayersData', function() local list = {} for _, p in pairs(F.GetQBPlayers()) do list[#list + 1] = p.PlayerData end return list end)
on('GetMoney', with(Core.GetMoney))
on('AddMoney', with(function(src, kind, n, why) return tonumber(n) == 0 or Core.AddMoney(src, kind, n, why) end))
on('RemoveMoney', with(function(src, kind, n, why) return tonumber(n) == 0 or Core.RemoveMoney(src, kind, n, why) end))
on('SetMoney', with(Core.SetMoney))
on('GetMetadata', with(function(src, key) return F.GetPlayer(src).PlayerData.metadata[key] end))
on('SetMetadata', with(Core.SetMeta))
on('SetJob', with(function(src, name, grade) return Core.SetJob(src, name, grade) end))
on('SetJobDuty', with(function(src, duty) return Core.SetDuty(src, duty) end))
on('GetJobs', function() local list = {} for name, job in pairs(QBCore.Shared.Jobs) do local g = {} for i, grade in pairs(job.grades) do g[tonumber(i)] = grade end list[name] = { label = job.label, type = job.type, defaultDuty = true, offDutyPay = false, grades = g } end return list end)
on('GetJob', function(name) return QBCore.Shared.Jobs[name] end)
on('GetGangs', function() return QBCore.Shared.Gangs end)
on('GetGroups', function(src) local p = find(src) return p and { [p.job.name] = p.job.grade } or {} end)
on('GetDutyCountJob', function(name) return Core.CountOnDuty(name) end)
on('GetSource', function(id) local p = Core.FindById(id) return p and p.src or 0 end)
on('CreateJob', QBAddJob)
on('Save', with(function(src) Core.Save(Core.Find(src)) end))
on('Logout', with(Core.Logout))
on('Notify', function(src, text, kind) F.Notify(src, text, kind) end)
local function hasGroup(src, filter)
    local p = find(src)
    if not p then return false end
    if type(filter) == 'string' then return p.job.name == filter end
    for k, v in pairs(filter) do
        if type(k) == 'number' and v == p.job.name or k == p.job.name and p.job.grade >= v then return true end
    end
    return false
end
on('HasPrimaryGroup', hasGroup)
on('HasGroup', hasGroup)
