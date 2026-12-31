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
create table profiles(id uuid, username text);
create table blocked_users(blocker_id uuid,blocked_id uuid);
create table follows(follower_id uuid,following_id uuid);
create table goals(id uuid primary key,user_id uuid,title text,is_completed bool,goal_type text);
create table goal_milestones(goal_id uuid,user_id uuid,status text);
insert into goals values ('${a}','${a}','Run',false,'personal');
insert into goal_milestones values ('${a}','${a}','completed');
insert into profiles values ('${a}','Alice'),('${b}','Bob'),('${c}','Clara');
insert into follows values ('${a}','${b}'),('${b}','${a}'),('${a}','${c}');`);
await db.exec(readFileSync("database/partners-2.1.sql", "utf8"));
const login = (id) => db.exec(`set role authenticated;set test.uid='${id}'`);
const call = async (op = "list", ref = null, name = null) =>
  (await db.query("select hf_partners($1,$2,$3) as pairs", [op, ref, name]))
    .rows[0].pairs;
await db.exec("set role anon");
await assert.rejects(call());
await login(a);
await assert.rejects(db.exec("select * from hf_goal_partners"));
await assert.rejects(call("invite", a, "Alice"));
await assert.rejects(call("invite", a, "Clara"));
const [{ id }] = await call("invite", a, "Bob");
await assert.rejects(call("accept", id));
await login(c);
assert.deepEqual(await call(), []);
await assert.rejects(call("accept", id));
await login(b);
await assert.rejects(call("invite", a, "Alice"));
assert.equal((await call())[0].reached, null);
await assert.rejects(call("cheer", id));
assert.equal((await call("accept", id))[0].reached, 1);
await call("cheer", id);
await login(a);
assert.equal((await call())[0].cheer, "Keep going!");
await db.exec(`reset role;insert into blocked_users values ('${b}','${a}')`);
await login(b);
assert.deepEqual(await call(), []);
await assert.rejects(call("cheer", id));
await call("remove", id);
await db.exec("reset role;delete from blocked_users");
await login(a);
assert.deepEqual(await call(), []);
await db.close();
console.log(
  "Partner invitations, consent, isolation, blocks and removal passed",
);
