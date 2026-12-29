-- Staging proposal after review.sql. New names only. No change to legacy rounds.
begin;
create table public.hf_contests (
 id uuid primary key default gen_random_uuid(),
 code text not null check (length(code) between 1 and 100 and code !~ '/'),
 creator uuid default auth.uid() references auth.users(id) on delete set null,
 opens timestamptz not null, ends timestamptz not null,
 check (opens<ends)
);
create index hf_contests_by_group on public.hf_contests(code,opens desc);
create function public.hf_targets_ok(t text[]) returns boolean language sql immutable security invoker set search_path='' as $$
select coalesce(array_ndims(t)=1 and array_lower(t,1)=1 and cardinality(t)>0 and
 (select count(distinct lower(trim(x))) from unnest(t) x where length(trim(x)) between 1 and 400)=cardinality(t),false)
$$;
create table public.hf_entries (
 contest uuid references public.hf_contests(id) on delete cascade,
 member uuid default auth.uid() references auth.users(id) on delete cascade,
 targets text[] not null check(public.hf_targets_ok(targets)),
 withdrawn boolean not null default false,
 primary key(contest,member)
);
create table public.hf_evidence (
 contest uuid, member uuid default auth.uid(), slot int check(slot>0),
 note text not null default '' check(length(note)<=1600),
 media text, missed boolean not null default false,
 primary key(contest,member,slot),
 foreign key(contest,member) references public.hf_entries on delete cascade,
 check((missed and note='' and media is null) or
 (not missed and (length(trim(note))>0 or media is not null))),
 check(media is null or media ~ ('^'||contest::text||'/'||member::text||'/'||slot::text||'/[0-9a-f-]{36}[.](jpg|png|webp|mp4|mov|webm)$'))
);
create table public.hf_choices (
 contest uuid, voter uuid default auth.uid(), subject uuid, slot int,
 decision text not null check(decision in ('Met','Missed','Abstain')),
 primary key(contest,voter,subject,slot), check(voter<>subject),
 foreign key(contest,voter) references public.hf_entries on delete cascade,
 foreign key(contest,subject,slot) references public.hf_evidence on delete cascade
);
alter table public.hf_contests enable row level security;
alter table public.hf_entries enable row level security;
alter table public.hf_evidence enable row level security;
alter table public.hf_choices enable row level security;
revoke all on public.hf_contests,public.hf_entries,public.hf_evidence,public.hf_choices from public,anon,authenticated;
grant select on public.hf_contests,public.hf_entries,public.hf_evidence,public.hf_choices to authenticated;
grant insert(code,opens,ends) on public.hf_contests to authenticated;
grant insert(contest,targets),update(withdrawn) on public.hf_entries to authenticated;
grant insert(contest,slot,note,media,missed) on public.hf_evidence to authenticated;
grant insert(contest,subject,slot,decision) on public.hf_choices to authenticated;

create policy hf_contest_read on public.hf_contests for select to authenticated using(public.hf_group_member(code));
create policy hf_contest_add on public.hf_contests for insert to authenticated
 with check(creator=auth.uid() and public.hf_group_member(code) and ends>now());
create policy hf_entry_read on public.hf_entries for select to authenticated
 using(exists(select from public.hf_contests c where c.id=contest));
create policy hf_entry_add on public.hf_entries for insert to authenticated
 with check(member=auth.uid() and exists(select from public.hf_contests c where c.id=contest and now()<c.ends));
create policy hf_entry_out on public.hf_entries for update to authenticated
 using(member=auth.uid() and not withdrawn and exists(select from public.hf_contests c where c.id=contest and now()<c.ends))
 with check(member=auth.uid() and withdrawn);

create function public.hf_in_round(r uuid, who uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from public.hf_entries e where e.contest=r and e.member=who and not e.withdrawn)
$$;
revoke all on function public.hf_in_round(uuid,uuid) from public,anon;
grant execute on function public.hf_in_round(uuid,uuid) to authenticated;
create policy hf_evidence_read on public.hf_evidence for select to authenticated
 using(public.hf_in_round(contest,auth.uid()) and public.hf_in_round(contest,member));
create policy hf_evidence_add on public.hf_evidence for insert to authenticated
 with check(member=auth.uid() and exists(select from public.hf_entries e join public.hf_contests c on e.contest=c.id
 where c.id=hf_evidence.contest and e.member=auth.uid() and not e.withdrawn and
 hf_evidence.slot<=cardinality(e.targets) and now()>=c.opens and now()<c.ends));
create policy hf_choice_read on public.hf_choices for select to authenticated
 using(public.hf_in_round(contest,auth.uid()) and
 (voter=auth.uid() or exists(select from public.hf_contests c where c.id=contest and now()>=c.ends+interval '24 hours')));
create policy hf_choice_add on public.hf_choices for insert to authenticated
 with check(voter=auth.uid() and subject<>voter and public.hf_in_round(contest,voter) and public.hf_in_round(contest,subject)
 and exists(select from public.hf_contests c where c.id=contest and now()>=c.ends and now()<c.ends+interval '24 hours')
 and exists(select from public.hf_evidence e where e.contest=hf_choices.contest and e.member=hf_choices.subject and e.slot=hf_choices.slot and not e.missed));
commit;
