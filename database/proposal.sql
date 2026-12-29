-- Proposal only. Run inspect.sql and review existing schema and publications first.
-- This intentionally fails if names already exist. No existing tables or grants changed.
begin;
create table public.hf_daily_plans (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  plan jsonb not null check (jsonb_typeof(plan)='object' and not (plan ? 'notes'))
);
create table public.hf_private_journal (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  entry_day date not null,
  body text not null check(length(body)>0),
  reflection boolean not null default false,
  created_at timestamptz not null default now(),
  primary key(owner_id,id)
);
create index hf_private_journal_dates on public.hf_private_journal(owner_id,entry_day desc);
alter table public.hf_private_journal enable row level security;
alter table public.hf_private_journal force row level security;
alter table public.hf_daily_plans enable row level security;
alter table public.hf_daily_plans force row level security;
revoke all on public.hf_private_journal,public.hf_daily_plans from public,anon,authenticated;
grant select,insert,delete on public.hf_private_journal,public.hf_daily_plans to authenticated;
grant update(body,entry_day,reflection) on public.hf_private_journal to authenticated;
grant update(plan,revision) on public.hf_daily_plans to authenticated;
create policy journal_owner on public.hf_private_journal for all to authenticated
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create policy plan_owner on public.hf_daily_plans for all to authenticated
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
commit;
