begin;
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
commit;
