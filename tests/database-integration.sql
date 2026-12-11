\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
insert into public.profiles(id,name,discoverable) select id,'Fixture',true from auth.users;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
insert into public.opportunities(title,description) values('Test','Test');
insert into public.projects(title) values('Private studio');
insert into public.messages(recipient_id,body) values('00000000-0000-0000-0000-000000000002','Hello');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
insert into public.applications(opportunity_id,note) values(1,'Application');
insert into public.saved_profiles(profile_id) values('00000000-0000-0000-0000-000000000001');
select public.musicality_mark_read('00000000-0000-0000-0000-000000000001',1);
do $$ begin
 if not exists(select 1 from public.messages where read_at is not null) then raise exception 'Read state failed'; end if;
 if exists(select 1 from public.projects) then raise exception 'Project leak'; end if;
 begin perform public.musicality_application_decide(1,'accepted'); raise exception 'Self approval allowed'; exception when raise_exception then if sqlerrm='Self approval allowed' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.musicality_application_decide(1,'accepted');
select public.musicality_project_add_accepted(1,1);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
insert into public.project_posts(project_id,body) values(1,'Collaboration');
insert into public.member_blocks(blocked_id) values('00000000-0000-0000-0000-000000000001');
do $$ begin
 begin insert into public.messages(recipient_id,body) values('00000000-0000-0000-0000-000000000001','Blocked'); raise exception 'Block failed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',true);
do $$ begin
 if exists(select 1 from public.messages) or exists(select 1 from public.applications) or exists(select 1 from public.projects) or exists(select 1 from public.project_posts) or exists(select 1 from public.saved_profiles) then raise exception 'Third account data leak'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
insert into storage.objects(bucket_id,name) values('musicality-audio','00000000-0000-0000-0000-000000000001/private');
insert into public.tracks(title,object_path) values('Private recording','00000000-0000-0000-0000-000000000001/private');
insert into public.member_reports(reported_id,reason) values('00000000-0000-0000-0000-000000000003','spam');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',true);
do $checks$ begin
 if exists(select 1 from public.tracks) or exists(select 1 from storage.objects) then raise exception 'Private audio leak'; end if;
 if exists(select 1 from public.member_reports) then raise exception 'Report access allowed'; end if;
 begin insert into storage.objects(bucket_id,name) values('musicality-audio','00000000-0000-0000-0000-000000000001/forged'); raise exception 'Foreign upload allowed'; exception when insufficient_privilege then null; end;
end $checks$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
update public.tracks set visible=true;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',true);
do $checks$ begin
 if not exists(select 1 from public.tracks) or not exists(select 1 from storage.objects) then raise exception 'Shared audio unavailable'; end if;
end $checks$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $checks$ begin
 if exists(select 1 from public.tracks) or exists(select 1 from storage.objects) then raise exception 'Blocked audio leak'; end if;
end $checks$;
reset role;
insert into public.moderators(user_id) values('00000000-0000-0000-0000-000000000003');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $moderation_test$ begin
 begin perform public.musicality_review_report(1,'resolved'); raise exception 'Unauthorized review allowed'; exception when raise_exception then if sqlerrm='Unauthorized review allowed' then raise; end if; end;
end $moderation_test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',true);
select public.musicality_review_report(1,'resolved');
do $moderation_test$ begin
 if not exists(select 1 from public.member_reports where id=1 and status='resolved' and reviewed_by=auth.uid()) then raise exception 'Review audit missing'; end if;
end $moderation_test$;
rollback;
