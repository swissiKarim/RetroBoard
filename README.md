# RetroBoard

A web application for Sprint retrospectives, replacing physical whiteboards and sticky notes.

## Architecture Overview

The monorepo contains two packages:

| Package | Technology | Port |
|---------|-----------|------|
| `api`   | Node.js · TypeScript · Fastify | 3000 |
| `web`   | React · TypeScript · Vite | 5173 |

```
retroboard/
├── api/                  # Fastify REST API
│   ├── src/
│   │   ├── main.ts       # Entry point
│   │   ├── app.ts        # App factory (testable)
│   │   └── routers/
│   │       ├── index.ts  # Router re-exports (autodiscovery)
│   │       └── health.ts # GET /healthz
│   └── Dockerfile
├── web/                  # React SPA
│   ├── src/
│   │   ├── main.tsx      # Entry point
│   │   └── App.tsx       # Root component
│   └── Dockerfile
├── docker-compose.yml
└── package.json          # npm workspaces root
```

## Quick Start

### With Docker Compose

```bash
docker compose up
```

- API: http://localhost:3000
- Web: http://localhost:5173
- Health: http://localhost:3000/healthz

### Local Development

```bash
# Install all dependencies
npm install

# Start API (dev)
npm run dev --workspace=api

# Start Web (dev)
npm run dev --workspace=web
```

## Test Commands

```bash
# Run all tests
npm test

# API tests only
npm run test --workspace=api

# Web tests only
npm run test --workspace=web

# Type-check API
npm run build --workspace=api

# Lint API
npm run lint --workspace=api

# Lint Web
npm run lint --workspace=web
```

## Health Endpoint

```bash
curl http://localhost:3000/healthz
# {"status":"ok"}
```
