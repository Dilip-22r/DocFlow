<div align="center">
  <h1>▤ DocFlow</h1>
  <p><strong>A strictly controlled document approval engine built for the ElevateBox Hackathon.</strong></p>
  <p>
    <img src="https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=nextdotjs" />
    <img src="https://img.shields.io/badge/TypeScript-5-blue?style=flat-square&logo=typescript" />
    <img src="https://img.shields.io/badge/Prisma-ORM-2D3748?style=flat-square&logo=prisma" />
    <img src="https://img.shields.io/badge/PostgreSQL-Neon-00E5B0?style=flat-square&logo=postgresql" />
    <img src="https://img.shields.io/badge/Tests-17%20passing-brightgreen?style=flat-square" />
  </p>
</div>

---

DocFlow is a role-based document approval system where every state transition, permission check, and data write is enforced at the server level — not through UI conventions. A document cannot be published without passing through an independent reviewer. A reviewer cannot approve their own submission. Every action is permanently recorded in a tamper-evident audit trail. These are not interface rules — they are structural invariants built into the application domain logic.

---

## 1. System Architecture

The application is organized into four distinct, layered concerns. Each request flows strictly top-to-bottom through these layers. No layer can be bypassed.

```mermaid
flowchart TD
    subgraph CLIENT["1. Client Layer"]
        A[React UI Components]
    end

    subgraph SECURITY["2. Edge Security Guard"]
        B[Next.js Edge Middleware<br/>JWT Verification]
    end

    subgraph APP["3. Application & Domain Layer"]
        C[HTTP API Handlers<br/>Zod Validation]
        D[Domain Logic Engine<br/>State Machine & Permissions]
        E[Application Services<br/>Business Logic]
    end

    subgraph DATA["4. Persistence Layer"]
        F[Prisma ORM<br/>Atomic Transactions]
        G[(Neon Serverless PostgreSQL<br/>Enums & Audit Log)]
    end

    A -->|HTTP Request + Cookie| B
    B -->|Authenticated| C
    B -.->|Unauthenticated Redirect| A
    C --> D
    D --> E
    E -->|prisma.$transaction| F
    F -->|SQL Pool Connection| G
```

**How system architecture works:**
- **Strict Layer Isolation:** User interface, edge security, business logic, and database persistence are separated into distinct layers. No request can bypass the security or domain rules.
- **Stateless Request Validation:** Every incoming request is authenticated independently at the edge, ensuring zero trust on client-side state.
- **Atomic Integrity:** All state updates and historical log entries execute together as a single unified operation — ensuring system consistency.

---

## 2. Document State Machine

*Admin can archive from draft, submitted, approved or published.*

```mermaid
flowchart TD
    classDef draftStyle fill:#2d3748,stroke:#cbd5e0,color:#fff,stroke-width:2px;
    classDef reviewStyle fill:#1a365d,stroke:#63b3ed,color:#fff,stroke-width:2px;
    classDef approveStyle fill:#1c4532,stroke:#68d391,color:#fff,stroke-width:2px;
    classDef publishStyle fill:#276749,stroke:#9ae6b4,color:#fff,stroke-width:2px;
    classDef rejectStyle fill:#742a2a,stroke:#feb2b2,color:#fff,stroke-width:2px;
    classDef archiveStyle fill:#4a5568,stroke:#a0aec0,color:#fff,stroke-width:1px;

    draft[DRAFT]:::draftStyle -->|submit| submitted[SUBMITTED]:::reviewStyle
    submitted -->|reject comment| rejected[REJECTED]:::rejectStyle
    rejected -->|reopen| draft
    submitted -->|approve| approved[APPROVED]:::approveStyle
    approved -->|publish| published[/PUBLISHED/]:::publishStyle

    archived[(ARCHIVED)]:::archiveStyle

    draft -.-|archive| archived
    submitted -.-|archive| archived
    approved -.-|archive| archived
    published -.-|archive| archived
```

**How state management works:**
- **Strict Lifecycle Control:** Documents move through defined lifecycle states (`DRAFT` → `SUBMITTED` → `APPROVED` → `PUBLISHED`). Invalid state jumps are rejected by the system.
- **Mandatory Rejection Feedback:** Rejecting a document requires explanatory feedback and returns the document to `DRAFT` state for author revision.
- **Terminal Archival:** Documents in active states can be archived into a permanent, read-only terminal state.

---

## 3. Authentication and Authorization Flow

Every mutating HTTP request passes through a two-door authorization checkpoint before the database is touched.

```mermaid
sequenceDiagram
    actor User as User Browser
    participant MW as Edge Middleware
    participant API as API Route Handler
    participant DB as PostgreSQL

    User->>MW: Request + Session Cookie
    MW->>MW: Verify JWT Token
    MW->>API: Forward Request
    API->>DB: Fetch User & Live Role
    API->>API: Evaluate State Machine & Permission Check
    API->>DB: Atomic Update & Audit Log Write
    API-->>User: 200 OK Response
```

**How security works:**
- **Edge Security Shield:** Unauthenticated visitors are intercepted immediately at the edge and redirected to login before reaching application resources.
- **Live Role Verification:** Permissions are verified live against server records on every request, preventing client-side role manipulation.
- **Two-Door Permission Check:** Validates both role authorization (Door 1) and ownership relationships (Door 2), ensuring authors cannot approve their own submissions.

---

## 4. Optimistic Concurrency Control — OCC Race Condition

DocFlow prevents silent data corruption in concurrent environments using version-based OCC. No row-level locks are used — instead, every write includes the expected version number, and the database rejects stale writes atomically.

```mermaid
sequenceDiagram
    actor Alice as Alice (Reviewer)
    actor Bob as Bob (Reviewer)
    participant DB as PostgreSQL (doc v3)

    Alice->>DB: Read doc (version 3)
    Bob->>DB: Read doc (version 3)
    Alice->>DB: Approve doc (expectedVersion: 3) -> SUCCESS (v3 -> v4)
    Bob->>DB: Approve doc (expectedVersion: 3) -> FAIL (HTTP 409 Conflict: v4 != 3)
```

**How concurrency control works:**
- **Conflict Prevention:** Prevents simultaneous user updates from silently overwriting each other or corrupting document state.
- **Automatic Discrepancy Detection:** Documents track their current version. If another user modifies a document while you are reviewing it, your update is safely halted and your view is resynced.

---

## 5. Role-Based Access Matrix

### Transition Enforcement Matrix

| From | To | Trigger / Endpoint | Role Required | Invariants Enforced |
|---|---|---|---|---|
| `draft` | `submitted` | `POST /api/documents/:id/submit` | `author` | Must own document |
| `submitted` | `approved` | `POST /api/documents/:id/approve` | `reviewer` | `authorId != userId` (No self-approval) |
| `submitted` | `rejected` | `POST /api/documents/:id/reject` | `reviewer` | `authorId != userId`, Rejection comment required |
| `rejected` | `draft` | `POST /api/documents/:id/reopen` | `author` | Must own document |
| `approved` | `published` | `POST /api/documents/:id/publish` | `reviewer / admin` | Published documents are immutable |
| `Active` | `archived` | `POST /api/documents/:id/archive` | `admin` | Soft delete — terminal state |

---

### Seeded User Credentials & Roles

| Persona | Email | Role | Access Scope |
|---|---|---|---|
| **Alice** | `alice@example.com` | `author` | Draft, edit, submit own docs; reopen rejected docs |
| **Bob** | `bob@example.com` | `reviewer` | Approve/reject submitted docs (anti-self-review); publish approved docs |
| **Admin** | `admin@example.com` | `admin` | Publish approved docs; archive active docs |
| **Viewer** | `viewer@example.com` | `viewer` | View published documents only (404 privacy shield on drafts) |

---

## 6. Data Model

```mermaid
flowchart LR
    USER[User<br/>id, name, email, role] -->|1 : N authors| DOCUMENT[Document<br/>id, title, body, state, version]
    DOCUMENT -->|1 : N records| AUDIT[AuditLog<br/>id, action, previousState, newState, comment]
    USER -->|1 : N performs| AUDIT
```

**How data persistence works:**
- **Normalized Relationships:** Links Users, Documents, and Audit Logs cleanly to maintain clear data ownership.
- **Immutable Audit Trail:** Every action records a permanent snapshot of the user, action type, timestamps, and state transitions for full accountability.

---

## 7. Security Properties

| Threat | Mitigation | Enforced In |
|---|---|---|
| Unauthenticated page access | Edge Middleware blocks `/dashboard` and `/documents/*` before rendering | `src/middleware.ts` |
| Stale or tampered session cookie | HMAC-SHA256 JWT verified via `jose` on every request | `src/server/lib/session.ts` |
| Role elevation via cookie tampering | Role is never stored in the cookie — re-fetched from DB on every request | `src/server/services/authService.ts` |
| Accessing another user's draft via URL | `getDocument()` returns HTTP 404 — prevents metadata leakage | `src/server/services/documentService.ts` |
| Illegal state transitions via direct API calls | `STATE_TRANSITION_MATRIX` check runs before any DB write — HTTP 422 | `src/server/domain/workflow.ts` |
| Self-review approving own submission | `requiresNotOwner: true` in permission check — HTTP 403 | `src/server/domain/permissions.ts` |
| Concurrent conflicting writes | OCC version check inside `$transaction` — HTTP 409 Conflict | `src/server/services/documentService.ts` |
| Malformed request bodies | Zod `safeParse()` on every POST and PATCH before service layer runs | All `route.ts` files |
| Unknown action URL segments | `VALID_ACTIONS` allowlist checked before auth or DB is touched | `src/app/api/documents/[id]/[action]/route.ts` |
| Unbounded payload size | Title max 500 chars, body max 100,000 chars, comment max 2,000 chars | `validation.ts` and route schemas |
| Missing SESSION_SECRET env var | Validated eagerly at module load — server crashes on startup with clear message | `src/server/lib/session.ts` |
| DB connection starvation | All transactions configured with `maxWait: 5000ms`, `timeout: 10000ms` | `documentService.ts` |

---

## 8. Codebase Structure

```
src/
├── app/                               # Next.js App Router
│   ├── api/
│   │   ├── auth/
│   │   │   ├── login/route.ts         # POST /api/auth/login
│   │   │   ├── logout/route.ts        # POST /api/auth/logout
│   │   │   └── me/route.ts            # GET /api/auth/me
│   │   └── documents/
│   │       ├── route.ts               # GET list, POST create
│   │       └── [id]/
│   │           ├── route.ts           # GET single, PATCH edit
│   │           ├── audit/route.ts     # GET audit trail
│   │           └── [action]/route.ts  # POST state transitions
│   ├── dashboard/page.tsx             # Role-filtered document list
│   ├── documents/
│   │   ├── [id]/page.tsx             # Document detail + actions + audit timeline
│   │   └── new/page.tsx              # Draft creation form
│   └── login/page.tsx                # Persona picker
│
├── middleware.ts                      # Edge JWT verification
│
└── server/
    ├── domain/
    │   ├── workflow.ts               # STATE_TRANSITION_MATRIX
    │   ├── permissions.ts            # canPerform() — two-door authorization
    │   └── validation.ts             # Input validation functions
    ├── errors/
    │   └── domainErrors.ts           # Typed error classes + toHttpStatus()
    ├── lib/
    │   ├── prisma.ts                 # Singleton Prisma client
    │   └── session.ts                # signSession / verifySession via jose
    └── services/
        ├── authService.ts            # getUser() — session resolution
        ├── auditService.ts           # writeAuditEvent()
        └── documentService.ts        # All document operations
```

---

## 9. Test Coverage

```bash
npm test
```

```
✓ src/__tests__/domain/workflow.test.ts         (4 tests)
✓ src/__tests__/domain/permissions.test.ts      (4 tests)
✓ src/__tests__/domain/validation.test.ts       (6 tests)
✓ src/__tests__/services/documentService.test.ts (3 tests)

Test Files  4 passed (4)
      Tests  17 passed (17)
   Duration  ~500ms (no DB required)
```

---

## 10. Local Setup

**Prerequisites:** Node.js 20+, a free [Neon PostgreSQL](https://neon.tech) database.

**Step 1 — Clone and install**

```bash
git clone https://github.com/Dilip-22r/DocFlow.git
cd DocFlow
npm install
```

**Step 2 — Configure environment**

```bash
cp .env.example .env
```

Open `.env` and fill in:

```env
DATABASE_URL="postgresql://..."
DIRECT_URL="postgresql://..."
SESSION_SECRET="any-random-32-char-string"
```

**Step 3 — Push schema and seed demo users**

```bash
npx prisma db push
npx prisma db seed
```

**Step 4 — Start the development server**

```bash
npm run dev
```

Visit `http://localhost:3000`. You will be redirected to the login page. Click any persona card to sign in.

**Step 5 — Verify**

```bash
npx tsc --noEmit   # must return 0 errors
npm test           # must return 17/17 passing
```
