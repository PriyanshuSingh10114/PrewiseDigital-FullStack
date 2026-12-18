import { test, expect } from "vitest";
import { request } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const env = parseEnv(
  readFileSync(process.env.REQUESTFLOW_TEST_ENV || ".env.test", "utf8"),
);
const origin = env.APP_URL!;
async function account(prefix: string) {
  const client = await request.newContext({
    baseURL: origin,
    extraHTTPHeaders: { origin },
  });
  const data = {
    email: env[prefix + "_EMAIL"]!,
    password: env[prefix + "_PASSWORD"]!,
  };
  const login = await client.post("/api/login", { data });
  expect(login.status()).toBe(200);
  const db = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL!,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  expect((await db.auth.signInWithPassword(data)).error).toBeNull();
  return { client, db };
}
test("isolated hosted application and PostgREST", async () => {
  expect(env.ISOLATED_TEST).toBe("yes");
  const [{ client: a, db }, { client: b }, { client: r, db: review }] =
    await Promise.all(["CREATOR", "SECOND", "REVIEWER"].map(account));
  const root = "/api/requests";
  const data = { title: crypto.randomUUID(), description: "Synthetic" };
  const anon = await request.newContext({ baseURL: origin });
  expect((await anon.get(root)).status()).toBe(401);
  expect((await r.post(root, { data })).status()).toBe(403);
  expect(
    (await r.post("/api/ai/extract", { data: { text: "test" } })).status(),
  ).toBe(403);
  expect(
    (
      await a.post(root, {
        headers: { origin: "https://invalid.example" },
        data,
      })
    ).status(),
  ).toBe(403);
  expect(
    (await a.post(root, { data: { ...data, status: "approved" } })).status(),
  ).toBe(422);
  expect(
    (
      await a.post(root, {
        headers: { "content-type": "application/json" },
        data: Buffer.from("{"),
      })
    ).status(),
  ).toBe(400);
  expect((await a.get(root + "/bad")).status()).toBe(422);
  expect(
    (
      await db
        .from("profiles")
        .update({ role: "reviewer" })
        .eq("role", "creator")
    ).error,
  ).toBeTruthy();
  expect((await db.from("requests").insert(data)).error).toBeTruthy();
  expect(
    (
      await review.rpc("write_request", {
        op: "create",
        heading: "x",
        body: "x",
      })
    ).error,
  ).toBeTruthy();
  for (const rival of ["rejected", "cancelled", "private", "rejection"]) {
    const created = await a.post(root, { data });
    expect(created.status()).toBe(201);
    const { data: item } = await created.json();
    expect(item).toMatchObject({ status: "draft", version: 1 });
    const path = root + "/" + item.id;
    const move = (
      who: typeof a,
      targetStatus: string,
      expectedVersion: number,
    ) =>
      who.post(path + "/transition", {
        data: { targetStatus, expectedVersion },
      });
    for (const client of [b, r]) {
      expect((await client.get(path)).status()).toBe(404);
      expect((await client.get(path + "/history")).status()).toBe(404);
      expect(
        (
          await client.patch(path, { data: { ...data, expectedVersion: 1 } })
        ).status(),
      ).toBe(404);
      expect((await move(client, "submitted", 1)).status()).toBe(404);
    }
    expect(
      (await (await b.get(root + "?q=" + data.title)).json()).pagination.total,
    ).toBe(0);
    expect((await move(a, "approved", 1)).status()).toBe(403);
    if (rival === "private") {
      expect((await move(a, "cancelled", 1)).status()).toBe(200);
      expect((await r.get(path)).status()).toBe(404);
      continue;
    }
    expect((await move(a, "submitted", 1)).status()).toBe(200);
    expect(
      (await a.patch(path, { data: { ...data, expectedVersion: 1 } })).status(),
    ).toBe(409);
    expect((await move(r, "cancelled", 2)).status()).toBe(403);
    if (rival === "rejection")
      expect((await move(r, "rejected", 2)).status()).toBe(200);
    else {
      const res = await Promise.all([
        move(r, "approved", 2),
        move(rival === "cancelled" ? a : r, rival, 2),
      ]);
      expect(res.map((x) => x.status()).sort()).toEqual([200, 409]);
    }
    const final = (await (await a.get(path)).json()).data;
    expect(final.version).toBe(3);
    expect(final.submitted_at).toBeTruthy();
    expect(["approved", rival === "rejection" ? "rejected" : rival]).toContain(
      final.status,
    );
    expect((await move(a, "cancelled", 3)).status()).toBe(409);
    const history = (await (await r.get(path + "/history")).json()).data;
    expect(history.map((e: { to_status: string }) => e.to_status)).toEqual([
      "draft",
      "submitted",
      final.status,
    ]);
  }
  for (const ctx of [a, b, r, anon]) await ctx.dispose();
}, 300000);
