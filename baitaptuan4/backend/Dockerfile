FROM node:20-alpine AS base

WORKDIR /app

# Install dependencies first for better layer caching.
COPY package*.json ./
RUN npm install

COPY . .

ENV NODE_ENV=production
EXPOSE 3002

CMD ["npm", "run", "start"]

