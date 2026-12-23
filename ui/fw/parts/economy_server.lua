-- Company money, tax and account history.
Parts = Parts or {}
Company = {}
local money = {}

function Company.Get(name)
    if not money[name] then
        local saved = Store.get('company', name) or 0
        money[name] = money[name] or saved
    end
    return money[name]
end

function Company.Add(name, amount)
    amount = Core.whole(amount)
    if not amount then return false end
    money[name] = Company.Get(name) + amount
    Store.set('company', name, money[name])
    return true
end

function Company.Remove(name, amount)
    amount = Core.whole(amount)
    if not amount or Company.Get(name) < amount then return false end
    money[name] = money[name] - amount
    Store.set('company', name, money[name])
    return true
end

-- the price a player pays. The tax goes to the company named in Config.TaxTo
function Company.Price(price) return math.floor(price * (1 + Config.TaxPercent / 100) + 0.5) end
function Company.Sale(price)
    local tax = Company.Price(price) - price
    if tax > 0 then Company.Add(Config.TaxTo, tax) end
end

-- the last changes to the bank account are kept with the character
AddEventHandler(EVENT .. 'moneyChanged', function(src, account, amount, what, reason)
    local p = Core.Find(src)
    if not p or account ~= 'bank' then return end
    table.insert(p.log, 1, { t = os.time(), n = what == 'remove' and -amount or amount, w = tostring(reason):sub(1, 40) })
    p.log[31] = nil
end)

exports('GetCompanyMoney', Company.Get)
exports('AddCompanyMoney', Company.Add)
exports('RemoveCompanyMoney', Company.Remove)
