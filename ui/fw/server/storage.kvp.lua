-- Characters are kept in the server's own storage, so no database is needed.
-- The data belongs to this resource's name: renaming the folder starts an empty server.
Store = {}

local function key(license, slot)
    return ('char:%s:%d'):format(license, slot)
end

function Store.list(license)
    local list = {}
    for slot = 1, Config.Slots do
        local text = GetResourceKvpString(key(license, slot))
        local data = text and json.decode(text)
        if data then
            data.slot = slot
            list[slot] = data
        end
    end
    return list
end

function Store.save(license, slot, data)
    SetResourceKvp(key(license, slot), json.encode(data))
end

function Store.remove(license, slot)
    DeleteResourceKvp(key(license, slot))
end

function Store.wait() end

-- anything else that must survive a restart, such as cars and company money
function Store.get(kind, id)
    local text = GetResourceKvpString(('data:%s:%s'):format(kind, id))
    return text and json.decode(text) or nil
end

function Store.set(kind, id, value)
    SetResourceKvp(('data:%s:%s'):format(kind, id), json.encode(value))
end
