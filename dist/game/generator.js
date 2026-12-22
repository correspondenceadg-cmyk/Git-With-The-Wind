"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateVault = generateVault;
// generateVault(42) -> { vaultMoney: ~620k, corruptGuards: 1, alarmDoors: 2 }
// generateVault(42) -> same, always
function generateVault(seed) {
    const rng = mulberry32(seed);
    const kind = ['bank', 'museum', 'casino'][Math.floor(rng() * 3)];
    let vaultMoney = Math.floor(rng() * 500_000) + 500_000;
    const corruptGuards = Math.floor(rng() * 3);
    let alarmDoors = Math.floor(rng() * 3) + 1;
    if (kind === 'museum') {
        vaultMoney = Math.round(vaultMoney * 1.2);
        alarmDoors = Math.min(3, alarmDoors + 1);
    }
    if (kind === 'casino') {
        vaultMoney = Math.round(vaultMoney * 0.7);
        alarmDoors = Math.max(1, alarmDoors - 1);
    }
    return { vaultMoney, corruptGuards, alarmDoors, kind };
}
// mulberry32 — compact seeded PRNG so every issue is replayable
function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
        t = (t + 0x6d2b79f5) >>> 0;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
