-- Run once in Supabase: SQL Editor > New query > Run
create table profiles(id uuid primary key references auth.users on delete cascade, role text not null default 'user' check(role in('user','moderator','admin')));
create table resources(id bigint generated always as identity primary key, name text not null, type text not null, contact text, area text, verified boolean not null default false, created_at timestamptz default now());
create table reports(id bigint generated always as identity primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade, category text not null, details text not null check(length(details)<=4000), anonymous boolean not null default true, visibility text not null default 'private' check(visibility in('private','moderators')), status text not null default 'submitted', file_path text, created_at timestamptz default now());
create table contacts(id bigint generated always as identity primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade, name text not null, phone text not null, relation text);
create table plans(user_id uuid primary key default auth.uid() references auth.users on delete cascade, plan text);
create table help_requests(id bigint generated always as identity primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade, title text not null, body text not null, area text, status text not null default 'pending' check(status in('pending','open','in_progress','resolved','rejected')), response text, created_at timestamptz default now());
create table flags(id bigint generated always as identity primary key, user_id uuid not null default auth.uid(), target text not null, reason text not null, resolved boolean not null default false, created_at timestamptz default now());
create table consents(id bigint generated always as identity primary key, user_id uuid not null default auth.uid(), granted boolean not null, created_at timestamptz default now());
create table access_logs(id bigint generated always as identity primary key, actor uuid not null, action text not null, target text, subject uuid, at timestamptz default now());

create function new_user() returns trigger language plpgsql security definer set search_path=public as $$begin insert into profiles(id) values(new.id); return new; end$$;
create trigger on_signup after insert on auth.users for each row execute function new_user();
create function my_role() returns text language sql stable security definer set search_path=public as $$select role from profiles where id=auth.uid()$$;
create function is_staff() returns boolean language sql stable security definer set search_path=public as $$select coalesce(my_role() in('moderator','admin'),false)$$;
create function has_consent() returns boolean language sql stable security definer set search_path=public as $$select coalesce((select granted from consents where user_id=auth.uid() order by id desc limit 1),false)$$;

do $$declare t text; begin foreach t in array array['profiles','resources','reports','contacts','plans','help_requests','flags','consents','access_logs'] loop
 execute format('alter table %I enable row level security',t);
 execute format('revoke all on %I from anon, authenticated',t);
end loop; end$$;

grant select on resources to anon, authenticated;
grant insert,update,delete on resources to authenticated;
grant select on profiles, access_logs to authenticated;
grant select,insert,delete on reports to authenticated;
grant update(visibility) on reports to authenticated;
grant select,insert,delete on contacts to authenticated;
grant select,insert,update on plans to authenticated;
grant select(id,title,body,area,status,response,created_at), insert, update(status,response) on help_requests to authenticated;
grant select,insert,update(resolved) on flags to authenticated;
grant select,insert on consents to authenticated;

create policy p on profiles for select using(id=auth.uid());
create policy r1 on resources for select using(verified or is_staff());
create policy r2 on resources for insert with check(not verified);
create policy r3 on resources for update using(my_role()='admin');
create policy r4 on resources for delete using(my_role()='admin');
create policy i1 on reports for select using(user_id=auth.uid());
create policy i2 on reports for insert with check(user_id=auth.uid() and status='submitted' and has_consent() and (file_path is null or exists(select 1 from storage.objects o where o.bucket_id='evidence' and o.name=file_path and o.owner_id=auth.uid()::text)));
create policy i3 on reports for update using(user_id=auth.uid());
create policy i4 on reports for delete using(user_id=auth.uid());
create policy c on contacts for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy pl on plans for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy h1 on help_requests for select using(status in('open','in_progress','resolved') or user_id=auth.uid() or is_staff());
create policy h2 on help_requests for insert with check(user_id=auth.uid() and status='pending' and response is null);
create policy h3 on help_requests for update using(is_staff());
create policy f1 on flags for select using(is_staff());
create policy f2 on flags for insert with check(user_id=auth.uid() and not resolved);
create policy f3 on flags for update using(is_staff());
create policy cs1 on consents for select using(user_id=auth.uid());
create policy cs2 on consents for insert with check(user_id=auth.uid());
create policy l on access_logs for select using(actor=auth.uid() or subject=auth.uid() or my_role()='admin');

-- Staff reach reports only through these functions, so every access is logged.
create function staff_reports() returns table(id bigint,category text,details text,status text,reporter text,has_file boolean,created_at timestamptz)
language plpgsql security definer set search_path=public as $$begin
 if not is_staff() then raise exception 'Staff only'; end if;
 insert into access_logs(actor,action,target,subject) select auth.uid(),'view_report',r.id::text,r.user_id from reports r where r.visibility='moderators';
 return query select r.id,r.category,r.details,r.status,case when r.anonymous then 'Anonymous' else u.email::text end,r.file_path is not null,r.created_at
 from reports r join auth.users u on u.id=r.user_id where r.visibility='moderators' order by r.id desc; end$$;
create function set_report_status(rid bigint, s text) returns void language plpgsql security definer set search_path=public as $$begin
 if not is_staff() then raise exception 'Staff only'; end if;
 update reports set status=s where id=rid and visibility='moderators';
 insert into access_logs(actor,action,target,subject) select auth.uid(),'status:'||s,rid::text,user_id from reports where id=rid; end$$;
create function open_file(rid bigint) returns text language plpgsql security definer set search_path=public as $$declare r reports; begin
 select * into r from reports where id=rid and (user_id=auth.uid() or (is_staff() and visibility='moderators'));
 if r.file_path is null then raise exception 'No file available'; end if;
 insert into access_logs(actor,action,target,subject) values(auth.uid(),'open_file',r.file_path,r.user_id);
 return r.file_path; end$$;
create function demo_alert() returns void language sql security definer set search_path=public as $$insert into access_logs(actor,action,subject) values(auth.uid(),'demo_alert',auth.uid())$$;
create function recently_opened(p text) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from access_logs where actor=auth.uid() and action='open_file' and target=p and at>now()-interval '2 minutes')$$;
revoke execute on function staff_reports(),set_report_status(bigint,text),open_file(bigint),demo_alert() from public, anon;
grant execute on function staff_reports(),set_report_status(bigint,text),open_file(bigint),demo_alert() to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('evidence','evidence',false,5242880,array['image/jpeg','image/png','application/pdf']);
create policy ev_up on storage.objects for insert to authenticated with check(bucket_id='evidence');
create policy ev_read on storage.objects for select to authenticated using(bucket_id='evidence' and (owner_id=auth.uid()::text or (is_staff() and recently_opened(name))));
create policy ev_del on storage.objects for delete to authenticated using(bucket_id='evidence' and owner_id=auth.uid()::text);

insert into resources(name,type,contact,area,verified) values('Police emergency','Helpline','15','Pakistan',true),('Rescue 1122','Helpline','1122','Punjab',true),('Punjab Women Helpline','Helpline','1043','Punjab',true);
