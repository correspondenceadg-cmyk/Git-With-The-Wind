# Contributing

1. Fork the repo and branch off `main`.
2. `npm ci`, then `npm run build` and `npm test` (33 smoke checks).
3. Keep the engine serverless: no new services, no DB, no new runtime dependency unless it is tiny and unavoidable.
4. Commit, push, open a PR. CI runs build + tests on every push.

Layout of the code:

- `src/index.ts` — the Action entry point (issue opened / comment created).
- `src/engine/` — parser, resolver, state (HMAC signed), rate limit, flavor text.
- `src/game/` — actions, mechanics, vault generator, leaderboard.
- `scripts/smoke.js` — the test suite, plain Node asserts.
