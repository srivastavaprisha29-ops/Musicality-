begin;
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
commit;
