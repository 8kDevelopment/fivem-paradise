-- /admin: a window with every player, for people who may use admin commands
local adminPage
adminPage = {
    name = 'admin',
    build = function(src)
        if not IsPlayerAceAllowed(src, 'command') then return nil end
        local rows = {}
        for id, p in pairs(Core.players) do
            rows[#rows + 1] = { title = ('%d. %s'):format(id, Core.Name(p)), text = ('%s, cash %s, bank %s'):format(Config.Jobs[p.job.name].label, Pages.Money(p.accounts.cash), Pages.Money(p.accounts.bank)), button = { 'go', 'Go to', id }, second = { 'bring', 'Bring', id } }
        end
        return {
            title = 'Admin', search = true, heading = 'Players', rows = rows,
            forms = {
                { action = 'money', label = 'Give money', fields = { { 'id', 'Player id', 'number' }, { 'account', 'Account' }, { 'value', 'Amount', 'number' } } },
                { action = 'item', label = 'Give item', fields = { { 'id', 'Player id', 'number' }, { 'item', 'Item' }, { 'value', 'Count', 'number' } } },
                { action = 'job', label = 'Set job', fields = { { 'id', 'Player id', 'number' }, { 'job', 'Job' }, { 'value', 'Rank', 'number' } } },
            },
        }
    end,
    actions = {},
}
local function admin(handler)
    return function(src, ...)
        if not IsPlayerAceAllowed(src, 'command') then return end
        if handler(src, ...) then return 'Done.' end
        return 'That did not work. Check what you typed.', true
    end
end
adminPage.actions.money = admin(function(_, n, x) return Core.AddMoney(x.id, x.account or 'cash', n, 'admin') end)
adminPage.actions.item = admin(function(_, n, x) return Core.AddItem(x.id, x.item, n) end)
adminPage.actions.job = admin(function(_, n, x) return Core.SetJob(x.id, x.job, n) end)
local function move(who, to)
    local c = GetEntityCoords(GetPlayerPed(to))
    SetEntityCoords(GetPlayerPed(who), c.x, c.y, c.z, false, false, false, false)
    return true
end
adminPage.actions.go = admin(function(src, id) return Core.Find(id) and move(src, tonumber(id)) end)
adminPage.actions.bring = admin(function(src, id) return Core.Find(id) and move(tonumber(id), src) end)
RegisterCommand('admin', function(src) if src > 0 then Pages.Open(src, adminPage) end end, true)
