# Web do Tio de Pet (Expo export estático) servida por nginx na porta 8080.
# As variáveis EXPO_PUBLIC_* entram no bundle no build: cada host exige uma imagem.

# O export é estático: roda na plataforma do builder, sem emulação.
FROM --platform=$BUILDPLATFORM node:24.23.0-alpine3.24@sha256:da569d43a16b0fb87cfd57abdbf55e8bf7175a19683ebca4328bbddb68061a4c AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

ARG EXPO_PUBLIC_API_URL
ARG EXPO_PUBLIC_SOCKET_URL
ARG EXPO_PUBLIC_APP_NAME="Tio de Pet"
ARG EXPO_PUBLIC_APP_SCHEME=tiodepet
ENV EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL \
    EXPO_PUBLIC_SOCKET_URL=$EXPO_PUBLIC_SOCKET_URL \
    EXPO_PUBLIC_APP_NAME=$EXPO_PUBLIC_APP_NAME \
    EXPO_PUBLIC_APP_SCHEME=$EXPO_PUBLIC_APP_SCHEME \
    NODE_ENV=production \
    CI=1

RUN test -n "$EXPO_PUBLIC_API_URL" && test -n "$EXPO_PUBLIC_SOCKET_URL" \
    && npx expo export --platform web --output-dir dist

FROM nginx:1.29.8-alpine3.23@sha256:5616878291a2eed594aee8db4dade5878cf7edcb475e59193904b198d9b830de AS final
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
