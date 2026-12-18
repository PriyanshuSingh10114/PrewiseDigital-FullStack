<h1 align="center">RequestFlow</h1>
<p align="center"><strong>Prewise Digital · Full Stack Engineer assessment</strong><br>
From a private draft to a recorded decision, with an audit trail at every step.</p>

<p align="center">
  <a href="https://prewise-digital-fullstack.vercel.app"><img src="https://img.shields.io/badge/Open_live_app-5143D6?style=for-the-badge&amp;logo=vercel&amp;logoColor=white" alt="Open the live application"></a>
  <a href="https://www.loom.com/share/6c4823f7f93a40aeaa24ac36ec539128"><img src="https://img.shields.io/badge/Watch_the_demo-202943?style=for-the-badge&amp;logo=loom&amp;logoColor=white" alt="Watch the RequestFlow walkthrough on Loom"></a>
</p>

**RequestFlow** helps teams review requests without losing the context behind a decision. Creators can turn notes into editable drafts with GPT-4o. Reviewers see only submitted work, and PostgreSQL checks every status change.

![Next.js](docs/badges/next.svg) ![TypeScript](docs/badges/typescript.svg) ![React](docs/badges/react.svg) ![Tailwind CSS](docs/badges/tailwind.svg) ![Supabase JavaScript client](docs/badges/supabase.svg) ![PostgreSQL row-level security](docs/badges/postgresql.svg)
![OpenAI GPT-4o](docs/badges/openai.svg) ![Zod](docs/badges/zod.svg) ![Vitest](docs/badges/vitest.svg) ![Playwright](docs/badges/playwright.svg) ![Vercel hosting](docs/badges/vercel.svg)

[Evaluation](#evaluation-access) · [Checklist](#requirements-checklist) · [Screenshots](#screenshots) · [Architecture](#architecture) · [API](#http-api) · [Setup](#local-setup) · [Tests](#verification) · [Deployment](#deployment) · [Author](#author)

## Evaluation access

**[Watch the recorded walkthrough (4:58)](https://www.loom.com/share/6c4823f7f93a40aeaa24ac36ec539128)** · [Sign in](https://prewise-digital-fullstack.vercel.app/login) · [Performance measurements](docs/performance.md)

The assessment team receives the three evaluation logins privately. Use separate browser profiles to compare accounts. The live workspace contains synthetic QA data.

| Account | What to try | Access boundary |
| --- | --- | --- |
| Creator | Create or edit a draft, submit it and cancel an eligible request | Own requests and their histories only |
| Reviewer | Open the queue, inspect history, approve or reject a submission | Previously submitted requests only. No creation, editing or cancellation |
| Second Creator | Search for the first Creator’s title or try its detail URL | Independent Creator account with no access to the first account’s records |

**Try the workflow.** Save a draft as Creator and confirm it is hidden from the Reviewer. Submit it, make a decision as Reviewer, then revisit the Creator timeline. Switch to the Second Creator to verify the request stays private.

## Requirements checklist

All listed requirements are complete. The table maps the assignment brief and recruitment email to implementation evidence and delivery checks.

| Source | Requirement | Status | Evidence |
| --- | --- | :---: | --- |
| PRD and email | Next.js App Router, TypeScript and backend endpoints | ✅ | [App](app) and [strict TypeScript configuration](tsconfig.json) |
| Email | Persistent Supabase PostgreSQL storage | ✅ | [Versioned migrations](supabase/migrations) and hosted data checks |
| PRD | Creator drafts, required fields, submission and cancellation | ✅ | [Request service](lib/service.ts) and [browser flow](tests/browser/flow.spec.ts) |
| PRD | Reviewer approval and rejection | ✅ | Only submitted requests can be decided |
| PRD | Role, ownership and transition enforcement | ✅ | [Domain rules](lib/domain.ts), RLS and transactional database writes |
| PRD | Zod validation, structured errors and request retrieval | ✅ | [API contract](#http-api) and [route tests](tests/unit/routes.test.ts) |
| Email | Responsive Creator and Reviewer dashboards | ✅ | Counts, title search, status filters, pagination and [screenshots](#screenshots) |
| Email | Structured LLM extraction | ✅ | Live GPT-4o extraction into editable fields with explicit save |
| Engineering | Concurrent decisions and protected audit trail | ✅ | [Integration tests](tests/integration/live.test.ts) and [native race check](scripts/race.mjs) |
| Refinement | Creator registration UI, validation and database trigger | ✅ | [Registration service](lib/registration.ts) and [migration tests](tests/unit/registration.test.ts) |
| Refinement | Hosted registration and email confirmation | ✅ | Creator provisioning is active. The author confirmed email verification and sign-in with a new account. |
| PRD and email | Public source, setup and design documentation | ✅ | [GitHub repository](https://github.com/PriyanshuSingh10114/PrewiseDigital-FullStack) |
| Email | Public Vercel deployment | ✅ | [RequestFlow](https://prewise-digital-fullstack.vercel.app) |
| Email | Screen recording | ✅ | [Watch the RequestFlow demo on Loom](https://www.loom.com/share/6c4823f7f93a40aeaa24ac36ec539128) |
| Email | Final submission | ✅ | The author confirmed submission through the official form. |

### Author confirmations

- [x] I included [setup instructions](#local-setup), [assumptions](#design-assumptions-and-trade-offs) and [design decisions](#architecture) in this README.
- [x] I confirmed that the production build completed successfully with `npm run build`.
- [x] I tested the application before deployment using [unit, integration and browser tests](#verification).

## Screenshots

These screenshots use the running application and synthetic records. Open an image to see the full view.

| Sign in | Creator registration |
| --- | --- |
| ![Sign-in form and evaluation roles](docs/screenshots/login.png) | ![Creator registration with password confirmation](docs/screenshots/register.png) |

| Creator dashboard | Reviewer dashboard |
| --- | --- |
| ![Creator requests and status counts](docs/screenshots/creator.png) | ![Reviewer submissions and decisions](docs/screenshots/reviewer.png) |

| AI-assisted request creation | Request details and audit history |
| --- | --- |
| ![Extracted notes in an editable draft](docs/screenshots/extraction.png) | ![Request decision and chronological timeline](docs/screenshots/history.png) |

<details>
<summary>Mobile dashboard and registration</summary>

<img src="docs/screenshots/mobile.png" width="320" alt="Mobile Creator dashboard"> <img src="docs/screenshots/register-mobile.png" width="320" alt="Mobile registration form">

</details>

## Architecture

Next.js serves the pages and JSON API in one application. The browser sends same-origin requests with HTTP-only session cookies. Supabase supplies authentication and durable storage, so local development needs no separate application server.

```mermaid
flowchart LR
  UI[Browser] --> API[Next.js route handlers]
  API --> Auth[Supabase Auth]
  API --> Rules[Zod and workflow service]
  Rules --> Reads[PostgREST reads with RLS]
  Rules --> Writes[Authorized write RPC]
  Reads --> PG[(PostgreSQL)]
  Writes --> PG
  API --> AI[Server-only OpenAI adapter]
```

### Authentication and authorization

```mermaid
flowchart TD
  Signup[Creator registration] --> Check[Validate fields and check provisioning]
  Check --> Auth[Supabase Auth]
  Auth --> Trigger[Auth insert trigger]
  Trigger --> Creator[Protected Creator profile]
  Admin[Trusted seed script] --> Seed[Admin-created evaluation accounts]
  Seed --> Profiles[Protected profiles]
  Creator --> Profiles
  Login[Email and password] --> Auth
  Auth --> Verify[Verified identity and SSR cookies]
  Verify --> Role[Read own role]
  Profiles --> Role
  Role --> Policy[Role and ownership checks]
  Policy --> DB[Scoped reads or validated writes]
```

- [Registration](https://prewise-digital-fullstack.vercel.app/register) accepts email, password and confirmation only. Passwords must match and contain 16–128 characters. The application checks migration readiness before signup and limits bursts to five attempts per IP per 15 minutes per running instance. Supabase Auth applies its own provider limits.
- With email confirmation enabled, follow the emailed link and sign in. Existing addresses receive neutral guidance to limit account disclosure. If Auth returns an immediate session, the app checks its profile before opening the dashboard.
- The Auth insert trigger creates a Creator profile regardless of editable user metadata. Only trusted seed accounts marked in admin-controlled application metadata skip this trigger. The seed script assigns their roles. No public form accepts Reviewer privileges.
- The proxy protects the dashboard. API handlers verify the identity and read the protected profile. Mutations require the configured origin and JSON. Authenticated responses use private, no-store caching directives.

### Status workflow

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Submitted: Owner submits
  Draft --> Cancelled: Owner cancels
  Submitted --> Cancelled: Owner cancels
  Submitted --> Approved: Reviewer approves
  Submitted --> Rejected: Reviewer rejects
```

Approved, rejected and cancelled requests are terminal. Rejection ends review, so cancellation after rejection is disallowed. Cancelling a draft keeps it private. Cancellation after submission preserves the submission timestamp and Reviewer visibility.

### Database and security

| Table | Responsibility |
| --- | --- |
| `profiles` | Auth user UUID and authoritative role. Users can read only their own profile |
| `requests` | Title, description, owner, status, timestamps and positive version |
| `request_history` | Actor, action, previous and next status, timestamp and request ID. Visibility follows the request |
| `ai_usage` | Per-Creator hourly counters, accessible through the credit function |

RLS restricts reads. Ordinary users have no direct table writes. The `write_request` security-definer function uses a fixed search path and `auth.uid()`. It locks the visible row, verifies version, ownership, role and current status, then writes the change and audit event together. Competing writes produce one committed decision and a 409 for the stale caller. Foreign keys preserve referenced identities and history. There is no user-facing delete operation.

## HTTP API

Use JSON for writes with the same-origin session. Unknown payload fields are rejected. Request IDs are UUIDs. Titles accept 1–120 trimmed characters and descriptions 1–5,000. The API limits request bodies to 40,000 bytes.

| Method | Path | Purpose or fields |
| --- | --- | --- |
| GET | `/api/health` | Public liveness |
| POST | `/api/register` | `email`, `password`, `confirmPassword` |
| POST | `/api/login` | Email and password |
| POST | `/api/logout` | End the current session with `{}` |
| GET | `/api/session` | Verified user ID and role |
| GET | `/api/dashboard` | Visible rows, user, counts and completeness |
| GET | `/api/stats` | Counts across visible statuses |
| GET | `/api/requests` | Optional `status`, title search `q`, `page` and `limit` (1–50, default 20) |
| POST | `/api/requests` | Create a draft from `title` and `description` |
| GET | `/api/requests/{id}` | Read details. Use `?include=history` for events |
| PATCH | `/api/requests/{id}` | Edit owned draft fields with `expectedVersion` |
| POST | `/api/requests/{id}/transition` | `targetStatus` and `expectedVersion` |
| GET | `/api/requests/{id}/history` | Latest 100 visible events in chronological order |
| POST | `/api/ai/extract` | Extract editable fields from `text` |

Example submission body:

```json
{"targetStatus":"submitted","expectedVersion":1}
```

Success responses wrap records in `data`. List responses include `pagination`. A stale write can return:

```json
{"error":{"code":"CONFLICT","message":"Request changed. Review the latest version."}}
```

Responses use 200 for success, 201 for creation and 202 for pending registration. Errors include 400 malformed JSON, 401 missing authentication, 403 forbidden, 404 inaccessible or missing, 405 unsupported method, 409 conflict, 413 oversized body, 422 validation, 429 throttling, 500 internal failure, 502 invalid upstream response and 503 unavailable configuration or service.

## Structured LLM extraction

```mermaid
flowchart LR
  Notes[Creator notes] --> Validate[Zod and Creator check]
  Validate --> Credit[Atomic hourly credit]
  Credit --> Model[OpenAI structured output]
  Model --> Schema[Validate title and description]
  Schema --> Form[Editable draft]
  Manual[Manual entry] --> Form
  Form --> Save[Explicit Save draft]
```

The [adapter](lib/ai.ts) sends only the supplied notes and fixed instructions, treats embedded commands as untrusted and gives the model no tools. The input limit is 6,000 characters. Output is restricted to title and description. Each Creator gets ten attempts per fixed hour, including upstream failures. A 20-second timeout bounds provider calls. Review the wording before saving. Extraction never submits or approves a request.

## Project layout

```text
.github/workflows/ci.yml
app/
  layout.tsx                 HTML shell and metadata
  page.tsx                   Protected dashboard entry
  workspace.tsx              Dashboard, list, draft editor, detail and timeline
  access.tsx                 Shared sign-in and registration forms
  login/page.tsx
  register/page.tsx
  api/[...path]/route.ts     JSON route dispatcher and error responses
  style.css
lib/
  db.ts                      Supabase SSR, identity, profile and error mapping
  service.ts                 Request queries, statistics and RPC calls
  domain.ts                  Zod schemas, workflow policy and domain types
  registration.ts            Signup validation, throttling and Auth calls
  ai.ts                      Server-only OpenAI adapter
proxy.ts                     Session refresh and dashboard guard
supabase/migrations/
  202612180001_flow.sql
  202612180002_creator_registration.sql
scripts/
  seed.mjs
  race.mjs
tests/
  unit/
    ai.test.ts
    dashboard.test.ts
    domain.test.ts
    registration.test.ts
    routes.test.ts
    sql.test.ts
  integration/live.test.ts
  browser/
    flow.spec.ts
    login.spec.ts
    register.spec.ts
docs/
  badges/
  screenshots/
  defense.md
  demo-walkthrough.md
  performance.md
.env.example
playwright.config.ts
vercel.json
package.json
package-lock.json
```

## Local setup

Use Node.js 22.13 or newer in the Node 22 LTS line, npm and a dedicated Supabase project. No separate Express server or local Docker stack is required.

```sh
git clone https://github.com/PriyanshuSingh10114/PrewiseDigital-FullStack.git
cd PrewiseDigital-FullStack
npm ci
```

### Runtime environment

Create an ignored `.env.local` using the first block of [.env.example](.env.example). Use the exact application origin without a trailing slash.

```dotenv
APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
OPENAI_API_KEY=
LLM_MODEL=gpt-4o
```

The publishable key is for RLS-scoped access. Keep the OpenAI key server-side. Manual entry remains available when extraction is unconfigured.

### Database and Auth configuration

1. In a new project's Supabase SQL Editor, run [001 — workflow](supabase/migrations/202612180001_flow.sql) once, followed by [002 — Creator registration](supabase/migrations/202612180002_creator_registration.sql). For an existing installation with 001, run only 002. Neither signup nor seeding requires a reset.
2. Check `select public.registration_ready();` returns true. The trigger applies to new Auth accounts only. It preserves existing accounts and roles.
3. In **Authentication → Providers**, enable email/password and allow new users when provisioning is ready. Keep email confirmation enabled. Configure mail delivery and provider rate limits for the expected volume.
4. In **Authentication → URL Configuration**, set Site URL to the app origin and allow the exact sign-in redirect, e.g. `http://localhost:3000/login` for local development.
5. Run `npm run dev` and open [localhost:3000](http://localhost:3000). For a production build, run `npm run build` followed by `npm start`.

### Seed evaluation accounts

1. On a trusted workstation create a separate ignored `.env.seed`. Use three distinct synthetic addresses and unique random passwords of at least 16 characters.

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=
   SUPABASE_SERVICE_ROLE_KEY=
   CREATOR_EMAIL=
   CREATOR_PASSWORD=
   SECOND_EMAIL=
   SECOND_PASSWORD=
   REVIEWER_EMAIL=
   REVIEWER_PASSWORD=
   ```

2. Check that the project URL matches the intended evaluation project. Run `npm run seed`. The [script](scripts/seed.mjs) creates confirmed Auth users with trusted seed markers, then inserts missing profiles. CREATOR and SECOND receive Creator access. REVIEWER receives Reviewer access.
3. Reruns reuse matching marked accounts without changing passwords or overwriting roles. The script refuses unrelated addresses and inspects the first 1,000 users. Investigate a mismatch before proceeding.
4. In **Authentication → Users**, check the three accounts are confirmed. In the SQL Editor verify the role mapping without displaying addresses or passwords.

   ```sql
   select u.raw_app_meta_data ->> 'requestflow_seed' as account, p.role
   from auth.users u left join public.profiles p on p.id = u.id
   where u.raw_app_meta_data ? 'requestflow_seed'
   order by account;
   ```

5. Share only the three evaluation logins through a restricted assessment channel. Keep the service key, model key and environment files private. Rotate demo passwords after evaluation.

## Verification

| Command | Verified result |
| --- | --- |
| `npm run lint` | ESLint passed |
| `npm run typecheck` | Strict TypeScript passed |
| `npm run test` | 14 tests passed, including both migrations in embedded PostgreSQL |
| `npm run test:integration` | One hosted suite passed with synthetic accounts, including isolation and competing writes |
| `npm run test:e2e` | Eight browser tests passed, including registration controls, role restrictions and the mobile lifecycle |
| `npm run build` | Production build passed |

For hosted tests, use a dedicated synthetic project and a running build targeting that same project. Create ignored `.env.test` with `APP_URL`, the two public Supabase variables, the six evaluation account variables and `ISOLATED_TEST=yes`. Do not include admin keys. Install Chromium with `npx playwright install chromium` or set `BROWSER_CHANNEL=msedge` for installed Edge. These suites create synthetic records and retain their history.

Unit tests use simulated identities and mocked provider responses. The integration suite signs in using real Supabase Auth. Browser tests check login and registration at 360, 768 and 1440 px. A real verification email requires a separate controlled inbox. For independent PostgreSQL locking checks run `node scripts/race.mjs` with PostgreSQL binaries on PATH or `PG_BIN` set, and port 55987 available.

## Deployment

1. Connect the public repository's `main` branch to Vercel using the Next.js preset. [vercel.json](vercel.json) selects `npm run build`.
2. Configure only the five runtime values for production. Set `APP_URL=https://prewise-digital-fullstack.vercel.app`. Never upload `.env.seed` or admin keys.
3. Set the Supabase production Site URL to that origin. Allow `https://prewise-digital-fullstack.vercel.app/login` for email confirmation. Deploy after applying the migration and updating environment variables.
4. Check [health](https://prewise-digital-fullstack.vercel.app/api/health), anonymous redirects, login, account isolation, extraction and workflows in clean browser contexts. Health is a liveness check. A 403 on a valid mutation may indicate an origin mismatch. A 503 on registration warrants checking the migration and Auth settings.

## Design assumptions and trade-offs

This is a single-organization workspace. A Reviewer sees every submitted request in it, including those later cancelled. Use synthetic data for public evaluation. There is no role switching, reopening or multi-tenant partitioning. The dashboard keeps a complete small result in memory for up to 30 seconds and rechecks stale writes on the server. Refresh discards unsaved edits. An instance-local signup throttle complements provider limits but cannot enforce a distributed quota. Future work could add centralized signup throttling, cursor pagination and tenant-level policies.

## Author

<table>
  <tr>
    <td align="center" width="140">
      <a href="https://github.com/PriyanshuSingh10114"><img src="https://github.com/PriyanshuSingh10114.png?size=200" width="96" alt="Priyanshu Singh"></a>
    </td>
    <td>
      <strong>Priyanshu Singh</strong><br>
      Software Engineer · Full-stack development, AI applications and cloud infrastructure<br><br>
      <a href="https://github.com/PriyanshuSingh10114">GitHub profile</a> · <a href="https://www.loom.com/share/6c4823f7f93a40aeaa24ac36ec539128">Project walkthrough</a>
    </td>
  </tr>
</table>

### Previous experience

| Company | Technical focus |
| --- | --- |
| **QuickIntell** | Software engineering |
| **TM Cloud Solutions LLC** | AI application development |

[Back to top](#requestflow)
