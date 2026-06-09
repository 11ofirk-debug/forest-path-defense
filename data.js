// ─── GOOGLE SHEETS CONFIG ─────────────────────────────────────────────────────
const SHEET_TABS = {
    path: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=0&single=true&output=csv",
    slots: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=1667184741&single=true&output=csv",
    enemies: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=1237640164&single=true&output=csv",
    towers: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=1295348356&single=true&output=csv",
    waves: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=767042368&single=true&output=csv",
    activeSkills: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=725712595&single=true&output=csv",
    workshops:  "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=1398188100&single=true&output=csv",
    fields:     "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=129511664&single=true&output=csv",
    terrain:    "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=1086174210&single=true&output=csv",
    incursions: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=98374197&single=true&output=csv",
};
function sheetURL(tab) {
    return SHEET_TABS[tab];
}
function parseCSV(text) {
    const lines = text.trim().split("\n").map(l => l.trim()).filter(l => l.length);
    const headers = lines[0].split(",").map(h => h.trim());
    return lines.slice(1).map(line => {
        const values = line.split(",").map(v => v.trim());
        const obj = {};
        headers.forEach((h, i) => obj[h] = values[i]);
        return obj;
    });
}

function showLoadError(message) {
    const canvas = document.getElementById("gameCanvas");
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#1a2a1a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ff6060";
    ctx.font = "bold 18px Arial";
    ctx.textAlign = "center";
    ctx.fillText("Failed to load level data!", canvas.width / 2, canvas.height / 2 - 20);
    ctx.fillStyle = "#f0f0d8";
    ctx.font = "13px Arial";
    ctx.fillText(message, canvas.width / 2, canvas.height / 2 + 10);
    ctx.fillText("Check your Google Sheet is published and tab names are correct.", canvas.width / 2, canvas.height / 2 + 35);
}

const CACHE_KEY = "fpd_levelData_v4";
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

// ─── STATE ────────────────────────────────────────────────────────────────────
export let resources = {
    gold: 100,
    rope: 0,
    wood: 0,
    rock: 0,
    steel: 0,
    milk: 0
};

export let path = [];
export let towerSlots = [];
export let enemyDefs = {};
export let towerDefs = {};
export let waveDefs = [];
export let skillDefs = {};
export let workshopDefs = {};
export let fieldDefs = {};
export let terrainDefs = {};
export let incursionDefs = {};
export let wavesByIncursion = {};

// ─── ASSETS ───────────────────────────────────────────────────────────────────
export const lumberjackImage = new Image();
lumberjackImage.src = "images/lumberjack.png";
export const catapultImage = new Image();
catapultImage.src = "images/catapult.png";
export const wardenImage = new Image();
wardenImage.src = "images/warden.png";
export const carriageImage = new Image();
carriageImage.src = "images/carriage.png";
export const crossbowImage = new Image();
crossbowImage.src = "images/crossbowTower.png";
export const fenceImage = new Image();
fenceImage.src = "images/fence.png";
export const eliasImage = new Image();
eliasImage.src = "images/elias.png";
export const molotovIcon = new Image();
molotovIcon.src = "images/molotov.png";
export const acidIcon = new Image();
acidIcon.src = "images/acid.png";
export const sporecapImage = new Image();
sporecapImage.src = "images/sporecap.png";
export const goldIcon = new Image();
goldIcon.src = "images/goldIcon.png";
export const rocksIcon = new Image();
rocksIcon.src = "images/rocksIcon.png";
export const woodIcon = new Image();
woodIcon.src = "images/woodIcon.png";
export const metalIcon = new Image();
metalIcon.src = "images/metalIcon.png";
export const ropeIcon = new Image();
ropeIcon.src = "images/ropeIcon.png";
export const milkIcon = new Image();
milkIcon.src = "images/milk.png";
export const resourceIcons = {
    gold: goldIcon,
    rock: rocksIcon,
    wood: woodIcon,
    steel: metalIcon,
    rope: ropeIcon,
    milk: milkIcon
};
export const roperyImage = new Image();
roperyImage.src = "images/ropery.png";
export const goatImage = new Image();
goatImage.src = "images/goat.png";
export const farmhouseImage = new Image();
farmhouseImage.src = "images/farmhouse.png";

export const lumberjackSheet = new Image();
lumberjackSheet.src = "images/lumberjack_walk.png";

export const SPRITE_CONFIGS = {
    lumberjack: {
        sheet: null,
        frameWidth: 134,
        frameHeight: 180,
        frameCount: 6,
        fps: 8
    }
};

lumberjackSheet.onload = () => {
    SPRITE_CONFIGS.lumberjack.sheet = lumberjackSheet;
};

// ─── DATA HELPERS ─────────────────────────────────────────────────────────────
export function parseCosts(costStr) {
    if (!costStr) return {};
    const result = {};
    costStr.split("|").forEach(entry => {
        const parts = entry.trim().split(":");
        const resource = parts[0].trim();
        const amount = parseFloat(parts[1]);
        if (resource && !isNaN(amount)) result[resource] = amount;
    });
    return result;
}

export function parseDrops(dropsStr) {
    if (!dropsStr) return [];
    return dropsStr.split("|").map(entry => {
        const parts = entry.trim().split(":");
        const type = parts[0].trim();
        const chance = parseFloat(parts[1]) / 100;
        const rangeParts = parts[2].split("-");
        const min = parseInt(rangeParts[0]);
        const max = parseInt(rangeParts[1] !== undefined ? rangeParts[1] : rangeParts[0]);
        return { type, chance, min, max };
    });
}

export function rollDrops(drops) {
    const result = {};
    for (let drop of drops) {
        if (Math.random() < drop.chance) {
            const amount = drop.min + Math.floor(Math.random() * (drop.max - drop.min + 1));
            result[drop.type] = (result[drop.type] || 0) + amount;
        }
    }
    return result;
}

export function canAfford(cost) {
    for (let [resource, amount] of Object.entries(cost)) {
        if ((resources[resource] || 0) < amount) return false;
    }
    return true;
}

export function spendResources(cost) {
    for (let [resource, amount] of Object.entries(cost)) {
        resources[resource] = (resources[resource] || 0) - amount;
    }
}

export function grantDrops(drops) {
    for (let [type, amount] of Object.entries(drops)) {
        if (resources.hasOwnProperty(type)) {
            resources[type] += amount;
        }
    }
}

// ─── LEVEL DATA ───────────────────────────────────────────────────────────────
async function loadLevelDataFromNetwork(tabs) {
    const results = await Promise.all(tabs.map(tab =>
        fetch(sheetURL(tab))
            .then(r => {
                if (!r.ok) throw new Error(`Tab "${tab}" returned ${r.status}`);
                return r.text();
            })
            .then(text => ({ tab, data: parseCSV(text) }))
    ));
    const byTab = {};
    for (const { tab, data } of results) {
        if (!data || data.length === 0) {
            showLoadError(`Tab "${tab}" is empty or missing.`);
            return null;
        }
        byTab[tab] = data;
    }
    return byTab;
}

function applyLevelData(byTab) {
    // ── Path ──
    try {
        path.length = 0;
        for (const row of byTab.path) {
            const id = parseInt(row.id);
            path.push({ col: id % 21, row: Math.floor(id / 21) });
        }
    } catch (e) {
        showLoadError("Error parsing path tab: " + e.message);
        return false;
    }

    // ── Slots ──
    try {
        towerSlots.length = 0;
        for (const row of byTab.slots) {
            const id = parseInt(row.id);
            towerSlots.push({ col: id % 21, row: Math.floor(id / 21) });
        }
    } catch (e) {
        showLoadError("Error parsing slots tab: " + e.message);
        return false;
    }

    // ── Enemies ──
    try {
        enemyDefs = {};
        for (const row of byTab.enemies) {
            enemyDefs[row.type] = {
                speed:    parseFloat(row.speed),
                hp:       parseFloat(row.hp),
                damage:   parseFloat(row.damage),
                drops:    parseDrops(row.drops)
            };
        }
    } catch (e) {
        showLoadError("Error parsing enemies tab: " + e.message);
        return false;
    }

    // ── Towers ──
    try {
        towerDefs = {};
        for (const row of byTab.towers) {
            const type = row.type;
            const tier = parseInt(row.tier);
            if (!towerDefs[type]) towerDefs[type] = { maxTier: 0 };
            towerDefs[type][tier] = {
                cost:              parseCosts(row.cost),
                damage:            parseFloat(row.damage) || 0,
                fireRate:          parseFloat(row.fireRate) || 0,
                range:             parseFloat(row.range) || 0,
                aoeRadius:         parseFloat(row.aoeRadius) || 0,
                aoeDuration:       parseFloat(row.aoeDuration) || 0,
                aoeDamageInterval: parseFloat(row.aoeDamageInterval) || 0,
                cooldown:          parseFloat(row.cooldown) || 0
            };
            if (tier > towerDefs[type].maxTier) towerDefs[type].maxTier = tier;
        }
    } catch(e) {
        showLoadError("Error parsing towers tab: " + e.message);
        return false;
    }

    // ── Waves ──
    try {
        waveDefs = byTab.waves.map(row => {
            const pulses = row.array.split("|").map(pulse =>
                pulse.split(":").map(code => code.trim())
            );
            return {
                wave:          parseInt(row.wave),
                unitInterval:  parseInt(row.unitInterval),
                pulseInterval: parseInt(row.pulseInterval),
                pulses
            };
        });
    } catch(e) {
        showLoadError("Error parsing waves tab: " + e.message);
        return false;
    }

    // ── Active Skills ──
    try {
        skillDefs = {};
        for (const row of byTab.activeSkills) {
            skillDefs[row.name] = {
                damage: parseFloat(row.damage),
                cooldown: parseFloat(row.cooldown),
                radius: parseFloat(row.radius)
            };
        }
    } catch (e) {
        showLoadError("Error parsing activeSkills tab: " + e.message);
        return false;
    }

    // ── Workshops ──
    try {
        workshopDefs = {};
        for (const row of byTab.workshops) {
            const type = row.type;
            const tier = parseInt(row.tier);
            if (!workshopDefs[type]) workshopDefs[type] = { maxTier: 0 };
            workshopDefs[type][tier] = {
                cost:           parseCosts(row.cost),
                product:        row.product.trim(),
                productAmount:  parseInt(row.productAmount),
                productionTime: parseInt(row.productionTime)
            };
            if (tier > workshopDefs[type].maxTier) workshopDefs[type].maxTier = tier;
        }
    } catch(e) {
        showLoadError("Error parsing workshops tab: " + e.message);
        return false;
    }

    // ── Fields ──
    try {
        fieldDefs = {};
        for (const row of byTab.fields) {
            fieldDefs[row.key] = {
                name:             row.name,
                direction:        row.direction,
                defaultIncursion: row.defaultIncursion,
                unlocked:         row.unlocked === "true" || row.unlocked === "1",
                nodes:            []
            };
        }
    } catch(e) {
        showLoadError("Error parsing fields tab: " + e.message);
        return false;
    }

    // ── Terrain ──
    try {
        terrainDefs = {};
        for (const row of byTab.terrain) {
            const key = row.field;
            if (!terrainDefs[key]) terrainDefs[key] = { path: [], slots: [] };
            const hexId = parseInt(row.hexId);
            if (row.kind === "path")       terrainDefs[key].path.push(hexId);
            else if (row.kind === "slot")  terrainDefs[key].slots.push(hexId);
        }
    } catch(e) {
        showLoadError("Error parsing terrain tab: " + e.message);
        return false;
    }

    // ── Incursions ──
    try {
        incursionDefs = {};
        for (const row of byTab.incursions) {
            incursionDefs[row.key] = { name: row.name };
        }
    } catch(e) {
        showLoadError("Error parsing incursions tab: " + e.message);
        return false;
    }

    // ── Waves by Incursion ──
    try {
        wavesByIncursion = {};
        for (const row of byTab.waves) {
            const key = row.incursion;
            if (!wavesByIncursion[key]) wavesByIncursion[key] = [];
            const pulses = row.array.split("|").map(pulse =>
                pulse.split(":").map(code => code.trim())
            );
            wavesByIncursion[key].push({
                wave:          parseInt(row.wave),
                unitInterval:  parseInt(row.unitInterval),
                pulseInterval: parseInt(row.pulseInterval),
                pulses
            });
        }
    } catch(e) {
        showLoadError("Error parsing waves (by incursion): " + e.message);
        return false;
    }

    return true;
}

export async function loadLevelData() {
    const tabs = ["path", "slots", "enemies", "towers", "waves", "activeSkills", "workshops", "fields", "terrain", "incursions"];

    let byTab;
    try {
        const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
        if (cached && Date.now() - cached.ts < CACHE_TTL) byTab = cached.byTab;
    } catch (_) {}

    if (!byTab) {
        try {
            byTab = await loadLevelDataFromNetwork(tabs);
        } catch (err) {
            showLoadError(err.message);
            return false;
        }
        if (!byTab) return false;
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), byTab })); } catch (_) {}
    }

    const ok = applyLevelData(byTab);
    if (ok) console.log("[Phase0]", { fieldDefs, terrainDefs, incursionDefs, wavesByIncursion });
    return ok;
}
