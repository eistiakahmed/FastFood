# ---- Builder: install all deps, generate the Prisma client, compile ----
FROM node:20-alpine AS builder
WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/package.json
RUN pnpm install --frozen-lockfile

COPY prisma ./prisma
RUN pnpm prisma:generate

COPY tsconfig.json ./
COPY packages/shared ./packages/shared
COPY src ./src
RUN pnpm build

# ---- Runner: prod deps only; generate the client into THIS stage's
# pnpm store layout so it always matches the runtime (copying
# node_modules/.prisma from the builder is broken under pnpm) ----
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/package.json
# prisma is a prod dependency: the pinned local CLI runs `migrate deploy`
# at container start — npx would download an unpinned CLI from the network.
RUN pnpm install --prod --frozen-lockfile

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY prisma ./prisma
RUN pnpm prisma:generate

RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser

EXPOSE 5000
# /health returns 200 only when Postgres + Redis are reachable
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:5000/health || exit 1

CMD ["node", "dist/server.js"]
