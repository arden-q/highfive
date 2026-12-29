-- Optional after proposal.sql. Both functions run with caller permissions and RLS.
begin;
create function public.hf_read_daily() returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object('owner',auth.uid(),'revision',coalesce(p.revision,0),
 'plan',p.plan,'notes',coalesce((select jsonb_agg(jsonb_build_object(
 'id',n.id,'day',n.entry_day,'body',n.body,'review',n.reflection,
 'stamp',floor(extract(epoch from n.created_at)*1000)) order by n.created_at desc)
 from public.hf_private_journal n where n.owner_id=auth.uid()),'[]'::jsonb))
 from (select auth.uid() as id) u left join public.hf_daily_plans p on p.owner_id=u.id
$$;
create function public.hf_save_daily(expected_owner uuid, expected_revision bigint,
 plan_data jsonb, changed_entries jsonb, removed_entries uuid[]) returns bigint
language plpgsql security invoker set search_path='' as $$
declare next_revision bigint;
begin
 if auth.uid() is null or expected_owner is distinct from auth.uid() then
   raise exception 'Session changed' using errcode='42501';
 end if;
 if expected_revision=0 then
   insert into public.hf_daily_plans(plan) values(plan_data)
   on conflict(owner_id) do nothing returning revision into next_revision;
 else
   update public.hf_daily_plans set plan=plan_data,revision=revision+1
   where owner_id=auth.uid() and revision=expected_revision returning revision into next_revision;
 end if;
 if next_revision is null then raise exception 'Planner changed' using errcode='40001'; end if;
 delete from public.hf_private_journal where owner_id=auth.uid() and id=any(removed_entries);
 insert into public.hf_private_journal(id,entry_day,body,reflection,created_at)
 select x.id,x.day,x.body,x.review,to_timestamp(x.stamp/1000.0)
 from jsonb_to_recordset(changed_entries) as x(id uuid,day date,body text,review boolean,stamp bigint)
 on conflict(owner_id,id) do update set body=excluded.body,entry_day=excluded.entry_day,reflection=excluded.reflection;
 return next_revision;
end $$;
revoke all on function public.hf_read_daily(),public.hf_save_daily(uuid,bigint,jsonb,jsonb,uuid[]) from public,anon;
grant execute on function public.hf_read_daily(),public.hf_save_daily(uuid,bigint,jsonb,jsonb,uuid[]) to authenticated;
commit;
