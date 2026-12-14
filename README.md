# Butler AI

A hospitality housekeeping operations platform built with **React + Vite + TypeScript + Tailwind CSS**, **FastAPI**, **SQLAlchemy 2.0**, **Alembic**, and **PostgreSQL**.

## Architecture

- **Frontend (`frontend/`)**: Responsive operational UI (`Housekeeping`, `Guest Requests`, `Cleaning Tasks`, `Team`) built with React Router, TanStack Query, React Hook Form, Zod, and Lucide icons. Features a three-column desktop board, mobile status tabs + bottom navigation, and a contextual room details drawer.
- **Backend (`backend/`)**: Modular FastAPI monolith under `/api/v1` with transactional room/task state management, activity logging, provider-independent AI guest request parsing (Groq, OpenAI, or Gemini), and idempotent/out-of-order booking event ingestion.
- **Database (`PostgreSQL` + `Alembic`)**: Six core tables (`rooms`, `staff`, `cleaning_tasks`, `guest_requests`, `booking_events`, `room_activity_logs`) with row-level locking (`FOR UPDATE`) and unique constraints for idempotency.

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env` and add your `GROQ_API_KEY` (or `OPENAI_API_KEY` / `GEMINI_API_KEY`):
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL, FastAPI (runs `alembic upgrade head` automatically), and the frontend:
   ```bash
   docker compose up --build
   ```
3. Open `http://localhost:5173` (API docs at `http://localhost:8000/docs`).

## Local Development

### Database & Backend
```bash
docker compose up -d db
cd backend
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8012
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## Running Tests

```bash
cd backend
pytest -v
```

## Deployment (Render + Netlify)

- **Backend (Render)**: Deploy `backend/` using [render.yaml](render.yaml) (`alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`) with `DATABASE_URL`, `CORS_ORIGINS`, `LLM_PROVIDER`, `GROQ_API_KEY`, and `GROQ_MODEL` configured in Render's Environment dashboard.
- **Frontend (Netlify)**: Deploy `frontend/` using [netlify.toml](netlify.toml) (`npm run build`, publish `dist`) with `VITE_API_BASE_URL` set to your Render backend URL.

## Key Design Decisions

- **Backend-owned state machine**: Room statuses (`occupied`, `dirty`, `ready`) only transition via validated transactional endpoints (`/checkout`, `/tasks/{id}/complete`, `/checkin`, `/booking-events`).
- **Human-in-the-loop AI**: Guest messages are stored immediately and parsed via structured JSON + deterministic validation (room lookup, supported actions, room-state conflict checks). Valid interpretations move to `awaiting_approval` for independent per-action staff confirmation; unclear requests or LLM outages move to `needs_review` without losing data.
- **Idempotent, out-of-order booking sync**: Events are deduplicated by `event_id`, stale events older than `rooms.last_booking_event_at` are logged as `ignored_stale` without overwriting newer room state, and active turnover tasks are never duplicated.
