import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { actions, states } from "../../lib/domain";
test("fresh migration, RLS, grants, RPC parity, audit and credits", async () => {
  const db = new PGlite();
  const ids = Array.from({ length: 3 }, () => crypto.randomUUID());
  await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
grant usage on schema auth to authenticated;`);
  await db.exec(
    readFileSync("supabase/migrations/202612180001_flow.sql", "utf8"),
  );
  for (const [i, id] of ids.entries()) {
    await db.query("insert into auth.users values($1)", [id]);
    await db.query("insert into profiles(id,role) values($1,$2)", [
      id,
      i === 2 ? "reviewer" : "creator",
    ]);
  }
  const login = (n: number) =>
    db.exec(`set role authenticated;set test.uid='${ids[n]}'`);
  await login(0);
  const create = async () =>
    (
      await db.query<{ id: string }>(
        "select id from write_request('create',null,null,'Title','Body')",
      )
    ).rows[0].id;
  const rid = await create();
  for (const sql of [
    "update profiles set role='reviewer'",
    "delete from request_history",
    "update requests set status='approved'",
    "insert into requests default values",
  ])
    await expect(db.exec(sql)).rejects.toMatchObject({ code: "42501" });
  for (let i = 0; i < 11; i++)
    expect((await db.query("select take_credit() as ok")).rows[0]).toEqual({
      ok: i < 10,
    });
  await db.query(
    "select write_request('transition',$1,1,null,null,'cancelled')",
    [rid],
  );
  for (const n of [1, 2]) {
    await login(n);
    for (const table of ["requests", "request_history"])
      expect((await db.query("select * from " + table)).rows).toEqual([]);
    await expect(
      db.query("select write_request('edit',$1,2,'x','y')", [rid]),
    ).rejects.toMatchObject({ code: "PT404" });
  }
  await db.exec("set role anon");
  await expect(create()).rejects.toMatchObject({ code: "42501" });
  await login(0);
  const lifecycle = await create();
  await db.query("select write_request('edit',$1,1,'Edited','Body')", [
    lifecycle,
  ]);
  await expect(
    db.query("select write_request('edit',$1,1,'Stale','Body')", [lifecycle]),
  ).rejects.toMatchObject({ code: "PT409" });
  await db.query(
    "select write_request('transition',$1,2,null,null,'submitted')",
    [lifecycle],
  );
  await login(2);
  const submitted = await db.query<{ submitted_at: Date }>(
    "select submitted_at from requests where id=$1",
    [lifecycle],
  );
  expect(submitted.rows).toHaveLength(1);
  await db.query(
    "select write_request('transition',$1,3,null,null,'approved')",
    [lifecycle],
  );
  await expect(
    db.query("select write_request('transition',$1,3,null,null,'rejected')", [
      lifecycle,
    ]),
  ).rejects.toMatchObject({ code: "PT409" });
  await login(0);
  expect(
    (
      await db.query(
        "select title,status,version,submitted_at from requests where id=$1",
        [lifecycle],
      )
    ).rows,
  ).toEqual([
    { ...submitted.rows[0], title: "Edited", status: "approved", version: 4 },
  ]);
  expect(
    (
      await db.query("select * from request_history where request_id=$1", [
        lifecycle,
      ])
    ).rows,
  ).toHaveLength(4);
  for (const state of states)
    for (const target of states)
      for (const n of [0, 1, 2]) {
        await login(0);
        const id = await create();
        await db.exec("reset role");
        await db.query(
          "update requests set status=$1,submitted_at=case when $1='draft' then null else now() end where id=$2",
          [state, id],
        );
        await login(n);
        const attempt = db.query(
          "select status from write_request('transition',$1,1,null,null,$2)",
          [id, target],
        );
        const allowed = actions(
          n === 2 ? "reviewer" : "creator",
          state,
          n === 0,
        ).includes(target);
        if (allowed) expect((await attempt).rows).toEqual([{ status: target }]);
        else
          await expect(attempt).rejects.toMatchObject({
            code: expect.stringMatching(/^PT40[349]$/),
          });
        await login(0);
        expect(
          (
            await db.query(
              "select * from request_history where request_id=$1",
              [id],
            )
          ).rows.length,
        ).toBe(allowed ? 2 : 1);
      }
  await db.close();
}, 60000);
