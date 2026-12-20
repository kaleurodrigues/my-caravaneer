# syntax=docker/dockerfile:1

# ---- Base com dependências ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- Desenvolvimento: servidor Vite com recarga automática ----
FROM deps AS dev
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

# ---- Build de produção ----
FROM deps AS build
COPY . .
RUN npm test && npm run build

# ---- Produção: arquivos estáticos servidos pelo nginx ----
FROM nginx:1.27-alpine AS prod
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
