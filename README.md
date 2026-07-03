# CodeAtlas AI

**Understand any codebase in minutes, not days.**

CodeAtlas AI is a production-grade software intelligence platform that indexes GitHub repositories with AST-aware parsing, builds knowledge graphs, and powers semantic search, security audits, AI chat, and documentation generation.

![CodeAtlas AI](https://img.shields.io/badge/AI-Developer%20Platform-6366f1)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6)

## Features

- **AST-Aware Indexing** — Tree-sitter parses functions, classes, and methods (not character-count chunks)
- **Hybrid Search** — Vector semantic search (Qdrant + Gemini embeddings) + keyword matching
- **Knowledge Graph** — Interactive architecture visualization with React Flow
- **Repository Dashboard** — Language distribution, dependencies, hotspots, complexity scores
- **Security Audit** — Automated scanning for secrets, XSS, SQL injection, weak crypto
- **AI Chat Modes** — Default, Interview, Recruiter, Security, Documentation, Refactor, Agent
- **AI Documentation** — Auto-generate README, architecture docs, onboarding guides
- **Background Processing** — BullMQ workers with Redis for scalable indexing
- **GitHub OAuth** — Optional authentication for private repositories

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  React Web  │────▶│  Express    │────▶│  PostgreSQL │
│  (Vite)     │     │  API        │     │  + Graph    │
└─────────────┘     └──────┬──────┘     └─────────────┘
                           │
                    ┌──────┴──────┐
                    │   BullMQ    │
                    │   Worker    │
                    └──────┬──────┘
                           │
              ┌────────────┼────────────┐
              ▼            ▼            ▼
         Tree-sitter   Qdrant      Gemini AI
         (AST Parse)  (Vectors)   (Embeddings + Chat)
```

## Quick Start

### Prerequisites

- Node.js 20+
- Docker & Docker Compose
- [Gemini API Key](https://aistudio.google.com/apikey) (free tier works)

### 1. Clone and configure

```bash
git clone https://github.com/yourusername/codeatlas-ai.git
cd codeatlas-ai
cp .env.example .env
```

Edit `.env` and set your `GEMINI_API_KEY`.

### 2. Start infrastructure

```bash
npm run docker:up
```

This starts PostgreSQL, Redis, and Qdrant.

### 3. Install and run

```bash
npm install
npm run db:migrate
npm run dev
```

- **Frontend:** http://localhost:5173
- **API:** http://localhost:3001
- **Health check:** http://localhost:3001/health

### 4. Index a repository

Paste any public GitHub URL on the homepage, e.g.:

```
https://github.com/expressjs/express
```

Wait for indexing to complete, then explore the dashboard, chat, graph, and search.

## Production Deployment

### Option A: Docker Compose (full stack)

```bash
# Set environment variables
export GEMINI_API_KEY=your_key
export JWT_SECRET=your-long-random-secret
export POSTGRES_PASSWORD=secure-password

docker compose -f docker-compose.prod.yml up -d
```

Access at http://localhost:5173

### Option B: Split deployment

| Service | Platform | Notes |
|---------|----------|-------|
| Frontend | Vercel | Set `VITE_API_URL` to your API URL |
| API | Railway / Render | Web service on port 3001 |
| Worker | Railway / Render | Background worker process |
| PostgreSQL | Railway / Supabase / Neon | Managed Postgres |
| Redis | Upstash / Railway | For BullMQ queue |
| Qdrant | Qdrant Cloud | Free tier available |

**Railway services:**

```bash
# API
cd apps/api && npm run build && npm start

# Worker (separate service)
cd apps/worker && npm run build && npm start
```

**Environment variables for production:**

```
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
QDRANT_URL=https://your-cluster.qdrant.io
GEMINI_API_KEY=...
JWT_SECRET=...
APP_URL=https://your-frontend.vercel.app
API_URL=https://your-api.railway.app
GITHUB_CLIENT_ID=...        # optional
GITHUB_CLIENT_SECRET=...    # optional
```

## Project Structure

```
codeatlas-ai/
├── apps/
│   ├── api/          # Express REST API + RAG pipeline
│   ├── worker/       # BullMQ indexing worker
│   └── web/          # React frontend (Vite + Tailwind)
├── packages/
│   └── shared/       # Shared types and constants
├── docker/           # Dockerfiles and nginx config
├── docker-compose.yml          # Dev infrastructure
└── docker-compose.prod.yml     # Full production stack
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check |
| GET | `/api/repositories` | List repositories |
| POST | `/api/repositories` | Add & index repository |
| GET | `/api/repositories/:id` | Get repository status |
| GET | `/api/repositories/:id/analytics` | Dashboard analytics |
| GET | `/api/repositories/:id/graph` | Knowledge graph data |
| POST | `/api/ai/chat` | AI chat (streaming supported) |
| POST | `/api/ai/search` | Hybrid code search |
| POST | `/api/ai/documentation` | Generate docs |
| POST | `/api/ai/recruiter-summary` | Recruiter mode output |

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS 4, TanStack Query, React Flow, Recharts
- **Backend:** Node.js, Express, TypeScript, Zod validation
- **Worker:** BullMQ, isomorphic-git, Tree-sitter
- **Database:** PostgreSQL (relational + knowledge graph)
- **Vector DB:** Qdrant
- **Cache/Queue:** Redis
- **AI:** Google Gemini (embeddings + chat)

## License

MIT
