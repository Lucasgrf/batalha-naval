# Imagem unificada (Render / Web Service): o Express serve a SPA, a API REST
# e o Socket.IO na mesma porta. Usada pelo render.yaml.
# Para a demo local com redes separadas, veja Dockerfile.backend + frontend/Dockerfile.

# --- Build da SPA (Vite) -> /app/frontend/dist ---
FROM node:22-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# --- Dependências do backend (compila nativos sqlite3/bcrypt em musl) ---
FROM node:22-alpine AS deps
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY package*.json ./
RUN npm ci --omit=dev

# --- Runtime ---
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package*.json ./
COPY server.js ./
COPY src/ ./src
COPY --from=frontend /app/frontend/dist ./frontend/dist
RUN mkdir -p /app/data
EXPOSE 3000
CMD ["node", "server.js"]
