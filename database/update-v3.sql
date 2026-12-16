-- v3: آمن لإعادة التشغيل، لا يحذف أي مستخدم أو بيانات. شغّله بعد schema.sql
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.user_state(user_id uuid primary key references auth.users(id) on delete cascade,
 banned boolean not null default false, ban_reason text, warning text, last_seen timestamptz, last_ping timestamptz,
 visits int not null default 0, minutes int not null default 0, points int not null default 0);
create table if not exists public.lesson_opens(id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade, lesson_id uuid references public.lessons(id) on delete cascade, at timestamptz not null default now());
create table if not exists public.app_control(id int primary key default 1 check(id=1), maintenance boolean not null default false,
 maintenance_msg text not null default 'المنصة تحت الصيانة، راجعين قريباً.', whatsapp text not null default '',
 contest text not null default 'صاحب أعلى نقاط يكسب 50 جنيه فودافون كاش. كل يوم دخول = 10 نقاط، وكل دقيقة = نقطة.',
 warn_text text not null default 'تحذير: غبت فترة طويلة عن المنصة، تابع دروسك.', warn_days int not null default 7);
insert into public.app_control(id) values(1) on conflict do nothing;
alter table public.user_state enable row level security;
alter table public.lesson_opens enable row level security;
alter table public.app_control enable row level security;
drop policy if exists ctl_admin on public.app_control;
create policy ctl_admin on public.app_control for all to authenticated using(public.is_admin()) with check(public.is_admin());
grant select,update on public.app_control to authenticated;
alter table public.lesson_comments add column if not exists parent_id uuid references public.lesson_comments(id) on delete cascade;

create or replace function public.is_blocked() returns boolean language sql security definer stable set search_path=public as $$
 select not public.is_admin() and (exists(select 1 from user_state where user_id=auth.uid() and banned) or coalesce((select maintenance from app_control where id=1),false)) $$;
drop policy if exists block_lessons on public.lessons;
create policy block_lessons on public.lessons as restrictive for select to authenticated using(not public.is_blocked());
drop policy if exists block_cm on public.lesson_comments;
create policy block_cm on public.lesson_comments as restrictive for insert to authenticated with check(not public.is_blocked());
drop policy if exists block_lk on public.lesson_likes;
create policy block_lk on public.lesson_likes as restrictive for insert to authenticated with check(not public.is_blocked());

create or replace function public.ping() returns json language plpgsql security definer set search_path=public as $$
declare s user_state; c app_control; u uuid := auth.uid(); d int := 0; m int := 0; t record;
begin
 if u is null then return null; end if;
 select * into c from app_control where id=1;
 insert into user_state(user_id) values(u) on conflict do nothing;
 select * into s from user_state where user_id=u for update;
 if not s.banned then
  if s.last_seen is null or (s.last_seen at time zone 'Africa/Cairo')::date < (now() at time zone 'Africa/Cairo')::date then d:=1; end if;
  if s.last_ping is null or s.last_ping < now()-interval '55 seconds' then m:=1; end if;
  if s.last_seen < now()-make_interval(days=>c.warn_days) then s.warning:=c.warn_text; end if;
  update user_state set visits=visits+d, minutes=minutes+m, points=points+d*10+m, warning=s.warning, last_seen=now(),
   last_ping=case when m=1 then now() else last_ping end where user_id=u returning * into s;
 end if;
 select concat_ws(' ',p.first_name,p.last_name) as name, x.points into t from user_state x join profiles p on p.id=x.user_id
  where p.role<>'admin' and not x.banned and x.points>0 order by x.points desc limit 1;
 return json_build_object('banned',s.banned,'reason',s.ban_reason,'warning',s.warning,'points',s.points,
  'maintenance',c.maintenance and not is_admin(),'msg',c.maintenance_msg,'whatsapp',c.whatsapp,'contest',c.contest,'top',t.name,'top_points',t.points);
end $$;
create or replace function public.contact() returns text language sql security definer stable set search_path=public as $$ select whatsapp from app_control where id=1 $$;
create or replace function public.ack_warning() returns void language sql security definer set search_path=public as $$ update user_state set warning=null where user_id=auth.uid() $$;
create or replace function public.log_open(l uuid) returns void language sql security definer set search_path=public as $$
 insert into lesson_opens(user_id,lesson_id) select auth.uid(),l where auth.uid() is not null $$;

create or replace function public.admin_report() returns json language plpgsql security definer set search_path=public as $$
begin
 if not is_admin() then raise exception 'forbidden'; end if;
 return (select coalesce(json_agg(r order by r.last_seen desc nulls last),'[]') from (
  select p.id,concat_ws(' ',p.first_name,p.last_name) as name,p.email,p.phone,p.role,s.banned,s.ban_reason,s.warning,s.last_seen,s.visits,s.minutes,s.points,
  (select count(*) from lesson_likes k where k.user_id=p.id) as likes,(select count(*) from lesson_comments k where k.user_id=p.id) as comments,
  (select json_agg(o) from (select l.title,x.at from lesson_opens x join lessons l on l.id=x.lesson_id where x.user_id=p.id order by x.at desc limit 15) o) as opens
  from profiles p left join user_state s on s.user_id=p.id) r);
end $$;
create or replace function public.admin_user(u uuid, ban boolean, reason text, warn text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not is_admin() or exists(select 1 from profiles where id=u and role='admin') then raise exception 'forbidden'; end if;
 insert into user_state(user_id) values(u) on conflict do nothing;
 update user_state set banned=ban, ban_reason=reason, warning=nullif(warn,'') where user_id=u;
end $$;
create or replace function public.admin_reset_password(u uuid) returns text language plpgsql security definer set search_path=public,extensions as $$
declare pw text := 'Mz'||encode(gen_random_bytes(5),'hex')||'7';
begin
 if not is_admin() or exists(select 1 from profiles where id=u and role='admin') then raise exception 'forbidden'; end if;
 update auth.users set encrypted_password=crypt(pw,gen_salt('bf')), updated_at=now() where id=u;
 return pw;
end $$;
create or replace function public.admin_new_contest() returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'forbidden'; end if; update user_state set points=0 where true; end $$;
