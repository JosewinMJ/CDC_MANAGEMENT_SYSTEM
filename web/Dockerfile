FROM node:22-alpine AS builder
RUN corepack enable && corepack prepare pnpm@10.34.9 --activate
WORKDIR /app

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* .npmrc ./
COPY shared-types/package.json ./shared-types/
COPY web/package.json ./web/
RUN pnpm install --filter @cdc/shared-types --filter @cdc/web --frozen-lockfile=false

COPY tsconfig.base.json ./
COPY shared-types ./shared-types
COPY web ./web

RUN pnpm --filter @cdc/shared-types build
RUN pnpm --filter @cdc/web build

FROM nginx:1.27-alpine
COPY --from=builder /app/web/dist /usr/share/nginx/html
RUN printf 'server { listen 80; root /usr/share/nginx/html; location /api { proxy_pass http://backend:4000; } location / { try_files $uri /index.html; } }\n' > /etc/nginx/conf.d/default.conf
EXPOSE 80
