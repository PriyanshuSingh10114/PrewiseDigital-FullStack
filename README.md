# RequestFlow

**[Open RequestFlow](https://prewise-digital-fullstack.vercel.app)** · [Sign in](https://prewise-digital-fullstack.vercel.app/login) · [GitHub repository](https://github.com/PriyanshuSingh10114/PrewiseDigital-FullStack)

Use the evaluation credentials supplied privately. The production workspace contains synthetic QA records.

**Prewise Digital · Full Stack Engineer Assignment**

![Next.js 16](docs/badges/next.svg) ![TypeScript 5.9](docs/badges/typescript.svg) ![Supabase PostgreSQL](docs/badges/supabase.svg) ![Tailwind CSS 4](docs/badges/tailwind.svg) ![OpenAI structured output](docs/badges/openai.svg)

RequestFlow helps a team track requests from draft to decision. **Creators** write a request or extract a draft from notes, check the details and submit it. **Reviewers** approve or reject submissions. Both roles can see the history of requests they have permission to read.

[Requirements](#requirements-checklist) · [Setup](#quick-start) · [Architecture](#architecture-and-assumptions) · [API](#http-contract) · [Tests](#verification) · [Deployment](#release)

## Requirements checklist

✅ indicates an implemented feature or a completed check. ❌ indicates an outstanding deliverable or a check that still needs to run. Implementation and hosted verification are tracked separately.

| Requirement | Status | Functionality and evidence |
| --- | :---: | --- |
| Next.js App Router and strict TypeScript | ✅ | [Route handlers](app/api/%5B...path%5D/route.ts) serve the UI's JSON API in the same application. |
| Creator and Reviewer authentication | ✅ | [Supabase SSR](lib/db.ts) verifies the user and reads the assigned role from a protected profile. |
| Persistent PostgreSQL storage | ✅ | The [migration](supabase/migrations/202612180001_flow.sql) defines tables, constraints, indexes, access policies and transactional writes. |
| Create and edit drafts | ✅ | Creators can save a title and description and edit their own drafts. Both fields are required. |
| Submit and cancel | ✅ | Owners can submit drafts and cancel drafts or submitted requests. |
| Approve and reject | ✅ | Reviewers can decide submitted requests only. [Workflow rules](lib/domain.ts) define all five permitted transitions. |
| Ownership and data isolation | ✅ | Creators see their own requests. Reviewers see only requests that were submitted at least once. |
| Retrieval and validation | ✅ | [Request service](lib/service.ts) supports list, detail and history. Strict Zod schemas reject invalid fields and protected properties. |
| Responsive dashboards | ✅ | [Workspace](app/workspace.tsx) includes role-specific actions, counts, status filters, title search and pagination. |
| Structured LLM extraction | ✅ | The [OpenAI adapter](lib/ai.ts) validates title and description. Users review the result before saving or enter fields manually. |
| Audit history and conflicting decisions | ✅ | PostgreSQL records each successful change atomically. Both [concurrency tests](scripts/race.mjs) passed locally. |
| Local quality checks | ✅ | Lint, typecheck, production build, seven Vitest tests and three login layout checks passed. |
| Public repository and setup guide | ✅ | [GitHub repository](https://github.com/PriyanshuSingh10114/PrewiseDigital-FullStack), commit history, setup instructions and [environment template](.env.example). |
| Hosted Supabase verification | ✅ | Production checks covered both roles, a second Creator, private drafts, forbidden writes and audit visibility. |
| Authenticated browser walkthrough | ✅ | [Production browser checks](docs/performance.md) covered both roles, five transitions, navigation and stale edits. |
| Live AI verification | ✅ | GPT-4o returned editable title and description fields. Counts stayed unchanged until Save draft. |
| Live deployment | ✅ | [Vercel production](https://prewise-digital-fullstack.vercel.app) passed sign-in, all five transitions, dashboard counts and responsive checks. |
| Recorded demo and submission | ❌ | Follow the [recording guide](docs/demo-walkthrough.md), verify playback and submit the links. |

<details>
<summary>Preview the sign-in screen</summary>

![RequestFlow sign-in screen from the local production build](docs/login.png)

</details>

## Quick start

Use Node 22 LTS (22.13 or newer), npm, and a fresh dedicated Supabase project. No separate application server or Docker required.

1. Run `npm ci`. Copy `.env.example` to `.env.local` and keep only the first five variables. Set APP_URL to the exact origin without a trailing slash, normally http://localhost:3000. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY from the project. Set OPENAI_API_KEY and LLM_MODEL (default gpt-4.1-mini) to enable extraction. Restart after changing configuration.
2. In the project's SQL Editor run the entire [migration](supabase/migrations/202612180001_flow.sql) once. Use a fresh database. Disable public signup and configure Auth Site URL to match APP_URL. Keep the public schema available to the Data API.
3. In a separate ignored `.env.seed` set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and CREATOR_EMAIL, CREATOR_PASSWORD, SECOND_EMAIL, SECOND_PASSWORD, REVIEWER_EMAIL, REVIEWER_PASSWORD. Use three distinct synthetic email addresses and unique random passwords of at least 16 characters. Run `npm run seed` locally. The script creates confirmed Auth users and inserts missing profiles, with SECOND as another Creator. It refuses unrelated existing users and leaves existing passwords and roles unchanged. Intended for small fresh projects under 1,000 users. Store the admin key securely outside the app after setup.
4. Run `npm run dev` and visit http://localhost:3000. For production locally run `npm run build` then `npm start`. Use one server at a time.

## Architecture and assumptions

```text
app/workspace.tsx → app/api/[...path]/route.ts → lib/db.ts (verified user and profile)
                                             → lib/domain.ts (Zod and action map)
                                             → lib/service.ts → RLS reads / write_request RPC
                                             → lib/ai.ts → OpenAI structured JSON
```

The protected root uses proxy.ts to refresh sessions and redirect signed-out visitors. Login and the API use server-managed Supabase SSR cookies. The UI retrieves its role from the server. Authentication identifies the caller, while the protected profile assigns authority. No role picker, signup UI, organization switching, delete or reopen. The dashboard keeps details and forms in component state. Refresh returns to the queue and discards unsaved changes.

- profiles maps auth.users UUIDs to one immutable application role. requests stores UUID, title, description, status, created_by, timestamps and integer version. Foreign keys prevent deletion of referenced identities and requests.
- Creators see only their own rows. Reviewers see rows with submitted_at set, including later cancellations. A cancelled draft stays private. History inherits request visibility. request_history records actor, action, prior and next state and time without storing content. The UI shows the latest 100 in chronological order.
- Only creators may create or edit an owned draft. The PRD leaves cancellation after rejection ambiguous. Review completion is final, so approved, rejected and cancelled are terminal. All allowed status changes follow.

| From | To | Actor |
|---|---|---|
| Draft | Submitted | Owner |
| Draft | Cancelled | Owner |
| Submitted | Cancelled | Owner |
| Submitted | Approved | Reviewer |
| Submitted | Rejected | Reviewer |

Direct table writes are revoked. A single security definer function handles create, edit and transition with fixed search path and trusted auth.uid(). It locks visible rows, checks the current version and policy, writes and audits atomically. A competing loser gets 409 and must review the current state. The API checks Origin for mutations. RLS and SQL checks also apply when clients bypass the UI and call PostgREST. Only the seed script uses admin access.

## HTTP contract

Send application/json and same-origin cookies. Responses use `{"data":...}` or `{"error":{"code":"CONFLICT","message":"Request changed. Review the latest version."}}`. Validation may include field details. Database output keys use snake_case. Input uses camelCase. Body limit 40,000 bytes.

| Method and path | Input or purpose |
|---|---|
| GET /api/health | Public liveness only |
| POST /api/login | email and password |
| POST /api/logout | Empty JSON object |
| GET /api/session | Verified id and role |
| GET /api/dashboard | Verified user, visible rows, counts, total and completeness for the initial view |
| GET /api/stats | Counts by visible status across filters |
| GET /api/requests | Optional status, q (title, 100 characters), page (1–100000), limit (1–50, default 20). Includes pagination with page, limit and total |
| POST /api/requests | `{"title":"Compute","description":"Provision staging"}` |
| GET /api/requests/{id} | Visible UUID. Add `?include=history` to return the latest 100 events alongside the record |
| PATCH /api/requests/{id} | `{"title":"Staging","description":"Provision compute","expectedVersion":1}` |
| POST /api/requests/{id}/transition | `{"targetStatus":"submitted","expectedVersion":2}` |
| GET /api/requests/{id}/history | Visible timeline |
| POST /api/ai/extract | `{"text":"Please provision staging compute."}` |

Success 200, created 201. Errors include 400 malformed JSON/content type, 401 authentication, 403 role/origin, 404 inaccessible or missing, 405 unsupported method, 409 stale or illegal state, 413 oversized body, 422 invalid fields, 429 quota, 500 unexpected, 502 upstream failure or invalid output and 503 missing configuration.

Extraction is an assistive interpretation of the email requirement. It sends only the supplied notes (1–6000 characters) with fixed instructions to ignore embedded commands, no tools and no database context. Native JSON schema plus strict Zod permit only trimmed title (1–120) and description (1–5000). The model can make mistakes. Review and edit before explicitly saving, then submit separately. PostgreSQL ai_usage permits ten attempts per creator per fixed hour, counting upstream failures. Timeout is 20 seconds. Manual entry works without AI. Use synthetic notes only.

## Verification

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` are the local CI checks. Vitest includes a fresh embedded PostgreSQL migration with simulated auth.uid(), SQL grants, state-machine parity, route checks and mocked AI. These do not demonstrate Supabase JWT behavior.
- For hosted integration use an isolated second project. Repeat setup and point the running app at that project. Create ignored `.env.test` with APP_URL, the two NEXT_PUBLIC variables, all six account variables and ISOLATED_TEST=yes. Never include an admin key. Verify the running server and test file target the same isolated project. Run `npm run test:integration` against the running server. This creates retained synthetic rows, tests actual authenticated clients, isolation, transitions and two competing writes.
- Run `npx playwright install chromium` and `npm run test:e2e` with the same server and file. Alternatively set BROWSER_CHANNEL=msedge for installed Edge. Login-only checks can run without credentials via `npx playwright test login.spec.ts`. Run a separate real extraction from the UI and confirm no record appears until Save draft.
- Optional native concurrency check with PostgreSQL binaries on PATH or PG_BIN set to their directory. Run `node scripts/race.mjs` as a non-root user with port 55987 free. This initializes a temporary password-protected loopback cluster with simulated identities and uses separate psql connections. Both approve/reject and approve/cancel passed on PostgreSQL 18.4. Each produced one success, one PT409 and three total events at version 3.
- Local verification on December 18, 2026 passed lint, strict typechecking, production build, ten Vitest tests and three Edge login layouts (360, 768 and 1440 px). See [dashboard performance](docs/performance.md) for authenticated workflow checks and before/after measurements. Production smoke tests on December 18, 2026 verified GPT-4o extraction and all five transitions with separate browser contexts. The dashboards passed horizontal overflow checks at 360, 768 and 1440 px. The separate integration suite requires an isolated test project.

## Release

1. Review tracked files with `git status --short` and run the [local checks](#verification).
2. Import the repository's `main` branch into Vercel using the Next.js preset and Node 22.
3. Configure only the five runtime variables from [Quick start](#quick-start). Set `APP_URL` and the Supabase Auth Site URL to the final HTTPS origin. Redeploy after configuration changes.
4. Keep preview and production projects separate. Never upload seed or test secrets. Share dedicated synthetic evaluation credentials privately. Anyone using a shared account can see its activity.

Verify without platform login in a clean browser. Check health, anonymous redirect, both roles, private drafts, extraction, submission, cancellation, review, refresh, invalid transitions, direct forbidden requests and mobile layout. If origin fails, compare protocol, host and port exactly. If login fails, check confirmed users and profiles. For extraction errors check provider access, model and quota. Roll back the Vercel revision if smoke checks fail and preserve database records.

See the [recording checklist](docs/demo-walkthrough.md) and [interview guide](docs/defense.md). Review the employer's rules and submit verified links personally. Future improvements include cursor pagination, aggregated counts, deeper browser coverage and multi-organization isolation if needed.
