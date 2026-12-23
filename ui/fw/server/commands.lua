-- Admin commands. They follow the "command" permission from server.cfg:
--   add_ace group.admin command allow
local function say(src, text)
    if src == 0 then print(text) else Core.Notify(src, text) end
end

local function add(name, usage, handler)
    RegisterCommand(name, function(src, args)
        if handler(src, args) then say(src, 'Done.') else say(src, ('Use: /%s %s'):format(name, usage)) end
    end, true)
end

add('givemoney', '[player id] [account] [amount]', function(_, a) return Core.AddMoney(a[1], a[2], a[3], 'admin') end)
add('takemoney', '[player id] [account] [amount]', function(_, a) return Core.RemoveMoney(a[1], a[2], a[3], 'admin') end)
add('setjob', '[player id] [job] [grade]', function(_, a) return Core.SetJob(a[1], a[2], a[3]) end)
add('giveitem', '[player id] [item] [count]', function(_, a) return Core.AddItem(a[1], a[2], a[3] or 1) end)
add('takeitem', '[player id] [item] [count]', function(_, a) return Core.RemoveItem(a[1], a[2], a[3] or 1) end)
add('savecharacters', '', function() Core.SaveAll() return true end)

RegisterCommand('duty', function(src)
    local p = Core.Find(src)
    if not p or Core.TooFast(src, 'duty', 2000) then return end
    Core.SetDuty(src, not p.job.duty)
    Core.Notify(src, p.job.duty and 'You are on duty.' or 'You are off duty.')
end, false)

if Config.Slots > 1 then
    RegisterCommand('characters', function(src)
        if src > 0 and not Core.TooFast(src, 'characters', 10000) then Core.Logout(src) end
    end, false)
end
