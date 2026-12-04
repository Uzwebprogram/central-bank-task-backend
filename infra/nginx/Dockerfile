# syntax=docker/dockerfile:1.7
FROM node:22-alpine AS web
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /web
COPY --from=frontend package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --ignore-scripts
COPY --from=frontend . .
RUN VITE_DEMO_MODE=false pnpm build && rm -f dist/mockServiceWorker.js

FROM nginx:1.27-alpine
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/urm.conf
COPY --from=web /web/dist /usr/share/nginx/html
EXPOSE 8080
