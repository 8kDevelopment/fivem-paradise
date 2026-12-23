-- Answers the common ox_inventory calls on the player's side.
local function count(name) local d = Core.data if not d then return 0 end return name == 'money' and d.accounts.cash or d.items[name] or 0 end
Answer('ox_inventory', 'GetItemCount', count)
Answer('ox_inventory', 'Search', function(what, items)
    local one, out = type(items) == 'string', {}
    for _, name in ipairs(one and { items } or items) do
        if what == 'count' or what == 2 then out[name] = count(name) else out[name] = count(name) > 0 and { { name = name, count = count(name), slot = 1, metadata = {} } } or {} end
    end
    if one then return out[items] end
    return out
end)
Answer('ox_inventory', 'Items', function(name) local list = {} for k, i in pairs(Config.Items) do list[k] = { name = k, label = i.label, weight = math.floor(i.weight * 1000) } end if name then return list[name] end return list end)
Answer('ox_inventory', 'openInventory', function() ExecuteCommand('inventory') end)
Answer('ox_inventory', 'displayMetadata', function() end)
