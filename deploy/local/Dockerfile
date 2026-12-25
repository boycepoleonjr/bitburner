# Local bb server for the Steam game (docs/specs/2026-12-24-local-docker.md). No browser: the game runs in Steam
# on the host and connects to the published port. Data and the token live in host bind mounts (compose.yaml).
FROM node:26-bookworm-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY game ./game
COPY AGENTS.md ./

# 0.0.0.0 inside the container only: compose publishes the port on the host's 127.0.0.1.
ENV NODE_ENV=production BB_HOST=0.0.0.0 BB_PORT=12525 BB_BACKUP_DIR=/data/backups BB_STATE_DIR=/data/state \
    BB_CHECKIN_AUTO=0 BB_WATCHDOG_MIN=0
RUN mkdir -p /data/backups /data/state && chown -R node:node /data
USER node
EXPOSE 12525
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:12525/healthz').then((r)=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server/index.js"]
