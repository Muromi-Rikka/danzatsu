# One build chain for both compose services: the workspace install and the package builds
# are shared stages, so `docker compose build` never compiles the packages twice.
FROM oven/bun:1.4.5 AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/gallery/package.json apps/gallery/
COPY apps/website/package.json apps/website/
COPY packages/agent-ui-core/package.json packages/agent-ui-core/
COPY packages/agent-ui/package.json packages/agent-ui/
COPY packages/agent-ui-blocks/package.json packages/agent-ui-blocks/
COPY packages/agent-ui-solid/package.json packages/agent-ui-solid/
COPY packages/agent-ui-blocks-solid/package.json packages/agent-ui-blocks-solid/
COPY packages/agent-ui-angular/package.json packages/agent-ui-angular/
COPY packages/agent-ui-blocks-angular/package.json packages/agent-ui-blocks-angular/
COPY packages/agent-ui-vue/package.json packages/agent-ui-vue/
COPY packages/agent-ui-blocks-vue/package.json packages/agent-ui-blocks-vue/
COPY packages/site/package.json packages/site/
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile

FROM deps AS source
COPY . .
# Astro resolves the workspace packages through their `default` export (dist) in both the
# gallery and the site build, so the packages build once here. Turbo's cache is a BuildKit
# cache mount: a source change only rebuilds the packages it touches.
RUN --mount=type=cache,target=/app/.turbo bun run build:package

FROM source AS gallery
RUN cd apps/gallery && bun run build

FROM source AS website
RUN cd apps/website && bun run build

FROM nginx:alpine AS gallery-serve
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=gallery /app/apps/gallery/dist /usr/share/nginx/html
EXPOSE 80

FROM nginx:alpine AS website-serve
COPY docker/nginx-website.conf /etc/nginx/conf.d/default.conf
COPY --from=website /app/apps/website/dist /usr/share/nginx/html
EXPOSE 80
