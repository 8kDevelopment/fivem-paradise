-- Lets this framework answer calls that were written for another framework.
function Answer(resource, name, handler)
    AddEventHandler(('__cfx_export_%s_%s'):format(resource, name), function(give) give(handler) end)
end

function IsCall(value)
    if type(value) == 'function' then return true end
    if type(value) ~= 'table' then return false end
    local mt = getmetatable(value)
    return (mt and mt.__call ~= nil) or rawget(value, '__cfx_functionReference') ~= nil
end

function Round(value, places)
    local m = 10 ^ (places or 0)
    return math.floor(value * m + 0.5) / m
end

function GroupDigits(value)
    local left, digits, right = tostring(value):match('^([^%d]*%d)(%d*)(.-)$')
    return left .. digits:reverse():gsub('(%d%d%d)', '%1,'):reverse() .. right
end

function RandomText(length)
    local set, out = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', {}
    for i = 1, length do local n = math.random(#set) out[i] = set:sub(n, n) end
    return table.concat(out)
end

function Trim(text)
    return text and (tostring(text):gsub('^%s*(.-)%s*$', '%1')) or nil
end
