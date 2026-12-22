"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveStatus = resolveStatus;
exports.resolveHelp = resolveHelp;
exports.resolveHack = resolveHack;
exports.resolveBribe = resolveBribe;
exports.resolveCrack = resolveCrack;
exports.resolveEscape = resolveEscape;
exports.resolveCrew = resolveCrew;
exports.resolveStart = resolveStart;
const mechanics_1 = require("./mechanics");
// status
function resolveStatus(state, _command) {
    return {
        success: true,
        advanceTurn: false,
        heatDelta: 0,
        moneyDelta: 0,
        message: `PHASE: ${state.phase.toUpperCase()} | HEAT: ${state.heat}/100 | LOOT: $${state.money.toLocaleString()} | BF: ${state.resources.brute_force} | KEYS: ${state.resources.skeleton_keys}`,
    };
}
function resolveHelp(_state, _command) {
    return {
        success: true,
        advanceTurn: false,
        heatDelta: 0,
        moneyDelta: 0,
        message: [
            '**HEIST COMMANDS**',
            '`/heist start` or `/heist start --hard` — begin a heist in this issue.',
            '`/heist status` — phase, heat, loot, BF, keys.',
            '`/heist hack <cctv|alarm|power|server|supply|keycard>` — 1 BF. 80%: -5 heat. 20%: +10 heat.',
            '`/heist crack <safe|mainframe|terminal>` — 1 BF. Loot or alarm.',
            '`/heist bribe <guard|insider>` — money or 1 key.',
            '`/heist escape` — end the heist and bank your loot.',
            '`/heist help` — this list.',
        ].join('\n'),
    };
}
// random events
// 10% Blackout, 10% Police, 5% Lucky Break
function triggerRandomEvent(state, baseResult) {
    const roll = (state.turn * 1337) % 100;
    if (roll < 10) {
        baseResult.heatDelta -= 10;
        baseResult.message += ' [EVENT: A sudden blackout masks your presence. -10 Heat.]';
    }
    else if (roll < 20) {
        baseResult.heatDelta += 15;
        baseResult.message += ' [EVENT: A police patrol sweeps the block. +15 Heat.]';
    }
    else if (roll < 25) {
        baseResult.bruteForceDelta = (baseResult.bruteForceDelta ?? 0) + 1;
        baseResult.message += ' [EVENT: You find a discarded brute-force charge.]';
    }
    return baseResult;
}
// hack
function resolveHack(state, command) {
    if (!command.target) {
        return { success: false, heatDelta: 5, moneyDelta: 0, message: 'No target specified.' };
    }
    const target = command.target.toLowerCase();
    if (target === 'supply') {
        return {
            success: true,
            heatDelta: 10,
            moneyDelta: 0,
            bruteForceDelta: 2,
            message: 'A supply crate falls off a truck. Two brute-force charges recovered.',
        };
    }
    if (target === 'keycard' || target === 'keyring') {
        return {
            success: true,
            heatDelta: 15,
            moneyDelta: 0,
            skeletonKeysDelta: 1,
            message: 'An IT guy owes you a favor. One keycard cloned.',
        };
    }
    if (state.resources.brute_force < 1) {
        return {
            success: false,
            heatDelta: 10,
            moneyDelta: 0,
            message: `Brute force exhausted. Try /heist hack supply.`,
        };
    }
    const roll = (state.turn * 7919) % 100;
    let result;
    if (roll < 80) {
        result = {
            success: true,
            heatDelta: -5,
            moneyDelta: 0,
            bruteForceDelta: -1,
            message: `Accessing ${target}... BYPASSING ENCRYPTION... SUCCESS.`,
        };
    }
    else {
        result = {
            success: false,
            heatDelta: 10,
            moneyDelta: 0,
            bruteForceDelta: -1,
            message: `Accessing ${target}... FIREWALL HARDENS. Charge spent.`,
        };
    }
    return triggerRandomEvent(state, result);
}
// bribe
function resolveBribe(state, command) {
    if (!command.target) {
        return { success: false, heatDelta: 5, moneyDelta: 0, message: 'No contact specified.' };
    }
    const target = command.target.toLowerCase();
    if (target === 'insider') {
        if (state.phase === 'getaway') {
            return { success: false, heatDelta: 0, moneyDelta: 0, message: 'The insider has no further doors to open.' };
        }
        if (state.resources.skeleton_keys < 1) {
            return { success: false, heatDelta: 5, moneyDelta: 0, message: 'No skeleton key to spend. Try /heist hack keyring.' };
        }
        const roll = (state.turn * 4259) % 100;
        if (roll < 15) {
            return {
                success: false,
                heatDelta: 10,
                moneyDelta: 0,
                skeletonKeysDelta: -1,
                message: 'The insider is a double agent. Key burned, no door opened.',
            };
        }
        const nextPhase = state.phase === 'infiltration' ? 'vault' : 'getaway';
        return {
            success: true,
            heatDelta: 0,
            moneyDelta: 0,
            skeletonKeysDelta: -1,
            phaseChange: nextPhase,
            unlockVault: nextPhase === 'vault',
            message: nextPhase === 'vault' ? 'Insider swipes you into the vault chamber.' : 'Insider routes you to the service exit. Phase: getaway.',
        };
    }
    if (target === 'guard') {
        if (state.phase === 'getaway') {
            return { success: false, heatDelta: 0, moneyDelta: 0, message: 'No guards between you and the exit. Try /heist escape.' };
        }
        const cost = Math.floor(50_000 * (1 + state.layout.corruptGuards * 0.5));
        if (state.money < cost) {
            return { success: false, heatDelta: 10, moneyDelta: 0, message: `Cannot afford the guard. Need $${cost.toLocaleString()}, have $${state.money.toLocaleString()}.` };
        }
        return {
            success: true,
            heatDelta: -10,
            moneyDelta: -cost,
            message: `Guard looks the other way. Paid $${cost.toLocaleString()}.`,
        };
    }
    return { success: false, heatDelta: 5, moneyDelta: 0, message: `Unknown contact: ${target}.` };
}
// crack
function resolveCrack(state, command) {
    if (!command.target) {
        return { success: false, heatDelta: 5, moneyDelta: 0, message: 'No target specified.' };
    }
    const target = command.target.toLowerCase();
    if (state.resources.brute_force < 1) {
        return { success: false, heatDelta: 10, moneyDelta: 0, message: `Brute force exhausted. Try /heist hack supply.` };
    }
    const roll = (state.turn * 7919) % 100;
    const alarmChance = 30 + state.layout.alarmDoors * 10;
    let result;
    if (roll < alarmChance) {
        result = {
            success: false,
            heatDelta: 20,
            moneyDelta: 0,
            bruteForceDelta: -1,
            message: '01101000 01100101 01101100 01110000 — POLICE DISPATCHED.',
        };
    }
    else {
        result = {
            success: true,
            heatDelta: 5,
            moneyDelta: Math.floor(state.layout.vaultMoney / (state.layout.kind === 'casino' ? 2 : state.layout.kind === 'museum' ? 4 : 3)),
            bruteForceDelta: -1,
            message: `${target} cracked. Loot secured.`,
        };
    }
    return triggerRandomEvent(state, result);
}
// escape
function resolveEscape(state, _command) {
    const threshold = (0, mechanics_1.escapeThreshold)(state.difficulty);
    const hasLoot = state.money >= threshold;
    const inGetaway = state.phase === 'getaway';
    const isMessy = state.heat >= 50;
    let message;
    if (!hasLoot || !inGetaway) {
        message = `You slip away with $${state.money.toLocaleString()}. Wimpy escape. The crew will remember this.`;
    }
    else if (isMessy) {
        message = `You made it out with $${state.money.toLocaleString()}, but the sirens are deafening. Messy escape.`;
    }
    else {
        message = `Clean getaway. The wind is with you.`;
    }
    const badges = [];
    if (state.heat < 20)
        badges.push('Ghost');
    if (state.turn <= 8)
        badges.push('Speedrunner');
    if (state.difficulty === 'hard')
        badges.push('Hard Case');
    if (badges.length)
        message += ` 🏅 ${badges.join(' · ')}`;
    return {
        success: true,
        heatDelta: 0,
        moneyDelta: 0,
        escapeVault: true,
        message,
    };
}
// crew
function resolveCrew(state) {
    const crew = Object.entries(state.crew ?? {}).sort((x, y) => y[1] - x[1]);
    const list = crew.length ? crew.map(([name, n]) => `@${name} (${n})`).join(' · ') : 'nobody yet';
    return {
        success: true,
        advanceTurn: false,
        heatDelta: 0,
        moneyDelta: 0,
        message: `CREW: ${list}`,
    };
}
// start
function resolveStart(state, command) {
    if (state.turn > 1) {
        return { success: false, heatDelta: 0, moneyDelta: 0, message: 'Heist already in progress.' };
    }
    const hard = command.flags.includes('--hard');
    return {
        success: true,
        heatDelta: hard ? 25 : 0,
        moneyDelta: 0,
        bruteForceDelta: 6,
        skeletonKeysDelta: 3,
        difficulty: hard ? 'hard' : 'normal',
        message: hard ? 'HARD MODE. 6 BF, 3 keys. Escape goal drops to $750k. +25 heat.' : 'Heist online. 6 BF, 3 keys.',
    };
}
