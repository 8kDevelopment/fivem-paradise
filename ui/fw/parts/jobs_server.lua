-- Job centre, boss window, bills and delivery work
local function top(name) local n = 0 for g in pairs(Config.Jobs[name].grades) do n = math.max(n, g) end return n end
local function isBoss(p) return p.job.name ~= Config.StartJob and p.job.grade == top(p.job.name) end

Parts.jobs = {
    name = 'jobs',
    build = function(src)
        local p, rows, names = Core.Find(src), {}, {}
        for name, job in pairs(Config.Jobs) do if job.open or name == Config.StartJob then names[#names + 1] = name end end
        table.sort(names)
        for i, name in ipairs(names) do
            local job = Config.Jobs[name]
            rows[i] = { title = job.label, text = ('Pay %s every %d minutes'):format(Pages.Money(job.grades[0].pay), Config.PayMinutes), right = p.job.name == name and 'Your job' or nil, button = p.job.name ~= name and { 'take', 'Take this job', name } or nil }
        end
        return { title = 'Job centre', rows = rows }
    end,
    actions = {
        take = function(src, name)
            local job = Config.Jobs[name]
            if not job or not (job.open or name == Config.StartJob) then return end
            Core.SetJob(src, name, 0)
            return ('You now work as: %s.'):format(job.label)
        end,
    },
}

local function worker(src, target)
    local boss, p = Core.Find(src), Core.Find(target)
    if isBoss(boss) and p and p.src ~= src and p.job.name == boss.job.name then return boss, p end
end

local bossPage = {
    name = 'boss',
    build = function(src)
        local boss, rows = Core.Find(src), {}
        if not isBoss(boss) then return nil end
        local job = Config.Jobs[boss.job.name]
        for id, p in pairs(Core.players) do
            if p.job.name == boss.job.name and id ~= src then
                rows[#rows + 1] = { title = Core.Name(p), text = job.grades[p.job.grade].label .. (p.job.duty and ', on duty' or ''), button = p.job.grade + 1 < top(boss.job.name) and { 'up', 'Promote', id } or nil, second = { 'down', p.job.grade > 0 and 'Demote' or 'Fire', id, p.job.grade == 0 } }
            end
        end
        return {
            title = job.label, stats = { { 'Company money', Pages.Money(Company.Get(boss.job.name)) }, { 'Your bank', Pages.Money(boss.accounts.bank) } },
            forms = { { action = 'hire', label = 'Hire', fields = { { 'value', 'Player id', 'number' } } }, { action = 'add', label = 'Pay in', fields = { { 'value', 'Amount', 'number' } } }, { action = 'take', label = 'Take out', fields = { { 'value', 'Amount', 'number' } } } },
            heading = 'Staff in the city', rows = rows, empty = 'No staff are online.',
        }
    end,
    actions = {
        hire = function(src, id)
            local boss, p = Core.Find(src), Core.Find(id)
            if not isBoss(boss) or not p or p.src == src then return 'That player was not found.', true end
            if #(GetEntityCoords(GetPlayerPed(src)) - GetEntityCoords(GetPlayerPed(p.src))) > 10.0 then return 'They must stand next to you.', true end
            Core.SetJob(p.src, boss.job.name, 0)
            Core.Notify(p.src, ('You were hired: %s.'):format(Config.Jobs[boss.job.name].label), 'success')
            return ('Hired %s.'):format(Core.Name(p))
        end,
        up = function(src, id)
            local boss, p = worker(src, id)
            if p and p.job.grade + 1 < top(boss.job.name) then Core.SetJob(p.src, p.job.name, p.job.grade + 1) return 'Promoted.' end
        end,
        down = function(src, id)
            local _, p = worker(src, id)
            if not p then return end
            if p.job.grade > 0 then Core.SetJob(p.src, p.job.name, p.job.grade - 1) return 'Demoted.' end
            Core.SetJob(p.src, Config.StartJob, 0)
            Core.Notify(p.src, 'You lost your job.', 'error')
            return 'Fired.'
        end,
        add = function(src, amount)
            local boss = Core.Find(src)
            if not isBoss(boss) or not Core.RemoveMoney(src, 'bank', amount, 'Company') then return 'You do not have that much.', true end
            Company.Add(boss.job.name, amount)
            return 'Paid in.'
        end,
        take = function(src, amount)
            local boss = Core.Find(src)
            if not isBoss(boss) or not Company.Remove(boss.job.name, amount) then return 'The company does not have that much.', true end
            Core.AddMoney(src, 'bank', amount, 'Company')
            return 'Taken out.'
        end,
    },
}
RegisterCommand('boss', function(src)
    local p = Core.Find(src)
    if p and isBoss(p) then Pages.Open(src, bossPage) elseif p then Core.Notify(src, 'Only the highest rank can use this.', 'error') end
end, false)

-- /bill [player id] [amount] [reason]. The money goes to the company
local bills = {}
local billPage = {
    name = 'bill',
    build = function(src)
        local b = bills[src]
        return b and { title = 'Bill', stats = { { 'From', b.label }, { 'Amount', Pages.Money(b.amount) } }, note = b.reason, rows = {}, forms = { { action = 'pay', label = 'Pay', fields = {} }, { action = 'refuse', label = 'Refuse', fields = {} } } } or nil
    end,
    actions = {
        pay = function(src)
            local b = bills[src]
            if not b then return end
            if not Core.Pay(src, b.amount, 'Bill: ' .. b.label) then return 'You cannot afford this.', true end
            bills[src] = nil
            Company.Add(b.job, b.amount)
            Core.Notify(b.from, 'Your bill was paid.', 'success')
            return 'Paid.'
        end,
        refuse = function(src)
            local b = bills[src]
            bills[src] = nil
            if b then Core.Notify(b.from, 'Your bill was refused.', 'error') end
        end,
    },
}
RegisterCommand('bill', function(src, args)
    local p, target, amount = Core.Find(src), Core.Find(args[1]), Core.whole(args[2])
    if not p or Core.TooFast(src, 'bill', 3000) then return end
    if not Config.Jobs[p.job.name].bills or not p.job.duty then return Core.Notify(src, 'Your job cannot send bills.', 'error') end
    if not target or not amount or amount > Config.MaxBill or target.src == src then return Core.Notify(src, 'Use: /bill [player id] [amount] [reason]', 'error') end
    if #(GetEntityCoords(GetPlayerPed(src)) - GetEntityCoords(GetPlayerPed(target.src))) > 10.0 then return Core.Notify(src, 'They must stand next to you.', 'error') end
    bills[target.src] = { from = src, job = p.job.name, label = Config.Jobs[p.job.name].label, amount = amount, reason = table.concat(args, ' ', 3):sub(1, 120) }
    Pages.Open(target.src, billPage)
    Core.Notify(src, 'The bill was sent.')
end, false)
AddEventHandler('playerDropped', function() bills[source] = nil end)

-- deliveries: pay depends on the distance, and arriving too fast pays nothing
local work = {}
local function nextStop(src, from)
    local pick
    for _ = 1, 8 do
        pick = Config.Delivery.stops[math.random(#Config.Delivery.stops)]
        if #(vec3(pick.x, pick.y, pick.z) - from) > 100.0 then break end
    end
    local dist = #(vec3(pick.x, pick.y, pick.z) - from)
    work[src] = { at = pick, pay = math.floor(Config.Delivery.base + dist * Config.Delivery.perMetre), min = GetGameTimer() + math.floor(dist / 70.0 * 1000) }
    TriggerClientEvent(EVENT .. 'delivery', src, { x = pick.x, y = pick.y, z = pick.z })
end
Parts.delivery = {
    name = 'delivery',
    build = function(src, point)
        return { title = point.info.label, note = 'Drive to the marked place and press E. You can use any vehicle.', rows = { { title = work[src] and 'You are working' or 'Deliver parcels', text = ('From %s for each stop'):format(Pages.Money(Config.Delivery.base)), button = { work[src] and 'stop' or 'start', work[src] and 'Stop working' or 'Start working' } } } }
    end,
    actions = {
        start = function(src, _, _, point) Pages.Close(src) nextStop(src, vec3(point.at.x, point.at.y, point.at.z)) return 'The first stop is on your map.' end,
        stop = function(src) work[src] = nil TriggerClientEvent(EVENT .. 'delivery', src, nil) return 'You stopped working.' end,
    },
}
RegisterNetEvent(EVENT .. 'delivered', function()
    local src = source
    local w = work[src]
    if not w or Core.TooFast(src, 'delivered', 1000) or not Pages.Near(src, w.at, 8.0) then return end
    if GetGameTimer() >= w.min then
        Core.AddMoney(src, 'cash', w.pay, 'Delivery')
        Core.Notify(src, ('Delivered. You earned %s.'):format(Pages.Money(w.pay)), 'success')
    end
    nextStop(src, vec3(w.at.x, w.at.y, w.at.z))
end)
AddEventHandler('playerDropped', function() work[source] = nil end)
