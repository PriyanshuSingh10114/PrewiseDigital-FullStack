// Disposable loopback-only cluster. No existing database connection is used.
import { execFileSync, execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import assert from "node:assert/strict";
const dir = mkdtempSync(join(tmpdir(), "requestflow-"));
const data = join(dir, "pg");
const bin = (name) =>
  join(
    process.env.PG_BIN || "",
    name + (process.platform === "win32" ? ".exe" : ""),
  );
const password = randomUUID(),
  port = "55987";
const options = {
  windowsHide: true,
  encoding: "utf8",
  env: { ...process.env, PGPASSWORD: password, PGCLIENTENCODING: "UTF8" },
};
const ctl = (...args) =>
  execFileSync(bin("pg_ctl"), ["-D", data, "-w", ...args], {
    ...options,
    stdio: "ignore",
  });
const sql = async (query) =>
  (
    await promisify(execFile)(
      bin("psql"),
      [
        "-X",
        "-h",
        "127.0.0.1",
        "-p",
        port,
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-Atq",
        "-v",
        "ON_ERROR_STOP=1",
        "-v",
        "VERBOSITY=verbose",
        "-c",
        query,
      ],
      options,
    )
  ).stdout.trim();
let started = false;
try {
  const pwfile = join(dir, "secret");
  writeFileSync(pwfile, password + "\n", { mode: 0o600 });
  execFileSync(
    bin("initdb"),
    [
      "-D",
      data,
      "-U",
      "postgres",
      "--no-locale",
      "-E",
      "UTF8",
      "-A",
      "scram-sha-256",
      "--pwfile=" + pwfile,
    ],
    options,
  );
  rmSync(pwfile);
  ctl("-l", join(dir, "server.log"), "-o", "-h 127.0.0.1 -p " + port, "start");
  started = true;
  const owner = randomUUID(),
    reviewer = randomUUID();
  await sql(`create role authenticated;create role anon;create role service_role;
create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
grant usage on schema auth to authenticated;
insert into auth.users values('${owner}'),('${reviewer}');`);
  await sql(readFileSync("supabase/migrations/202612180001_flow.sql", "utf8"));
  await sql(
    `insert into profiles(id,role) values('${owner}','creator'),('${reviewer}','reviewer')`,
  );
  const as = (id, q) => sql(`set role authenticated;set test.uid='${id}';${q}`);
  for (const rival of ["rejected", "cancelled"]) {
    const id = await as(
      owner,
      "select id from write_request('create',null,null,'Race','Synthetic')",
    );
    const move = (actor, version, target) =>
      as(
        actor,
        `begin; select status from write_request('transition','${id}',${version},null,null,'${target}');select pg_sleep(0.25);commit;`,
      );
    await move(owner, 1, "submitted");
    const results = await Promise.allSettled([
      move(reviewer, 2, "approved"),
      move(rival === "cancelled" ? owner : reviewer, 2, rival),
    ]);
    const winners = results.filter((x) => x.status === "fulfilled");
    assert.equal(winners.length, 1);
    assert.match(
      results.find((x) => x.status === "rejected").reason.stderr,
      /PT409/,
    );
    const state = await as(
      owner,
      `select status,version,(select count(*) from request_history where request_id='${id}') from requests where id='${id}'`,
    );
    assert.equal(state, winners[0].value + "|3|3");
    console.log(
      "Approved vs " + rival + " passed, status|version|events = " + state,
    );
  }
} finally {
  if (started) ctl("stop");
  rmSync(dir, { recursive: true, force: true });
}
