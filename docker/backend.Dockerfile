# Backend API. Same image runs locally (DynamoDB Local) and on AWS (EC2 or any container host).
FROM node:24-alpine
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter backend...
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3002
EXPOSE 3002
USER node
CMD ["node", "--experimental-strip-types", "apps/backend/scripts/start.mjs"]
