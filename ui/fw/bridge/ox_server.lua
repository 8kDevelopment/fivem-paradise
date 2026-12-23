-- Answers the common ox_inventory calls with this framework's own items. "money" is the player's cash.
local function on(name, handler) Answer('ox_inventory', name, handler) end
local function itemOf(name) return type(name) == 'table' and name.name or name end
local function count(src, name) if name == 'money' then return Core.GetMoney(src, 'cash') end return Core.CountItem(src, name) end

local function slots(src)
    local d = Core.Find(src) and Core.Copy(Core.Find(src))
    local names, list = {}, {}
    for name in pairs(d and d.items or {}) do names[#names + 1] = name end
    table.sort(names)
    for i, name in ipairs(names) do list[i] = { name = name, label = Config.Items[name].label, count = d.items[name], slot = i, weight = math.floor(Config.Items[name].weight * 1000) * d.items[name], metadata = {} } end
    return list
end

on('AddItem', function(src, item, n, _, _, cb)
    item = itemOf(item)
    local ok
    if item == 'money' then ok = Core.AddMoney(src, 'cash', n, 'ox_inventory') else ok = Core.AddItem(src, item, n or 1) end
    local why = not ok and (Config.Items[item] and 'inventory_full' or 'invalid_item') or nil
    if cb then return cb(ok, why) end
    return ok, why
end)
on('RemoveItem', function(src, item, n)
    item = itemOf(item)
    if item == 'money' then return Core.RemoveMoney(src, 'cash', n, 'ox_inventory') end
    local ok = Core.RemoveItem(src, item, n or 1)
    return ok, not ok and 'not_enough_items' or nil
end)
on('CanCarryItem', function(src, item, n) return itemOf(item) == 'money' or Core.CanCarry(src, itemOf(item), n or 1) end)
on('CanCarryAmount', function(src, item) local p, i = Core.Find(src), Config.Items[itemOf(item)] if not p or not i then return 0 end return i.weight > 0 and math.floor((Config.MaxWeight - Core.Weight(p)) / i.weight) or 1e6 end)
on('GetItemCount', function(src, item) return count(src, itemOf(item)) end)
on('GetItem', function(src, item, _, onlyCount)
    item = itemOf(item)
    local n = count(src, item)
    if onlyCount then return n end
    return { name = item, label = Config.Items[item] and Config.Items[item].label or item, count = n, metadata = {} }
end)
on('Search', function(src, what, items)
    local one, out = type(items) == 'string', {}
    for _, name in ipairs(one and { items } or items) do
        if what == 'count' or what == 2 then out[name] = count(src, name) else
            out[name] = {}
            for _, s in ipairs(slots(src)) do if s.name == name then out[name][1] = s end end
        end
    end
    if one then return out[items] end
    return out
end)
on('Items', function(name)
    if name then local i = Config.Items[name] return i and { name = name, label = i.label, weight = math.floor(i.weight * 1000) } or nil end
    local list = {}
    for k, i in pairs(Config.Items) do list[k] = { name = k, label = i.label, weight = math.floor(i.weight * 1000) } end
    return list
end)
on('GetInventoryItems', slots)
on('GetInventory', function(src) local p = Core.Find(src) return p and { id = src, items = slots(src), weight = Core.Weight(p) * 1000, maxWeight = Config.MaxWeight * 1000 } or nil end)

AddEventHandler(EVENT .. 'itemUsed', function(src, name) TriggerEvent('ox_inventory:usedItem', src, name, 1, nil) end)
