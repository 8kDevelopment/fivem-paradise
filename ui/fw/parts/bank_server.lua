-- Banks and cash machines
local function change(from, to, word)
    return function(src, amount)
        amount = Core.whole(amount)
        if not amount then return 'Type an amount.', true end
        if not Core.RemoveMoney(src, from, amount, word) then return 'You do not have that much.', true end
        Core.AddMoney(src, to, amount, word)
        return ('%s: %s'):format(word, Pages.Money(amount))
    end
end

Parts.bank = {
    name = 'bank',
    build = function(src)
        local p = Core.Find(src)
        local rows = {}
        for i, l in ipairs(p.log) do rows[i] = { title = l.w, text = os.date('%d %b, %H:%M', l.t), right = (l.n < 0 and '-' or '+') .. Pages.Money(math.abs(l.n)) } end
        return {
            title = 'Bank', stats = { { 'Cash', Pages.Money(p.accounts.cash) }, { 'Bank', Pages.Money(p.accounts.bank) }, { 'Account number', p.id } },
            forms = {
                { action = 'deposit', label = 'Pay in', fields = { { 'value', 'Amount', 'number' } } },
                { action = 'withdraw', label = 'Take out', fields = { { 'value', 'Amount', 'number' } } },
                { action = 'transfer', label = 'Send', fields = { { 'to', 'Account number' }, { 'value', 'Amount', 'number' } } },
            },
            heading = 'Last changes', rows = rows, empty = 'Nothing yet.',
        }
    end,
    actions = {
        deposit = change('cash', 'bank', 'Paid in'),
        withdraw = change('bank', 'cash', 'Taken out'),
        transfer = function(src, amount, extra)
            local target = type(extra.to) == 'string' and Core.FindById(extra.to:upper():gsub('%s', ''))
            amount = Core.whole(amount)
            if not amount then return 'Type an amount.', true end
            if not target or target.src == src then return 'Nobody in the city has that account number right now.', true end
            local fee = math.ceil(amount * Config.TransferFee / 100)
            if not Core.RemoveMoney(src, 'bank', amount + fee, 'Sent to ' .. target.id) then return 'You do not have that much.', true end
            Core.AddMoney(target.src, 'bank', amount, 'From ' .. Core.Find(src).id)
            Core.Notify(target.src, ('You received %s.'):format(Pages.Money(amount)), 'success')
            return ('Sent %s%s'):format(Pages.Money(amount), fee > 0 and (', fee ' .. Pages.Money(fee)) or '')
        end,
    },
}
RegisterNetEvent(EVENT .. 'atm', function()
    local src = source
    if not Core.TooFast(src, 'atm', 1000) then Pages.Open(src, Parts.bank) end
end)
