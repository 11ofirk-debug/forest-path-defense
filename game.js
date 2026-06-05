let animationFrameId = null;
let lastFrameTime = null;
// ─── GOOGLE SHEETS CONFIG ─────────────────────────────────────────────────────
const SHEET_TABS = {
    path: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=0&single=true&output=csv",
    slots: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=1667184741&single=true&output=csv",
    enemies: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=1237640164&single=true&output=csv",
    towers: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=1295348356&single=true&output=csv",
    waves: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=767042368&single=true&output=csv",
    activeSkills: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=725712595&single=true&output=csv",
    workshops: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLux8wUWBie8iABrxq8JzZnOE3UqbfIjr2VnpzR0g-QDhGd2hBoF1rLKwsZY9bSU-cv8Piycw2v_i1/pub?gid=1398188100&single=true&output=csv",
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

function parseCosts(text) {
    const cost = {};
    if (!text) return cost;
    const parts = text.split(/[|,]/).map(p => p.trim()).filter(Boolean);
    for (const part of parts) {
        const [resource, amountText] = part.split(":").map(s => s.trim());
        if (!resource) continue;
        const amount = parseFloat(amountText);
        if (!Number.isFinite(amount)) continue;
        cost[resource] = amount;
    }
    return cost;
}

function parseDrops(text) {
    const drops = {};
    if (!text) return drops;
    const parts = text.split(/[|,]/).map(p => p.trim()).filter(Boolean);
    for (const part of parts) {
        const [resource, amountText] = part.split(":").map(s => s.trim());
        if (!resource) continue;
        const amount = parseFloat(amountText);
        if (!Number.isFinite(amount)) continue;
        drops[resource] = amount;
    }
    return drops;
}

function rollDrops(dropDefs) {
    const results = {};
    if (!dropDefs) return results;
    for (const [resource, amount] of Object.entries(dropDefs)) {
        if (amount <= 0) continue;
        if (amount > 0 && amount <= 1) {
            if (Math.random() < amount) results[resource] = 1;
        } else {
            results[resource] = Math.max(0, Math.round(amount));
        }
    }
    return results;
}

function grantDrops(drops) {
    for (const [resource, amount] of Object.entries(drops)) {
        resources[resource] = (resources[resource] || 0) + amount;
    }
}

const GRID_COLS = 21;
const GRID_ROWS = 17;
const HEX_SIZE = 18;
const HEX_W = HEX_SIZE * Math.sqrt(3);
const HEX_H = HEX_SIZE * 2;
const COL_STEP = HEX_W;
const ROW_STEP = HEX_H * 0.75;
const HEX_GRID_RADIUS = 8;
const HEX_GRID_CENTER_COL = 10;
const HEX_GRID_CENTER_ROW = 8;
let currentScreen = "farm"; // start on "farm" or "game" for TD map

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

const CACHE_KEY = "fpd_levelData_v3";
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

async function loadLevelData() {
    const tabs = ["path", "slots", "enemies", "towers", "waves", "activeSkills", "workshops"];

    // Try cache first
    try {
        const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
        if (cached && Date.now() - cached.ts < CACHE_TTL) {
            return applyLevelData(cached.byTab);
        }
    } catch (_) {}

    let results;
    try {
        results = await Promise.all(tabs.map(tab =>
            fetch(sheetURL(tab))
                .then(r => {
                    if (!r.ok) throw new Error(`Tab "${tab}" returned ${r.status}`);
                    return r.text();
                })
                .then(text => ({ tab, data: parseCSV(text) }))
        ));
    } catch (err) {
        showLoadError(err.message);
        return false;
    }

    const byTab = {};
    for (const { tab, data } of results) {
        if (!data || data.length === 0) {
            showLoadError(`Tab "${tab}" is empty or missing.`);
            return false;
        }
        byTab[tab] = data;
    }

    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), byTab })); } catch (_) {}

    return applyLevelData(byTab);
}

function applyLevelData(byTab) {
    // ── Path ──
    try {
        path.length = 0;
        for (const row of byTab.path) {
            const id = parseInt(row.id);
            path.push({ col: id % GRID_COLS, row: Math.floor(id / GRID_COLS) });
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
            towerSlots.push({ col: id % GRID_COLS, row: Math.floor(id / GRID_COLS) });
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

    return true;
}
// ─── HEX GRID SETUP ───────────────────────────────────────────────────────────
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

canvas.width = 840;
canvas.height = 540;
const gameScreen = document.getElementById("gameScreen");
const farmScreen = document.getElementById("farmScreen");
const farmCanvas = document.getElementById("farmCanvas");
const farmCtx = farmCanvas.getContext("2d");

function getCanvasCoordinates(event, canvasElement) {
    const rect = canvasElement.getBoundingClientRect();
    const scaleX = canvasElement.width / rect.width;
    const scaleY = canvasElement.height / rect.height;
    return {
        x: (event.clientX - rect.left) * scaleX,
        y: (event.clientY - rect.top) * scaleY
    };
}

function pointInPolygon(point, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i].x, yi = polygon[i].y;
        const xj = polygon[j].x, yj = polygon[j].y;
        const intersect = ((yi > point.y) !== (yj > point.y)) &&
            (point.x < (xj - xi) * (point.y - yi) / (yj - yi + 0.000001) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

function findHexAt(px, py) {
    for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
            if (!isInHexGrid(col, row)) continue;
            const { x, y } = hexToPixel(col, row);
            const corners = hexCorners(x, y);
            if (pointInPolygon({ x: px, y: py }, corners)) {
                return { col, row };
            }
        }
    }
    return null;
}

function getTowerAt(col, row) {
    return towers.find(t => t.col === col && t.row === row);
}

function spendResources(cost) {
    for (let [resource, amount] of Object.entries(cost)) {
        resources[resource] = (resources[resource] || 0) - amount;
    }
    updateUI();
}

function buildTower(type, col, row) {
    const def = towerDefs[type] && towerDefs[type][1];
    if (!def) return false;
    if (!canAfford(def.cost)) return false;
    spendResources(def.cost);
    towers.push({
        type,
        tier: 1,
        col,
        row,
        damage: def.damage,
        range: def.range,
        fireRate: def.fireRate,
        aoeRadius: def.aoeRadius,
        aoeDuration: def.aoeDuration,
        aoeDamageInterval: def.aoeDamageInterval,
        cooldown: 0,
        target: null,
        sporeOnCooldown: false,
        sporeCooldownStart: 0,
        activeCloud: null
    });
    return true;
}

function upgradeTower(tower) {
    const nextDef = towerDefs[tower.type] && towerDefs[tower.type][tower.tier + 1];
    if (!nextDef) return false;
    if (!canAfford(nextDef.cost)) return false;
    spendResources(nextDef.cost);
    tower.tier++;
    tower.damage = nextDef.damage;
    tower.range = nextDef.range;
    tower.fireRate = nextDef.fireRate;
    tower.aoeRadius = nextDef.aoeRadius;
    tower.aoeDuration = nextDef.aoeDuration;
    tower.aoeDamageInterval = nextDef.aoeDamageInterval;
    return true;
}

function scrapTower(tower) {
    const refund = Math.floor((towerDefs[tower.type][1].cost.gold || 0) * 0.3);
    resources.gold += refund;
    towers = towers.filter(t => t !== tower);
    updateUI();
}

function useActiveSkill(skillName, px, py) {
    const def = skillDefs[skillName];
    if (!def) return false;
    const now = performance.now();
    const elapsed = now - activeSkills[skillName].cooldownStart;
    const ready = elapsed >= def.cooldown;
    if (!ready) return false;
    const { x: sx, y: sy } = hexToPixel(ELIAS_COL, ELIAS_ROW);
    projectiles.push({
        x: sx,
        y: sy,
        sx,
        sy,
        tx: px,
        ty: py,
        arcHeight: 80,
        startTime: performance.now(),
        duration: 600,
        skill: skillName
    });
    activeSkills[skillName].cooldownStart = performance.now();
    pendingSkill = null;
    skillMessage.innerText = "";
    return true;
}

function setPendingSkill(skillName) {
    if (!skillDefs[skillName]) return;
    const def = skillDefs[skillName];
    const now = performance.now();
    const ready = now - activeSkills[skillName].cooldownStart >= def.cooldown;
    if (!ready) return;
    pendingSkill = skillName;
    skillMessage.innerText = `Click to target ${skillName}`;
}

canvas.addEventListener("click", (event) => {
    if (currentScreen !== "game") return;
    const pos = getCanvasCoordinates(event, canvas);
    if (pendingSkill) {
        useActiveSkill(pendingSkill, pos.x, pos.y);
        return;
    }

    if (activeMenu) {
        const { x: cx, y: cy } = hexToPixel(activeMenu.col, activeMenu.row);
        if (activeMenu.mode === "slot") {
            const menuX = cx - MENU_W / 2;
            const menuY = cy - MENU_H_SLOT - HEX_SIZE;
            if (pos.x >= menuX && pos.x <= menuX + MENU_W && pos.y >= menuY && pos.y <= menuY + MENU_H_SLOT) {
                const relY = pos.y - menuY;
                if (relY >= 14 && relY <= 44) {
                    if (buildTower("catapult", activeMenu.col, activeMenu.row)) activeMenu = null;
                    return;
                }
                if (relY >= 48 && relY <= 78) {
                    if (buildTower("crossbow", activeMenu.col, activeMenu.row)) activeMenu = null;
                    return;
                }
                if (relY >= 90 && relY <= 120) {
                    if (buildTower("sporecap", activeMenu.col, activeMenu.row)) activeMenu = null;
                    return;
                }
            }
        }
        if (activeMenu.mode === "tower") {
            const tower = getTowerAt(activeMenu.col, activeMenu.row);
            if (tower) {
                const menuH = MENU_ROW3 + 15;
                const menuX = cx - MENU_W / 2;
                const menuY = cy - menuH - HEX_SIZE;
                if (pos.x >= menuX && pos.x <= menuX + MENU_W && pos.y >= menuY && pos.y <= menuY + menuH) {
                    const relY = pos.y - menuY;
                    const nextDef = towerDefs[tower.type][tower.tier + 1];
                    const maxTier = towerDefs[tower.type].maxTier;
                    if (relY >= 32 && relY <= 72 && nextDef && canAfford(nextDef.cost)) {
                        if (upgradeTower(tower)) activeMenu = null;
                        return;
                    }
                    if (relY >= 96 && relY <= 126) {
                        scrapTower(tower);
                        activeMenu = null;
                        return;
                    }
                }
            }
        }
    }

    const tile = findHexAt(pos.x, pos.y);
    if (!tile) {
        activeMenu = null;
        return;
    }
    const tower = getTowerAt(tile.col, tile.row);
    if (tower) {
        activeMenu = { col: tile.col, row: tile.row, mode: "tower" };
        return;
    }
    if (isSlotHex(tile.col, tile.row)) {
        activeMenu = { col: tile.col, row: tile.row, mode: "slot" };
        return;
    }
    activeMenu = null;
});

window.addEventListener("keydown", (event) => {
    if (currentScreen !== "game") return;
    if (event.target && ["INPUT", "TEXTAREA"].includes(event.target.tagName)) return;
    if (event.key === "1") {
        setPendingSkill("molotov");
    } else if (event.key === "2") {
        setPendingSkill("acid");
    }
});

// Center the grid on the canvas
const ORIGIN_X = canvas.width  / 2 - HEX_GRID_CENTER_COL * COL_STEP;
const ORIGIN_Y = canvas.height / 2 - HEX_GRID_CENTER_ROW * ROW_STEP;

function offsetToCube(col, row) {
    const x = col - Math.floor((row - (row & 1)) / 2);
    const z = row;
    const y = -x - z;
    return { x, y, z };
}

function isInHexGrid(col, row) {
    const center = offsetToCube(HEX_GRID_CENTER_COL, HEX_GRID_CENTER_ROW);
    const cell = offsetToCube(col, row);
    return Math.max(
        Math.abs(cell.x - center.x),
        Math.abs(cell.y - center.y),
        Math.abs(cell.z - center.z)
    ) <= HEX_GRID_RADIUS;
}

function hexToPixel(col, row) {
    return {
        x: ORIGIN_X + col * COL_STEP + (row & 1 ? HEX_W * 0.5 : 0),
        y: ORIGIN_Y + row * ROW_STEP
    };
}

function hexCorners(x, y) {
    const corners = [];
    for (let i = 0; i < 6; i++) {
        const angle = Math.PI / 180 * (60 * i - 30);
        corners.push({
            x: x + HEX_SIZE * Math.cos(angle),
            y: y + HEX_SIZE * Math.sin(angle)
        });
    }
    return corners;
}

function drawHex(x, y, fillStyle) {
    const corners = hexCorners(x, y);
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 6; i++) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.stroke();
}

function isPathHex(col, row) {
    return path.some(cell => cell.col === col && cell.row === row);
}

function isSlotHex(col, row) {
    return towerSlots.some(cell => cell.col === col && cell.row === row);
}

function drawTileIDs() {
    ctx.save();
    ctx.font = "10px Arial";
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.textAlign = "center";
    for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
            if (!isInHexGrid(col, row)) continue;
            const { x, y } = hexToPixel(col, row);
            ctx.fillText(`${col},${row}`, x, y + 4);
        }
    }
    ctx.restore();
}

function applyHexMask() {
    // Optional mask for the game board; currently a no-op.
}

function drawElias() {
    const { x, y } = hexToPixel(ELIAS_COL, ELIAS_ROW);
    const size = HEX_SIZE * 2.2;
    ctx.drawImage(eliasImage, x - size / 2, y - size + ELIAS_ANCHOR_OFFSET, size, size);
}

// Elias stands on a fixed tile adjacent to the fence
const ELIAS_COL = 18;
const ELIAS_ROW = 8;

const MAX_FENCE_ATTACKERS = 3;
const LUMBERJACK_ATTACK_INTERVAL = 2500;
const WARDEN_ATTACK_INTERVAL = 3000;

const restartBtn = { x: 0, y: 0, w: 160, h: 40 };
const farmBtn = { x: 0, y: 0, w: 160, h: 40 };

// ─── IMAGES ───────────────────────────────────────────────────────────────────
const lumberjackImage = new Image();
lumberjackImage.src = "images/lumberjack.png";
const catapultImage = new Image();
catapultImage.src = "images/catapult.png";
const wardenImage = new Image();
wardenImage.src = "images/warden.png";
const carriageImage = new Image();
carriageImage.src = "images/carriage.png";
const crossbowImage = new Image();
crossbowImage.src = "images/crossbowTower.png";
const fenceImage = new Image();
fenceImage.src = "images/fence.png";
const eliasImage = new Image();
eliasImage.src = "images/elias.png";
const molotovIcon = new Image();
molotovIcon.src = "images/molotov.png";
const acidIcon = new Image();
acidIcon.src = "images/acid.png";
const sporecapImage = new Image();
sporecapImage.src = "images/sporecap.png";
const goldIcon = new Image();
goldIcon.src = "images/goldIcon.png";
const rocksIcon = new Image();
rocksIcon.src = "images/rocksIcon.png";
const woodIcon = new Image();
woodIcon.src = "images/woodIcon.png";
const metalIcon = new Image();
metalIcon.src = "images/metalIcon.png";
const ropeIcon = new Image();
ropeIcon.src = "images/ropeIcon.png";
const milkIcon = new Image();
milkIcon.src = "images/milk.png";
const resourceIcons = {
    gold: goldIcon,
    rock: rocksIcon,
    wood: woodIcon,
    steel: metalIcon,
    rope: ropeIcon,
    milk: milkIcon
};
const roperyImage = new Image();
roperyImage.src = "images/ropery.png";
const goatImage = new Image();
goatImage.src = "images/goat.png";
const farmhouseImage = new Image();
farmhouseImage.src = "images/farmhouse.png";
// Anchor offsets — raise sprite by this many px to compensate for transparent padding
const LUMBERJACK_ANCHOR_OFFSET = 8;
const CARRIAGE_ANCHOR_OFFSET = 10;
const CATAPULT_ANCHOR_OFFSET = 12;  
const WARDEN_ANCHOR_OFFSET = 12; 
const CROSSBOW_ANCHOR_OFFSET = 12; 
const ELIAS_ANCHOR_OFFSET = 60;
const FENCE_ANCHOR_OFFSET = -6;
const SPORECAP_ANCHOR_OFFSET = 6;
const ANCHOR_RANDOM_RANGE = 8;

const lumberjackSheet = new Image();
lumberjackSheet.src = "images/lumberjack_walk.png";

const SPRITE_CONFIGS = {
    lumberjack: {
        sheet: null,        // will be set to lumberjackSheet once loaded
        frameWidth: 134,     // ← set this to your frame width in pixels
        frameHeight: 180,    // ← set this to your frame height in pixels
        frameCount: 6,      // ← number of frames
        fps: 8              // ← animation speed in frames per second
    }
};

lumberjackSheet.onload = () => {
    SPRITE_CONFIGS.lumberjack.sheet = lumberjackSheet;
};

//const wardenSheet = new Image();
//wardenSheet.src = "images/warden_walk.png";

//SPRITE_CONFIGS.warden = {
//    sheet: null,
//    frameWidth: 80,
//    frameHeight: 110,
//    frameCount: 6,
//    fps: 6
//};

//wardenSheet.onload = () => {
//    SPRITE_CONFIGS.warden.sheet = wardenSheet;
//};

// ─── UI ELEMENTS ──────────────────────────────────────────────────────────────
const livesDisplay = document.getElementById("lives");
const goldDisplay = document.getElementById("gold");
const waveDisplay = document.getElementById("wave");
const messageDisplay = document.getElementById("message");

const MENU_W = 165;
const MENU_ROW1 = 24;  // info text
const MENU_ROW2 = 52;  // upgrade text
const MENU_ROW3 = 106; // scrap text (was 80 — needs room for cost list + stat preview)
const MENU_H_TOWER = 125;
const MENU_H_SLOT = 150;
const MAX_FENCE_HP = 30;

// Target Y for drop animations — middle of the sidebar
// We'll calculate this dynamically from the sidebar element
function getSidebarMidY() {
    const panel = document.getElementById("sidePanel");
    const rect = panel.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    return (rect.top + rect.height / 2) - canvasRect.top;
}
const DROP_ANIM_TARGET_Y_OFFSET = -100;
// Farm building positions — computed from tile IDs after hexToPixel is available
let ROPERY_X, ROPERY_Y;
const ROPERY_W = 70;
const ROPERY_H = 70;

let GOAT_X, GOAT_Y;
const GOAT_W = 70;
const GOAT_H = 70;

let FARM_FENCE_X, FARM_FENCE_Y;
let DEFEND_BTN_X, DEFEND_BTN_Y;
const DEFEND_BTN_W = 180;
const DEFEND_BTN_H = 44;

const FARMHOUSE_X = 400;
const FARMHOUSE_Y = 200;
const FARMHOUSE_W = 100;
const FARMHOUSE_H = 100;

function initFarmPositions() {
    ROPERY_X = FARMHOUSE_X - 180;
    ROPERY_Y = FARMHOUSE_Y + 100;
    GOAT_X = FARMHOUSE_X + 180;
    GOAT_Y = FARMHOUSE_Y + 100;
    FARM_FENCE_X = FARMHOUSE_X - 240;
    FARM_FENCE_Y = FARMHOUSE_Y + 40;
    DEFEND_BTN_X = FARMHOUSE_X - 20;
    DEFEND_BTN_Y = FARMHOUSE_Y + 160;
}

// ─── GAME STATE ───────────────────────────────────────────────────────────────
let fence = {
    hp: MAX_FENCE_HP,
    maxHp: MAX_FENCE_HP,
    attackers: [] // enemies currently attacking the fence
};
let fenceFlicker = { active: false, start: 0 };
let gameOver = false;
let gameWon = false;
let resources = {
    gold: 100,
    rope: 0,
    wood: 0,
    rock: 0,
    steel: 0,
    milk: 0
};
let wave = 1;
let betweenWaves = true;
let waveTimer = 180;
let currentPulseIndex = 0;
let currentUnitIndex = 0;
let unitTimer = 0;
let pulseTimer = 0;
let waitingForPulse = false; // true = between pulses, false = spawning units
let bullets = [];
let activeMenu = null; // { col, row, mode } mode = "slot" or "tower"
let mousePos = { x: 0, y: 0 };


let enemies = [];
let towers = [];
let projectiles = [];
let splashes = [];

let path = [];
let towerSlots = [];
let enemyDefs = {};
let towerDefs = {};
let waveDefs = [];
let floatingNumbers = [];
let sporeClouds = [];
let dropAnimations = [];

let skillDefs = {};
let activeSkills = {
    molotov: { cooldownStart: -Infinity, ready: false },
    acid: { cooldownStart: -Infinity, ready: false }
};
let pendingSkill = null; // "molotov" or "acid" — waiting for click on canvas

let workshopDefs = {};

// Workshop instances on the farm
let workshops = {
    ropery: {
        type: "ropery",
        tier: 2,
        productionStart: null,
        stored: 0
    },
    goat: {
        type: "goat",
        tier: 1,
        productionStart: null,
        stored: 0
    }
};
let farmAnimationId = null;
let farmActiveMenu = null; // { type: "ropery" }

function updateProjectiles() {
    const now = performance.now();
    for (let p of projectiles) {
        const elapsed = now - p.startTime;
        const t = Math.min(elapsed / p.duration, 1); // 0 → 1

        // Linear interpolation for x
        p.x = p.sx + (p.tx - p.sx) * t;
        // Arc: parabola on y axis
        p.y = p.sy + (p.ty - p.sy) * t - p.arcHeight * 4 * t * (1 - t);

        if (t >= 1) {
            p.arrived = true;
            // Trigger the actual damage and splash when projectile lands
            const def = skillDefs[p.skill];
            for (let enemy of enemies) {
                const d = Math.hypot(enemy.x - p.tx, enemy.y - p.ty);
                if (d <= def.radius) {
                    enemy.hp -= def.damage;
                    triggerFlicker(enemy);
                    spawnHitFeedback(enemy.x, enemy.y - 20, def.damage, "#ffd700");
                    if (enemy.hp <= 0) {
                killEnemy(enemy);
                        grantDrops(rollDrops(enemyDefs[enemy.type].drops));
                        updateUI();
                    }
                }
            }
            enemies = enemies.filter(e => !e.dead);

            // Splash animation on landing
            const color = p.skill === "molotov" ? "255,120,30" : "120,255,60";
            splashes.push({
                x: p.tx, y: p.ty,
                maxRadius: def.radius,
                startTime: performance.now(),
                duration: 600,
                color
            });
        }
    }
    projectiles = projectiles.filter(p => !p.arrived);
}

function drawProjectiles() {
    for (let p of projectiles) {
        const color = p.skill === "molotov" ? "#ffd700" : "#80ff40";
        const glowColor = p.skill === "molotov" ? "rgba(255,200,0,0.3)" : "rgba(100,255,50,0.3)";
        const radius = 5;

        // Glow
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius + 3, 0, Math.PI * 2);
        ctx.fillStyle = glowColor;
        ctx.fill();

        // Main circle
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.6)";
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}
function updateSporeClouds() {
    const now = performance.now();
    for (let cloud of sporeClouds) {
        const elapsed = now - cloud.startTime;
        if (elapsed >= cloud.duration) continue; // will be filtered out

        // Damage enemies inside the cloud
        for (let i = 0; i < enemies.length; i++) {
            const enemy = enemies[i];
            const d = Math.hypot(enemy.x - cloud.x, enemy.y - cloud.y);
            if (d <= cloud.radius) {
                const lastHit = cloud.lastDamageTime[i] || 0;
                if (now - lastHit >= cloud.damageInterval) {
                    enemy.hp -= cloud.damage;
                    cloud.lastDamageTime[i] = now;
                    triggerFlicker(enemy);
                    spawnHitFeedback(enemy.x, enemy.y - 20, cloud.damage, "#80ff40");
                    if (enemy.hp <= 0) {
                        killEnemy(enemy);
                        grantDrops(rollDrops(enemyDefs[enemy.type].drops));
                        updateUI();
                    }
                }
            }
        }
    }
    enemies = enemies.filter(e => !e.dead);
    sporeClouds = sporeClouds.filter(c => performance.now() - c.startTime < c.duration);
}

function drawSporeClouds() {
    const now = performance.now();
    for (let cloud of sporeClouds) {
        const elapsed = now - cloud.startTime;
        const progress = elapsed / cloud.duration;
        const alpha = (1 - progress) * 0.45;

        ctx.beginPath();
        ctx.arc(cloud.x, cloud.y, cloud.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(100, 220, 80, ${alpha})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(80, 200, 60, ${alpha * 1.5})`;
        ctx.lineWidth = 2;
        ctx.stroke();
    }
}
function canAfford(cost) {
    for (let [resource, amount] of Object.entries(cost)) {
        if ((resources[resource] || 0) < amount) return false;
    }
    return true;
}

function spendResources(cost) {
    for (let [resource, amount] of Object.entries(cost)) {
        resources[resource] = (resources[resource] || 0) - amount;
    }
    updateUI();
}
function drawCostList(cost, x, y) {
    let offsetX = 0;
    for (let [resource, amount] of Object.entries(cost)) {
        const canPay = (resources[resource] || 0) >= amount;
        const icon = resourceIcons[resource];
        if (icon) {
            ctx.drawImage(icon, x + offsetX, y - 10, 14, 14);
            offsetX += 16;
        }
        ctx.fillStyle = canPay ? "#80ff40" : "#ff4444";
        ctx.font = "10px Arial";
        ctx.textAlign = "left";
        ctx.fillText(`${amount}`, x + offsetX, y);
        offsetX += 20;
    }
}

function drawMenu() {
    if (!activeMenu) return;

    const { x: cx, y: cy } = hexToPixel(activeMenu.col, activeMenu.row);
    const menuX = cx - MENU_W / 2;

    if (activeMenu.mode === "slot") {
        const menuY = cy - MENU_H_SLOT - HEX_SIZE;
        ctx.fillStyle = "#1a2a1a";
        ctx.strokeStyle = "#8b6f47";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(menuX, menuY, MENU_W, MENU_H_SLOT, 6);
        ctx.fill();
        ctx.stroke();
        

        ctx.font = "bold 11px Arial";
        ctx.textAlign = "left";
        // Catapult
        ctx.fillStyle = "#f0f0d8";
        ctx.font = "bold 11px Arial";
        ctx.fillText("⚙ Catapult", menuX + 10, menuY + MENU_ROW1);
        drawCostList(towerDefs["catapult"][1].cost, menuX + 10, menuY + MENU_ROW1 + 14);

        // Crossbow
        ctx.fillStyle = "#f0f0d8";
        ctx.fillText("🏹 Crossbow", menuX + 10, menuY + MENU_ROW2);
        drawCostList(towerDefs["crossbow"][1].cost, menuX + 10, menuY + MENU_ROW2 + 14);

        // Sporecap
        ctx.fillStyle = "#f0f0d8";
        ctx.fillText("🍄 Sporecap", menuX + 10, menuY + MENU_ROW3);
        drawCostList(towerDefs["sporecap"][1].cost, menuX + 10, menuY + MENU_ROW3 + 14);

   } else {
        const tower = towers.find(t => t.col === activeMenu.col && t.row === activeMenu.row);
        if (!tower) return;
        const menuH = MENU_ROW3 + 15;
        const menuY = cy - menuH - HEX_SIZE;
        ctx.fillStyle = "#1a2a1a";
        ctx.strokeStyle = "#8b6f47";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(menuX, menuY, MENU_W, menuH, 6);
        ctx.fill();
        ctx.stroke();

        const def = towerDefs[tower.type][tower.tier];
        const maxTier = towerDefs[tower.type].maxTier;
        const isMaxTier = tower.tier >= maxTier;
        const nextDef = !isMaxTier ? towerDefs[tower.type][tower.tier + 1] : null;
        const canUpgrade = !isMaxTier && canAfford(nextDef.cost);
        const refund = Math.floor((towerDefs[tower.type][1].cost.gold || 0) * 0.3);

        ctx.font = "bold 11px Arial";
        ctx.textAlign = "left";

        // Row 1: info
        ctx.fillStyle = "#aaa";
        ctx.fillText(`${tower.type} T${tower.tier}  DMG:${tower.damage} RNG:${tower.range}`, menuX + 10, menuY + MENU_ROW1);

        // Divider
        ctx.strokeStyle = "#444";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(menuX + 8, menuY + MENU_ROW1 + 8);
        ctx.lineTo(menuX + MENU_W - 8, menuY + MENU_ROW1 + 8);
        ctx.stroke();

        // Row 2: upgrade with preview
        if (isMaxTier) {
            ctx.fillStyle = "#555";
            ctx.fillText("⬆ Max tier", menuX + 10, menuY + MENU_ROW2);
        } else {
            ctx.fillStyle = canUpgrade ? "#f0f0d8" : "#888";
            ctx.fillText(`⬆ T${tower.tier + 1}`, menuX + 10, menuY + MENU_ROW2);
            // Resource cost indicators
            drawCostList(nextDef.cost, menuX + 10, menuY + MENU_ROW2 + 14);
            // Stat preview
            ctx.font = "10px Arial";
            ctx.fillStyle = "#80ff40";
            ctx.fillText(`DMG:${nextDef.damage} RNG:${nextDef.range}`, menuX + 10, menuY + MENU_ROW2 + 26);
            ctx.font = "bold 11px Arial";
        }

        // Divider
        ctx.strokeStyle = "#444";
        ctx.beginPath();
        ctx.moveTo(menuX + 8, menuY + MENU_ROW2 + 40);
        ctx.lineTo(menuX + MENU_W - 8, menuY + MENU_ROW2 + 40);
        ctx.stroke();

        // Row 3: scrap
        ctx.fillStyle = "#ff9060";
        ctx.fillText(`🗑 Scrap (+${refund}g)`, menuX + 10, menuY + MENU_ROW3);
    }
}

function drawUpgradeIndicators() {
    for (let tower of towers) {
        const maxTier = towerDefs[tower.type] ? towerDefs[tower.type].maxTier : 1;
        if (tower.tier >= maxTier) continue;
        const nextDef = towerDefs[tower.type][tower.tier + 1];
        if (!canAfford(nextDef.cost)) continue;

        const { x: cx, y: cy } = hexToPixel(tower.col, tower.row);
        const plusX = cx + HEX_SIZE * 0.6;
        const plusY = cy - HEX_SIZE * 0.8;
        const radius = 6;

        // Transparent circle with white outline
        ctx.beginPath();
        ctx.arc(plusX, plusY, radius, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.15)";
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Plus sign
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(plusX - 3, plusY);
        ctx.lineTo(plusX + 3, plusY);
        ctx.moveTo(plusX, plusY - 3);
        ctx.lineTo(plusX, plusY + 3);
        ctx.stroke();

        // Tooltip on hover
        const dx = mousePos.x - plusX;
        const dy = mousePos.y - plusY;
        if (Math.hypot(dx, dy) <= radius + 4) {
            const tipText = "Click to upgrade tower";
            ctx.font = "11px Arial";
            const tipW = ctx.measureText(tipText).width + 16;
            const tipH = 22;
            const tipX = plusX - tipW / 2;
            const tipY = plusY - tipH - 6;

            ctx.fillStyle = "#1a2a1a";
            ctx.strokeStyle = "#8b6f47";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(tipX, tipY, tipW, tipH, 4);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#f0f0d8";
            ctx.textAlign = "center";
            ctx.fillText(tipText, plusX, tipY + 15);
        }
    }
}
function drawCostList(cost, x, y) {
    let offsetX = 0;
    for (let [resource, amount] of Object.entries(cost)) {
        const canPay = (resources[resource] || 0) >= amount;
        const icon = resourceIcons[resource];
        if (icon) {
            ctx.drawImage(icon, x + offsetX, y - 10, 14, 14);
            offsetX += 16;
        }
        ctx.fillStyle = canPay ? "#80ff40" : "#ff4444";
        ctx.font = "10px Arial";
        ctx.textAlign = "left";
        ctx.fillText(`${amount}`, x + offsetX, y);
        offsetX += 20;
    }
}

function drawFence() {
    const last = path[path.length - 1];
    const { x: cx, y: cy } = hexToPixel(last.col, last.row);
    const fw = HEX_SIZE * 2;
    const fh = HEX_SIZE * 2;
    const now = performance.now();

    ctx.save();
    ctx.drawImage(fenceImage, cx - fw / 2, cy - fh + FENCE_ANCHOR_OFFSET, fw, fh);


    // Flicker
    if (fenceFlicker.active) {
        const elapsed = now - fenceFlicker.start;
        if (elapsed > 400) {
            fenceFlicker.active = false;
        } else {
            const blink = Math.sin((elapsed / 400) * Math.PI * 4);
            if (blink > 0) {
                ctx.globalCompositeOperation = "source-atop";
                ctx.fillStyle = "rgba(255,0,0,0.5)";
                ctx.fillRect(cx - fw / 2, cy - fh, fw, fh);
            }
        }
    }
    ctx.restore();

    // HP bar
    const barW = HEX_SIZE * 2;
    const barH = 6;
    const barX = cx - barW / 2;
    const barY = cy - fh - 10;
    ctx.fillStyle = "#333";
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = fence.hp > fence.maxHp * 0.5 ? "lime" : fence.hp > fence.maxHp * 0.25 ? "orange" : "red";
    ctx.fillRect(barX, barY, barW * (fence.hp / fence.maxHp), barH);
    ctx.fillStyle = "#f0f0d8";
    ctx.font = "bold 9px Arial";
    ctx.textAlign = "center";
    ctx.fillText(`${fence.hp}/${fence.maxHp}`, cx, barY - 2);
}
function updateTowers(dt) {
    for (let tower of towers) {
         // ── Sporecap ──
        if (tower.type === "sporecap") {
            const { x: tx, y: ty } = hexToPixel(tower.col, tower.row);
            const def = towerDefs["sporecap"][tower.tier];

            if (tower.sporeOnCooldown) {
                if (performance.now() - tower.sporeCooldownStart >= def.cooldown) {
                    tower.sporeOnCooldown = false;
                }
                continue;
            }

            if (tower.activeCloud) {
                const elapsed = performance.now() - tower.activeCloud.startTime;
                if (elapsed >= def.aoeDuration) {
                    tower.activeCloud = null;
                    tower.sporeOnCooldown = true;
                    tower.sporeCooldownStart = performance.now();
                }
                continue;
            }

            const enemyInRange = enemies.some(e => Math.hypot(e.x - tx, e.y - ty) <= tower.range);
            if (enemyInRange) {
                const cloud = {
                    x: tx, y: ty,
                    radius: def.aoeRadius,
                    startTime: performance.now(),
                    duration: def.aoeDuration,
                    damage: def.damage,
                    damageInterval: def.aoeDamageInterval,
                    lastDamageTime: {}
                };
                sporeClouds.push(cloud);
                tower.activeCloud = cloud;
            }
            continue;
        }
        if (tower.cooldown > 0) { tower.cooldown -= dt; tower.target = null; continue; }

        const { x: tx, y: ty } = hexToPixel(tower.col, tower.row);
        let closest = null, closestDist = Infinity;

        for (let enemy of enemies) {
            if (enemy.dying) continue; // ← add this
            const d = Math.hypot(enemy.x - tx, enemy.y - ty);
            if (d <= tower.range && d < closestDist) {
                closest = enemy;
                closestDist = d;
            }
        }

        if (closest) {
            closest.hp -= tower.damage;
            tower.cooldown = tower.fireRate;
            tower.target = null;
            triggerFlicker(closest);

            const isSplashTower = tower.type === "catapult";

            // Direct hit feedback
            spawnHitFeedback(closest.x, closest.y - 20, tower.damage, "#ff4444");

            if (isSplashTower) {
                // Splash damage
                for (let other of enemies) {
                    if (other === closest) continue;
                    const d = Math.hypot(other.x - closest.x, other.y - closest.y);
                    if (d <= 50) {
                        const splashDmg = tower.damage * 0.5;
                        other.hp -= splashDmg;
                        triggerFlicker(other);
                        spawnHitFeedback(other.x, other.y - 20, splashDmg, "#ff8800");
                        if (other.hp <= 0) {
                            killEnemy(other);
                        }
                    }
                }
                splashes.push({
                    x: closest.x, y: closest.y,
                    maxRadius: 50,
                    startTime: performance.now(),
                    duration: 600
                });
            }

            // Bullet
            const { x: tx, y: ty } = hexToPixel(tower.col, tower.row);
            bullets.push({
                x: tx, y: ty, sx: tx, sy: ty,
                tx: closest.x, ty: closest.y,
                speed: tower.type === "crossbow" ? 10 : 6,
                color: tower.type === "crossbow" ? "#7de8ff" : "#f5c842",
                done: false
            });

            if (closest.hp <= 0) {
                killEnemy(closest);
            }
        } 
    } 
    enemies = enemies.filter(e => !e.dead);
}

const enemyImages = {
    lumberjack: lumberjackImage,
    warden: wardenImage,
    carriage: carriageImage
};

function getEnemyTypeFromCode(code) {
    if (!code) return Object.keys(enemyDefs)[0] || "lumberjack";
    if (enemyDefs[code]) return code;
    const lower = code.toLowerCase();
    for (const type of Object.keys(enemyDefs)) {
        if (type.toLowerCase() === lower || type.toLowerCase().startsWith(lower)) {
            return type;
        }
    }
    return Object.keys(enemyDefs)[0] || "lumberjack";
}

function spawnEnemy(code) {
    const type = getEnemyTypeFromCode(code);
    const def = enemyDefs[type];
    if (!def || !path.length) return;
    const start = path[0];
    const pos = hexToPixel(start.col, start.row);
    enemies.push({
        type,
        hp: def.hp,
        maxHp: def.hp,
        speed: def.speed || 1,
        damage: def.damage || 1,
        drops: def.drops || {},
        x: pos.x,
        y: pos.y,
        pathIndex: 0,
        dying: false,
        dead: false,
        flicker: false,
        flickerStart: 0
    });
}

function updateWaves(dt) {
    if (wave > waveDefs.length) {
        if (enemies.length === 0) {
            gameWon = true;
        }
        return;
    }

    const currentWave = waveDefs[wave - 1];
    if (!currentWave) return;

    if (betweenWaves) {
        waveTimer -= dt * 1000;
        if (waveTimer <= 0) {
            betweenWaves = false;
            currentPulseIndex = 0;
            currentUnitIndex = 0;
            pulseTimer = 0;
            unitTimer = 0;
            waitingForPulse = false;
        }
        return;
    }

    if (currentPulseIndex >= currentWave.pulses.length) {
        if (enemies.length === 0) {
            wave++;
            betweenWaves = true;
            waveTimer = 180;
        }
        return;
    }

    const pulse = currentWave.pulses[currentPulseIndex];
    if (!pulse) return;

    if (waitingForPulse) {
        pulseTimer -= dt * 1000;
        if (pulseTimer <= 0) {
            waitingForPulse = false;
            currentUnitIndex = 0;
        }
        return;
    }

    if (currentUnitIndex >= pulse.length) {
        waitingForPulse = true;
        pulseTimer = currentWave.pulseInterval * 1000;
        return;
    }

    unitTimer -= dt * 1000;
    if (unitTimer <= 0) {
        spawnEnemy(pulse[currentUnitIndex]);
        currentUnitIndex++;
        unitTimer = currentWave.unitInterval * 1000;
    }
}

function updateEnemies(dt) {
    for (let enemy of enemies) {
        if (enemy.dead || enemy.dying) continue;
        const nextIndex = enemy.pathIndex + 1;
        if (nextIndex >= path.length) {
            fence.hp -= enemy.damage;
            enemy.dead = true;
            if (fence.hp <= 0) {
                fence.hp = 0;
                gameOver = true;
            }
            updateUI();
            continue;
        }
        const target = path[nextIndex];
        const targetPos = hexToPixel(target.col, target.row);
        const dx = targetPos.x - enemy.x;
        const dy = targetPos.y - enemy.y;
        const dist = Math.hypot(dx, dy);
        const step = enemy.speed * dt;
        if (dist <= step || dist === 0) {
            enemy.pathIndex = nextIndex;
            enemy.x = targetPos.x;
            enemy.y = targetPos.y;
        } else {
            enemy.x += dx / dist * step;
            enemy.y += dy / dist * step;
        }
    }
    enemies = enemies.filter(e => !e.dead);
}

function drawEnemies() {
    for (let enemy of enemies) {
        const img = enemyImages[enemy.type] || lumberjackImage;
        const size = HEX_SIZE * 1.6;
        ctx.save();
        if (enemy.flicker && performance.now() - enemy.flickerStart < 120) {
            ctx.globalAlpha = 0.6;
        }
        ctx.drawImage(img, enemy.x - size / 2, enemy.y - size + 10, size, size);
        ctx.restore();

        const barW = 40;
        const barH = 5;
        ctx.fillStyle = "#333";
        ctx.fillRect(enemy.x - barW / 2, enemy.y - size - 10, barW, barH);
        ctx.fillStyle = "#e25858";
        ctx.fillRect(enemy.x - barW / 2, enemy.y - size - 10, barW * Math.max(0, enemy.hp / enemy.maxHp), barH);
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.strokeRect(enemy.x - barW / 2, enemy.y - size - 10, barW, barH);
    }
}

function triggerFlicker(enemy) {
    enemy.flicker = true;
    enemy.flickerStart = performance.now();
    setTimeout(() => {
        enemy.flicker = false;
    }, 120);
}

function spawnHitFeedback(x, y, damage, color) {
    floatingNumbers.push({
        x,
        y,
        text: `-${damage}`,
        color: color || "#fff",
        startTime: performance.now(),
        duration: 800
    });
}

function updateFloatingNumbers() {
    const now = performance.now();
    floatingNumbers = floatingNumbers.filter(f => now - f.startTime < f.duration);
}

function drawFloatingNumbers() {
    const now = performance.now();
    for (let num of floatingNumbers) {
        const elapsed = now - num.startTime;
        const t = Math.min(elapsed / num.duration, 1);
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = num.color;
        ctx.font = "bold 14px Arial";
        ctx.textAlign = "center";
        ctx.fillText(num.text, num.x, num.y - t * 30);
        ctx.globalAlpha = 1;
    }
}

        function drawTowers() {
    for (let tower of towers) {
        const { x: cx, y: cy } = hexToPixel(tower.col, tower.row);
        const isCrossbow = tower.type === "crossbow";
        const isSporecap = tower.type === "sporecap";

        let sprite, iw, ih, offset;
        if (isSporecap) {
            sprite = sporecapImage;
            iw = HEX_SIZE * 1.4;
            ih = HEX_SIZE * 1.6;
            offset = SPORECAP_ANCHOR_OFFSET;
        } else if (isCrossbow) {
            sprite = crossbowImage;
            iw = HEX_SIZE * 1.3;
            ih = HEX_SIZE * 1.5;
            offset = CROSSBOW_ANCHOR_OFFSET;
        } else {
            sprite = catapultImage;
            iw = HEX_SIZE * 1.5;
            ih = HEX_SIZE * 1.8;
            offset = CATAPULT_ANCHOR_OFFSET;
        }

        ctx.drawImage(sprite, cx - iw / 2, cy - ih + offset, iw, ih);

        // Tier outline + digit (tier > 1)
        if (tower.tier > 1) {
            const tierColors = ["", "#88ccff", "#4488ff", "#ff8800", "#ffd700"];
            const outlineColor = tierColors[tower.tier] || "#ffd700";
            ctx.strokeStyle = outlineColor;
            ctx.lineWidth = 2;
            const corners = hexCorners(cx, cy);
            ctx.beginPath();
            ctx.moveTo(corners[0].x, corners[0].y);
            for (let i = 1; i < 6; i++) ctx.lineTo(corners[i].x, corners[i].y);
            ctx.closePath();
            ctx.stroke();

            ctx.font = "bold 9px Arial";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = outlineColor;
            ctx.fillText(tower.tier, cx, cy + HEX_SIZE * 0.62);
        }

        // Range ring — only for non-sporecap or show spore range differently
        if (isSporecap) {
            ctx.strokeStyle = "rgba(100,220,80,0.15)";
        } else {
            ctx.strokeStyle = isCrossbow ? "rgba(100,200,255,0.15)" : "rgba(255,255,255,0.12)";
        }
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, tower.range, 0, Math.PI * 2);
        ctx.stroke();

        // Shot line for catapult/crossbow only
        if (!isSporecap && tower.target && !tower.target.dead) {
            ctx.strokeStyle = "yellow";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(tower.target.x, tower.target.y);
            ctx.stroke();
            ctx.lineWidth = 1;
        }
    }
}
        function updateBullets(dt) {
            for (let bullet of bullets) {
                const dx = bullet.tx - bullet.x;
                const dy = bullet.ty - bullet.y;
                const dist = Math.hypot(dx, dy);
                if (dist < bullet.speed * dt) {
                    bullet.done = true;
                } else {
                    bullet.x += (dx / dist) * bullet.speed * dt;
                    bullet.y += (dy / dist) * bullet.speed * dt;
                }
            }
            bullets = bullets.filter(b => !b.done);
        }

        function drawBullets() {
            for (let bullet of bullets) {
                ctx.save();
                const angle = Math.atan2(bullet.ty - bullet.sy, bullet.tx - bullet.sx);
                ctx.translate(bullet.x, bullet.y);
                ctx.rotate(angle);

                ctx.beginPath();
                ctx.ellipse(0, 0, 5, 2.5, 0, 0, Math.PI * 2);
                ctx.fillStyle = bullet.color;
                ctx.fill();

                ctx.beginPath();
                ctx.moveTo(-5, 0);
                ctx.lineTo(-12, 0);
                ctx.strokeStyle = bullet.color.replace(")", ", 0.4)").replace("rgb", "rgba");
                ctx.lineWidth = 2;
                ctx.stroke();

                ctx.restore();
            }
        }
        function updateSplashes() {
            const now = performance.now();
            splashes = splashes.filter(s => now - s.startTime < s.duration);
        }

        function drawSplashes() {
            const now = performance.now();
            for (let splash of splashes) {
                const elapsed = now - splash.startTime;
                const growDuration = 150;
                const shrinkDuration = 450;
                let radius;
                if (elapsed < growDuration) {
                    radius = (elapsed / growDuration) * splash.maxRadius;
                } else {
                    radius = ((shrinkDuration - (elapsed - growDuration)) / shrinkDuration) * splash.maxRadius;
                }
                radius = Math.max(0, radius);
                const color = splash.color || "255,60,60"; // default red for catapult
                const alpha = 0.15 + 0.25 * (radius / splash.maxRadius);

                ctx.beginPath();
                ctx.arc(splash.x, splash.y, radius, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(${color}, ${alpha})`;
                ctx.fillStyle = `rgba(${color}, ${alpha * 0.4})`;
                ctx.lineWidth = 2;
                ctx.fill();
                ctx.stroke();
            }
        }
        function killEnemy(enemy) {
            if (enemy.dying || enemy.dead) return;
            enemy.dying = true;
            enemy.dyingStart = performance.now();
            enemy.dyingDuration = 400;

            const drops = rollDrops(enemyDefs[enemy.type].drops);
            grantDrops(drops);
            updateUI();

            // Spawn drop animations
            const startX = enemy.x;
            const startY = enemy.y + 20;
            let delay = 0;
            let offsetIndex = 0;
            for (let [type, amount] of Object.entries(drops)) {
                if (amount > 0 && resourceIcons[type]) {
                    const spreadX = (offsetIndex - Object.keys(drops).length / 2) * 28; // spread horizontally
                    dropAnimations.push({
                        type,
                        amount,
                        x: startX + spreadX,
                        y: startY,
                        startX: startX + spreadX,
                        startY,
                        startTime: performance.now() + delay,
                        duration: 600,
                        done: false
                    });
                    delay += 80;
                    offsetIndex++;
                }
            }
        }
        function updateDropAnimations() {
            const now = performance.now();
            dropAnimations = dropAnimations.filter(d => !d.done);
            for (let anim of dropAnimations) {
                if (now < anim.startTime) continue; // not started yet
                const elapsed = now - anim.startTime;
                if (elapsed >= anim.duration) {
                    anim.done = true;
                    continue;
                }
                const t = elapsed / anim.duration;
                // Ease out — fast at start, slow at end
                const eased = t * t;
                const targetY = getSidebarMidY() + DROP_ANIM_TARGET_Y_OFFSET;
                const targetX = canvas.width + 20;
                anim.x = anim.startX + (targetX - anim.startX) * eased;
                anim.y = anim.startY + (targetY - anim.startY) * eased;
            }
        }

        function drawDropAnimations() {
            const now = performance.now();
            for (let anim of dropAnimations) {
                if (now < anim.startTime) continue;
                const elapsed = now - anim.startTime;
                const t = Math.min(elapsed / anim.duration, 1);
                const alpha = t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2; // fade out last 20%

                const icon = resourceIcons[anim.type];
                const size = 48;

                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.drawImage(icon, anim.x - size / 2, anim.y - size / 2, size, size);

                // Amount label
                ctx.font = "bold 10px Arial";
                ctx.textAlign = "left";
                ctx.fillStyle = "#fff";
                ctx.strokeStyle = "rgba(0,0,0,0.6)";
                ctx.lineWidth = 2;
                ctx.strokeText(`+${anim.amount}`, anim.x + size / 2 - 2, anim.y + 4);
                ctx.fillText(`+${anim.amount}`, anim.x + size / 2 - 2, anim.y + 4);
                ctx.restore();
            }
        }
        function drawRestartButton() {
            const cx = canvas.width / 2;
            const cy = canvas.height / 2;
            restartBtn.x = cx - restartBtn.w / 2;
            restartBtn.y = cy + 60;

            ctx.fillStyle = "#2d3f2d";
            ctx.strokeStyle = "#8b6f47";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(restartBtn.x, restartBtn.y, restartBtn.w, restartBtn.h, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#f0f0d8";
            ctx.font = "bold 16px Arial";
            ctx.textAlign = "center";
            ctx.fillText("↺ Restart", cx, restartBtn.y + 26);
        }
        function drawHomeButton() {
            const cx = canvas.width / 2;
            restartBtn.x = cx - restartBtn.w / 2 - 90;
            restartBtn.y = canvas.height / 2 + 60;

            // Restart button
            farmBtn.x = cx + 10;
            farmBtn.y = canvas.height / 2 + 60;

            ctx.fillStyle = "#2d3f2d";
            ctx.strokeStyle = "#8b6f47";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(restartBtn.x, restartBtn.y, restartBtn.w, restartBtn.h, 6);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#f0f0d8";
            ctx.font = "bold 14px Arial";
            ctx.textAlign = "center";
            ctx.fillText("↺ Restart", restartBtn.x + restartBtn.w / 2, restartBtn.y + 26);

            // Home button
            ctx.fillStyle = "#2d3f2d";
            ctx.strokeStyle = "#8b6f47";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(farmBtn.x, farmBtn.y, farmBtn.w, farmBtn.h, 6);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#f0f0d8";
            ctx.fillText("🏡 Home", farmBtn.x + farmBtn.w / 2, farmBtn.y + 26);
        }
        function drawGameOver() {
            ctx.fillStyle = "rgba(0,0,0,0.7)";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = "#ff4444";
            ctx.font = "bold 36px Arial";
            ctx.textAlign = "center";
            ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2 - 20);
            ctx.fillStyle = "#f0f0d8";
            ctx.font = "16px Arial";
            ctx.fillText("The fence was destroyed!", canvas.width / 2, canvas.height / 2 + 20);
            drawHomeButton();
        }
        function drawGameWon() {
            ctx.fillStyle = "rgba(0,0,0,0.7)";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = "#ffd700";
            ctx.font = "bold 36px Arial";
            ctx.textAlign = "center";
            ctx.fillText("YOU WIN!", canvas.width / 2, canvas.height / 2 - 20);
            ctx.fillStyle = "#f0f0d8";
            ctx.font = "16px Arial";
            ctx.fillText("All waves defeated!", canvas.width / 2, canvas.height / 2 + 20);
            drawHomeButton();
        }
        // ─── GRID ─────────────────────────────────────────────────────────────────────
        function drawGrid() {
            for (let row = 0; row < GRID_ROWS; row++) {
                for (let col = 0; col < GRID_COLS; col++) {
                    if (!isInHexGrid(col, row)) continue;
                    const { x, y } = hexToPixel(col, row);
                    let color = "#355e3b"; // forest
                    if (isPathHex(col, row)) color = "#9b7653"; // path
                    else if (isSlotHex(col, row) &&
                        !towers.some(t => t.col === col && t.row === row)) color = "#6a3d8f"; // empty slot
                    drawHex(x, y, color);
                }
            }
        }

        // ─── UI ───────────────────────────────────────────────────────────────────────
         function updateUI() {
            livesDisplay.innerText = fence.hp;
            goldDisplay.innerText  = resources.gold;
            waveDisplay.innerText  = `${wave}/${waveDefs.length}`;
            document.getElementById("res-rock").innerText  = resources.rock;
            document.getElementById("res-wood").innerText  = resources.wood;
            document.getElementById("res-rope").innerText  = resources.rope;
            document.getElementById("res-steel").innerText = resources.steel;
            document.getElementById("res-milk").innerText  = resources.milk;
        }
        const molotovCanvas = document.getElementById("molotovTimer");
        const acidCanvas = document.getElementById("acidTimer");
        const skillMessage = document.getElementById("skillMessage");

        function updateSkillUI() {
            drawSkillTimer(molotovCanvas, "molotov", molotovIcon);
            drawSkillTimer(acidCanvas, "acid", acidIcon);
        }

        function drawSkillTimer(timerCanvas, skillName, icon) {
            if (!skillDefs[skillName]) return;
            const tc = timerCanvas.getContext("2d");
            const w = timerCanvas.width;
            const h = timerCanvas.height;
            const def = skillDefs[skillName];
            if (!def) return;

            const now = performance.now();
            const elapsed = now - activeSkills[skillName].cooldownStart;
            const progress = Math.min(elapsed / def.cooldown, 1); // 0 = just used, 1 = ready
            const ready = progress >= 1;

            tc.clearRect(0, 0, w, h);

            // Draw icon
            tc.drawImage(icon, 0, 0, w, h);

            // Dark overlay that shrinks downward as cooldown completes
            if (!ready) {
                const overlayH = h * (1 - progress);
                tc.fillStyle = "rgba(0,0,0,0.65)";
                tc.fillRect(0, 0, w, overlayH);

                // Cooldown text
                const remaining = ((def.cooldown - elapsed) / 1000).toFixed(1);
                tc.fillStyle = "#fff";
                tc.font = "bold 13px Arial";
                tc.textAlign = "center";
                tc.fillText(remaining + "s", w / 2, h / 2);
            } else {
                // Ready glow border
                tc.strokeStyle = pendingSkill === skillName ? "#fff" : "#ffd700";
                tc.lineWidth = 3;
                tc.strokeRect(1, 1, w - 2, h - 2);

                tc.fillStyle = pendingSkill === skillName ? "#fff" : "#ffd700";
                tc.font = "bold 12px Arial";
                tc.textAlign = "center";

            }
        }

        // ─── GAME LOOP ────────────────────────────────────────────────────────────────
        function gameLoop(timestamp) {
            const dt = lastFrameTime === null ? 1 : Math.min((timestamp - lastFrameTime) / (1000 / 60), 3);
            lastFrameTime = timestamp;

            ctx.save();
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            applyHexMask();

            if (gameOver || gameWon) {
                drawGrid();
                drawFence();
                ctx.restore();
                if (gameOver) drawGameOver();
                else drawGameWon();
                return;
            }

            updateWaves(dt);
            updateEnemies(dt);
            updateTowers(dt);
            updateBullets(dt);
            updateSplashes();
            updateSporeClouds();
            updateProjectiles();
            updateFloatingNumbers();
            updateDropAnimations();

            drawGrid();
            drawTileIDs();
            drawElias();
            drawFence();
            drawSporeClouds();
            drawTowers();
            drawUpgradeIndicators();
            drawSplashes();
            drawBullets();
            drawProjectiles();
            drawEnemies();
            drawMenu();
            drawFloatingNumbers();

            ctx.restore();
            updateUI();
            drawDropAnimations();
            if (Object.keys(skillDefs).length > 0) {
                updateSkillUI();
            }
            animationFrameId = requestAnimationFrame(gameLoop);
        }

        // Show loading screen then start
        const loadingCtx = canvas.getContext("2d");
        loadingCtx.fillStyle = "#1a2a1a";
        loadingCtx.fillRect(0, 0, canvas.width, canvas.height);
        loadingCtx.fillStyle = "#f0f0d8";
        loadingCtx.font = "bold 16px Arial";
        loadingCtx.textAlign = "center";
        loadingCtx.fillText("Loading level data...", canvas.width / 2, canvas.height / 2);

       loadLevelData().then(success => {
            if (success) {
                initFarmPositions();
                updateUI();
                showFarm(); // ← start on farm instead of gameLoop()
            }
        });
        
