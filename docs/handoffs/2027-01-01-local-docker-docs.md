# 2027-01-01 — docs for the local Docker setup

- Updated AGENTS.md, docs/GITHUB.md and docs/STEAM.md: Railway is retired (2026-12-25); the intended setup is the bb server in Docker next to the Steam game (PR 91).
- Not verified: how far the migration on the owner's PC (6PRIME) got, including whether Docker runs in WSL. The docs say so. Update them once it is checked.
- Not changed: the game-progress goals in AGENTS.md (marked as of 2026-10-05), `.github/pull_request_template.md` ("Railway redeploys main") and the unused Railway code in `server/` and `deploy/`.
- Monitor workflow stays disabled; it cannot reach a loopback-only server.
