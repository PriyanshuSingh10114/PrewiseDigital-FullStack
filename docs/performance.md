# Dashboard performance

Measured on 18 December 2026 in Edge with Playwright against local Next.js production builds and hosted Supabase. The baseline was commit `7cdf139`. These are single observed wall-clock samples in milliseconds for each role. Each sample includes browser interaction, data loading and waiting for the enabled dashboard or detail view.

| Interaction | Creator before | Creator after | Reviewer before | Reviewer after | Browser API calls before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sign in through dashboard readiness | 10,996 | 1,443 | 9,254 | 937 | 4 → 2 |
| Reload dashboard | 12,448 | 613 | 11,420 | 595 | 3 → 1 |
| Select Approved | 5,057 | 142 | 3,451 | 164 | 2 → 0 |
| Open first approved request and history | 5,554 | 421 | 6,008 | 419 | 2 → 1 |
| Return to filtered dashboard | 2,970 | 90 | 4,469 | 98 | 2 → 0 |

The API column excludes document and Next.js route requests. Both datasets fit within one page. Network latency varied substantially. An earlier optimized Creator reload took 9,016 ms. The timings describe these runs only. The reductions in request counts are more repeatable.

## What changed

- Previously the browser waited for session verification, then requested the list and statistics separately. Each handler verified the user and read a profile. Statistics issued five count queries. The new private, no-store `GET /api/dashboard` verifies once and returns the user, rows, counts, total and a completeness flag. Login uses the Auth server's password verification result and looks up the protected profile. Subsequent API calls still verify identity independently.
- A complete result of at most ten visible requests supports local status and title filtering for up to 30 seconds. Search runs on submit. The snapshot lives in the mounted workspace and is cleared on sign-out. Other tabs receive an auth change notification. No authenticated response goes into shared storage.
- For larger lists the server returns a paginated view. Statistics use a bounded status projection and fall back to exact per-status counts if the result is incomplete. Reviewers start with submitted requests. Filters and pagination do not fetch fresh statistics on every click.
- `GET /api/requests/{id}?include=history` embeds the latest 100 visible events and presents them chronologically. Both tables retain RLS. The original detail and history endpoints remain available.
- A mutation updates the list and counts only after the database returns the committed row. Activity loads independently. A stale version triggers a 409 and fresh reads. No action is automatically retried. The logo resets the current dashboard view using a Next.js Link. Browser history restoration and cross-tab identity changes retain defensive redirects.
- Existing indexes cover creator and update time, status and update time, and request and history time. On a disposable PostgreSQL 18 cluster with two requests and simulated identities, EXPLAIN ANALYZE measured 0.201 ms for the list, 0.068 ms for a submitted count and 0.331 ms for a history scan. These are small local samples. Hosted execution plans were unavailable. No schema change was justified by this evidence.

## Repeat the checks

Use the [setup guide](../README.md) with isolated evaluation accounts. Run `npm run build` and `npm start`. In a clean browser context record the network waterfall for sign-in, reload, the Approved filter, the first approved request and Dashboard. Repeat for the other role. Keep at least one approved request and fewer than eleven visible requests for this comparison. Measure from each interaction until the fieldset is enabled and the relevant rows or timeline are visible. Record document loads separately from API calls.

The production Playwright checks exercised all five transitions, keyboard and pointer logo navigation, counts after committed writes, both sign-outs and a concurrent draft edit. A stale submission returned 409, displayed the newer draft and showed no success banner. Test requests remain in the evaluation database.
