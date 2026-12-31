# Contributing
1. `npm run setup`, then `npm run dev`.
2. Keep modules self-contained: routes/controller/service/repository/dto/validation.
3. Add tests for new behavior (including failure paths) — `npm test` must pass without DB/Redis.
4. Run `npm run lint && npm run typecheck` before opening a PR.
Good first issues are labeled `good first issue`.

Please follow our [Code of Conduct](CODE_OF_CONDUCT.md) when participating, and see [SECURITY.md](SECURITY.md) for reporting security vulnerabilities privately.
