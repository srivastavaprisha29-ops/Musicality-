begin;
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
commit;
