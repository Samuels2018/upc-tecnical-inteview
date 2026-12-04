# syntax=docker/dockerfile:1.7

# --- Build stage -------------------------------------------------------------
FROM node:22-bookworm-slim AS build
WORKDIR /repo

COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# Ignore postinstall (needs full source); contracts are built explicitly below.
RUN npm ci --ignore-scripts

COPY packages/contracts packages/contracts
COPY tsconfig.base.json ./
RUN npm run build -w @upc/contracts

COPY apps/api apps/api
RUN npm run build -w @upc/api

# --- Runtime stage -----------------------------------------------------------
FROM node:22-bookworm-slim AS runtime
WORKDIR /repo
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY apps/api/package.json apps/api/
RUN npm ci --omit=dev --ignore-scripts

COPY --from=build /repo/packages/contracts/dist packages/contracts/dist
COPY --from=build /repo/packages/contracts/package.json packages/contracts/package.json
COPY --from=build /repo/apps/api/dist apps/api/dist
COPY --from=build /repo/apps/api/package.json apps/api/package.json
# Official CSV is optional at runtime (load can be run once).
COPY data ./data

WORKDIR /repo/apps/api
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=25s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main.js"]
