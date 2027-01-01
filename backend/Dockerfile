FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016 AS deps
WORKDIR /app
ENV PYTHONPATH=/app PATH="/app/.venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN pip install --no-cache-dir uv==0.13.15
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
# Use the same locked build dependencies as the web application.
FROM node:22.21.1-bookworm-slim@sha256:25b3eb23a00590b7499f2a2ce939322727fcce1b15fdd69754fcd09536a3ae2c AS studio-checks
WORKDIR /app/frontend
RUN npm install -g pnpm@10.28.0
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/src ./src
COPY frontend/scripts/acceptance.mjs frontend/scripts/run-examples.mjs ./scripts/
RUN node scripts/acceptance.mjs
FROM deps AS tools
RUN uv sync --frozen --no-install-project
FROM tools AS test
COPY backend/ ./
RUN uv sync --frozen
ENV PYTHONPATH=/app/src
FROM test AS sovereign
COPY --from=studio-checks /usr/local/bin/node /usr/local/bin/node
COPY --from=studio-checks /app/frontend/checks/evaluate.mjs /app/checks/evaluate.mjs
RUN install -d -o 12001 -g 12001 -m 700 /var/lib/pa-agents
RUN uv sync --frozen --extra sovereign --extra tracing && chmod -R a+rX /app
ENV LANGGRAPH_STRICT_MSGPACK=true LANGSMITH_TRACING=false RUFF_NO_CACHE=true
USER 12001:12001
FROM python:3.12.16-alpine3.24@sha256:c5ba3deef00c7758561a0f03c26f44f10589263d40e732b8748e0d1f38f6dd89 AS base
WORKDIR /app
ENV PYTHONPATH=/app PATH="/app/.venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN apk add --upgrade --no-cache libcrypto3=3.5.10-r0 libssl3=3.5.10-r0 libffi=3.8.3-r0 \
    xz-libs=5.8.5-r0 krb5-libs=1.22.5-r0 sqlite-libs=3.54.1-r1 zlib=1.4-r0 busybox=1.37.0-r35 \
    ssl_client=1.37.0-r35 busybox-binsh=1.37.0-r35 libapk=3.0.15-r0 apk-tools=3.0.15-r0
FROM base AS package
RUN pip install --no-cache-dir uv==0.13.15
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY backend/src src
RUN uv sync --frozen --no-dev --no-editable
FROM base AS runtime
ENV LANGSMITH_TRACING=false LANGGRAPH_STRICT_MSGPACK=true
RUN python -m pip uninstall -y pip && addgroup -g 12001 factory && adduser -D -H -u 12001 -G factory factory
COPY --from=package /app/.venv /app/.venv
COPY backend/migrations migrations
COPY backend/alembic.ini .
COPY fixtures/calendars /app/calendars
USER 12001:12001
CMD ["uvicorn","factory.entrypoints.api:secured","--factory","--host","0.0.0.0","--no-access-log"]
