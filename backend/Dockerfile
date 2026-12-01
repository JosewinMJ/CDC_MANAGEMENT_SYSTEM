FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.34.9 --activate
WORKDIR /app

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* .npmrc ./
COPY shared-types/package.json ./shared-types/
COPY backend/package.json ./backend/
RUN pnpm install --filter @cdc/shared-types --filter @cdc/backend --frozen-lockfile=false

COPY tsconfig.base.json ./
COPY shared-types ./shared-types
COPY backend ./backend

RUN pnpm --filter @cdc/shared-types build
RUN pnpm --filter @cdc/backend prisma:generate
RUN pnpm --filter @cdc/backend build

EXPOSE 4000
CMD ["node", "backend/dist/server.js"]
