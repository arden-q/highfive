-- Optional after multi.sql. Inspect existing storage policies including permissive wildcard policies first.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('hf-round-proof','hf-round-proof',false,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm']);
create policy hf_round_upload on storage.objects for insert to authenticated with check(
 bucket_id='hf-round-proof' and split_part(name,'/',2)=auth.uid()::text and
 exists(select from public.hf_contests c where c.id::text=split_part(name,'/',1) and now()>=c.opens and now()<c.ends and public.hf_in_round(c.id,auth.uid())));
create policy hf_round_view on storage.objects for select to authenticated using(
 bucket_id='hf-round-proof' and exists(select from public.hf_evidence e where e.media=objects.name and public.hf_in_round(e.contest,auth.uid())));
commit;
