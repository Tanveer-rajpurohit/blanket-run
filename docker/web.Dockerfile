# Next.js web app. NEXT_PUBLIC_* values are baked in at build time.
FROM node:24-alpine
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter web...
ARG NEXT_PUBLIC_API_URL=http://localhost:3002/api
ARG NEXT_PUBLIC_USE_MOCK=false
ARG NEXT_PUBLIC_AUTH_MODE=cognito
ARG NEXT_PUBLIC_AWS_REGION=ap-south-1
ARG NEXT_PUBLIC_COGNITO_CLIENT_ID=
ENV NEXT_PUBLIC_AUTH_MODE=$NEXT_PUBLIC_AUTH_MODE NEXT_PUBLIC_AWS_REGION=$NEXT_PUBLIC_AWS_REGION NEXT_PUBLIC_COGNITO_CLIENT_ID=$NEXT_PUBLIC_COGNITO_CLIENT_ID
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_PUBLIC_USE_MOCK=$NEXT_PUBLIC_USE_MOCK NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter web build
ENV NODE_ENV=production
EXPOSE 3001
USER node
# Not through pnpm: it would try to reinstall packages, which this user may not write.
WORKDIR /app/apps/web
CMD ["node_modules/.bin/next", "start", "--port", "3001"]
