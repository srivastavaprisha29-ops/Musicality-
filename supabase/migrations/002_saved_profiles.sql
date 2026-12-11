begin;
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
commit;
