<p align="center">
  <img src="./pm/frontend/public/logo.png" alt="Drag N Drop Logo" width="112" height="112" />
</p>

# Drag N Drop Kanban Board • YASH 🐐

A modern, enterprise-grade Kanban project management application featuring dynamic drag-and-drop task workflow management, multi-project workspace isolation, RBAC role security, real-time WebSockets synchronization, and an embedded natural-language AI Assistant.

---

## 🚀 Live Demo & Cloud Backend

- **Frontend Application (Vercel)**: [https://drag-n-drop-lilac.vercel.app/](https://drag-n-drop-lilac.vercel.app/)
- **Live Backend API (Render)**: [https://drag-n-drop-28p3.onrender.com](https://drag-n-drop-28p3.onrender.com)
- **Security & Release Certification**: [`pm/docs/FINAL_RELEASE_CERTIFICATION.md`](./pm/docs/FINAL_RELEASE_CERTIFICATION.md) (**Status: `PRODUCTION READY`**)
- **Part 29 Release Plan**: [`pm/docs/PLAN.md`](./pm/docs/PLAN.md) (**Status: `PART 29 COMPLETE`**)
- **Master Documentation**: [`documentation/Kanban_Studio_Pro_Master_Documentation.pdf`](./documentation/Kanban_Studio_Pro_Master_Documentation.pdf)

---

## 📸 Screenshots

### 🔑 Login Page
![Login Page](./screenshots/login.png)

### 📊 Dashboard
![Dashboard](./screenshots/dashboard.png)

---

## ✨ Features

- 🖱️ **Drag and Drop Engine**: Smooth card reordering across workflow columns powered by `@dnd-kit`.
- 📱 **Mobile Touch & Viewport Optimization**: Horizontal swipeable snap columns on mobile/tablet (`< 1024px`) with column jump pills, a dedicated accessible drag-handle button, touch-friendly `Move to` column selectors, `44px`+ touch targets, `env(safe-area-inset-bottom)` spacing, and `16px` mobile inputs to prevent iOS Safari auto-zooming.
- 🔐 **Authentication & Cryptographic Sessions**: Cryptographically random session token generation (`secrets.token_hex(24)`), constant-time PBKDF2-HMAC-SHA256 password hashing with per-user cryptographic salts (100,000 iterations), transparent legacy hash upgrades, cross-tab sync, expiration enforcement (failing closed on malformed timestamps), cold-start retry handling, and server-side revocation on logout.
- 💾 **Authoritative Persistent Database (PostgreSQL + SQLite)**: Dual-engine persistence layer supporting free managed **PostgreSQL** (Neon or Supabase) via `DATABASE_URL` (with thread-safe `psycopg-pool` connection pooling, atomic card reordering, and non-destructive schema migrations) and local **SQLite** for development/testing. Production refuses silent SQLite fallback when PostgreSQL is configured so writes are never lost on ephemeral containers.
- 🩺 **Runtime Database Diagnostics**: Public `/api/health` and `/api/health/db` endpoints report only non-sensitive reachability status; detailed diagnostics require an authenticated session token.
- 📁 **Multi-Project Workspace**: Create, switch, rename, and isolate independent Kanban project boards.
- 🤖 **AI Kanban Assistant & Model Failover**: Conversational AI parsing natural language prompts with model failover stack (`openai/gpt-4o-mini` -> `meta-llama/llama-3.3-70b-instruct` -> `openrouter/auto` -> Smart Local NLP).
- ⚡ **Real-Time WebSockets**: Live multi-user synchronization across active project sessions (`/ws/projects/{id}`).
- 🛡️ **Role-Based Access Control (RBAC)**: Backend role permission enforcement (`owner`, `admin`, `member`, `viewer`, `none`) protecting projects and cards against unauthorized mutations.
- 📜 **Activity Audit Trail & Notifications**: Automatic logging of all board modifications and team alerts.
- 🔄 **Multi-Level Undo / Redo**: Built-in state history management with keyboard shortcuts (`Ctrl+Z` / `Ctrl+Y`).
- 🎨 **Rich Glassmorphism UI**: Vibrant dark/light mode toggle with custom design system tokens and micro-animations.

---

## 🛠️ Tech Stack

### Frontend
- **Framework**: Next.js 16 (App Router with Turbopack), React 19, TypeScript
- **Styling**: TailwindCSS v4, Custom CSS variables, Glassmorphism design tokens
- **Drag & Drop**: `@dnd-kit/core`, `@dnd-kit/sortable`
- **Testing**: Vitest (45 unit/component tests across 12 suites), Playwright E2E (14 tests)

### Backend
- **Framework**: FastAPI (Python 3.13), Uvicorn ASGI Server
- **Database Engine**: PostgreSQL (`psycopg` + `psycopg-pool` with thread-safe pooling) & SQLite3 (WAL Mode, Foreign Keys ON, Busy Timeout 5000ms)
- **Persistence Architecture**: Centralized `DATABASE_URL` resolver supporting Render Postgres, Supabase, Neon, AWS RDS, and local SQLite fallback
- **Security**: Cryptographic Session Tokens, PBKDF2-HMAC-SHA256 password hashing (`100,000` iterations)
- **AI Integration**: OpenRouter API (GPT-4o-mini) with Failover Stack & Smart Local NLP
- **Testing**: Pytest (47 tests covering persistence lifecycle, restart simulations, adversarial security, and RBAC)

### DevOps & Cloud Infrastructure
- **Containerization**: Multi-stage Docker (`python:3.13-slim` + `node:20-alpine`), Dynamic `PORT` binding
- **Hosting**: Render.com Free Web Service (Cloud Backend API) + Neon or Supabase Free PostgreSQL + Vercel Free (Edge CDN Frontend)
- **Version Control**: Git & GitHub (`origin main`)

---

## 💸 Zero-Cost Production Deployment (Free Tier Only)

Render Free web services have an **ephemeral filesystem** (no paid persistent disk). To preserve users, sessions, projects, and cards across restarts and redeploys without any paid plan:

1. **Database (Free Managed PostgreSQL)**
   - Create a free PostgreSQL database on **Neon** or **Supabase** (avoid Render's free Postgres for long-term data, as it expires after 30 days).
   - Copy the pooled/standard PostgreSQL connection string (`postgresql://...?sslmode=require`).
   - If you already have a working PostgreSQL database, reuse it directly and back it up before any schema change.

2. **Backend (Render Free Web Service via `render.yaml`)**
   - `render.yaml` is configured with `plan: free` and **no paid disk**.
   - Configure these environment variables in Render Dashboard:
     - `ENVIRONMENT`: `production`
     - `DATABASE_URL`: your Neon or Supabase `postgresql://...` URL
     - `SECRET_KEY`: auto-generated by Render (`generateValue: true`) or a dedicated random string
     - `CORS_ORIGINS`: `https://drag-n-drop-lilac.vercel.app` (comma-separated if you add custom origins)
     - `OPENROUTER_API_KEY`: optional (falls back to built-in Smart Local NLP if unset)
   - After deploying, check `GET /api/health/db` and confirm `"engine": "postgresql"`, `"reachable": true`, and `"fallbackActive": false`.

3. **Frontend (Vercel Free)**
   - Build command / output directory are configured in `vercel.json` (`pm/frontend/out`).
   - Optionally set `NEXT_PUBLIC_API_URL` to your Render backend URL if it changes from `https://drag-n-drop-28p3.onrender.com`.



---

## 🏗️ Project Structure

```text
Drag_N_Drop/
├── Dockerfile                        # Root Docker container configuration
├── render.yaml                        # Render Blueprint deployment definition
├── README.md                          # Repository overview & screenshot documentation
├── screenshots/                       # High-resolution application screenshots
│   ├── login.png                      # Login Page UI screenshot
│   └── dashboard.png                  # Dashboard UI screenshot
├── documentation/                     # Master Documentation PDF & Markdown
│   ├── Kanban_Studio_Pro_Master_Documentation.pdf
│   └── Kanban_Studio_Pro_Master_Documentation.md
└── pm/
    ├── backend/                       # Python FastAPI Backend Service
    │   ├── main.py                    # REST & WebSocket API endpoints
    │   ├── database.py                # SQLite schema, hashing, CRUD & RBAC permissions
    │   ├── ai.py                      # AI Assistant rule parser & Gemini integration
    │   ├── websocket_manager.py       # WebSockets broadcasting manager
    │   └── requirements.txt           # Python dependencies
    └── frontend/                      # Next.js Frontend Application
        ├── src/
        │   ├── app/                   # Next.js App Router pages & globals.css
        │   ├── components/            # React UI components (KanbanBoard, AIAssistantWidget, etc.)
        │   └── lib/                   # API client, filter utilities, and undo/redo hook
        └── tests/
            └── kanban.spec.ts         # Playwright E2E browser tests
```
