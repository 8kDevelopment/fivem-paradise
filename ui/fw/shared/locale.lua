-- For scripts that load '@qb-core/shared/locale.lua'
Locale = {}
Locale.__index = Locale

function Locale.new(_, options)
    local self = setmetatable({ phrases = {}, warn = options.warnOnMissing, fallback = options.fallbackLang }, Locale)
    self:extend(options.phrases or {})
    return self
end

function Locale:extend(phrases, prefix)
    for key, value in pairs(phrases) do
        local name = prefix and (prefix .. '.' .. key) or key
        if type(value) == 'table' then self:extend(value, name) else self.phrases[name] = value end
    end
end

function Locale:t(key, values)
    local text = self.phrases[key] or self.fallback and self.fallback.phrases[key]
    if not text then
        if self.warn then print(('Missing text: %s'):format(key)) end
        return key
    end
    return (text:gsub('%%{(.-)}', function(name) return tostring(values and values[name] or '') end))
end

function Locale:has(key) return self.phrases[key] ~= nil end
function Locale:replace(phrases) self.phrases = {} self:extend(phrases or {}) end
