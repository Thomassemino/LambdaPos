# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
COPY shared/package.json ./shared/package.json
RUN npm ci

FROM deps AS development
WORKDIR /app
COPY server ./server
COPY shared ./shared
WORKDIR /app/server
EXPOSE 4000
CMD ["npm", "run", "dev"]

FROM development AS builder
RUN npm run build

FROM node:22-alpine AS production
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
COPY server/package.json ./server/package.json
COPY shared/package.json ./shared/package.json
RUN npm ci --omit=dev --workspace server --include-workspace-root=false \
  && npm cache clean --force
COPY --from=builder /app/server/dist ./server/dist
WORKDIR /app/server
EXPOSE 4000
CMD ["node", "dist/server.js"]
