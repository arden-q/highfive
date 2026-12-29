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
await db.exec(readFileSync(new URL('../database/multi.sql',import.meta.url),'utf8'))
await db.exec(`create schema storage; create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(name text,bucket_id text);alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;grant insert,select on storage.objects to authenticated;`)
await db.exec(readFileSync(new URL('../database/media.sql',import.meta.url),'utf8'))
await login(a)
const id=(await db.query("insert into hf_contests(code,opens,ends) values('club',now()-interval '2 days',now()+interval '1 day') returning id")).rows[0].id
const enroll=`insert into hf_entries(contest,targets) values('${id}',array['Run twice','Read'])`
await db.exec(enroll)
await deny("update hf_entries set targets=array['Change']")
await deny(`insert into hf_evidence(contest,slot,note) values('${id}',3,'spoof')`)
const path=id+'/'+a+'/1/'+a+'.jpg'
await db.exec(`insert into storage.objects values('${path}','hf-round-proof')`)
await db.exec(`insert into hf_evidence(contest,slot,note,media) values ('${id}',1,'ran twice','${path}'),('${id}',2,'read',null)`)
await login(c)
await deny(enroll)
const count=async t=> (await db.query("select * from "+t)).rows.length
assert.equal(await count('hf_evidence'),0)
assert.equal(await count('storage.objects'),0)
await login(b)
await db.exec(enroll)
await deny(`insert into storage.objects values('${path}','hf-round-proof')`)
assert.equal(await count('storage.objects'),1)
await db.exec(`insert into hf_evidence(contest,slot,note,missed) values('${id}',1,'done',false),('${id}',2,'',true)`)
const cast=(subject,slot)=>`insert into hf_choices(contest,subject,slot,decision) values('${id}','${subject}',${slot},'Met')`
await deny(cast(a,1))
await db.exec("reset role;update hf_contests set ends=now()-interval '1 hour'")
await login(b)
await deny(cast(b,1))
await db.exec(cast(a,1))
await db.exec(cast(a,2))
await assert.rejects(db.exec(cast(a,1)),{code:'23505'})
await login(a)
assert.equal(await count('hf_choices'),0)
await deny(cast(b,2))
await db.exec("reset role;update hf_contests set ends=now()-interval '25 hours'")
await login(a)
await deny(cast(b,1))
assert.equal(await count('hf_choices'),2)
await login(c)
assert.equal(await count('hf_choices'),0)
await db.close()
console.log("Multi-goal ballots, deadlines, locks and isolated media checks passed")
