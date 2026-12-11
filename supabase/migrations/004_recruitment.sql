begin;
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
commit;
