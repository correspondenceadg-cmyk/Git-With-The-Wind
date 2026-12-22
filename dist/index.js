"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const core = __importStar(require("@actions/core"));
const github = __importStar(require("@actions/github"));
const state_1 = require("./engine/state");
const parser_1 = require("./engine/parser");
const resolver_1 = require("./engine/resolver");
const flavor_1 = require("./engine/flavor");
const ratelimit_1 = require("./engine/ratelimit");
const mechanics_1 = require("./game/mechanics");
const generator_1 = require("./game/generator");
const leaderboard_1 = require("./game/leaderboard");
const types_1 = require("./types");
const PRIMER = [
    '## 🏦 Git With The Wind',
    '',
    'This issue is your heist. Comment `/heist start` (or `/heist start --hard`) to begin.',
    '',
    '- `/heist help` — all commands',
    '- `/heist status` — heat, loot, phase',
    '- `/heist crew` — who is on this job',
    '- `/heist profile` — your escape record',
    '',
    'Escape with $1,000,000 ($750,000 on hard) and heat under 50 for a Clean getaway. Heat 100 = police.',
].join('\n');
// Entry
async function main() {
    const token = process.env.GITHUB_TOKEN;
    if (!token) {
        core.setFailed('GITHUB_TOKEN missing');
        return;
    }
    const octokit = github.getOctokit(token);
    const { eventName, repo, payload } = github.context;
    if (eventName === 'issues' && payload.action === 'opened') {
        await onIssueOpened(octokit, repo, payload.issue);
        return;
    }
    if (eventName === 'issue_comment' && payload.action === 'created') {
        await onComment(octokit, repo, payload.issue, payload.comment);
        return;
    }
}
function labelNames(issue) {
    const raw = issue?.labels ?? [];
    return raw.map((l) => (typeof l === 'string' ? l : (l.name ?? '')));
}
function isLeaderboard(issue) {
    if (!issue)
        return false;
    if (labelNames(issue).includes('leaderboard'))
        return true;
    return (issue.body ?? '').includes('<!-- LEADERBOARD_START -->');
}
async function onIssueOpened(octokit, repo, issue) {
    if (!issue)
        return;
    if (isLeaderboard(issue)) {
        core.info('Leaderboard issue — not seeding a vault.');
        return;
    }
    const day = Math.floor(Date.now() / 86_400_000);
    const layout = (0, generator_1.generateVault)(day);
    const initialState = { ...types_1.DEFAULT_STATE, issue_number: issue.number, layout };
    const body = renderVaultBody(initialState, layout);
    await octokit.rest.issues.update({
        owner: repo.owner,
        repo: repo.repo,
        issue_number: issue.number,
        body,
    });
    await octokit.rest.issues.createComment({
        owner: repo.owner,
        repo: repo.repo,
        issue_number: issue.number,
        body: PRIMER,
    });
    core.info(`Vault seeded: ${JSON.stringify(layout)}`);
}
// Comment -> turn
async function onComment(octokit, repo, issue, comment) {
    if (!issue || !comment)
        return;
    if (comment.user?.type === 'Bot')
        return;
    const command = (0, parser_1.parseCommand)(comment.body ?? '');
    if (!command)
        return;
    if (command.verb === 'profile') {
        await replyProfile(octokit, repo, issue.number, comment.user?.login ?? 'anonymous');
        return;
    }
    // Fetch the latest issue body to prevent stale state overwrites in queued runs
    const { data: freshIssue } = await octokit.rest.issues.get({
        owner: repo.owner,
        repo: repo.repo,
        issue_number: issue.number,
    });
    if (isLeaderboard(freshIssue))
        return;
    const body = freshIssue.body ?? '';
    const state = (0, state_1.parseState)(body);
    if (!state) {
        core.info('No state block on issue, skipping.');
        return;
    }
    if ((0, mechanics_1.isTerminal)(state)) {
        await reply(octokit, repo, issue.number, terminalMessage(state));
        return;
    }
    const login = comment.user?.login ?? 'anonymous';
    const now = Date.now();
    const userLast = state.users[login] ?? null;
    const verdict = (0, ratelimit_1.checkRateLimit)(userLast, now);
    if (!verdict.allowed) {
        await reply(octokit, repo, issue.number, verdict.reason ?? 'Rate limited.');
        return;
    }
    const result = (0, resolver_1.resolveTurn)(state, command);
    const nextState = applyResult(state, result, login, now);
    if (nextState.heat >= mechanics_1.HEAT_LIMIT) {
        nextState.vault_status = 'busted';
    }
    const nextBody = (0, state_1.replaceState)(body, nextState);
    await octokit.rest.issues.update({
        owner: repo.owner,
        repo: repo.repo,
        issue_number: issue.number,
        body: nextBody,
    });
    if (nextState.vault_status === 'busted') {
        await reply(octokit, repo, issue.number, renderBusted(nextState));
        return;
    }
    await reply(octokit, repo, issue.number, (0, flavor_1.renderFlavor)(result));
    if ((0, mechanics_1.isVictory)(nextState)) {
        await recordVictory(octokit, repo, login, nextState);
    }
}
// State application
function applyResult(state, result, login, now) {
    const next = {
        ...state,
        money: Math.max(0, state.money + result.moneyDelta),
        heat: Math.min(mechanics_1.HEAT_LIMIT, Math.max(0, state.heat + result.heatDelta)),
        turn: result.advanceTurn === false ? state.turn : state.turn + 1,
        last_action_at: new Date(now).toISOString(),
        users: { ...state.users, [login]: now },
        crew: { ...(state.crew ?? {}), [login]: ((state.crew ?? {})[login] ?? 0) + 1 },
        resources: {
            skeleton_keys: Math.max(0, state.resources.skeleton_keys + (result.skeletonKeysDelta ?? 0)),
            brute_force: Math.max(0, state.resources.brute_force + (result.bruteForceDelta ?? 0)),
        },
    };
    if (result.difficulty)
        next.difficulty = result.difficulty;
    if (result.phaseChange)
        next.phase = result.phaseChange;
    if (result.unlockVault)
        next.vault_status = 'unlocked';
    if (result.escapeVault)
        next.vault_status = 'escaped';
    return next;
}
// Profile
async function replyProfile(octokit, repo, issueNumber, username) {
    const { data: issues } = await octokit.rest.issues.listForRepo({
        owner: repo.owner,
        repo: repo.repo,
        labels: 'leaderboard',
        state: 'open',
        per_page: 1,
    });
    let text = `**Profile: @${username}** — no recorded escapes yet.`;
    if (issues.length) {
        const lb = (0, leaderboard_1.parseLeaderboard)(issues[0].body ?? '');
        const wins = lb.entries.filter((e) => e.username === username);
        if (wins.length) {
            const best = wins.reduce((a, b) => (b.money > a.money ? b : a));
            text = `**Profile: @${username}** — ${wins.length} escape(s). Best loot $${best.money.toLocaleString()} (${best.difficulty}, ${best.turns} turns).`;
        }
    }
    await reply(octokit, repo, issueNumber, text);
}
// Leaderboard
async function recordVictory(octokit, repo, username, state) {
    const { data: issues } = await octokit.rest.issues.listForRepo({
        owner: repo.owner,
        repo: repo.repo,
        labels: 'leaderboard',
        state: 'open',
        per_page: 1,
    });
    if (issues.length === 0) {
        core.info('No leaderboard issue — skipping.');
        return;
    }
    const lbIssue = issues[0];
    const lb = (0, leaderboard_1.parseLeaderboard)(lbIssue.body ?? '');
    const updated = (0, leaderboard_1.recordWin)(lb, {
        username,
        money: state.money,
        turns: state.turn,
        difficulty: state.difficulty,
        wonAt: new Date().toISOString(),
    });
    await octokit.rest.issues.update({
        owner: repo.owner,
        repo: repo.repo,
        issue_number: lbIssue.number,
        body: (0, leaderboard_1.renderLeaderboard)(updated),
    });
}
// Reply
async function reply(octokit, repo, issueNumber, body) {
    await octokit.rest.issues.createComment({
        owner: repo.owner,
        repo: repo.repo,
        issue_number: issueNumber,
        body,
    });
}
// Terminal rendering
function renderBusted(state) {
    return [
        '```',
        '🚨 POLICE ARRIVED 🚨',
        '```',
        '',
        `> Heat: ${state.heat}/${mechanics_1.HEAT_LIMIT}`,
        `> Loot secured: $${state.money.toLocaleString()}`,
        `> Turns survived: ${state.turn}`,
        '',
        'The crew is in custody. Open a new issue to run another job.',
    ].join('\n');
}
function terminalMessage(state) {
    if (state.vault_status === 'busted') {
        return '🚔 The crew is in custody. Open a new issue to run another job.';
    }
    if (state.vault_status === 'escaped') {
        return '🏁 The job is done. Open a new issue to run another heist.';
    }
    return 'The job is over.';
}
// Vault body
function renderVaultBody(state, layout) {
    const isOpen = state.vault_status === 'unlocked' || state.vault_status === 'escaped';
    const art = isOpen ? [
        '        _______________________',
        '       /                       \\',
        '      |   [##]  [##]  [##]  [##] |',
        '      |   [##]  \\_/    [##]  [##] |',
        '      |   [##]  [##]  [##]  [##] |',
        '       \\_______________________/',
        '         [ VAULT UNLOCKED ]'
    ] : [
        '        _______________________',
        '       /                       \\',
        '      |   [##]  [##]  [##]  [##] |',
        '      |   [##]   SAFE   [##]  [##] |',
        '      |   [##]  [##]  [##]  [##] |',
        '       \\_______________________/',
        '         [ VAULT LOCKED ]'
    ];
    return [
        '# 🏦 The Vault',
        '',
        '```',
        ...art,
        '```',
        '',
        `**Status:** ${state.vault_status.toUpperCase()} · **Phase:** ${state.phase}`,
        `**Layout:** ${(layout.kind ?? 'bank').toUpperCase()} · $${layout.vaultMoney.toLocaleString()} · ${layout.corruptGuards} corrupt guard(s) · ${layout.alarmDoors} alarm door(s)`,
        '',
        (0, state_1.replaceState)('', state).trim(),
        '',
        'Comment `/heist <verb> <target>` to act. Start with `/heist start` or `/heist start --hard`. Use `/heist status` to check state.',
    ].join('\n');
}
main().catch((err) => {
    core.setFailed(err instanceof Error ? err.message : String(err));
});
