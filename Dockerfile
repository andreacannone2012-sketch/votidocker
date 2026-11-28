# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
RUN apk add --no-cache python3 make g++ sqlite-dev
COPY package*.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
RUN npm install
COPY . .
RUN npm run build
RUN npm prune --omit=dev \
  && node --input-type=module -e "for (const name of ['better-sqlite3','cors','decimal.js','express','morgan','nanoid']) { await import(name); console.log('Runtime dependency OK:', name); }"

FROM node:22-alpine AS runtime
ENV NODE_ENV=production PORT=3000 DB_PATH=/app/data/voti.db TZ=Europe/Rome
WORKDIR /app
RUN apk add --no-cache sqlite-libs libstdc++ tzdata su-exec \
  && addgroup -S voti && adduser -S voti -G voti \
  && mkdir -p /app/data && chown -R voti:voti /app/data
COPY --from=build --chown=voti:voti /app/node_modules ./node_modules
COPY --from=build --chown=voti:voti /app/package.json ./package.json
COPY --from=build --chown=voti:voti /app/server-dist ./server-dist
COPY --from=build --chown=voti:voti /app/client/dist ./client/dist
COPY --chown=root:root docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
