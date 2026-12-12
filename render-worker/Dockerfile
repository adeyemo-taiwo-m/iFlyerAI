FROM node:22-slim

WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY render-worker/package.json render-worker/tsconfig.json ./render-worker/
RUN corepack enable && pnpm install --frozen-lockfile

COPY src ./src
COPY render-worker/src ./render-worker/src
COPY public ./public

ENV NODE_ENV=production
ENV NODE_OPTIONS="--max-old-space-size=512"
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.RENDER_WORKER_PORT || 4100) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["pnpm", "--filter", "render-worker", "start"]
