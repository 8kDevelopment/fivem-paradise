-- For scripts that load '@es_extended/locale.lua'. Their texts are in Locales['en'].
Locales = Locales or {}

function Translate(key, ...)
    local set = Locales[Config and Config.Locale or 'en'] or Locales['en'] or {}
    local text = set[key] or (Locales['en'] or {})[key]
    if not text then return ('Missing text: %s'):format(key) end
    return select('#', ...) > 0 and text:format(...) or text
end

function TranslateCap(key, ...)
    return (Translate(key, ...):gsub('^%l', string.upper))
end

_, _U = Translate, TranslateCap
