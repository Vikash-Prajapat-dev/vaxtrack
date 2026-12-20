FROM node:22-alpine AS base
RUN apk add --no-cache openssl
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev

FROM base AS runner
ENV NODE_ENV=production TZ=Asia/Kolkata
# prisma, tsx, prisma/ and src/lib stay in the image so that migrations and
# `npx prisma db seed` work inside the container.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build /app/package.json /app/next.config.mjs /app/tsconfig.json ./
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/src ./src
COPY --from=build /app/messages ./messages
COPY --from=build /app/public ./public
USER node
EXPOSE 3011
# The seed only fills in what is missing, so it is safe on every start. A failed
# seed is reported in the log and does not stop the app.
CMD ["sh", "-c", "npx prisma migrate deploy && (npx prisma db seed || echo 'SEED FAILED') && exec npx next start -p 3011 -H 0.0.0.0"]
