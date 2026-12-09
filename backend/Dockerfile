FROM node:22-slim
WORKDIR /app/backend
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY scripts ./scripts
# Bake the local embedding + reranker models into the image, so the container runs offline.
RUN node scripts/download-models.js
COPY eval ./eval
COPY test ./test

ENV HF_OFFLINE=1 PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=90s --retries=6 \
  CMD node -e "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Builds the index if it is missing, then starts the server.
CMD ["node", "src/index.js"]
