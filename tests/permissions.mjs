// Disposable PostgreSQL only. No network or live credentials.
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const db = new PGlite();
const a = "00000000-0000-4000-8000-000000000001",
  b = "00000000-0000-4000-8000-000000000002";
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('${a}'),('${b}');
create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
grant usage on schema auth to authenticated;`);
await db.exec(
  readFileSync(new URL("../database/proposal.sql", import.meta.url), "utf8"),
);
await db.exec(
  readFileSync(new URL("../database/adapter.sql", import.meta.url), "utf8"),
);
await db.exec(`set role authenticated;set test.uid='${a}';
insert into hf_private_journal(entry_day,body) values(current_date,'test');
insert into hf_daily_plans(plan) values('{}');
update hf_private_journal set body='edited';set test.uid='${b}';`);
for (const table of ["hf_private_journal", "hf_daily_plans"]) {
  assert.equal((await db.query("select * from " + table)).rows.length, 0);
  assert.equal((await db.query("delete from " + table)).affectedRows, 0);
}
assert.equal(
  (await db.query("update hf_private_journal set body='x'")).affectedRows,
  0,
);
await assert.rejects(
  db.exec(
    `insert into hf_private_journal(owner_id,entry_day,body) values('${a}',current_date,'fake')`,
  ),
  { code: "42501" },
);
await db.exec("set role anon");
await assert.rejects(db.exec("select * from hf_private_journal"), {
  code: "42501",
});
await db.exec(`set role authenticated;set test.uid='${a}'`);
assert.equal(
  (await db.query("select body from hf_private_journal")).rows[0].body,
  "edited",
);
assert.equal(
  (await db.query("delete from hf_private_journal")).affectedRows,
  1,
);
await db.exec(`set test.uid='${b}'`);
const write = (owner, rev, notes = [], remove = "{}") =>
  db.query("select hf_save_daily($1,$2,$3,$4,$5) as revision", [
    owner,
    rev,
    '{"items":[],"goals":[]}',
    JSON.stringify(notes),
    remove,
  ]);
const read = async () =>
  (await db.query("select hf_read_daily() as snapshot")).rows[0].snapshot;
assert.equal((await read()).revision, 0);
const row = {
  id: a,
  day: "2026-12-28",
  body: "private",
  review: true,
  stamp: 1798491000000,
};
await write(b, 0, [row]);
assert.deepEqual((await read()).notes, [row]);
await assert.rejects(write(b, 0), { code: "40001" });
await assert.rejects(write(a, 1), { code: "42501" });
await write(b, 1, [{ ...row, body: "changed" }]);
assert.equal((await read()).notes[0].body, "changed");
await db.exec(`set test.uid='${a}'`);
assert.equal((await read()).notes.length, 0);
await db.exec(`set test.uid='${b}'`);
await write(b, 2, [], "{" + a + "}");
assert.equal((await read()).notes.length, 0);
await db.close();
console.log("Owner CRUD, isolation, spoof and anonymous checks passed");
