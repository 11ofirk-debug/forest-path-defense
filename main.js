import { loadLevelData } from './data.js';
import { startFarm, stopFarm } from './farm.js';
import { startIncursion, updateUI } from './game.js';

const gameScreen = document.getElementById("gameScreen");
const farmScreen = document.getElementById("farmScreen");
const canvas    = document.getElementById("gameCanvas");

let currentScreen = "farm";

function fadeTransition(callback) {
    const overlay = document.createElement("div");
    overlay.style.cssText = `
        position: fixed;
        top: 0; left: 0;
        width: 100%; height: 100%;
        background: #000;
        opacity: 0;
        transition: opacity 0.4s;
        z-index: 9999;
        pointer-events: none;
    `;
    document.body.appendChild(overlay);

    requestAnimationFrame(() => {
        overlay.style.opacity = "1";
        setTimeout(() => {
            callback();
            overlay.style.opacity = "0";
            setTimeout(() => {
                document.body.removeChild(overlay);
            }, 400);
        }, 400);
    });
}

export function showFarm() {
    fadeTransition(() => {
        currentScreen = "farm";
        gameScreen.style.display = "none";
        farmScreen.style.display = "block";
        startFarm(handleDefend);
    });
}

export function showGame() {
    fadeTransition(() => {
        currentScreen = "game";
        stopFarm();
        farmScreen.style.display = "none";
        gameScreen.style.display = "block";
    });
}

function handleDefend(fieldKey, incursionKey) {
    showGame();
    startIncursion(fieldKey, incursionKey);
}

// Loading screen
const loadingCtx = canvas.getContext("2d");
loadingCtx.fillStyle = "#1a2a1a";
loadingCtx.fillRect(0, 0, canvas.width, canvas.height);
loadingCtx.fillStyle = "#f0f0d8";
loadingCtx.font = "bold 16px Arial";
loadingCtx.textAlign = "center";
loadingCtx.fillText("Loading level data...", canvas.width / 2, canvas.height / 2);

loadLevelData().then(success => {
    if (success) {
        updateUI();
        showFarm();
    }
});
