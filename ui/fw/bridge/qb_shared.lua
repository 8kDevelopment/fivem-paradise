-- QBCore's shared tables, filled from config.lua. Used by the QBCore and Qbox bridges.
QBCore = { Functions = {}, Shared = { Items = {}, Jobs = {}, Gangs = {}, Vehicles = {}, VehicleHashes = {}, Weapons = {}, StarterItems = {}, ForceJobDefaultDutyAtLogin = true }, Config = { Money = { MoneyTypes = {}, DontAllowMinus = {} }, Player = {}, Server = {} } }

local S = QBCore.Shared
S.RandomStr = RandomText
S.Round, S.Trim, S.IsFunction, S.GroupDigits = Round, Trim, IsCall, GroupDigits
function S.RandomInt(length) local t = {} for i = 1, length do t[i] = tostring(math.random(0, 9)) end return table.concat(t) end
function S.FirstToUpper(text) return text and (text:gsub('^%l', string.upper)) or nil end
function S.SplitStr(text, mark) local list = {} for part in (text .. mark):gmatch('(.-)' .. mark:gsub('%p', '%%%0')) do list[#list + 1] = part end return list end

for name, item in pairs(Config.Items) do
    S.Items[name] = { name = name, label = item.label, weight = math.floor(item.weight * 1000), type = 'item', image = name .. '.png', unique = false, useable = true, shouldClose = true, description = '' }
end
local function addJob(name, job)
    local grades, top = {}, 0
    for i in pairs(job.grades) do top = math.max(top, i) end
    for i, g in pairs(job.grades) do grades[tostring(i)] = { name = g.label, payment = g.pay, isboss = i == top and top > 0 } end
    S.Jobs[name] = { label = job.label, type = job.kind or 'none', defaultDuty = true, offDutyPay = false, grades = grades }
end
for name, job in pairs(Config.Jobs) do addJob(name, job) end
AddEventHandler(GetCurrentResourceName() .. ':jobAdded', addJob)
S.Gangs.none = { label = 'No gang', grades = { ['0'] = { name = 'Unaffiliated' } } }
for _, name in ipairs(Config.Accounts) do QBCore.Config.Money.MoneyTypes[name] = Config.StartMoney[name] or 0 QBCore.Config.Money.DontAllowMinus[#QBCore.Config.Money.DontAllowMinus + 1] = name end

-- the character in QBCore's shape
function QBData(d)
    local job = S.Jobs[d.job.name]
    local g = job.grades[tostring(d.job.grade)]
    local names, items = {}, {}
    for name in pairs(d.items) do names[#names + 1] = name end
    table.sort(names)
    for i, name in ipairs(names) do
        local item = S.Items[name]
        items[i] = { name = name, amount = d.items[name], count = d.items[name], slot = i, info = {}, metadata = {}, label = item.label, weight = item.weight, type = 'item', image = item.image, unique = false, useable = true, description = '' }
    end
    local meta = { hunger = 100, thirst = 100, stress = 0, isdead = false, inlaststand = false, armor = 0, ishandcuffed = false, tracker = false, injail = 0, jailitems = {}, status = {}, phone = {}, licences = { driver = true, business = false, weapon = false }, callsign = 'NO CALLSIGN', bloodtype = 'O+', rep = {} }
    for k, v in pairs(d.meta) do meta[k] = v end
    return {
        source = d.source, citizenid = d.id, cid = d.slot, license = d.license, name = d.name, money = d.accounts, metadata = meta, items = items,
        charinfo = { firstname = d.first, lastname = d.last, birthdate = d.birth, gender = d.gender == 'f' and 1 or 0, nationality = 'USA', phone = d.meta.phonenumber or '', account = d.id },
        job = { name = d.job.name, label = job.label, payment = g.payment, type = job.type, onduty = d.job.duty, isboss = g.isboss, grade = { name = g.name, level = d.job.grade } },
        gang = d.meta.gang or { name = 'none', label = 'No gang', isboss = false, grade = { name = 'none', level = 0 } },
    }
end
