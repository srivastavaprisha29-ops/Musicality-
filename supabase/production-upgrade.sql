-- Musicality production upgrade; run once after backup.
begin;
-- supabase/schema.sql
-- Run once in Supabase SQL Editor before deploying authentication.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  role text not null default '' check (char_length(role) <= 200),
  city text not null default '' check (char_length(city) <= 200),
  genres text not null default '' check (char_length(genres) <= 200),
  looking text not null default '' check (char_length(looking) <= 200),
  prompt text not null default '' check (char_length(prompt) <= 2000)
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon;
grant select, insert, update on public.profiles to authenticated;
drop policy if exists "Read own profile" on public.profiles;
create policy "Read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Create own profile" on public.profiles;
create policy "Create own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Update own profile" on public.profiles;
create policy "Update own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

alter table public.profiles
  add column if not exists discoverable boolean not null default false,
  add column if not exists kind text not null default 'Individuals'
    check (kind in ('Individuals', 'Bands', 'Organizations'));

drop policy if exists "Read discoverable profiles" on public.profiles;
create policy "Read discoverable profiles" on public.profiles
  for select to authenticated using (discoverable);

create table if not exists public.opportunities (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null check (char_length(trim(description)) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table public.opportunities enable row level security;
revoke all on public.opportunities from anon, authenticated;
grant select, delete on public.opportunities to authenticated;
grant insert (title, description) on public.opportunities to authenticated;
drop policy if exists "Read visible opportunities" on public.opportunities;
create policy "Read visible opportunities" on public.opportunities
  for select to authenticated using (
    owner_id = (select auth.uid()) or exists (
      select 1 from public.profiles p where p.id = owner_id and p.discoverable
    )
  );
drop policy if exists "Publish own opportunities" on public.opportunities;
create policy "Publish own opportunities" on public.opportunities
  for insert to authenticated with check (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.profiles p where p.id = owner_id and p.discoverable
    )
  );
drop policy if exists "Remove own opportunities" on public.opportunities;
create policy "Remove own opportunities" on public.opportunities
  for delete to authenticated using (owner_id = (select auth.uid()));

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  sender_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index if not exists messages_sender on public.messages (sender_id, id desc);
create index if not exists messages_recipient on public.messages (recipient_id, id desc);
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select on public.messages to authenticated;
grant insert (recipient_id, body) on public.messages to authenticated;
drop policy if exists "Read own conversations" on public.messages;
create policy "Read own conversations" on public.messages for select to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id));
-- Use the caller's identity while avoiding a recursive messages policy lookup.
create or replace function public.musicality_can_reply(peer uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $reply$
  select exists (
    select 1 from public.messages m
    where m.sender_id = peer and m.recipient_id = (select auth.uid())
  )
$reply$;
revoke all on function public.musicality_can_reply(uuid) from public, anon;
grant execute on function public.musicality_can_reply(uuid) to authenticated;

drop policy if exists "Send to discoverable profiles or reply" on public.messages;
create policy "Send to discoverable profiles or reply" on public.messages
  for insert to authenticated with check (
    sender_id = (select auth.uid()) and (
      exists (
        select 1 from public.profiles p where p.id = recipient_id and p.discoverable
      ) or (select public.musicality_can_reply(recipient_id))
    )
  );


-- supabase/migrations/002_saved_profiles.sql

create table if not exists public.saved_profiles (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 profile_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(owner_id,profile_id),
 check(owner_id <> profile_id)
);
alter table public.saved_profiles enable row level security;
revoke all on public.saved_profiles from public, anon, authenticated;
grant select, delete on public.saved_profiles to authenticated;
grant insert(profile_id) on public.saved_profiles to authenticated;
drop policy if exists saved_read on public.saved_profiles;
create policy saved_read on public.saved_profiles for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists saved_insert on public.saved_profiles;
create policy saved_insert on public.saved_profiles for insert to authenticated with check (owner_id = (select auth.uid()) and exists(select 1 from public.profiles p where p.id=profile_id and p.discoverable));
drop policy if exists saved_delete on public.saved_profiles;
create policy saved_delete on public.saved_profiles for delete to authenticated using (owner_id = (select auth.uid()));


-- supabase/migrations/003_message_read_realtime.sql

alter table public.messages add column if not exists read_at timestamptz;
create index if not exists messages_unread_recipient on public.messages(recipient_id,id) where read_at is null;
create or replace function public.musicality_mark_read(peer uuid, through_id bigint)
returns void language sql security invoker set search_path = '' as $$
 update public.messages set read_at=now()
 where recipient_id=(select auth.uid()) and sender_id=peer and id<=through_id and read_at is null;
$$;
revoke all on function public.musicality_mark_read(uuid,bigint) from public,anon;
grant execute on function public.musicality_mark_read(uuid,bigint) to authenticated;
grant update(read_at) on public.messages to authenticated;
drop policy if exists messages_recipient_read on public.messages;
create policy messages_recipient_read on public.messages for update to authenticated
 using(recipient_id=(select auth.uid())) with check(recipient_id=(select auth.uid()));
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='messages') then
 alter publication supabase_realtime add table public.messages;
 end if;
end $$;


-- supabase/migrations/004_recruitment.sql

alter table public.opportunities
 add column if not exists compensation text not null default 'unspecified' check(compensation in ('unspecified','paid','unpaid')),
 add column if not exists status text not null default 'open' check(status in ('open','closed')),
 add column if not exists role_needed text not null default '' check(char_length(role_needed)<=120);
grant insert(compensation,role_needed) on public.opportunities to authenticated;
grant update(title,description,compensation,role_needed,status) on public.opportunities to authenticated;
drop policy if exists opportunity_owner_update on public.opportunities;
create policy opportunity_owner_update on public.opportunities for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create table if not exists public.applications (
 id bigint generated always as identity primary key,
 opportunity_id bigint not null references public.opportunities(id) on delete cascade,
 applicant_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 note text not null check(char_length(trim(note)) between 1 and 2000),
 status text not null default 'pending' check(status in ('pending','accepted','declined','withdrawn')),
 created_at timestamptz not null default now(),
 unique(opportunity_id,applicant_id)
);
alter table public.applications enable row level security;
revoke all on public.applications from public,anon,authenticated;
grant select on public.applications to authenticated;
grant insert(opportunity_id,note) on public.applications to authenticated;
create index if not exists applications_applicant on public.applications(applicant_id);
drop policy if exists application_read on public.applications;
create policy application_read on public.applications for select to authenticated using(applicant_id=(select auth.uid()) or exists(select 1 from public.opportunities o where o.id=opportunity_id and o.owner_id=(select auth.uid())));
drop policy if exists application_create on public.applications;
create policy application_create on public.applications for insert to authenticated with check(applicant_id=(select auth.uid()) and exists(select 1 from public.opportunities o where o.id=opportunity_id and o.status='open' and o.owner_id<>(select auth.uid())));
create or replace function public.musicality_application_decide(application_id bigint, decision text)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.applications a set status=decision
 where a.id=application_id and a.status='pending' and (
 (decision='withdrawn' and a.applicant_id=(select auth.uid())) or
 (decision in ('accepted','declined') and exists(select 1 from public.opportunities o where o.id=a.opportunity_id and o.owner_id=(select auth.uid()) and o.status='open')));
 if not found then raise exception 'Application transition not permitted'; end if;
end;
$$;
revoke all on function public.musicality_application_decide(bigint,text) from public,anon;
grant execute on function public.musicality_application_decide(bigint,text) to authenticated;


-- supabase/migrations/005_projects.sql

create table if not exists public.projects (
 id bigint generated always as identity primary key,
 owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 title text not null check(char_length(trim(title)) between 1 and 120),
 description text not null default '' check(char_length(description)<=2000),
 archived boolean not null default false
);
create table if not exists public.project_members (
 project_id bigint references public.projects(id) on delete cascade,
 member_id uuid references public.profiles(id) on delete cascade,
 primary key(project_id,member_id)
);
create table if not exists public.project_posts (
 id bigint generated always as identity primary key,
 project_id bigint not null references public.projects(id) on delete cascade,
 author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 body text not null check(char_length(trim(body)) between 1 and 2000),
 created_at timestamptz not null default now()
);
create table if not exists public.project_tasks (
 id bigint generated always as identity primary key,
 project_id bigint not null references public.projects(id) on delete cascade,
 title text not null check(char_length(trim(title)) between 1 and 200),
 done boolean not null default false
);
create or replace function public.musicality_project_access(pid bigint, owner_only boolean default false, writable boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.projects p where p.id=pid and (not writable or not p.archived) and
 (p.owner_id=(select auth.uid()) or (not owner_only and exists(select 1 from public.project_members m where m.project_id=p.id and m.member_id=(select auth.uid())))));
$$;
revoke all on function public.musicality_project_access(bigint,boolean,boolean) from public,anon;
grant execute on function public.musicality_project_access(bigint,boolean,boolean) to authenticated;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_posts enable row level security;
alter table public.project_tasks enable row level security;
revoke all on public.projects,public.project_members,public.project_posts,public.project_tasks from public,anon,authenticated;
grant select on public.projects,public.project_members,public.project_posts,public.project_tasks to authenticated;
grant insert(title,description) on public.projects to authenticated;
grant update(archived) on public.projects to authenticated;
grant insert(project_id,body) on public.project_posts to authenticated;
grant insert(project_id,title) on public.project_tasks to authenticated;
grant update(done) on public.project_tasks to authenticated;
create policy project_read on public.projects for select to authenticated using(public.musicality_project_access(id));
create policy project_create on public.projects for insert to authenticated with check(owner_id=(select auth.uid()));
create policy project_archive on public.projects for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy members_read on public.project_members for select to authenticated using(public.musicality_project_access(project_id));
create policy posts_read on public.project_posts for select to authenticated using(public.musicality_project_access(project_id));
create policy posts_create on public.project_posts for insert to authenticated with check(author_id=(select auth.uid()) and public.musicality_project_access(project_id,false,true));
create policy tasks_read on public.project_tasks for select to authenticated using(public.musicality_project_access(project_id));
create policy tasks_create on public.project_tasks for insert to authenticated with check(public.musicality_project_access(project_id,true,true));
create policy tasks_update on public.project_tasks for update to authenticated using(public.musicality_project_access(project_id,false,true)) with check(public.musicality_project_access(project_id,false,true));
create or replace function public.musicality_project_add_accepted(pid bigint, aid bigint)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.musicality_project_access(pid,true,true) then raise exception 'Project access denied'; end if;
 insert into public.project_members(project_id,member_id)
 select pid,a.applicant_id from public.applications a join public.opportunities o on o.id=a.opportunity_id
 where a.id=aid and a.status='accepted' and o.owner_id=(select auth.uid())
 on conflict do nothing;
end;
$$;
revoke all on function public.musicality_project_add_accepted(bigint,bigint) from public,anon;
grant execute on function public.musicality_project_add_accepted(bigint,bigint) to authenticated;


-- supabase/migrations/006_music_portfolio.sql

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


-- supabase/migrations/007_safety.sql

create table public.member_blocks (
 blocker_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 blocked_id uuid not null references auth.users(id) on delete cascade,
 primary key(blocker_id,blocked_id), check(blocker_id<>blocked_id)
);
alter table public.member_blocks enable row level security;
revoke all on public.member_blocks from public,anon,authenticated;
grant select,delete on public.member_blocks to authenticated;
grant insert(blocked_id) on public.member_blocks to authenticated;
create policy blocks_read on public.member_blocks for select to authenticated using(blocker_id=(select auth.uid()));
create policy blocks_create on public.member_blocks for insert to authenticated with check(blocker_id=(select auth.uid()));
create policy blocks_delete on public.member_blocks for delete to authenticated using(blocker_id=(select auth.uid()));
create function public.musicality_blocked(peer uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.member_blocks b where (b.blocker_id=(select auth.uid()) and b.blocked_id=peer) or (b.blocked_id=(select auth.uid()) and b.blocker_id=peer));
$$;
revoke all on function public.musicality_blocked(uuid) from public,anon;
grant execute on function public.musicality_blocked(uuid) to authenticated;
create policy profiles_block_boundary on public.profiles as restrictive for select to authenticated using(not public.musicality_blocked(id));
create policy messages_block_boundary on public.messages as restrictive for insert to authenticated with check(not public.musicality_blocked(recipient_id));
create policy opportunities_block_boundary on public.opportunities as restrictive for select to authenticated using(not public.musicality_blocked(owner_id));
create policy tracks_block_boundary on public.tracks as restrictive for select to authenticated using(not public.musicality_blocked(owner_id));
create table public.member_reports (
 id bigint generated always as identity primary key,
 reporter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 reported_id uuid not null references auth.users(id) on delete cascade,
 reason text not null check(reason in ('harassment','spam','impersonation','copyright','other')),
 details text not null default '' check(char_length(details)<=2000),
 created_at timestamptz not null default now(),
 check(reporter_id<>reported_id)
);
alter table public.member_reports enable row level security;
revoke all on public.member_reports from public,anon,authenticated;
grant insert(reported_id,reason,details) on public.member_reports to authenticated;
create policy reports_create on public.member_reports for insert to authenticated with check(reporter_id=(select auth.uid()));


-- supabase/migrations/008_moderation.sql

create table public.moderators(user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.moderators enable row level security;
revoke all on public.moderators from public,anon,authenticated;
create function public.musicality_is_moderator() returns boolean language sql stable security definer set search_path='' as $moderator$
 select exists(select 1 from public.moderators where user_id=(select auth.uid()));
$moderator$;
revoke all on function public.musicality_is_moderator() from public,anon;
grant execute on function public.musicality_is_moderator() to authenticated;
alter table public.member_reports add column status text not null default 'pending' check(status in ('pending','resolved','dismissed')), add column reviewed_by uuid references auth.users(id) on delete set null, add column reviewed_at timestamptz;
grant select on public.member_reports to authenticated;
create policy reports_moderator_read on public.member_reports for select to authenticated using(public.musicality_is_moderator());
create function public.musicality_review_report(report_id bigint,decision text) returns void language plpgsql security definer set search_path='' as $review$
begin
 if not public.musicality_is_moderator() or decision not in ('resolved','dismissed') then raise exception 'Review denied'; end if;
 update public.member_reports set status=decision,reviewed_by=auth.uid(),reviewed_at=now() where id=report_id and status='pending';
 if not found then raise exception 'Report unavailable'; end if;
end;
$review$;
revoke all on function public.musicality_review_report(bigint,text) from public,anon;
grant execute on function public.musicality_review_report(bigint,text) to authenticated;
create index reports_rate_idx on public.member_reports(reporter_id,created_at);
create function public.musicality_rate_guard() returns trigger language plpgsql security definer set search_path='' as $rate$
declare actor uuid; recent bigint;
begin
 if tg_table_name='messages' then actor:=new.sender_id; else actor:=new.reporter_id; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(tg_table_name||actor::text,0));
 if tg_table_name='messages' then
 select count(*) into recent from public.messages where sender_id=actor and created_at>now()-interval '1 minute';
 if recent>=30 then raise exception 'Message rate limit'; end if;
 else
 select count(*) into recent from public.member_reports where reporter_id=actor and created_at>now()-interval '1 hour';
 if recent>=10 then raise exception 'Report rate limit'; end if;
 end if;
 return new;
end;
$rate$;
revoke all on function public.musicality_rate_guard() from public,anon,authenticated;
create trigger message_rate_guard before insert on public.messages for each row execute function public.musicality_rate_guard();
create trigger report_rate_guard before insert on public.member_reports for each row execute function public.musicality_rate_guard();

commit;
