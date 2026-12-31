-- Optional, after read-only inspection of goals, profiles, milestones, follows and blocks.
-- Requires uuid IDs. Test in staging before use. No direct table access from clients.
begin;
create table public.hf_goal_partners (
 id uuid primary key default gen_random_uuid(),
 goal uuid not null references public.goals(id) on delete cascade,
 sender uuid not null references auth.users(id) on delete cascade,
 recipient uuid not null references auth.users(id) on delete cascade,
 accepted boolean not null default false,
 encouraged boolean not null default false,
 check(sender<>recipient), unique(goal,recipient)
);
alter table public.hf_goal_partners enable row level security;
revoke all on public.hf_goal_partners from public,anon,authenticated;
create index hf_partner_recipient on public.hf_goal_partners(recipient);
create index hf_partner_sender on public.hf_goal_partners(sender);

-- Only an authenticated party may act. No partner gets access to the owner's goal row.
create function public.hf_partners(op text,ref uuid default null,detail text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); other_id uuid; result jsonb;
begin
 if me is null then raise exception 'Sign in required'; end if;
 if op='invite' then
   select id into other_id from public.profiles where lower(username)=lower(detail);
   if other_id is null or me=other_id or not exists(select 1 from public.goals where id=ref and user_id=me and goal_type='personal' and not is_completed)
    or not exists(select 1 from public.follows where follower_id=me and following_id=other_id)
    or not exists(select 1 from public.follows where following_id=me and follower_id=other_id)
    or exists(select 1 from public.blocked_users where (blocker_id,blocked_id) in ((me,other_id),(other_id,me)))
    then raise exception 'Invitation unavailable'; end if;
   insert into public.hf_goal_partners(goal,sender,recipient) values(ref,me,other_id) on conflict do nothing;
 elsif op='remove' then
   delete from public.hf_goal_partners where id=ref and me in (sender,recipient);
 elsif op in ('accept','cheer') then
   update public.hf_goal_partners p set accepted=true,encouraged=(p.encouraged or op='cheer')
   where p.id=ref and p.recipient=me and (op='accept' or p.accepted)
   and exists(select 1 from public.follows where follower_id=me and following_id=p.sender)
   and exists(select 1 from public.follows where following_id=me and follower_id=p.sender)
   and not exists(select 1 from public.blocked_users where (blocker_id,blocked_id) in ((me,p.sender),(p.sender,me)));
   if not found then raise exception 'Unavailable';end if;
 elsif op is distinct from 'list' then raise exception 'Unknown operation';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',p.id,'goal',case when p.sender=me then g.id end,'mine',p.sender=me,'friend',f.username,
  'title',g.title,'accepted',p.accepted,'finished',p.accepted and g.is_completed,
  'reached',case when p.accepted then (select count(*) from public.goal_milestones where goal_id=g.id and user_id=p.sender and status='completed') end,
  'total',case when p.accepted then (select count(*) from public.goal_milestones where goal_id=g.id and user_id=p.sender) end,
  'cheer',case when p.encouraged then 'Keep going!' end
  )), '[]'::jsonb) into result
 from public.hf_goal_partners p join public.goals g on g.id=p.goal and g.user_id=p.sender and g.goal_type='personal'
 join public.profiles f on f.id=case when p.sender=me then p.recipient else p.sender end
 where me in (p.sender,p.recipient)
 and exists(select 1 from public.follows where follower_id=me and following_id=f.id)
 and exists(select 1 from public.follows where following_id=me and follower_id=f.id)
 and not exists(select 1 from public.blocked_users where (blocker_id,blocked_id) in ((me,f.id),(f.id,me)));
 return result;
end $$;
revoke all on function public.hf_partners(text,uuid,text) from public,anon;
grant execute on function public.hf_partners(text,uuid,text) to authenticated;
commit;
