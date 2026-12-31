FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json tsconfig.json ./
RUN npm ci
COPY src/ ./src/
FROM base AS test
RUN npm test
FROM base AS builder
RUN npm run build
