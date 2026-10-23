# ============================================================
# Dockerfile — Forestry Law Backend (NestJS)
# Multi-stage build: Build → Production
# ============================================================

# ---------- Stage 1: Build ----------
FROM node:20-slim AS build

WORKDIR /app

# Copy package files first for better layer caching
COPY package.json package-lock.json ./

# Install all dependencies (including devDependencies for build)
RUN npm ci

# Copy source code
COPY tsconfig.json nest-cli.json ./
COPY src/ ./src/

# Compile TypeScript → dist/
RUN npm run build

# ---------- Stage 2: Production ----------
FROM node:20-slim AS production

WORKDIR /app

# Set production environment
ENV NODE_ENV=production

# Copy package files
COPY package.json package-lock.json ./

# Install production dependencies only
RUN npm ci --omit=dev && npm cache clean --force

# Copy compiled output from build stage
COPY --from=build /app/dist ./dist
# Include the optional startup seed used when the News table is empty.
COPY src/data/news-seed.json ./data/news-seed.json

# Expose backend port
EXPOSE 3001

# Health check using node http request
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3001/', (res) => process.exit(res.statusCode < 500 ? 0 : 1)).on('error', () => process.exit(1))"

# Start the application
CMD ["node", "dist/main.js"]
