-- Optional. Only after confirming goals.challenge_id, competition visibility,
-- membership enforcement, blocked-user rules and storage policy in staging.
begin;
create table public.hf_rounds (
 code text primary key, opens timestamptz not null, ends timestamptz not null,
 closes timestamptz not null, check(opens<ends and ends<closes)
);
create table public.hf_pledges (
 code text references public.hf_rounds(code) on delete cascade,
 member uuid default auth.uid() references auth.users(id) on delete cascade,
 commitment text not null check(length(trim(commitment)) between 1 and 600),
 evidence text check(length(evidence)<=1200),
 withdrawn boolean not null default false,
 primary key(code,member)
);
create table public.hf_ballots (
 code text, voter uuid default auth.uid(), subject uuid,
 decision text not null check(decision in ('met','missed','abstain')),
 primary key(code,voter,subject), check(voter<>subject),
 foreign key(code,voter) references public.hf_pledges(code,member) on delete cascade,
 foreign key(code,subject) references public.hf_pledges(code,member) on delete cascade
);
alter table public.hf_rounds enable row level security;
alter table public.hf_pledges enable row level security;
alter table public.hf_ballots enable row level security;
revoke all on public.hf_rounds,public.hf_pledges,public.hf_ballots from public,anon,authenticated;
grant select on public.hf_rounds,public.hf_pledges,public.hf_ballots to authenticated;
grant insert(code,opens,ends,closes) on public.hf_rounds to authenticated;
grant insert(code,commitment), update(evidence,withdrawn) on public.hf_pledges to authenticated;
grant insert(code,subject,decision) on public.hf_ballots to authenticated;

create function public.hf_group_member(group_code text) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.goals g where g.user_id=auth.uid()
 and g.challenge_id::text=group_code and g.goal_type='competition')
$$;
revoke all on function public.hf_group_member(text) from public,anon;
grant execute on function public.hf_group_member(text) to authenticated;
create policy read_round on public.hf_rounds for select to authenticated
 using(public.hf_group_member(code));
create policy schedule_round on public.hf_rounds for insert to authenticated
 with check(public.hf_group_member(code) and opens>now());
create policy group_pledges on public.hf_pledges for select to authenticated
 using(exists(select from public.hf_rounds r where r.code=hf_pledges.code));
create policy lock_pledge on public.hf_pledges for insert to authenticated
 with check(member=auth.uid() and exists(select from public.hf_rounds r
 where r.code=hf_pledges.code and now()<r.opens));
create policy effort on public.hf_pledges for update to authenticated
 using(member=auth.uid() and not withdrawn and exists(select from public.hf_rounds r
 where r.code=hf_pledges.code and now()<r.ends))
 with check(member=auth.uid() and exists(select from public.hf_rounds r
 where r.code=hf_pledges.code and now()<r.ends and (now()>=r.opens or (withdrawn and evidence is null))));
create policy cast_ballot on public.hf_ballots for insert to authenticated
 with check(voter=auth.uid() and voter<>subject and exists(select from public.hf_rounds r
 where r.code=hf_ballots.code and now()>=r.ends and now()<r.closes)
 and (select count(*) from public.hf_pledges p where p.code=hf_ballots.code
 and p.member in (voter,subject) and not p.withdrawn)=2);
create policy read_ballot on public.hf_ballots for select to authenticated
 using(exists(select from public.hf_rounds r where r.code=hf_ballots.code
 and (voter=auth.uid() or (now()>=r.closes and exists(select from public.hf_pledges p
 where p.code=r.code and p.member=auth.uid() and not p.withdrawn)))));
commit;
