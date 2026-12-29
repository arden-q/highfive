import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const db = new PGlite();
const [a, b, c] = [1, 2, 3].map(
  (x) => "00000000-0000-4000-8000-00000000000" + x,
);
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('${a}'),('${b}'),('${c}');
create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
grant usage on schema auth to authenticated;
create table goals(user_id uuid,challenge_id text,goal_type text);
insert into goals values ('${a}','club','competition'),('${b}','club','competition');
grant select on goals to authenticated;`);
await db.exec(
  readFileSync(new URL("../database/review.sql", import.meta.url), "utf8"),
);
async function login(id) {
  await db.exec(`set role authenticated;set test.uid='${id}'`);
}
const deny = (sql) => assert.rejects(db.exec(sql), { code: "42501" });
const enroll =
  "insert into hf_pledges(code,commitment) values ('club','Run twice')";
const cast = (id) =>
  `insert into hf_ballots(code,subject,decision) values ('club','${id}','met')`;
await login(a);
await db.exec(
  "insert into hf_rounds values('club',now()+interval '1 day',now()+interval '2 days',now()+interval '3 days')",
);
await db.exec(enroll);
await deny("update hf_pledges set commitment='rewrite'");
await deny("update hf_pledges set evidence='early'");
await login(c);
await deny(enroll);
assert.equal((await db.query("select * from hf_pledges")).rows.length, 0);
await login(b);
await db.exec(enroll);
await deny(cast(a));
await db.exec("reset role;update hf_rounds set opens=now()-interval '3 days'");
await login(a);
assert.equal(
  (await db.query("update hf_pledges set evidence='two runs'")).affectedRows,
  1,
);
await db.exec("reset role;update hf_rounds set ends=now()-interval '2 days'");
await login(a);
await deny(cast(a));
await db.exec(cast(b));
await assert.rejects(db.exec(cast(b)), { code: "23505" });
await login(b);
assert.equal((await db.query("select * from hf_ballots")).rows.length, 0);
await db.exec("reset role;update hf_rounds set closes=now()-interval '1 day'");
await login(b);
await deny(cast(a));
assert.equal((await db.query("select * from hf_ballots")).rows.length, 1);
await db.close();
console.log(
  "Review membership, locking, deadlines, ballot privacy and voting restrictions passed",
);
