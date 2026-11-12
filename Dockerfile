# syntax=docker/dockerfile:1
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# `npm install` (not `ci`): the lockfile is generated on Windows and lacks Linux-only optional packages.
RUN npm install --no-audit --no-fund

FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-alpine AS migrate-deps
WORKDIR /m
RUN npm init -y >/dev/null && npm install --omit=dev drizzle-orm@0.45 mysql2@3 >/dev/null

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
COPY --chown=app:app drizzle ./drizzle
COPY --from=migrate-deps --chown=app:app /m/node_modules ./migrate/node_modules
COPY --chown=app:app scripts/migrate.mjs ./migrate/migrate.mjs
USER app
EXPOSE 3000
CMD ["sh", "-c", "node migrate/migrate.mjs && node server.js"]
