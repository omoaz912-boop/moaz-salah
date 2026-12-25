-- v4: شغّله مرة في Supabase SQL Editor بعد schema.sql و update-v3.sql (آمن للإعادة)
alter table public.app_control
  add column if not exists ui_scale int not null default 85 check (ui_scale between 60 and 110),
  add column if not exists show_emergency boolean not null default true,
  add column if not exists show_comments boolean not null default false,
  add column if not exists show_contest boolean not null default false,
  add column if not exists loader_image text;
create or replace function public.ui_config() returns json language sql security definer stable set search_path=public as $$
  select json_build_object('ui_scale',ui_scale,'show_emergency',show_emergency,'show_comments',show_comments,'show_contest',show_contest,'loader_image',loader_image) from app_control where id=1 $$;
grant execute on function public.ui_config() to anon, authenticated;
drop policy if exists cm_enabled on public.lesson_comments;
create policy cm_enabled on public.lesson_comments as restrictive for insert to authenticated
  with check (public.is_admin() or (public.ui_config()->>'show_comments')::boolean);

-- ولي الأمر
alter table public.profiles add column if not exists parent_phone text;
create or replace function public.guard_parent() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op = 'INSERT' then
    select left(raw_user_meta_data->>'parent_phone',20) into new.parent_phone from auth.users where id = new.id;
  elsif auth.uid() is not null and not public.is_admin() then
    new.parent_phone := old.parent_phone;
  end if;
  if new.parent_phone = new.phone then raise exception 'parent phone must differ'; end if;
  return new;
end $$;
drop trigger if exists guard_parent_trg on public.profiles;
create trigger guard_parent_trg before insert or update on public.profiles for each row execute function public.guard_parent();

-- عدد مرات دخول كل درس
alter table public.lessons add column if not exists open_count int not null default 0;
create or replace function public.bump_open() returns trigger language plpgsql security definer set search_path=public as $$
begin update lessons set open_count = open_count + 1 where id = new.lesson_id; return new; end $$;
drop trigger if exists bump_open_trg on public.lesson_opens;
create trigger bump_open_trg after insert on public.lesson_opens for each row execute function public.bump_open();
update public.lessons l set open_count = (select count(*) from public.lesson_opens o where o.lesson_id = l.id);

-- حماية الأدمن: لا يكفي role=admin، لازم يكون في قائمة لا تُعدَّل إلا من SQL Editor
create table if not exists public.admin_allow (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.admin_allow enable row level security;
revoke all on public.admin_allow from anon, authenticated;
insert into public.admin_allow select id from public.profiles where role='admin' and not exists (select 1 from public.admin_allow);
create or replace function public.is_admin() returns boolean language sql security definer stable set search_path=public as $$
  select exists (select 1 from profiles p join admin_allow a on a.user_id=p.id where p.id=auth.uid() and p.role='admin') $$;
revoke execute on function public.admin_report(), public.admin_reset_password(uuid), public.admin_user(uuid,boolean,text,text), public.admin_new_contest() from public, anon;
grant execute on function public.admin_report(), public.admin_reset_password(uuid), public.admin_user(uuid,boolean,text,text), public.admin_new_contest() to authenticated;

-- ولي الأمر داخل تقرير الأدمن
create or replace function public.admin_parents() returns json language sql security definer stable set search_path=public as $$
  select case when is_admin() then (select json_object_agg(id,parent_phone) from profiles) end $$;
revoke execute on function public.admin_parents() from public, anon;
grant execute on function public.admin_parents() to authenticated;
