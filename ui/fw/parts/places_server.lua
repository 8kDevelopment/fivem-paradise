-- Connects every place in config.lua to its window.
for _, place in ipairs(Config.Places) do
    local page = Parts[place.kind]
    Pages.Point(place.kind, place.at, page or { name = 'none', build = function() end, actions = {} }, place)
end
