begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('musicality-audio','musicality-audio',false,20971520,array['audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create table public.tracks (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 title text not null check(char_length(trim(title)) between 1 and 120),
 genre text not null default '' check(char_length(genre)<=120),
 credits text not null default '' check(char_length(credits)<=500),
 object_path text unique,
 external_url text,
 visible boolean not null default false,
 created_at timestamptz not null default now(),
 check ((object_path is not null) <> (external_url is not null)),
 check(object_path is null or split_part(object_path,'/',1)=owner_id::text),
 check(external_url is null or (char_length(external_url)<=1000 and external_url ~ '^https://(open[.]spotify[.]com|www[.]youtube[.]com|youtu[.]be)/'))
);
alter table public.tracks enable row level security;
revoke all on public.tracks from public,anon,authenticated;
grant select,delete on public.tracks to authenticated;
grant insert(id,title,genre,credits,object_path,external_url,visible) on public.tracks to authenticated;
grant update(visible) on public.tracks to authenticated;
create policy tracks_read on public.tracks for select to authenticated using(owner_id=(select auth.uid()) or (visible and exists(select 1 from public.profiles p where p.id=owner_id and p.discoverable)));
create policy tracks_create on public.tracks for insert to authenticated with check(owner_id=(select auth.uid()));
create policy tracks_update on public.tracks for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy tracks_delete on public.tracks for delete to authenticated using(owner_id=(select auth.uid()));
create policy musicality_audio_insert on storage.objects for insert to authenticated with check(bucket_id='musicality-audio' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy musicality_audio_read on storage.objects for select to authenticated using(bucket_id='musicality-audio' and ((storage.foldername(name))[1]=(select auth.uid())::text or exists(select 1 from public.tracks t where t.object_path=name and t.visible)));
create policy musicality_audio_delete on storage.objects for delete to authenticated using(bucket_id='musicality-audio' and (storage.foldername(name))[1]=(select auth.uid())::text);
commit;
