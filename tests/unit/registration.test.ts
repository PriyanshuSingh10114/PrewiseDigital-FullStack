import { expect, test, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { registration, register, limitSignup } from "../../lib/registration";
import type { DB } from "../../lib/db";
const password = crypto.randomUUID();
const fields = {
  email: "new@example.com",
  password,
  confirmPassword: password,
};
test("strict registration refuses mass assignment, mismatch and weak input", () => {
  expect(registration.parse(fields)).toEqual(fields);
  for (const extra of [
    { role: "reviewer" },
    { metadata: {} },
    { email: "invalid" },
    { password: "short", confirmPassword: "short" },
    { confirmPassword: "different" },
  ])
    expect(registration.safeParse({ ...fields, ...extra }).success).toBe(false);
});
test("signup burst limit expires", () => {
  for (let i = 0; i < 5; i++) limitSignup("burst", i);
  expect(() => limitSignup("burst", 6)).toThrow("Too many");
  expect(() => limitSignup("burst", 900001)).not.toThrow();
});
test("preflight blocks missing migration and duplicate signup does not reveal membership", async () => {
  const signUp = vi
    .fn()
    .mockResolvedValueOnce({ data: { session: null, user: null }, error: null })
    .mockResolvedValueOnce({ error: { code: "user_already_exists" } });
  const db = {
    rpc: vi
      .fn()
      .mockResolvedValueOnce({ data: false })
      .mockResolvedValue({ data: true }),
    auth: { signUp },
  } as unknown as DB;
  const req = new Request("http://localhost/api/register");
  await expect(register(db, fields, req)).rejects.toMatchObject({
    status: 503,
  });
  expect(signUp).not.toHaveBeenCalled();
  for (let i = 0; i < 2; i++)
    expect(await register(db, fields, req)).toEqual({ state: "pending" });
  expect(signUp.mock.calls[0][0].options).not.toHaveProperty("data");
});
test("new Auth rows default to Creator even with forged metadata, preserve seeded roles and enforce RLS", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`create role authenticated;create role anon;create role service_role;create schema auth;
create table auth.users(id uuid primary key,raw_app_meta_data jsonb,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
grant usage on schema auth to authenticated;`);
    const migrate = (name: string) =>
      pg.exec(readFileSync("supabase/migrations/" + name + ".sql", "utf8"));
    await migrate("202612180001_flow");
    const [reviewer, owner, other, seed] = Array.from({ length: 4 }, () =>
      crypto.randomUUID(),
    );
    await pg.exec(`insert into auth.users(id) values('${reviewer}'),('${other}');
insert into profiles(id,role) values('${reviewer}','reviewer'),('${other}','creator');
insert into requests(title,description,created_by)values('Private','Text','${other}')`);
    await migrate("202612180002_creator_registration");
    await pg.exec(
      `insert into auth.users values('${owner}','{}','{"role":"reviewer","requestflow_seed":"REVIEWER"}'),('${seed}','{"requestflow_seed":"REVIEWER"}','{}')`,
    );
    expect(
      (await pg.query("select role from profiles where id=$1", [reviewer]))
        .rows,
    ).toEqual([{ role: "reviewer" }]);
    expect(
      (await pg.query("select role from profiles where id=$1", [seed])).rows,
    ).toEqual([]);
    await pg.exec("set role anon");
    expect(
      (await pg.query("select registration_ready() as ready")).rows,
    ).toEqual([{ ready: true }]);
    await expect(pg.exec("select * from requests")).rejects.toMatchObject({
      code: "42501",
    });
    await pg.exec(`set role authenticated;set test.uid='${owner}'`);
    expect((await pg.query("select role from profiles")).rows).toEqual([
      { role: "creator" },
    ]);
    expect((await pg.query("select * from requests")).rows).toEqual([]);
    await expect(
      pg.exec("update profiles set role='reviewer'"),
    ).rejects.toMatchObject({ code: "42501" });
    await pg.exec("select write_request('create',null,null,'First','Draft')");
    expect((await pg.query("select created_by from requests")).rows).toEqual([
      { created_by: owner },
    ]);
  } finally {
    await pg.close();
  }
}, 60000);
