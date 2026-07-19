# DocFlow — Controlled Document Approval Workflow Engine

**Controlled Document Approval. Zero Shortcuts.**

The enterprise platform that guarantees every document is reviewed, every action is authorized, and every change is permanently recorded — before anything goes public.

`TypeScript` `Next.js 16` `PostgreSQL` `Prisma ORM` `Neon`

---

## 🌟 Executive Summary

Organizations don't need another generic document editor. They need a system that makes publishing without approval structurally impossible, that makes unauthorized edits blocked at the database level, and that makes every decision fully traceable.

**DocFlow** is a strict workflow engine with a document interface. Built on Next.js (App Router), PostgreSQL via Prisma ORM, and serverless Neon, DocFlow enforces:

*   **Server-Side Authorization Authority:** UI controls are convenience only; every mutation is validated server-side.
*   **Strict Document State Machine:** Allowed transitions only (`DRAFT` → `SUBMITTED` → `APPROVED` → `PUBLISHED`, `SUBMITTED` → `REJECTED` → `DRAFT`, `ACTIVE` → `ARCHIVED`).
*   **Transactional Audit Integrity:** Document state updates and audit event log insertions occur in the exact same database transaction.
*   **Optimistic Concurrency Control (OCC):** Version-checked updates prevent stale overwrites (HTTP 409 Conflict) and seamlessly refresh the UI.
*   **Prohibition of Self-Approval:** Authors are structurally forbidden from approving their own submitted proposals.

---

## 🎭 Seeded User Credentials & Roles

DocFlow comes pre-seeded with 4 fixed personas for testing and evaluation. The demo skips passwords for frictionless review—simply click a persona on the login screen to drop into their session.

| Name | Role | Email | Action Permissions | Read Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Alice Author** | `AUTHOR` | `alice@example.com` | Create draft, edit own draft/rejected, submit own for review, reopen own rejected doc | Own documents + Published library |
| **Bob Reviewer** | `REVIEWER` | `bob@example.com` | Approve submitted (not own), Reject submitted (comment required), Publish approved | Review Queue (submitted docs) + Published library |
| **Admin** | `ADMIN` | `admin@example.com` | Publish approved, Archive any active document | Full System Overview (all docs) |
| **Viewer** | `VIEWER` | `viewer@example.com` | Read published articles | Published library ONLY |

---

## 🔄 Document State Machine Graph

```text
Draft ──→ Submitted ──→ Approved ──→ Published
  ▲           │            │            │
  │           ▼            │            │
  └───── Rejected ─────────┤            │
                           │            │
Draft / Submitted / Approved / Published ──→ Archived (Terminal)
```

### Transition Enforcement Matrix

| From | To | Trigger / API Route | Role Required | Invariants Enforced |
| :--- | :--- | :--- | :--- | :--- |
| `DRAFT` | `SUBMITTED` | `POST /api/documents/:id/submit` | `AUTHOR` | Must own document |
| `SUBMITTED` | `APPROVED` | `POST /api/documents/:id/approve` | `REVIEWER` | `authorId != userId` (No self-approval) |
| `SUBMITTED` | `REJECTED` | `POST /api/documents/:id/reject` | `REVIEWER` | `authorId != userId`, Rejection comment required |
| `REJECTED` | `DRAFT` | `POST /api/documents/:id/reopen` | `AUTHOR` | Must own document |
| `APPROVED` | `PUBLISHED` | `POST /api/documents/:id/publish` | `REVIEWER`, `ADMIN` | Published documents become immutable |
| *Active* | `ARCHIVED` | `POST /api/documents/:id/archive` | `ADMIN` | Soft delete — terminal state (no edits/transitions) |

---

## 🎨 Design System — High-Contrast Charcoal & Lime

DocFlow implements a custom, high-visibility design system powered entirely by Vanilla CSS (zero heavy CSS frameworks):

*   **Canvas:** `#0f0f0d` (Warm, deep charcoal)
*   **Surfaces:** `#161613` (Surface 1) up to `#2e2e28` (Surface 4)
*   **Primary Accent:** `#c8f135` (Electric Lime) — used strictly for primary CTAs and active states.
*   **Typography:** Space Grotesk (Headers/Logos) & Inter (Body). High-contrast `#ffffff` and `#dddddd` text variables guarantee immediate legibility.

---

## 🏗️ Architecture

```text
.
├── src/
│   ├── app/                   # Next.js App Router (UI & API Routes)
│   ├── server/
│   │   ├── domain/            # Pure Business Logic (Workflow, Permissions, Validators)
│   │   ├── services/          # Prisma DB Access & Transaction Blocks
│   │   ├── errors/            # Custom Domain Error mapping
│   │   └── lib/               # Auth Session & DB Singleton
│   └── __tests__/             # Vitest Unit Test Suites
├── prisma/                    # Schema, migrations, and seed script
└── DESIGN.md                  # Core System Architecture Specifications
```

---

## 🚀 Quickstart & Local Setup

### Prerequisites
*   Node.js 20+
*   A free [Neon Postgres](https://neon.tech/) database (or any PostgreSQL instance).

### Step 1: Clone & Install Dependencies
```bash
git clone <your-repo-url>
cd DocFlow
npm install
```

### Step 2: Configure Environment
```bash
cp .env.example .env
```
Fill in the connection strings in `.env`:
*   `DATABASE_URL` (Pooled connection for runtime)
*   `DIRECT_URL` (Direct connection for Prisma DB pushes)
*   `SESSION_SECRET` (A random 32-character string)

### Step 3: Sync Database & Seed Data
```bash
npx prisma db push
npx prisma db seed
```
*(The seed script will automatically populate the 4 demo users and a handful of test documents in various states).*

### Step 4: Start Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🧪 Verification & Testing

DocFlow includes an ultra-fast suite of pure unit tests that cover the core domain logic (testing the state machine, permissions, and validation rules). These tests do not require a database connection.

```bash
# Run Vitest unit suites
npm test

# Run strict TypeScript type-checking
npx tsc --noEmit

# Run ESLint validation
npm run lint

# Build for production
npm run build
```

---

## 📁 Key Documentation References

*   **[DESIGN.md](./DESIGN.md)** — Comprehensive Engineering Design Note detailing the security posture, architecture decisions, and audit trail implementations.
