# FixMyUI API image for Render (or any Docker host).
FROM node:22-bookworm-slim

WORKDIR /app

# 1) Install npm packages (Docker caches this step until package files change)
COPY package.json package-lock.json ./
RUN npm ci

# 2) Download the Chromium that matches our Playwright version, plus the Linux
#    libraries it needs (--with-deps). Doing it this way means the browser version
#    always matches package-lock.json automatically.
RUN npx playwright install --with-deps chromium

# 3) Copy the code and compile TypeScript -> dist/, then drop dev-only packages
COPY tsconfig.json ./
COPY src ./src
COPY db ./db
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
# Render passes its own PORT; 4000 is only the local default
EXPOSE 4000
CMD ["node", "dist/index.js"]
