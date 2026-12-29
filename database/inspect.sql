-- Read only. Review output first in the target project's SQL editor.
select table_name,column_name,data_type,is_nullable,column_default
from information_schema.columns where table_schema='public'
order by table_name,ordinal_position;
select c.relname,c.relrowsecurity,c.relforcerowsecurity from pg_class c
join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p');
select * from pg_policies where schemaname in ('public','storage');
select * from information_schema.role_table_grants where table_schema='public';
select event_object_table,trigger_name,action_statement from information_schema.triggers where trigger_schema='public';
select * from pg_publication_tables where schemaname='public';

select id,public,file_size_limit,allowed_mime_types from storage.buckets where id in ('avatars','goal-proofs');
select n.nspname,p.proname,p.prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public';
