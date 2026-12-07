-- Run once in Supabase SQL Editor before deploying authentication.
begin;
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
commit;
