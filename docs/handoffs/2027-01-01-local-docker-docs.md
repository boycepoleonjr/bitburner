# 2027-01-01 — docs for the local Docker setup

- Updated AGENTS.md, docs/GITHUB.md and docs/STEAM.md: Railway is retired (2026-12-25); the intended setup is the bb server in Docker next to the Steam game (PR 91).
- Checked on the owner's PC: the bb server runs in Docker Desktop for Windows (not WSL), healthy, loopback-only. It is built from a second git worktree that may move, so the docs don't name it. The game's Remote API link was down at the time (`game:false`) and the newest backup was older, so the docs only say how to check that.
- Not changed: the game-progress goals in AGENTS.md (marked as of 2026-10-05), `.github/pull_request_template.md` ("Railway redeploys main") and the unused Railway code in `server/` and `deploy/`.
- Monitor workflow stays disabled; it cannot reach a loopback-only server.
