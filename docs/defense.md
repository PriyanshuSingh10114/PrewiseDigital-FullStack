# Thirty-minute walkthrough

1. **Workflow (4 min)** Trace actions in lib/domain.ts to check and write_request. Explain why rejection ends review and why a cancelled draft stays invisible. Show exhaustive parity tests.
2. **Boundary (4 min)** TypeScript checks code during development. Zod validates untrusted JSON at runtime. Trace a forged createdBy and a stale expectedVersion.
3. **Identity (4 min)** Supabase getUser verifies cookies. The protected profile supplies the role. Show RLS filtering a list and explain why denied reads look missing.
4. **Database (5 min)** Direct PostgREST callers can skip Next.js. Explain revoked writes, restricted function grants, empty search path, qualified tables and explicit identity checks inside the privileged RPC.
5. **Contention (5 min)** Two reviewers see v2. The winner locks, updates to v3 and appends history. The loser sees v3 after waiting and gets 409. A failed history insert rolls back the update. Explain why embedded tests alone cannot demonstrate concurrent JWT requests.
6. **AI (4 min)** A prompt cannot enforce truth. Narrow input, strict schema, independent validation, no tools and explicit human review reduce exposure. Explain timeout, fixed hourly credits and manual recovery.
7. **Scaling (4 min)** Discuss count queries, offset drift during concurrent writes, title substring scans, latest 100 events and single organization. Consider an aggregate RPC, cursor pagination, trigram index, tenant-aware policies and stronger per-account abuse monitoring.

