-- Shops. What they sell is in config.lua
Parts.shop = {
    name = 'shop',
    build = function(_, point)
        local rows = {}
        for i, item in ipairs(Config.Stock[point.info.stock] or {}) do
            local def = Config.Items[item.name]
            if def then rows[#rows + 1] = { title = def.label, right = Pages.Money(Company.Price(item.price)), button = { 'buy', 'Buy', i }, count = true } end
        end
        return { title = point.info.label, rows = rows, empty = 'This shop is empty.', note = Config.TaxPercent > 0 and ('Prices include %s%% tax.'):format(Config.TaxPercent) or nil }
    end,
    actions = {
        buy = function(src, index, extra, point)
            local item = (Config.Stock[point.info.stock] or {})[tonumber(index)]
            local count = Core.whole(extra.count or 1)
            if not item or not count or count > 100 then return end
            if not Core.CanCarry(src, item.name, count) then return 'You cannot carry this.', true end
            if not Core.Pay(src, Company.Price(item.price) * count, 'Shop') then return 'You cannot afford this.', true end
            Core.AddItem(src, item.name, count)
            Company.Sale(item.price * count)
            return ('Bought %dx %s.'):format(count, Config.Items[item.name].label)
        end,
    },
}
