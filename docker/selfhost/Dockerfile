FROM cloudflare/cloudflared@sha256:1984c699f48667554b8249e4f4953bf3d217ec20a9f6974a3770fb79712087e4 AS tunnel
FROM ghcr.io/lumencanvas/clasp-relay:5.0.0@sha256:efa05c6289c85eafebdd3723ca556c7c24112f2c0a0ad5e4603c905386d4320c AS relay
FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS proxy
FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS base
WORKDIR /app

FROM base AS deps
RUN corepack enable
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY packages/engine/package.json ./packages/engine/package.json
COPY packages/games/package.json ./packages/games/package.json
COPY packages/plugin-bridge/package.json ./packages/plugin-bridge/package.json
COPY packages/sdk/package.json ./packages/sdk/package.json
COPY packages/themes/package.json ./packages/themes/package.json
COPY packages/ui/package.json ./packages/ui/package.json
COPY apps/web/package.json ./apps/web/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY packages ./packages
COPY apps ./apps
ENV NUXT_TELEMETRY_DISABLED=1 DOOT_SELFHOST_BUILD=1
RUN pnpm --filter @doot-games/web build
RUN cp -a node_modules/.pnpm/@libsql+linux-x64-gnu@*/node_modules/@libsql/linux-x64-gnu /tmp/libsql-native

FROM base AS runtime
COPY --from=tunnel /usr/local/bin/cloudflared /usr/local/bin/
COPY --from=tunnel /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=relay /usr/local/bin/clasp-relay /usr/local/bin/
COPY --from=relay /usr/lib/x86_64-linux-gnu/libssl.so.3 /usr/lib/x86_64-linux-gnu/
COPY --from=relay /usr/lib/x86_64-linux-gnu/libcrypto.so.3 /usr/lib/x86_64-linux-gnu/
COPY --from=proxy /usr/bin/caddy /usr/local/bin/
COPY --from=build /app/apps/web/.output ./.output
COPY --from=build /tmp/libsql-native ./.output/server/node_modules/@libsql/linux-x64-gnu
COPY LICENSE docker/selfhost/*-LICENSE docker/selfhost/start.mjs docker/selfhost/Caddyfile ./
ENV NODE_ENV=production DOOT_STORAGE=local DOOT_TV_NATIVE=1
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=5s --start-period=45s --retries=3 CMD ["node","start.mjs","health"]
ENTRYPOINT ["node","start.mjs"]
