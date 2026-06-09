import {
    resources, workshopDefs, fieldDefs, canAfford, spendResources, resourceIcons,
    fenceImage, farmhouseImage, roperyImage, goatImage
} from './data.js';

import {
    hexToPixel, hexCorners, isInHexGrid,
    GRID_ROWS, GRID_COLS, HEX_SIZE,
    updateUI
} from './game.js';

// ─── DOM ──────────────────────────────────────────────────────────────────────
const farmCanvas = document.getElementById("farmCanvas");
const farmCtx = farmCanvas.getContext("2d");

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const ROPERY_W = 70;
const ROPERY_H = 70;
const GOAT_W = 70;
const GOAT_H = 70;
const FARMHOUSE_X = 400;
const FARMHOUSE_Y = 200;
const FARMHOUSE_W = 100;
const FARMHOUSE_H = 100;
const TIER_HEX_COLORS = ["", "", "#4fc94f", "#4a8fff", "#c04aff", "#ffd700"];

// Grid tiles at the 6 edges of the hex field (verified in-grid at distance 7–8 from center)
const DIRECTION_TILES = {
    n:  [10, 1],
    ne: [16, 4],
    se: [16, 12],
    s:  [10, 15],
    sw: [4,  12],
    nw: [4,  4]
};

// Computed lazily in startFarm (hexToPixel depends on game.js constants)
let ROPERY_X, ROPERY_Y;
let GOAT_X, GOAT_Y;
let fieldPositions = {}; // { fieldKey: { x, y, name, unlocked, defaultIncursion } }

// ─── STATE ────────────────────────────────────────────────────────────────────
const workshops = {
    ropery: { type: "ropery", tier: 2, productionStart: null, stored: 0 },
    goat:   { type: "goat",   tier: 1, productionStart: null, stored: 0 }
};
let farmAnimationId = null;
let farmActiveMenu = null;
let _onDefend = null;

// ─── FARM LOOP ────────────────────────────────────────────────────────────────
function farmLoop() {
    updateFarm();
    drawFarmScreen();
    farmAnimationId = requestAnimationFrame(farmLoop);
}

// ─── PUBLIC API ───────────────────────────────────────────────────────────────
export function startFarm(onDefend) {
    _onDefend = onDefend;

    // Tile positions are computed here (runtime) to avoid top-level circular dep
    fieldPositions = {};
    for (const [key, field] of Object.entries(fieldDefs)) {
        const dir = field.direction.toLowerCase();
        const tile = DIRECTION_TILES[dir];
        if (!tile) continue;
        const { x, y } = hexToPixel(tile[0], tile[1]);
        fieldPositions[key] = { x, y, name: field.name, unlocked: field.unlocked, defaultIncursion: field.defaultIncursion };
    }

    const _roperyTile = hexToPixel(280 % GRID_COLS, Math.floor(280 / GRID_COLS));
    ROPERY_X = _roperyTile.x;
    ROPERY_Y = _roperyTile.y + ROPERY_H / 2;

    const _goatTile = hexToPixel(265 % GRID_COLS, Math.floor(265 / GRID_COLS));
    GOAT_X = _goatTile.x;
    GOAT_Y = _goatTile.y + GOAT_H / 2;

    cancelAnimationFrame(farmAnimationId);
    farmLoop();
    updateFarmUI();
}

export function stopFarm() {
    cancelAnimationFrame(farmAnimationId);
}

// ─── FARM CANVAS CLICK ────────────────────────────────────────────────────────
farmCanvas.addEventListener("click", (event) => {
    const rect = farmCanvas.getBoundingClientRect();
    const scaleX = farmCanvas.width / rect.width;
    const scaleY = farmCanvas.height / rect.height;
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleY;

    // Ropery — check open menu first (it floats above the building)
    if (farmActiveMenu && farmActiveMenu.type === "ropery") {
        const ropery = workshops.ropery;
        if (!workshopDefs["ropery"]) { farmActiveMenu = null; return; }
        const maxTier = workshopDefs["ropery"].maxTier;
        const isMaxTier = ropery.tier >= maxTier;
        const menuW = 160;
        const menuH = isMaxTier ? 80 : 120;
        const menuX = ROPERY_X - menuW / 2;
        const menuY = ROPERY_Y - ROPERY_H - menuH - 10;

        if (px >= menuX && px <= menuX + menuW &&
            py >= menuY && py <= menuY + menuH) {
            const relY = py - menuY;
            if (!isMaxTier && relY > 30 && relY < 95) {
                const nextDef = workshopDefs["ropery"][ropery.tier + 1];
                if (canAfford(nextDef.cost)) {
                    spendResources(nextDef.cost);
                    ropery.tier++;
                    ropery.productionStart = performance.now();
                    updateFarmUI();
                    updateUI();
                }
            }
            farmActiveMenu = null;
            return;
        }
    }

    // Ropery building / hex ring click
    const _roperyCx = ROPERY_X;
    const _roperyCy = ROPERY_Y - ROPERY_H / 2;
    const _inRoperyBuilding = px >= ROPERY_X - ROPERY_W / 2 && px <= ROPERY_X + ROPERY_W / 2 &&
                              py >= ROPERY_Y - ROPERY_H && py <= ROPERY_Y + 30;
    const _inRoperyHex = workshops.ropery.tier >= 2 &&
                         Math.hypot(px - _roperyCx, py - _roperyCy) <= 46;
    if (_inRoperyBuilding || _inRoperyHex) {
        const ropery = workshops.ropery;
        if (ropery.stored > 0) {
            resources.rope += ropery.stored;
            ropery.stored = 0;
            updateFarmUI();
            updateUI();
            farmActiveMenu = null;
            return;
        }
        farmActiveMenu = { type: "ropery" };
        return;
    }

    // Goat — check open menu first
    if (farmActiveMenu && farmActiveMenu.type === "goat") {
        const goat = workshops.goat;
        if (!workshopDefs["goat"]) { farmActiveMenu = null; return; }
        const maxTier = workshopDefs["goat"].maxTier;
        const isMaxTier = goat.tier >= maxTier;
        const menuW = 160;
        const menuH = isMaxTier ? 80 : 120;
        const menuX = GOAT_X - menuW / 2;
        const menuY = GOAT_Y - GOAT_H - menuH - 10;

        if (px >= menuX && px <= menuX + menuW &&
            py >= menuY && py <= menuY + menuH) {
            const relY = py - menuY;
            if (!isMaxTier && relY > 30 && relY < 95) {
                const nextDef = workshopDefs["goat"][goat.tier + 1];
                if (canAfford(nextDef.cost)) {
                    spendResources(nextDef.cost);
                    goat.tier++;
                    goat.productionStart = performance.now();
                    updateFarmUI();
                    updateUI();
                }
            }
            farmActiveMenu = null;
            return;
        }
    }

    // Goat building click
    const _goatCx = GOAT_X;
    const _goatCy = GOAT_Y - GOAT_H / 2;
    const _inGoatBuilding = px >= GOAT_X - GOAT_W / 2 && px <= GOAT_X + GOAT_W / 2 &&
                            py >= GOAT_Y - GOAT_H && py <= GOAT_Y + 30;
    const _inGoatHex = workshops.goat.tier >= 2 &&
                       Math.hypot(px - _goatCx, py - _goatCy) <= 46;
    if (_inGoatBuilding || _inGoatHex) {
        const goat = workshops.goat;
        if (goat.stored > 0) {
            resources.milk += goat.stored;
            goat.stored = 0;
            updateFarmUI();
            updateUI();
            farmActiveMenu = null;
            return;
        }
        farmActiveMenu = { type: "goat" };
        return;
    }

    // Click outside menu — close it
    if (farmActiveMenu) {
        farmActiveMenu = null;
        return;
    }

    // Field fence clicks
    for (const [key, pos] of Object.entries(fieldPositions)) {
        if (!pos.unlocked) continue;
        if (px >= pos.x - 30 && px <= pos.x + 30 && py >= pos.y - 60 && py <= pos.y + 14) {
            if (_onDefend) _onDefend(key, pos.defaultIncursion);
            return;
        }
    }
});

// ─── FARM UPDATE ──────────────────────────────────────────────────────────────
function updateWorkshop(key) {
    const now = performance.now();
    const w = workshops[key];
    const def = workshopDefs[key] ? workshopDefs[key][w.tier] : null;
    if (!def) return;
    if (w.productionStart === null) {
        w.productionStart = now;
    } else {
        const elapsed = now - w.productionStart;
        if (elapsed >= def.productionTime * 1000) {
            w.stored += def.productAmount;
            w.productionStart = now;
        }
    }
}

function updateFarm() {
    updateWorkshop("ropery");
    updateWorkshop("goat");
}

function updateFarmUI() {
    document.getElementById("farm-gold").innerText  = resources.gold;
    document.getElementById("farm-rock").innerText  = resources.rock;
    document.getElementById("farm-wood").innerText  = resources.wood;
    document.getElementById("farm-rope").innerText  = resources.rope;
    document.getElementById("farm-steel").innerText = resources.steel;
    document.getElementById("farm-milk").innerText  = resources.milk;
}

// ─── FARM DRAW ────────────────────────────────────────────────────────────────
function drawFarmScreen() {
    farmCtx.clearRect(0, 0, farmCanvas.width, farmCanvas.height);

    // Background (outside the hex grid)
    farmCtx.fillStyle = "#1f2f1f";
    farmCtx.fillRect(0, 0, farmCanvas.width, farmCanvas.height);

    // Hex grid — same shape and size as the game grid
    for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
            if (!isInHexGrid(col, row)) continue;
            const { x, y } = hexToPixel(col, row);
            const corners = hexCorners(x, y);
            farmCtx.beginPath();
            farmCtx.moveTo(corners[0].x, corners[0].y);
            for (let i = 1; i < 6; i++) farmCtx.lineTo(corners[i].x, corners[i].y);
            farmCtx.closePath();
            farmCtx.fillStyle = "#355e3b";
            farmCtx.fill();
            farmCtx.strokeStyle = "#ffffff11";
            farmCtx.lineWidth = 1;
            farmCtx.stroke();
        }
    }

    // Farmhouse
    farmCtx.drawImage(farmhouseImage,
        FARMHOUSE_X - FARMHOUSE_W / 2,
        FARMHOUSE_Y - FARMHOUSE_H,
        FARMHOUSE_W, FARMHOUSE_H);

    drawFieldFences();

    // Workshops
    drawRopery();
    drawGoat();
    drawFarmMenu();

    updateFarmUI();
}

function drawFieldFences() {
    for (const [key, pos] of Object.entries(fieldPositions)) {
        farmCtx.save();
        if (pos.unlocked) {
            // Gold glow ring so it reads as clickable
            farmCtx.beginPath();
            farmCtx.arc(pos.x, pos.y - 28, 34, 0, Math.PI * 2);
            farmCtx.strokeStyle = "#ffd700";
            farmCtx.lineWidth = 2;
            farmCtx.stroke();
            farmCtx.drawImage(fenceImage, pos.x - 30, pos.y - 60, 60, 60);
            farmCtx.fillStyle = "#f0f0d8";
            farmCtx.font = "bold 12px Arial";
            farmCtx.textAlign = "center";
            farmCtx.fillText(pos.name, pos.x, pos.y + 14);
        } else {
            farmCtx.globalAlpha = 0.4;
            farmCtx.drawImage(fenceImage, pos.x - 30, pos.y - 60, 60, 60);
            farmCtx.globalAlpha = 1;
            farmCtx.fillStyle = "#666";
            farmCtx.font = "bold 12px Arial";
            farmCtx.textAlign = "center";
            farmCtx.fillText(pos.name, pos.x, pos.y + 14);
            farmCtx.fillStyle = "#555";
            farmCtx.font = "11px Arial";
            farmCtx.fillText("🔒", pos.x, pos.y - 62);
        }
        farmCtx.restore();
    }
}

function drawFarmMenu() {
    if (!farmActiveMenu) return;

    if (farmActiveMenu.type === "ropery") {
        const ropery = workshops.ropery;
        if (!workshopDefs["ropery"]) return;
        const maxTier = workshopDefs["ropery"].maxTier;
        const isMaxTier = ropery.tier >= maxTier;
        const nextDef = !isMaxTier ? workshopDefs["ropery"][ropery.tier + 1] : null;
        const canUpgrade = !isMaxTier && canAfford(nextDef.cost);

        const menuW = 160;
        const menuH = isMaxTier ? 80 : 120;
        const menuX = ROPERY_X - menuW / 2;
        const menuY = ROPERY_Y - ROPERY_H - menuH - 10;

        // Background
        farmCtx.fillStyle = "#1a2a1a";
        farmCtx.strokeStyle = "#8b6f47";
        farmCtx.lineWidth = 2;
        farmCtx.beginPath();
        farmCtx.roundRect(menuX, menuY, menuW, menuH, 6);
        farmCtx.fill();
        farmCtx.stroke();

        farmCtx.font = "bold 11px Arial";
        farmCtx.textAlign = "left";

        // Row 1: info
        farmCtx.fillStyle = "#aaa";
        const def = workshopDefs["ropery"][ropery.tier];
        farmCtx.fillText(`Ropery T${ropery.tier}  +${def.productAmount} rope/${def.productionTime}s`,
            menuX + 10, menuY + 20);

        // Divider
        farmCtx.strokeStyle = "#444";
        farmCtx.lineWidth = 1;
        farmCtx.beginPath();
        farmCtx.moveTo(menuX + 8, menuY + 28);
        farmCtx.lineTo(menuX + menuW - 8, menuY + 28);
        farmCtx.stroke();

        if (isMaxTier) {
            farmCtx.fillStyle = "#555";
            farmCtx.fillText("⬆ Max tier", menuX + 10, menuY + 50);
        } else {
            farmCtx.fillStyle = canUpgrade ? "#f0f0d8" : "#888";
            farmCtx.fillText(`⬆ T${ropery.tier + 1}`, menuX + 10, menuY + 50);
            drawFarmCostList(nextDef.cost, menuX + 10, menuY + 65);
            farmCtx.font = "10px Arial";
            farmCtx.fillStyle = "#80ff40";
            farmCtx.fillText(`+${nextDef.productAmount} rope/${nextDef.productionTime}s`,
                menuX + 10, menuY + 85);
            farmCtx.font = "bold 11px Arial";

            farmCtx.strokeStyle = "#444";
            farmCtx.lineWidth = 1;
            farmCtx.beginPath();
            farmCtx.moveTo(menuX + 8, menuY + 93);
            farmCtx.lineTo(menuX + menuW - 8, menuY + 93);
            farmCtx.stroke();

            farmCtx.fillStyle = "#aaa";
            farmCtx.fillText("Click building to collect", menuX + 10, menuY + 110);
        }
    }

    if (farmActiveMenu.type === "goat") {
        const goat = workshops.goat;
        if (!workshopDefs["goat"]) return;
        const maxTier = workshopDefs["goat"].maxTier;
        const isMaxTier = goat.tier >= maxTier;
        const nextDef = !isMaxTier ? workshopDefs["goat"][goat.tier + 1] : null;
        const canUpgrade = !isMaxTier && canAfford(nextDef.cost);
        const def = workshopDefs["goat"][goat.tier];

        const menuW = 160;
        const menuH = isMaxTier ? 80 : 120;
        const menuX = GOAT_X - menuW / 2;
        const menuY = GOAT_Y - GOAT_H - menuH - 10;

        farmCtx.fillStyle = "#1a2a1a";
        farmCtx.strokeStyle = "#8b6f47";
        farmCtx.lineWidth = 2;
        farmCtx.beginPath();
        farmCtx.roundRect(menuX, menuY, menuW, menuH, 6);
        farmCtx.fill();
        farmCtx.stroke();

        farmCtx.font = "bold 11px Arial";
        farmCtx.textAlign = "left";
        farmCtx.fillStyle = "#aaa";
        farmCtx.fillText(`Goat T${goat.tier}  +${def.productAmount} milk/${def.productionTime}s`,
            menuX + 10, menuY + 20);

        farmCtx.strokeStyle = "#444";
        farmCtx.lineWidth = 1;
        farmCtx.beginPath();
        farmCtx.moveTo(menuX + 8, menuY + 28);
        farmCtx.lineTo(menuX + menuW - 8, menuY + 28);
        farmCtx.stroke();

        if (isMaxTier) {
            farmCtx.fillStyle = "#555";
            farmCtx.fillText("⬆ Max tier", menuX + 10, menuY + 50);
        } else {
            farmCtx.fillStyle = canUpgrade ? "#f0f0d8" : "#888";
            farmCtx.fillText(`⬆ T${goat.tier + 1}`, menuX + 10, menuY + 50);
            drawFarmCostList(nextDef.cost, menuX + 10, menuY + 65);
            farmCtx.font = "10px Arial";
            farmCtx.fillStyle = "#80ff40";
            farmCtx.fillText(`+${nextDef.productAmount} milk/${nextDef.productionTime}s`,
                menuX + 10, menuY + 85);
            farmCtx.font = "bold 11px Arial";
            farmCtx.strokeStyle = "#444";
            farmCtx.lineWidth = 1;
            farmCtx.beginPath();
            farmCtx.moveTo(menuX + 8, menuY + 93);
            farmCtx.lineTo(menuX + menuW - 8, menuY + 93);
            farmCtx.stroke();
            farmCtx.fillStyle = "#aaa";
            farmCtx.fillText("Click building to collect", menuX + 10, menuY + 110);
        }
    }
}

function drawFarmCostList(cost, x, y) {
    let offsetX = 0;
    for (let [resource, amount] of Object.entries(cost)) {
        const canPay = (resources[resource] || 0) >= amount;
        const icon = resourceIcons[resource];
        if (icon) {
            farmCtx.drawImage(icon, x + offsetX, y - 10, 14, 14);
            offsetX += 16;
        }
        farmCtx.fillStyle = canPay ? "#80ff40" : "#ff4444";
        farmCtx.font = "10px Arial";
        farmCtx.textAlign = "left";
        farmCtx.fillText(`${amount}`, x + offsetX, y);
        offsetX += 20;
    }
}

function drawRopery() {
    const now = performance.now();
    const ropery = workshops.ropery;
    const def = workshopDefs["ropery"] ? workshopDefs["ropery"][ropery.tier] : null;

    // Tier hex ring (tier 2+)
    if (ropery.tier >= 2) {
        const cx = ROPERY_X;
        const cy = ROPERY_Y - ROPERY_H / 2;
        const r = 46;
        const color = TIER_HEX_COLORS[ropery.tier] || "#ffd700";
        farmCtx.beginPath();
        for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i - Math.PI / 6;
            const hx = cx + r * Math.cos(angle);
            const hy = cy + r * Math.sin(angle);
            i === 0 ? farmCtx.moveTo(hx, hy) : farmCtx.lineTo(hx, hy);
        }
        farmCtx.closePath();
        farmCtx.fillStyle = color + "22";
        farmCtx.fill();
        farmCtx.strokeStyle = color;
        farmCtx.lineWidth = 2.5;
        farmCtx.stroke();

        farmCtx.font = "bold 13px Arial";
        farmCtx.textAlign = "center";
        farmCtx.textBaseline = "middle";
        farmCtx.fillStyle = color;
        farmCtx.fillText(ropery.tier, cx, cy + r * 0.62);
        farmCtx.textBaseline = "alphabetic";
    }

    // Building sprite
    farmCtx.drawImage(roperyImage,
        ROPERY_X - ROPERY_W / 2,
        ROPERY_Y - ROPERY_H,
        ROPERY_W, ROPERY_H);

    // Label
    farmCtx.fillStyle = "#f0f0d8";
    farmCtx.font = "bold 11px Arial";
    farmCtx.textAlign = "center";
    farmCtx.fillText("Ropery", ROPERY_X, ROPERY_Y + 14);

    if (!def) return;

    // Progress bar
    const barW = 70;
    const barH = 6;
    const barX = ROPERY_X - barW / 2;
    const barY = ROPERY_Y + 20;

    let progress = 0;
    if (ropery.productionStart !== null) {
        const elapsed = now - ropery.productionStart;
        progress = Math.min(elapsed / (def.productionTime * 1000), 1);
    }

    farmCtx.fillStyle = "#333";
    farmCtx.fillRect(barX, barY, barW, barH);
    farmCtx.fillStyle = "#80ff40";
    farmCtx.fillRect(barX, barY, barW * progress, barH);
    farmCtx.strokeStyle = "#555";
    farmCtx.lineWidth = 1;
    farmCtx.strokeRect(barX, barY, barW, barH);

    if (ropery.stored > 0) {
        farmCtx.fillStyle = "#ffd700";
        farmCtx.font = "bold 12px Arial";
        farmCtx.textAlign = "center";
        farmCtx.fillText(`🧵 ${ropery.stored}`, ROPERY_X, barY + 20);
    }
}

function drawGoat() {
    const now = performance.now();
    const goat = workshops.goat;
    const def = workshopDefs["goat"] ? workshopDefs["goat"][goat.tier] : null;

    // Tier hex ring (tier 2+)
    if (goat.tier >= 2) {
        const cx = GOAT_X;
        const cy = GOAT_Y - GOAT_H / 2;
        const r = 46;
        const color = TIER_HEX_COLORS[goat.tier] || "#ffd700";
        farmCtx.beginPath();
        for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i - Math.PI / 6;
            const hx = cx + r * Math.cos(angle);
            const hy = cy + r * Math.sin(angle);
            i === 0 ? farmCtx.moveTo(hx, hy) : farmCtx.lineTo(hx, hy);
        }
        farmCtx.closePath();
        farmCtx.fillStyle = color + "22";
        farmCtx.fill();
        farmCtx.strokeStyle = color;
        farmCtx.lineWidth = 2.5;
        farmCtx.stroke();
        farmCtx.font = "bold 13px Arial";
        farmCtx.textAlign = "center";
        farmCtx.textBaseline = "middle";
        farmCtx.fillStyle = color;
        farmCtx.fillText(goat.tier, cx, cy + r * 0.62);
        farmCtx.textBaseline = "alphabetic";
    }

    // Sprite
    farmCtx.drawImage(goatImage,
        GOAT_X - GOAT_W / 2,
        GOAT_Y - GOAT_H,
        GOAT_W, GOAT_H);

    // Label
    farmCtx.fillStyle = "#f0f0d8";
    farmCtx.font = "bold 11px Arial";
    farmCtx.textAlign = "center";
    farmCtx.fillText("Goat", GOAT_X, GOAT_Y + 14);

    if (!def) return;

    // Progress bar
    const barW = 70;
    const barH = 6;
    const barX = GOAT_X - barW / 2;
    const barY = GOAT_Y + 20;
    let progress = 0;
    if (goat.productionStart !== null) {
        const elapsed = now - goat.productionStart;
        progress = Math.min(elapsed / (def.productionTime * 1000), 1);
    }
    farmCtx.fillStyle = "#333";
    farmCtx.fillRect(barX, barY, barW, barH);
    farmCtx.fillStyle = "#80d4ff";
    farmCtx.fillRect(barX, barY, barW * progress, barH);
    farmCtx.strokeStyle = "#555";
    farmCtx.lineWidth = 1;
    farmCtx.strokeRect(barX, barY, barW, barH);

    if (goat.stored > 0) {
        farmCtx.fillStyle = "#ffd700";
        farmCtx.font = "bold 12px Arial";
        farmCtx.textAlign = "center";
        farmCtx.fillText(`🥛 ${goat.stored}`, GOAT_X, barY + 20);
    }
}
