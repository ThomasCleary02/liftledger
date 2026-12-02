# LiftLedger web PWA — build for Raspberry Pi (or any Docker host).
# NEXT_PUBLIC_* must be present at *build* time (Next inlines them).
#
#   docker build -t liftledger-web \
#     --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=... \
#     --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=lift-ledger-8f627.firebaseapp.com \
#     --build-arg NEXT_PUBLIC_BASE_URL=http://192.168.x.x:3000 \
#     .
#   docker run -d --name liftledger-web -p 3000:3000 --restart unless-stopped liftledger-web

FROM node:22-bookworm-slim AS deps
WORKDIR /repo
ENV HUSKY=0
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY web/package.json web/
COPY expo-app/package.json expo-app/
# The root "prepare" script runs husky, which isn't installed when only the web workspace is.
RUN npm pkg delete scripts.prepare && npm ci --workspace=liftledger-web --include-workspace-root=false

FROM deps AS build
COPY . .
ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
ARG NEXT_PUBLIC_BASE_URL
ARG NEXT_PUBLIC_ADMIN_EMAILS=
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_FIREBASE_API_KEY=$NEXT_PUBLIC_FIREBASE_API_KEY \
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=$NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN \
    NEXT_PUBLIC_BASE_URL=$NEXT_PUBLIC_BASE_URL \
    NEXT_PUBLIC_ADMIN_EMAILS=$NEXT_PUBLIC_ADMIN_EMAILS
RUN npm run build --workspace=liftledger-web

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /repo/web/.next/standalone ./
COPY --from=build /repo/web/.next/static ./web/.next/static
COPY --from=build /repo/web/public ./web/public
USER node
EXPOSE 3000
CMD ["node", "web/server.js"]
