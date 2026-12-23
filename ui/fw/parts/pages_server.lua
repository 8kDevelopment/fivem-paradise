-- Windows such as the bank and the car dealer. The server builds each one and checks every press.
Pages = {}
local open, points = {}, {}

local function send(src)
    local o = open[src]
    local page = o and o.page.build(src, o.point)
    if not page then open[src] = nil return TriggerClientEvent(EVENT .. 'page', src, nil) end
    page.name = o.page.name
    TriggerClientEvent(EVENT .. 'page', src, page)
end

-- page = { name, build(src, point), actions = { name = function(src, value, extra, point) return text, isError end } }
function Pages.Open(src, page, point)
    if not Core.Find(src) then return end
    open[src] = { page = page, point = point }
    send(src)
end

function Pages.Close(src)
    open[src] = nil
    TriggerClientEvent(EVENT .. 'page', src, nil)
end

-- places in the world that open a page. The client shows them, the server checks the distance
function Pages.Point(kind, at, page, info)
    points[#points + 1] = { kind = kind, at = at, page = page, info = info }
    return #points
end

function Pages.Near(src, at, range)
    local c = GetEntityCoords(GetPlayerPed(src))
    return #(c - vec3(at.x, at.y, at.z)) <= (range or 6.0)
end

RegisterNetEvent(EVENT .. 'open', function(id)
    local src = source
    local point = points[id]
    if not point or Core.TooFast(src, 'open', 400) or not Pages.Near(src, point.at) then return end
    Pages.Open(src, point.page, point)
end)

RegisterNetEvent(EVENT .. 'act', function(name, action, value, extra)
    local src = source
    local o = open[src]
    if not o or o.page.name ~= name or Core.TooFast(src, 'act', 250) or not Core.Find(src) then return end
    if o.point and not Pages.Near(src, o.point.at, 10.0) then return Pages.Close(src) end
    local handler = o.page.actions[action]
    if not handler then return end
    if value ~= nil and type(value) ~= 'string' and type(value) ~= 'number' then return end
    if extra ~= nil and type(extra) ~= 'table' then return end
    local text, bad = handler(src, value, extra or {}, o.point)
    if text then Core.Notify(src, text, bad and 'error' or 'success') end
    if open[src] == o then send(src) end
end)

RegisterNetEvent(EVENT .. 'closed', function() open[source] = nil end)
AddEventHandler('playerDropped', function() open[source] = nil end)

function Pages.Money(amount) return ('%s%s'):format(Config.Currency, tostring(math.floor(amount)):reverse():gsub('(%d%d%d)', '%1,'):reverse():gsub('^,', '')) end
exports('OpenPage', Pages.Open)
