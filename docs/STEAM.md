# Connecting the game (Steam or browser) to the bb server

## 1. Start the server (on the machine running the game)
```sh
git clone https://github.com/boycepoleonjr/bitburner.git && cd bitburner
npm install
npm start            # listens on 127.0.0.1:12525, creates .bb-token
```
This is the setup since Railway hosting was retired 2026-12-25: Docker Desktop on the owner's Windows PC, next to the Steam game (not WSL). If `/healthz` is ok but `game` is false, the container is fine and the game's Remote API link is down; hourly backups only happen while the game is connected. Optional environment variables:
- `BB_PORT`: default 12525.
- `BB_BACKUP_DIR`: e.g. `~/Documents/Bitburner/MySaves`.
- `BB_BACKUP_MIN`: backup interval in minutes, default 60; 0 turns backups off.

### Or run it in Docker (Windows PC with Docker Desktop)
`deploy/local/` runs the same server in a container, published on 127.0.0.1:12525 only, restarting with Docker.
Backups and state go to a host folder (`BB_DATA_DIR`), outside any checkout. Spec: `docs/specs/2026-12-24-local-docker.md`.
```powershell
$env:BB_DATA_DIR = "$HOME\BitburnerData"
New-Item -ItemType Directory -Force "$env:BB_DATA_DIR\backups", "$env:BB_DATA_DIR\state"
# Once: a random token, never printed. Restrict the folder to your account.
$b = [byte[]]::new(24); [Security.Cryptography.RandomNumberGenerator]::Fill($b)
[IO.File]::WriteAllText("$env:BB_DATA_DIR\.bb-token", (($b | ForEach-Object { $_.ToString('x2') }) -join ''))
docker compose -f deploy/local/compose.yaml up -d --build
```
The CLI on the host needs the same token: `$env:BB_TOKEN = (Get-Content "$env:BB_DATA_DIR\.bb-token" -Raw).Trim()`,
then `npx bb status`. The in-game `agent/rpc.js` picks up a new token by itself when the game connects.
In the game, set Options → Remote API → reconnection delay above 0 (e.g. 10 s), or the game stays disconnected after
the container restarts. The watchdog and automatic check-ins are off in this image.

## 2. Point the game at it
In Bitburner, open Options → Remote API:
- Hostname: `localhost`. Port: `12525`. Leave `wss` unchecked.
- Click Connect. The server log should print `game connected (Remote API)`.

This works the same in the Steam build (Electron) and in bitburner-official.github.io.
- Browser note: Chrome allows an https page to open `ws://localhost`. If it's blocked, check extensions and privacy settings.
- Use one game instance at a time. If the Steam build and the browser tab are both open, they are two separate saves.

## 3. Start the in-game bridge (once; post-install restarts it after installs)
In the game terminal:
```
run agent/rpc.js
```
The server log should print `rpc bridge connected`. Then:
```sh
npx bb status        # {"game":true,"rpc":true}
npx bb checkin       # the standard check-in report
npx bb pull          # mirror game files into ./game, then commit
```

## Troubleshooting
| Symptom | Check |
|---|---|
| `game:false` | Remote API port matches BB_PORT. Server is running. Firewall allows localhost. In the Steam build, click Connect again after restarting the server. |
| `game:true, rpc:false` | Is `agent/rpc.js` running (`ps` in the game terminal)? It waits for `agent/rpc-config.txt`, which the server pushes on connect. The tail of rpc.js shows its status. |
| `401 bad token` | CLI and server must share the same token. Without Docker: the repo's `.bb-token`, so run the CLI from the repo folder. With Docker: set `BB_TOKEN` from `$BB_DATA_DIR\.bb-token` (see section 1). |
| eval `exec failed` | Not enough free RAM on home for the job script. Lower `homeReserveGb`, or free RAM. |
| checkin fails on Steam | checkin-lib's browser-only IndexedDB backup may warn outside the browser build. Folder export is no longer supported. Server-side `bb backup` is available only when a bb server is running with `BB_BACKUP_DIR` configured (the Docker setup writes to `$BB_DATA_DIR/backups`). Railway is retired; its backups stopped on 2026-12-25. |
| Steam save location | Windows: `%APPDATA%/bitburner/`. macOS: `~/Library/Application Support/bitburner/`. Backups via `bb backup` are the portable option. |

## Security
- The server binds to 127.0.0.1 only.
- HTTP and the rpc socket require the random token in `.bb-token`, which is gitignored.
- `bb js` and `bb eval` run arbitrary code in your game. Treat the token like a password.
