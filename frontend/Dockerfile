# Celestara web app. Build from the frontend/ directory:
#   docker build -t celestara-frontend frontend
FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-slim AS run
# The base image is rebuilt only now and then, so it can lag behind Debian's
# security fixes (the CI image scan fails on a fixable HIGH/CRITICAL finding).
# Pull in whatever has been fixed since; no extra packages are installed.
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*
# The server needs only `node`. The npm bundled in the base image is a
# separate dependency tree that vulnerability scans flag and nothing here
# uses at runtime, so it is removed.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# `output: "standalone"` (next.config.ts) traces only what the server needs.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
