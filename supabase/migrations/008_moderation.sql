begin;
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
