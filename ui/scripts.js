/* Script generator: builds a complete client + server resource from the chosen parts. */
const Scripts = (() => {
const q = Core.q, num = n => (Number.isInteger(n) ? n.toFixed(1) : String(+n.toFixed(4)));
const coords = (s, n, d) => { const m = (String(s).match(/-?\d+(?:\.\d+)?/g) || []).map(Number); return m.length >= n ? m.slice(0, n) : d; };
const strip = s => String(s).replace(/vec(?:tor)?[234]/gi, '');
const vec = a => `vec${a.length}(${a.map(num).join(', ')})`;
const rows = (s, d) => { const r = String(s).split('\n').map(l => l.split(',').map(x => x.trim())).filter(l => l[0]).map(([n, label, price]) => ({ n: n.toLowerCase().replace(/[^a-z0-9_|-]/g, ''), label: label || n, price: Math.max(0, Math.round(+price || 0)) })).filter(r => r.n); return r.length ? r : d; };

/* One entry per framework: how to reach it, take and give cash, give an item, and react when an item is used.
   registerItem(item, ready, used): ready(src) is asked first, the item is taken, then used(src) runs. */
const INV = `local function giveItem(src, item, count)
    if not exports.ox_inventory:CanCarryItem(src, item, count) then return false end
    return exports.ox_inventory:AddItem(src, item, count) and true or false
end
`, OXUSE = `-- ox_inventory takes the item itself. In ox_inventory/data/items.lua the item needs "consume = 1"
-- or a client "usetime", like the bandage that comes with it.
local function registerItem(item, ready, used)
    AddEventHandler('ox_inventory:usedItem', function(src, name)
        if name == item and ready(src) then used(src) end
    end)
end
`;
const qbLike = (head, res) => ({ deps: [res], head, money: `local function pay(src, amount)
    local player = QBCore.Functions.GetPlayer(src)
    return player ~= nil and player.Functions.RemoveMoney('cash', amount, GetCurrentResourceName()) == true
end

local function refund(src, amount)
    local player = QBCore.Functions.GetPlayer(src)
    if player then player.Functions.AddMoney('cash', amount, GetCurrentResourceName()) end
end
`, give: `local function giveItem(src, item, count)
    local player = QBCore.Functions.GetPlayer(src)
    return player ~= nil and player.Functions.AddItem(item, count) == true
end
`, use: `local function registerItem(item, ready, used)
    QBCore.Functions.CreateUseableItem(item, function(src)
        local player = QBCore.Functions.GetPlayer(src)
        if player and ready(src) and player.Functions.RemoveItem(item, 1) then used(src) end
    end)
end
` });
const BRIDGE = {
  standalone: { deps: [], head: '', money: `-- No framework: a small cash wallet stored on the server (key-value store).
local function walletKey(src)
    return 'cash:' .. (GetPlayerIdentifierByType(src, 'license') or ('temp:' .. src))
end

local function pay(src, amount)
    local key = walletKey(src)
    local cash = GetResourceKvpString(key)
    cash = cash and tonumber(cash) or Config.StartCash
    if cash < amount then return false end
    SetResourceKvp(key, tostring(cash - amount))
    return true
end

local function refund(src, amount)
    local key = walletKey(src)
    local cash = GetResourceKvpString(key)
    SetResourceKvp(key, tostring((cash and tonumber(cash) or Config.StartCash) + amount))
end
`, give: `local function giveItem(src, item, count)
    local ped = GetPlayerPed(src)
    if item == 'armour' then SetPedArmour(ped, 100) return true end
    if item:sub(1, 7) ~= 'weapon_' then return false end
    GiveWeaponToPed(ped, joaat(item), 100, false, false)
    return true
end
` },
  esx: { deps: ['es_extended'], head: `local ESX = exports['es_extended']:getSharedObject()\n`, money: `local function pay(src, amount)
    local player = ESX.GetPlayerFromId(src)
    if not player or player.getMoney() < amount then return false end
    player.removeMoney(amount)
    return true
end

local function refund(src, amount)
    local player = ESX.GetPlayerFromId(src)
    if player then player.addMoney(amount) end
end
`, give: `local function giveItem(src, item, count)
    local player = ESX.GetPlayerFromId(src)
    if not player or not player.canCarryItem(item, count) then return false end
    player.addInventoryItem(item, count)
    return true
end
`, use: `local function registerItem(item, ready, used)
    ESX.RegisterUsableItem(item, function(src)
        local player = ESX.GetPlayerFromId(src)
        if not player or not ready(src) then return end
        player.removeInventoryItem(item, 1)
        used(src)
    end)
end
` },
  qb: qbLike(`local QBCore = exports['qb-core']:GetCoreObject()\n`, 'qb-core'),
  qbox: { deps: ['qbx_core', 'ox_inventory'], head: '', money: `local function pay(src, amount)
    local player = exports.qbx_core:GetPlayer(src)
    return player ~= nil and player.Functions.RemoveMoney('cash', amount, GetCurrentResourceName()) == true
end

local function refund(src, amount)
    local player = exports.qbx_core:GetPlayer(src)
    if player then player.Functions.AddMoney('cash', amount, GetCurrentResourceName()) end
end
`, give: INV, use: `local function registerItem(item, ready, used)
    exports.qbx_core:CreateUseableItem(item, function(src)
        if ready(src) and exports.ox_inventory:RemoveItem(src, item, 1) then used(src) end
    end)
end
` },
  ox: { deps: ['ox_core', 'ox_inventory'], head: '', money: `-- ox_core keeps cash as the "money" item in ox_inventory
local function pay(src, amount)
    if exports.ox_inventory:GetItemCount(src, 'money') < amount then return false end
    return exports.ox_inventory:RemoveItem(src, 'money', amount) and true or false
end

local function refund(src, amount)
    exports.ox_inventory:AddItem(src, 'money', amount)
end
`, give: INV, use: OXUSE },
  nd: { deps: ['ND_Core', 'ox_inventory'], head: '', money: `local function pay(src, amount)
    local player = exports.ND_Core:getPlayer(src)
    if not player or player.cash < amount then return false end
    return player.deductMoney('cash', amount, GetCurrentResourceName()) == true
end

local function refund(src, amount)
    local player = exports.ND_Core:getPlayer(src)
    if player then player.addMoney('cash', amount, GetCurrentResourceName()) end
end
`, give: INV, use: OXUSE },
  qs: { deps: ['qs-core'], head: `local core = exports['qs-core']\n`, money: `local function pay(src, amount)
    return core:RemoveMoney(src, 'cash', amount, GetCurrentResourceName()) == true
end

local function refund(src, amount)
    core:AddMoney(src, 'cash', amount, GetCurrentResourceName())
end
`, give: `local function giveItem(src, item, count)
    return core:CanCarryItem(src, item, count) and core:AddItem(src, item, count) and true or false
end
`, use: `local function registerItem(item, ready, used)
    core:RegisterUsableItem(item, function(src)
        if ready(src) and core:RemoveItem(src, item, 1) then used(src) end
    end)
end
` },
  ai: qbLike(`-- AI-Core answers the QBCore calls itself, so qb-core is not installed next to it\nlocal QBCore = exports['qb-core']:GetCoreObject()\n`, 'ai-core'),
  vrp2: { deps: ['vrp'], vrp: true, head: `-- vrp.lua in this resource runs inside vRP and hands these functions back
local Proxy = module('vrp', 'lib/Proxy')
local wallet = Proxy.getInterface('vRP').loadScript(GetCurrentResourceName(), 'vrp')
`, money: `local function pay(src, amount) return wallet.pay(src, amount) == true end
local function refund(src, amount) wallet.refund(src, amount) end
`, give: `local function giveItem(src, item, count) return wallet.give(src, item, count) == true end
`, use: `local function registerItem(item, ready, used)
    wallet.onItem(item, ready, used)
end
` },
  vrp1: { deps: ['vrp'], vrp: true, head: `local Proxy = module('vrp', 'lib/Proxy')\nlocal vRP = Proxy.getInterface('vRP')\n`, money: `local function pay(src, amount)
    local id = vRP.getUserId(src)
    if not id then return false end
    return vRP.tryPayment(id, amount) == true
end

local function refund(src, amount)
    local id = vRP.getUserId(src)
    if id then vRP.giveMoney(id, amount) end
end
`, give: `local function giveItem(src, item, count)
    local id = vRP.getUserId(src)
    if not id then return false end
    local weight = vRP.getInventoryWeight(id) + vRP.getItemWeight(item) * count
    if weight > vRP.getInventoryMaxWeight(id) then return false end
    vRP.giveInventoryItem(id, item, count, true)
    return true
end
`, use: `local function registerItem(item, ready, used)
    vRP.defInventoryItem(item, Config.UsableItemLabel, '', function()
        return { ['Use'] = { function(src)
            local id = vRP.getUserId(src)
            if id and ready(src) and vRP.tryGetInventoryItem(id, item, 1, true) then
                used(src)
                vRP.closeMenu(src)
            end
        end } }
    end, 0.1)
end
` } };
BRIDGE.sk = { deps: ['streetkings'], head: '', money: `local function pay(src, amount)
    return exports.streetkings:RemovePlayerCash(src, amount) == true
end

local function refund(src, amount)
    exports.streetkings:AddPlayerCash(src, amount)
end
`, give: '-- StreetKings has no item inventory, so only weapons and body armour can be given\n' + BRIDGE.standalone.give };
const own = name => { const R = name ? `exports[${q(name)}]` : 'exports[built]'; return { deps: [name], head: '', money: `local function pay(src, amount)
    return ${R}:RemoveMoney(src, 'cash', amount, GetCurrentResourceName()) == true
end

local function refund(src, amount)
    ${R}:AddMoney(src, 'cash', amount, GetCurrentResourceName())
end
`, give: `local function giveItem(src, item, count)
    return ${R}:AddItem(src, item, count) == true
end
`, use: `local function registerItem(item, ready, used)
    ${R}:RegisterUsableItem(item, function(src)
        if ready(src) and ${R}:RemoveItem(src, item, 1) then used(src) end
    end)
end
`, info: `local function getPlayer(src)
    local p = ${R}:GetPlayer(src)
    return p and { id = p.id, name = p.name, job = p.job.name, grade = p.job.grade, cash = p.accounts.cash } or nil
end
` }; };
/* who the player is, in the same shape for every framework. Only the bridge maker needs this */
const qbInfo = get => `local function getPlayer(src)
    local player = ${get}
    if not player then return nil end
    local d = player.PlayerData
    return { id = d.citizenid, name = d.charinfo.firstname .. ' ' .. d.charinfo.lastname, job = d.job.name, grade = d.job.grade.level, cash = d.money.cash }
end
`;
BRIDGE.qb.info = BRIDGE.ai.info = qbInfo('QBCore.Functions.GetPlayer(src)'); BRIDGE.qbox.info = qbInfo('exports.qbx_core:GetPlayer(src)');
BRIDGE.esx.info = `local function getPlayer(src)
    local player = ESX.GetPlayerFromId(src)
    return player and { id = player.identifier, name = player.getName(), job = player.job.name, grade = player.job.grade, cash = player.getMoney() } or nil
end
`;
BRIDGE.ox.info = `local function getPlayer(src)
    local player = exports.ox_core:GetPlayer(src)
    if not player or not player.charId then return nil end
    local job = exports.ox_core:CallPlayer(src, 'getGroupByType', 'job') or {}
    return { id = player.stateId or player.charId, name = exports.ox_core:CallPlayer(src, 'get', 'name') or GetPlayerName(src), job = job[1], grade = job[2] or 0, cash = exports.ox_inventory:GetItemCount(src, 'money') }
end
`;
BRIDGE.nd.info = `local function getPlayer(src)
    local player = exports.ND_Core:getPlayer(src)
    return player and { id = player.id, name = player.fullname, job = player.job, grade = player.jobInfo and player.jobInfo.rank or 0, cash = player.cash } or nil
end
`;
BRIDGE.qs.info = `local function getPlayer(src)
    local player = core:GetPlayer(src)
    if not player then return nil end
    local d = player.PlayerData
    local grade = d.job.grade
    return { id = d.citizenid, name = d.charinfo.firstname .. ' ' .. d.charinfo.lastname, job = d.job.name, grade = type(grade) == 'table' and grade.level or grade, cash = core:GetMoney(src, 'cash') }
end
`;
BRIDGE.vrp2.info = 'local function getPlayer(src) return wallet.info(src) end\n';
BRIDGE.vrp1.info = `local function getPlayer(src)
    local id = vRP.getUserId(src)
    if not id then return nil end
    local who = vRP.getUserIdentity(id)
    return { id = id, name = who and (who.firstname .. ' ' .. who.name) or GetPlayerName(src), job = vRP.getUserGroupByType(id, 'job'), grade = 0, cash = vRP.getMoney(id) }
end
`;
BRIDGE.sk.info = `local function getPlayer(src)
    if not exports.streetkings:HasActiveSave(src) then return nil end
    return { id = GetPlayerIdentifierByType(src, 'license'), name = GetPlayerName(src), grade = 0, cash = exports.streetkings:GetPlayerCash(src) }
end
`;
BRIDGE.standalone.info = `local function getPlayer(src)
    if not GetPlayerName(src) then return nil end
    local cash = GetResourceKvpString(walletKey(src))
    return { id = GetPlayerIdentifierByType(src, 'license'), name = GetPlayerName(src), grade = 0, cash = cash and tonumber(cash) or Config.StartCash }
end
`;
/* the order matters: qs-core and AI-Core also answer to the names of other frameworks */
const AUTO = [['own', 'built', 'Made with the framework builder'], ['sk', 'streetkings', 'StreetKings'], ['ai', 'ai-core', 'AI-Core'], ['qs', 'qs-core', 'Quasar Framework'], ['qbox', 'qbx_core', 'Qbox'], ['ox', 'ox_core', 'ox_core'], ['nd', 'ND_Core', 'ND Framework'], ['esx', 'es_extended', 'ESX'], ['qb', 'qb-core', 'QBCore'], ['vrp2', 'vrp', 'vRP 2'], ['vrp1', 'vrp', 'vRP 1']];
const VRPFILE = `-- This file runs inside vRP, which loads it from server.lua or framework.lua.
-- After changing it, restart vrp as well.
local api, uses = {}, {}

local function ready(src)
    local user = vRP.users_by_source[src]
    return user and user:isReady() and user or nil
end

function api.pay(src, amount)
    local user = ready(src)
    return user ~= nil and user:tryPayment(amount)
end

function api.refund(src, amount)
    local user = ready(src)
    if user then user:giveWallet(amount) end
end

function api.give(src, item, count)
    local user = ready(src)
    return user ~= nil and user:tryGiveItem(item, count)
end

function api.onItem(item, canUse, used)
    local known = uses[item]
    uses[item] = { canUse = canUse, used = used }
    if known or vRP.EXT.Inventory.items[item] then return end
    vRP.EXT.Inventory:defineItem(item, LABEL, '', function(args, menu)
        menu:addOption('Use', function(menu)
            local user, use = menu.user, uses[item]
            if user:tryTakeItem(item, 1, true) and use.canUse(user.source) then
                user:tryTakeItem(item, 1)
                use.used(user.source)
                user:closeMenu(menu)
            end
        end)
    end, 0.1)
end

function api.info(src)
    local user = ready(src)
    if not user then return nil end
    local who = user.identity
    return { id = user.cid, name = who and (who.firstname .. ' ' .. who.name) or GetPlayerName(src), job = user:getGroupByType('job'), grade = 0, cash = user:getWallet() }
end

return api
`;
const indent = s => s.trimEnd().split('\n').map(l => l ? '        ' + l : l).join('\n');
const autoFile = (item, list = AUTO, info, alone = true) => { const back = ['pay', 'refund', 'giveItem', item && 'registerItem', info && 'getPlayer'].filter(Boolean), body = B => indent([B.head, B.money, B.give, item && B.use, info && B.info].filter(Boolean).join('\n')), ret = B => back.map(x => x === 'registerItem' && !B.use ? 'nil' : x).join(', ');
return `-- Finds the framework this server runs, so the same script works on all of them.
-- In server.cfg, start this resource after the framework.
${list.some(l => l[0] === 'own') ? `local built = 'none' -- a framework made with the framework builder says so in its manifest
for i = 0, GetNumResources() - 1 do
    local name = GetResourceByFindIndex(i)
    if name and GetResourceState(name) == 'started' and GetResourceMetadata(name, 'framework_builder', 0) then built = name end
end

` : ''}local FRAMEWORKS = {
${list.map(([k, res, label]) => { const mine = k === 'own', B = mine ? own() : BRIDGE[k]; return `    { resource = ${mine ? 'built' : q(res)}, name = ${mine ? 'built' : q(label)},${B.vrp ? ` vrp2 = ${k === 'vrp2'},` : ''} load = function()\n${body(B)}\n\n        return ${ret(B)}\n    end },`; }).join('\n')}
${alone ? `    { name = 'no framework', load = function()\n${body(BRIDGE.standalone)}\n\n        return ${ret(BRIDGE.standalone)}\n    end },\n` : ''}}

local function matches(framework)
    if not framework.resource then return true end
    if GetResourceState(framework.resource) ~= 'started' then return false end
    if framework.vrp2 == nil then return true end
    if framework.vrp2 ~= (LoadResourceFile('vrp', 'vRPShared.lua') ~= nil) then return false end
    if not module then load(LoadResourceFile('vrp', 'lib/utils.lua'), '@@vrp/lib/utils.lua')() end
    return true
end

Framework = {}
for i = 1, #FRAMEWORKS do
    local framework = FRAMEWORKS[i]
    if matches(framework) then
        Framework.name = framework.name
        ${back.map(x => 'Framework.' + x).join(', ')} = framework.load()
        print(('Using %s.'):format(framework.name))
        break
    end
end
`; };

/* a resource with one set of calls for whichever framework runs */
function bridge(o) {
  const name = Core.slug(o.name, 'my_bridge'), list = AUTO.filter(a => o.list.includes(a[0])), vrp = list.some(a => a[0] === 'vrp2'), R = `exports[${q(name)}]`;
  const fw = autoFile(true, list, true, o.alone).replaceAll('Config.StartCash', String(Math.max(0, Math.round(+o.cash || 0)))).replaceAll('Config.UsableItemLabel', 'item');
  const server = `-- The calls other scripts use. They are the same on every framework.
if not Framework.name then return print('No supported framework is running. Start this resource after it.') end

exports('GetFramework', function() return Framework.name end)

-- { id, name, job, grade, cash } or nil when the player has no character yet
exports('GetPlayer', function(src) return Framework.getPlayer(src) end)

exports('RemoveMoney', function(src, amount)
    amount = math.floor(tonumber(amount) or 0)
    return amount > 0 and Framework.pay(src, amount)
end)

exports('AddMoney', function(src, amount)
    amount = math.floor(tonumber(amount) or 0)
    if amount <= 0 or not Framework.getPlayer(src) then return false end
    Framework.refund(src, amount)
    return true
end)

exports('AddItem', function(src, item, count) return Framework.giveItem(src, item, count or 1) end)

-- the item is taken from the player before handler(src) runs
exports('RegisterUsableItem', function(item, handler)
    if not Framework.registerItem then return false end
    Framework.registerItem(item, function() return true end, handler)
    return true
end)

exports('Notify', function(src, text) TriggerClientEvent(GetCurrentResourceName() .. ':notify', src, tostring(text)) end)
`, client = `RegisterNetEvent(GetCurrentResourceName() .. ':notify', function(text)
    BeginTextCommandThefeedPost('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandThefeedPostTicker(false, true)
end)
`, readme = `# ${name}\n\nMade by ${o.author || 'unknown'}. One set of calls for every framework below, so a script written once runs on all of them.\n\nWorks with: ${list.map(a => a[2]).join(', ')}${o.alone ? ', and servers without a framework' : ''}.\n\n## Start it\n\nIn server.cfg, after your framework and before the scripts that use it:\n\n    ensure ${name}\n\n## Use it in your own server script\n\n\`\`\`lua\nlocal bridge = ${R}\n\nprint(bridge:GetFramework())\n\nlocal player = bridge:GetPlayer(source)       -- id, name, job, grade, cash\nif bridge:RemoveMoney(source, 250) then       -- false when they cannot pay\n    if not bridge:AddItem(source, 'water', 1) then\n        bridge:AddMoney(source, 250)          -- no room, so give the money back\n    end\nend\n\nbridge:RegisterUsableItem('bandage', function(src)\n    bridge:Notify(src, 'You used a bandage.')\nend)\n\`\`\`\n\nAdd \`dependency '${name}'\` to the fxmanifest.lua of scripts that use it.\n`;
  const files = [['fxmanifest.lua', Convert.manifest({ name, author: o.author, version: o.version, desc: 'Connects scripts to any framework', client: ['client.lua'], server: ['framework.lua', 'server.lua'] })], ['framework.lua', fw], ['server.lua', server], ['client.lua', client], ['README.md', readme]];
  if (vrp) files.push(['vrp.lua', VRPFILE.replace('LABEL', 'item')]);
  return { name, files };
}

function build(o) {
  if (o.framework === 'vmenu') o.framework = 'standalone';
  const F = new Set(o.features), name = Core.slug(o.name, 'my_script'), auto = o.framework === 'auto', B = o.framework === 'own' ? own(Core.slug(o.own, 'my_framework')) : BRIDGE[o.framework] || BRIDGE.standalone;
  if (!auto && !B.use) F.delete('item'); if (o.framework === 'sk') F.delete('garage');
  const menu = F.has('shop') || F.has('garage'), points = menu || F.has('teleport'), money = menu;
  const at = coords(strip(o.shopAt), 4, [25.7, -1347.3, 29.49, 270]), ga = coords(strip(o.garageAt), 4, [215.8, -810.1, 30.73, 160]), ta = coords(strip(o.tpA), 4, [-1044.8, -2749.9, 21.36, 330]), tb = coords(strip(o.tpB), 4, [-1042, -2745.8, 21.36, 330]);
  const items = rows(o.items, [{ n: 'water', label: 'Water', price: 10 }]), cars = rows(o.vehicles, [{ n: 'blista', label: 'Blista', price: 250 }]);
  const cmd = (o.command || 'fixcar').toLowerCase().replace(/[^a-z0-9_]/g, '') || 'fixcar', item = (o.item || 'bandage').toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'bandage';
  const list = r => r.map(x => `        { name = ${q(x.n)}, label = ${q(x.label)}, price = ${x.price} },`).join('\n');

  let cfg = `Config = {}\n`;
  if (points) cfg += `\nConfig.DrawDistance = 12.0  -- markers are drawn inside this range\nConfig.UseDistance = 1.8    -- key prompt range\n`;
  if ((o.framework === 'standalone' || auto) && money) cfg += `Config.StartCash = 5000\n`;
  if (F.has('shop')) cfg += `\nConfig.Shop = {\n    label = 'Shop',\n    coords = ${vec(at)},\n    ped = 'mp_m_shopkeep_01',\n    blip = { sprite = 52, colour = 2 },\n    items = {\n${list(items)}\n    },\n}\n`;
  if (F.has('garage')) cfg += `\nConfig.Garage = {\n    label = 'Vehicle rental',\n    coords = ${vec(ga)},\n    spawn = ${vec([ga[0] + 5, ga[1], ga[2], ga[3]])},  -- where the vehicle appears\n    blip = { sprite = 357, colour = 3 },\n    vehicles = {\n${list(cars)}\n    },\n}\n`;
  if (F.has('teleport')) cfg += `\nConfig.Teleports = {\n    { label = 'Enter', from = ${vec(ta.slice(0, 3))}, to = ${vec(tb)} },\n    { label = 'Leave', from = ${vec(tb.slice(0, 3))}, to = ${vec(ta)} },\n}\n`;
  if (F.has('item')) cfg += `\nConfig.UsableItem = ${q(item)}${auto || o.framework === 'vrp1' ? `\nConfig.UsableItemLabel = ${q(item[0].toUpperCase() + item.slice(1).replace(/_/g, ' '))}  -- vRP only` : ''}\nConfig.UsableItemHeal = 25\n`;

  let cl = `local EVENT = GetCurrentResourceName() .. ':'\n\nlocal function notify(text)\n    BeginTextCommandThefeedPost('STRING')\n    AddTextComponentSubstringPlayerName(text)\n    EndTextCommandThefeedPostTicker(false, true)\nend\n\nRegisterNetEvent(EVENT .. 'notify', notify)\n`;
  if (menu) cl += `
-- menu -------------------------------------------------------------
local openMenu

local function closeMenu()
    if not openMenu then return end
    openMenu = nil
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'close' })
end

local function showMenu(kind, title, rows)
    openMenu = kind
    SetNuiFocus(true, true)
    SendNUIMessage({ action = 'open', title = title, rows = rows })
end

RegisterNUICallback('close', function(_, cb)
    closeMenu()
    cb(true)
end)

RegisterNUICallback('select', function(data, cb)
    if openMenu then TriggerServerEvent(EVENT .. openMenu, data.index) end
    closeMenu()
    cb(true)
end)
`;
  if (points) cl += `
-- points -----------------------------------------------------------
-- One thread serves every point. Far away it checks about once a second,
-- and it only draws every frame while a point is actually in view.
local points, blips = {}, {}

local function addBlip(coords, label, cfg)
    local blip = AddBlipForCoord(coords.x, coords.y, coords.z)
    SetBlipSprite(blip, cfg.sprite)
    SetBlipColour(blip, cfg.colour)
    SetBlipScale(blip, 0.75)
    SetBlipAsShortRange(blip, true)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName(label)
    EndTextCommandSetBlipName(blip)
    blips[#blips + 1] = blip
end

local function spawnPed(point)
    local model = joaat(point.ped)
    if not IsModelInCdimage(model) then return end
    RequestModel(model)
    local limit = GetGameTimer() + 5000
    while not HasModelLoaded(model) do
        if GetGameTimer() > limit then return end
        Wait(50)
    end
    local c = point.coords
    local ped = CreatePed(4, model, c.x, c.y, c.z - 1.0, point.heading, false, false)
    SetModelAsNoLongerNeeded(model)
    FreezeEntityPosition(ped, true)
    SetEntityInvincible(ped, true)
    SetBlockingOfNonTemporaryEvents(ped, true)
    point.entity = ped
end

local function removePed(point)
    if point.entity then
        DeleteEntity(point.entity)
        point.entity = nil
    end
end

local function drawPoint(point, dist)
    local c = point.coords
    if not point.ped then
        DrawMarker(2, c.x, c.y, c.z, 0.0, 0.0, 0.0, 0.0, 180.0, 0.0, 0.3, 0.3, 0.3, 255, 255, 255, 160, false, true, 2, false, nil, nil, false)
    end
    if dist < Config.UseDistance${menu ? ' and not openMenu' : ''} then
        BeginTextCommandDisplayHelp('STRING')
        AddTextComponentSubstringPlayerName('~INPUT_PICKUP~ ' .. point.label)
        EndTextCommandDisplayHelp(0, false, true, -1)
        if IsControlJustReleased(0, 38) then point.use() end
    end
end

CreateThread(function()
    while true do
        local pos = GetEntityCoords(PlayerPedId())
        local nearest, best = nil, 1e9
        for i = 1, #points do
            local point = points[i]
            local dist = #(pos - point.coords)
            if dist < best then nearest, best = point, dist end
            if point.ped then
                if dist < 50.0 then
                    if not point.entity then spawnPed(point) end
                else
                    removePed(point)
                end
            end
        end
        if nearest and best < Config.DrawDistance then
            local rescan = GetGameTimer() + 400
            repeat
                drawPoint(nearest, #(GetEntityCoords(PlayerPedId()) - nearest.coords))
                Wait(0)
            until GetGameTimer() > rescan
        else
            Wait(best > 150.0 and 1500 or 500)
        end
    end
end)

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    for i = 1, #points do removePed(points[i]) end
    for i = 1, #blips do RemoveBlip(blips[i]) end
${menu ? '    if openMenu then SetNuiFocus(false, false) end\n' : ''}end)
`;
  if (F.has('shop')) cl += `
-- shop -------------------------------------------------------------
do
    local shop = Config.Shop
    addBlip(shop.coords, shop.label, shop.blip)
    points[#points + 1] = {
        coords = shop.coords.xyz, heading = shop.coords.w, ped = shop.ped, label = shop.label,
        use = function() showMenu('buy', shop.label, shop.items) end,
    }
end
`;
  if (F.has('garage')) cl += `
-- garage -----------------------------------------------------------
do
    local garage = Config.Garage
    addBlip(garage.coords, garage.label, garage.blip)
    points[#points + 1] = {
        coords = garage.coords.xyz, label = garage.label,
        use = function() showMenu('rent', garage.label, garage.vehicles) end,
    }
end
`;
  if (F.has('teleport')) cl += `
-- teleports --------------------------------------------------------
local function teleport(to)
    local ped = PlayerPedId()
    DoScreenFadeOut(300)
    while not IsScreenFadedOut() do Wait(10) end
    RequestCollisionAtCoord(to.x, to.y, to.z)
    SetEntityCoords(ped, to.x, to.y, to.z, false, false, false, false)
    SetEntityHeading(ped, to.w)
    local limit = GetGameTimer() + 3000
    while not HasCollisionLoadedAroundEntity(ped) and GetGameTimer() < limit do Wait(50) end
    DoScreenFadeIn(300)
end

for _, tp in ipairs(Config.Teleports) do
    points[#points + 1] = { coords = tp.from, label = tp.label, use = function() teleport(tp.to) end }
end
`;
  if (F.has('command')) cl += `
-- /${cmd}: the server checks permission, the client does the repair
RegisterNetEvent(EVENT .. 'repair', function()
    local vehicle = GetVehiclePedIsIn(PlayerPedId(), false)
    if vehicle == 0 then return notify('You are not in a vehicle.') end
    SetVehicleFixed(vehicle)
    SetVehicleDirtLevel(vehicle, 0.0)
    notify('Vehicle repaired.')
end)
`;
  if (F.has('item')) cl += `
-- usable item ------------------------------------------------------
RegisterNetEvent(EVENT .. 'useItem', function()
    local ped = PlayerPedId()
    SetEntityHealth(ped, math.min(GetEntityMaxHealth(ped), GetEntityHealth(ped) + Config.UsableItemHeal))
    notify('You feel better.')
end)
`;

  let sv = `local EVENT = GetCurrentResourceName() .. ':'\n`;
  const linked = money || F.has('item'), vrp = linked && (auto || o.framework === 'vrp2');
  if (linked) sv += '\n' + (auto ? `-- framework.lua picked these for the framework on this server\n${money ? 'local pay, refund, giveItem = Framework.pay, Framework.refund, Framework.giveItem\n' : ''}${F.has('item') ? 'local registerItem = Framework.registerItem\n' : ''}` : [B.head, money && B.money, F.has('shop') && B.give, F.has('item') && B.use].filter(Boolean).join('\n')).trimEnd() + '\n';
  sv += `
-- guards -----------------------------------------------------------
local lastUse = {}

-- true while a player repeats an action too quickly
local function limited(src, key, ms)
    local now, mine = GetGameTimer(), lastUse[src]
    if not mine then mine = {} lastUse[src] = mine end
    if mine[key] and now - mine[key] < ms then return true end
    mine[key] = now
    return false
end
${menu ? `
-- never trust the client about where the player is
local function near(src, coords, range)
    local ped = GetPlayerPed(src)
    return ped ~= 0 and #(GetEntityCoords(ped) - coords.xyz) <= range
end
` : ''}
local function notify(src, text)
    TriggerClientEvent(EVENT .. 'notify', src, text)
end
`;
  if (F.has('log')) sv += `
-- Discord log. Put this in server.cfg, never in a resource file:
--   set ${name}_webhook "https://discord.com/api/webhooks/..."
local WEBHOOK = GetConvar(${q(name + '_webhook')}, '')
local queue = {}

local function log(src, text)
    if WEBHOOK == '' or #queue >= 200 then return end
    queue[#queue + 1] = ('**%s** (%s) %s'):format(GetPlayerName(src) or 'unknown', src, text)
end

if WEBHOOK ~= '' then
    CreateThread(function()
        while true do
            Wait(5000)
            if #queue > 0 then
                local lines = {}
                for i = 1, math.min(#queue, 10) do lines[i] = table.remove(queue, 1) end
                PerformHttpRequest(WEBHOOK, function() end, 'POST', json.encode({
                    content = table.concat(lines, '\\n'):sub(1, 1900),
                    allowed_mentions = { parse = {} },
                }), { ['Content-Type'] = 'application/json' })
            end
        end
    end)
end
`;
  const log = t => F.has('log') ? `\n    log(src, ${t})` : '';
  if (F.has('shop')) sv += `
-- shop: the client only sends a row number, price and item come from here
RegisterNetEvent(EVENT .. 'buy', function(index)
    local src = source
    local entry = math.type(index) == 'integer' and Config.Shop.items[index]
    if not entry or limited(src, 'buy', 500) or not near(src, Config.Shop.coords, 5.0) then return end
    if entry.price > 0 and not pay(src, entry.price) then return notify(src, 'You cannot afford this.') end
    if not giveItem(src, entry.name, 1) then
        if entry.price > 0 then refund(src, entry.price) end
        return notify(src, 'You cannot carry this.')
    end
    notify(src, ('Bought %s for $%d.'):format(entry.label, entry.price))${log("'bought ' .. entry.name")}
end)
`;
  if (F.has('garage')) sv += `
-- garage: one rented vehicle per player, created on the server
local rented = {}

local function removeRental(src)
    local vehicle = rented[src]
    rented[src] = nil
    if vehicle and DoesEntityExist(vehicle) then DeleteEntity(vehicle) end
end

RegisterNetEvent(EVENT .. 'rent', function(index)
    local src = source
    local entry = math.type(index) == 'integer' and Config.Garage.vehicles[index]
    if not entry or limited(src, 'rent', 3000) or not near(src, Config.Garage.coords, 6.0) then return end
    if entry.price > 0 and not pay(src, entry.price) then return notify(src, 'You cannot afford this.') end
    removeRental(src)
    local at = Config.Garage.spawn
    local vehicle = CreateVehicleServerSetter(joaat(entry.name), 'automobile', at.x, at.y, at.z, at.w)
    local limit = GetGameTimer() + 5000
    while not DoesEntityExist(vehicle) do
        if GetGameTimer() > limit then
            if entry.price > 0 then refund(src, entry.price) end
            return notify(src, 'The vehicle could not be delivered.')
        end
        Wait(50)
    end
    if not GetPlayerName(src) then return DeleteEntity(vehicle) end
    rented[src] = vehicle
    SetPedIntoVehicle(GetPlayerPed(src), vehicle, -1)
    notify(src, ('Rented %s for $%d.'):format(entry.label, entry.price))${log("'rented ' .. entry.name")}
end)

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    for src in pairs(rented) do removeRental(src) end
end)
`;
  if (F.has('command')) sv += `
-- /${cmd}: restricted. Allow it in server.cfg with:
--   add_ace group.admin command.${cmd} allow
RegisterCommand(${q(cmd)}, function(src)
    if src == 0 or limited(src, 'command', 1000) then return end
    TriggerClientEvent(EVENT .. 'repair', src)${log(`'used /${cmd}'`).replace('\n    ', '\n    ')}
end, true)
`;
  if (F.has('item')) sv += `\n-- usable item${auto ? '. Without a framework there is no inventory, so it is skipped' : ''}\n${auto ? 'if registerItem then\n    ' : ''}${`registerItem(Config.UsableItem, function(src)\n    return not limited(src, 'item', 1500)\nend, function(src)\n    TriggerClientEvent(EVENT .. 'useItem', src)\nend)`.replace(/\n/g, auto ? '\n    ' : '\n')}\n${auto ? 'end\n' : ''}`;
  sv += `
AddEventHandler('playerDropped', function()
    local src = source
    lastUse[src] = nil${F.has('garage') ? '\n    removeRental(src)' : ''}
end)
`;
  const files = [];
  const deps = [...(menu ? ['/onesync'] : []), ...(linked && !auto ? B.deps : [])];
  const html = menu ? ['html/index.html', 'html/app.js', 'html/style.css'] : [];
  files.push(['fxmanifest.lua', Convert.manifest({ name, author: o.author, desc: o.desc || 'Generated resource', files: html, shared: cfg.length > 13 ? ['config.lua'] : [], client: ['client.lua'], server: [...(linked && B.vrp && !auto ? ['@vrp/lib/utils.lua'] : []), ...(linked && auto ? ['framework.lua'] : []), 'server.lua'], extra: [...(menu ? ["\nui_page 'html/index.html'"] : []), ...(deps.length ? [`\ndependencies {\n${deps.map(d => `    ${q(d)},`).join('\n')}\n}`] : [])] })]);
  if (cfg.length > 13) files.push(['config.lua', cfg]);
  files.push(['client.lua', cl], ['server.lua', sv]); if (linked && auto) files.push(['framework.lua', autoFile(F.has('item'))]); if (vrp) files.push(['vrp.lua', VRPFILE.replace('LABEL', q(item[0].toUpperCase() + item.slice(1).replace(/_/g, ' ')))]);
  if (menu) files.push(['html/index.html', `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <title>Menu</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <main hidden>\n    <header><h1></h1><button id="close" aria-label="Close">Close</button></header>\n    <ul></ul>\n  </main>\n  <script src="app.js"><\/script>\n</body>\n</html>\n`],
    ['html/style.css', `* { box-sizing: border-box; margin: 0; }\nbody { font: 16px/1.4 "Segoe UI", sans-serif; color: #f4f4f2; background: transparent; }\nmain { position: absolute; right: 4vw; top: 50%; transform: translateY(-50%); width: 340px; max-height: 70vh; overflow-y: auto; background: #17181a; border-radius: 6px; }\nmain[hidden] { display: none; }\nheader { display: flex; justify-content: space-between; align-items: center; padding: 16px 18px; }\nh1 { font-size: 20px; }\nul { list-style: none; padding: 0 8px 8px; }\nbutton { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; border-radius: 4px; }\nli button { display: flex; justify-content: space-between; width: 100%; padding: 12px 10px; }\nbutton:hover, button:focus-visible { background: #2d2f33; outline: 0; }\n#close { padding: 6px 10px; }\n` ],
    ['html/app.js', `const main = document.querySelector('main');\nconst title = document.querySelector('h1');\nconst list = document.querySelector('ul');\nconst money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });\n\nconst post = (name, data = {}) => fetch(\`https://\${GetParentResourceName()}/\${name}\`, {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: JSON.stringify(data),\n});\n\nwindow.addEventListener('message', ({ data }) => {\n  if (data.action === 'close') { main.hidden = true; return; }\n  if (data.action !== 'open') return;\n  title.textContent = data.title;\n  list.replaceChildren(...data.rows.map((row, i) => {\n    const li = document.createElement('li');\n    const button = document.createElement('button');\n    const label = document.createElement('span');\n    const price = document.createElement('span');\n    label.textContent = row.label;\n    price.textContent = money.format(row.price);\n    button.append(label, price);\n    button.addEventListener('click', () => post('select', { index: i + 1 }));\n    li.append(button);\n    return li;\n  }));\n  main.hidden = false;\n});\n\ndocument.getElementById('close').addEventListener('click', () => post('close'));\nwindow.addEventListener('keydown', (e) => {\n  if (e.key === 'Escape') post('close');\n});\n`]);
  return { name, files };
}
return { build, bridge, AUTO };
})();
