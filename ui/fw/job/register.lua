-- Adds the job to the framework this server runs. Change the job itself in config.lua.
local J = Config.Job

local function started(resource) return GetResourceState(resource) == 'started' end

-- the grades in the shape each framework wants
local function grades(make)
    local list = {}
    for i, g in pairs(J.grades) do list[i] = make(g, i) end
    return list
end

local function inOrder(make)
    local list, i = {}, 0
    while J.grades[i] do
        list[#list + 1] = make(J.grades[i], i)
        i = i + 1
    end
    return list
end

local function qbJob()
    return {
        label = J.label, type = J.kind, defaultDuty = J.startOnDuty, offDutyPay = J.payOffDuty,
        grades = grades(function(g) return { name = g.label, payment = g.pay, isboss = g.boss or nil, bankAuth = g.boss or nil } end),
    }
end

local function qbCore()
    local job = qbJob()
    local texts = {}
    for i, g in pairs(job.grades) do texts[tostring(i)] = g end -- QBCore uses text keys
    job.grades = texts
    return exports['qb-core']:AddJob(J.name, job)
end

local function add()
    for i = 0, GetNumResources() - 1 do -- made with the framework builder
        local name = GetResourceByFindIndex(i)
        if name and started(name) and GetResourceMetadata(name, 'framework_builder', 0) then
            return exports[name]:AddJob(J.name, { label = J.label, kind = J.kind, grades = grades(function(g) return { name = g.name, label = g.label, pay = g.pay } end) })
        end
    end
    if started('ai-core') or started('qs-core') then return qbCore() end
    if started('qbx_core') then return exports.qbx_core:CreateJob(J.name, qbJob()) end
    if started('ox_core') then
        local tries = 0
        while #(GlobalState.groups or {}) == 0 and tries < 50 do Wait(100) tries = tries + 1 end -- ox_core reads its groups first
        for _, name in ipairs(GlobalState.groups or {}) do
            if name == J.name then return true end -- saved in the database on an earlier start
        end
        exports.ox_core:CreateGroup({ name = J.name, label = J.label, type = 'job', hasAccount = J.account, grades = inOrder(function(g) return { label = g.label, accountRole = g.boss and 'owner' or nil } end) })
        return true, 'ox_core has no fixed pay. Pay players from your own scripts.'
    end
    if started('ND_Core') then
        if exports.ND_Core:doesGroupExist(J.name) then return true end
        return exports.ND_Core:createNewGroup(J.name, J.label, true, inOrder(function(g, i) return { label = g.label, weight = i + 1, isBoss = g.boss == true } end))
    end
    if started('es_extended') then
        local ESX = exports.es_extended:getSharedObject()
        while ESX.Jobs and not next(ESX.Jobs) do Wait(200) end -- ESX reads its jobs from the database first
        if ESX.DoesJobExist(J.name, 0) then return true, 'It was already in the jobs table. Change its pay there.' end
        if not ESX.CreateJob then return false, 'This ESX is too old. Import esx.sql instead.' end
        return ESX.CreateJob(J.name, J.label, inOrder(function(g, i) return { grade = i, name = g.name, label = g.label, salary = g.pay } end), J.kind)
    end
    if started('qb-core') then return qbCore() end
    return false, 'No supported framework is running. Start this resource after it.'
end

CreateThread(function()
    local ok, note = add()
    print(('%s %s%s'):format(ok and 'Job added:' or 'Job NOT added:', J.name, note and type(note) == 'string' and '. ' .. note or ''))
end)
