-- Characters are kept in the database through oxmysql. The table is made on the first start.
Store = {}

local PREFIX = GetCurrentResourceName():gsub('[^%w_]', '_')
local TABLE, DATA = ('`%s_characters`'):format(PREFIX), ('`%s_data`'):format(PREFIX)
local ready = false

MySQL.ready(function()
    MySQL.query.await(([[CREATE TABLE IF NOT EXISTS %s (
        `license` VARCHAR(64) NOT NULL,
        `slot` TINYINT NOT NULL,
        `character_id` VARCHAR(16) NOT NULL,
        `data` LONGTEXT NOT NULL,
        `saved` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (`license`, `slot`),
        UNIQUE KEY `character_id` (`character_id`)
    )]]):format(TABLE))
    MySQL.query.await(([[CREATE TABLE IF NOT EXISTS %s (
        `kind` VARCHAR(32) NOT NULL,
        `id` VARCHAR(64) NOT NULL,
        `value` LONGTEXT NOT NULL,
        PRIMARY KEY (`kind`, `id`)
    )]]):format(DATA))
    ready = true
end)

function Store.wait()
    while not ready do Wait(100) end
end

function Store.list(license)
    local list = {}
    local rows = MySQL.query.await(('SELECT `slot`, `data` FROM %s WHERE `license` = ?'):format(TABLE), { license })
    for _, row in ipairs(rows or {}) do
        local data = json.decode(row.data)
        if data and row.slot <= Config.Slots then
            data.slot = row.slot
            list[row.slot] = data
        end
    end
    return list
end

function Store.save(license, slot, data)
    MySQL.prepare(('INSERT INTO %s (`license`, `slot`, `character_id`, `data`) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE `character_id` = VALUES(`character_id`), `data` = VALUES(`data`)'):format(TABLE), { license, slot, data.id, json.encode(data) })
end

function Store.remove(license, slot)
    MySQL.update.await(('DELETE FROM %s WHERE `license` = ? AND `slot` = ?'):format(TABLE), { license, slot })
end

-- anything else that must survive a restart, such as cars and company money
function Store.get(kind, id)
    Store.wait()
    local text = MySQL.scalar.await(('SELECT `value` FROM %s WHERE `kind` = ? AND `id` = ?'):format(DATA), { kind, id })
    return text and json.decode(text) or nil
end

function Store.set(kind, id, value)
    MySQL.prepare(('INSERT INTO %s (`kind`, `id`, `value`) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)'):format(DATA), { kind, id, json.encode(value) })
end
