"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseState = parseState;
exports.serializeState = serializeState;
exports.replaceState = replaceState;
const crypto_1 = require("crypto");
const types_1 = require("../types");
// Markers
const STATE_START = '<!-- HEIST_STATE_START -->';
const STATE_END = '<!-- HEIST_STATE_END -->';
const SECRET = process.env.HEIST_SECRET ?? 'insecure-fallback-secret';
// Signing
function sign(payload) {
    return (0, crypto_1.createHmac)('sha256', SECRET).update(payload).digest('hex');
}
// Parse
// parseState("...<!-- HEIST_STATE_START --><sig>.<json><!-- HEIST_STATE_END -->...")
//   -> HeistState if signature is valid, else null
function parseState(body) {
    const start = body.indexOf(STATE_START);
    const end = body.indexOf(STATE_END);
    if (start === -1 || end === -1 || end <= start)
        return null;
    const raw = body.slice(start + STATE_START.length, end).trim();
    const dotIdx = raw.indexOf('.');
    if (dotIdx === -1)
        return null;
    const sig = raw.slice(0, dotIdx);
    const payload = raw.slice(dotIdx + 1);
    if (sign(payload) !== sig) {
        console.warn('HMAC verification failed — state may have been tampered with.');
        return null;
    }
    try {
        const parsed = JSON.parse(payload);
        return { ...types_1.DEFAULT_STATE, ...parsed };
    }
    catch {
        return null;
    }
}
// Serialize
function serializeState(state) {
    const payload = JSON.stringify(state);
    const sig = sign(payload);
    return `\n${STATE_START}\n${sig}.${payload}\n${STATE_END}\n`;
}
function replaceState(body, state) {
    const start = body.indexOf(STATE_START);
    const end = body.indexOf(STATE_END);
    const block = serializeState(state).trim();
    if (start === -1 || end === -1)
        return `${body}\n${block}\n`;
    return `${body.slice(0, start)}${block}${body.slice(end + STATE_END.length)}`;
}
