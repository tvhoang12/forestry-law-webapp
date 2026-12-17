# ============================================================
# Dockerfile — Forestry Law Frontend (React + Vite)
# Multi-stage build: Build → Nginx
# ============================================================

# ---------- Stage 1: Build ----------
FROM node:22-alpine AS build

WORKDIR /app

# Copy package files first for better layer caching
COPY package.json package-lock.json* ./

# Install dependencies
RUN npm ci

# Copy source code & config (public/ chứa ảnh tĩnh, Vite chép vào dist khi build)
COPY index.html vite.config.js ./
COPY public/ ./public/
COPY src/ ./src/

# Build for production
RUN npm run build

# ---------- Stage 2: Serve with Nginx ----------
FROM nginx:alpine AS production

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy custom nginx config: hai server (80 công khai, 8081 quản trị) trong default.conf,
# phần dùng chung nằm ở snippets (không đặt trong conf.d để không bị nạp ở mức http)
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx-common.conf /etc/nginx/snippets/forestry-common.conf

# Copy built files from build stage
COPY --from=build /app/dist /usr/share/nginx/html

# Expose HTTP ports: 80 trang công khai, 8081 trang quản trị (chỉ map 127.0.0.1 trên máy chủ)
EXPOSE 80 8081

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:80/ || exit 1

# Start Nginx
CMD ["nginx", "-g", "daemon off;"]
