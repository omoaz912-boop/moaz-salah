-- Moaz Osman | schema.sql — يمكن تشغيله أكثر من مرة بأمان (لا يحذف بياناتك). الصقه كاملاً في SQL Editor ثم Run.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text, last_name text, phone text, email text,
  role text not null default 'student' check (role in ('student','admin')),
  created_at timestamptz not null default now()
);
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  description text not null default '',
  image_url text,
  category_id uuid references public.categories(id) on delete set null,
  lesson_url text not null,
  sort_order int not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.platform_settings (
  id int primary key default 1 check (id = 1),
  platform_name text not null default 'Moaz Osman',
  description text not null default '',
  owner_image_url text, logo_url text,
  footer_text text not null default '',
  primary_color text not null default '#1f6f5c' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  social jsonb not null default '{}'::jsonb,
  export_version int not null default 0,
  last_export_at timestamptz
);
-- أعمدة الإضافات الجديدة (التوقيع + الاشتراك المجاني)
alter table public.platform_settings add column if not exists signature_text text not null default 'Moaz Osman';
alter table public.platform_settings add column if not exists signature_url text;
alter table public.platform_settings add column if not exists free_sub_enabled boolean not null default true;
alter table public.platform_settings add column if not exists free_sub_title text not null default 'اشتراك مجاني';
alter table public.platform_settings add column if not exists free_sub_text text not null default 'كن صديقاً لمعاذ: اشترك مجاناً لتصلك إشعارات الدروس الجديدة.';
alter table public.platform_settings add column if not exists free_sub_url text;
insert into public.platform_settings (id) values (1) on conflict do nothing;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 140),
  body text not null default '',
  link_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists lessons_pub_order_idx on public.lessons (is_published, sort_order);
create index if not exists lessons_category_idx on public.lessons (category_id);
create index if not exists categories_order_idx on public.categories (sort_order);
create index if not exists notifications_created_idx on public.notifications (created_at desc);

create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, first_name, last_name, phone, email, role)
  values (new.id, left(new.raw_user_meta_data->>'first_name',60), left(new.raw_user_meta_data->>'last_name',60),
          left(new.raw_user_meta_data->>'phone',20), new.email, 'student')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.protect_profile() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and (new.role is distinct from old.role or new.id is distinct from old.id
     or new.email is distinct from old.email or new.created_at is distinct from old.created_at) then
    raise exception 'غير مسموح بتغيير هذه الحقول';
  end if;
  return new;
end $$;
drop trigger if exists protect_profile_trg on public.profiles;
create trigger protect_profile_trg before update on public.profiles for each row execute function public.protect_profile();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists lessons_touch on public.lessons;
create trigger lessons_touch before update on public.lessons for each row execute function public.touch_updated_at();

-- صلاحيات الجداول (RLS هي التي تحدد من يقرأ ويكتب فعلياً)
grant usage on schema public to anon, authenticated;
grant select on public.platform_settings to anon;
grant select, update on public.platform_settings to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.categories, public.lessons, public.notifications to authenticated;
grant select, insert, delete on public.subscriptions to authenticated;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.lessons enable row level security;
alter table public.platform_settings enable row level security;
alter table public.notifications enable row level security;
alter table public.subscriptions enable row level security;

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "categories_read" on public.categories;
drop policy if exists "categories_admin_write" on public.categories;
create policy "categories_read" on public.categories for select to authenticated using (true);
create policy "categories_admin_write" on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "lessons_read_published" on public.lessons;
drop policy if exists "lessons_admin_write" on public.lessons;
create policy "lessons_read_published" on public.lessons for select to authenticated using (is_published or public.is_admin());
create policy "lessons_admin_write" on public.lessons for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "settings_read" on public.platform_settings;
drop policy if exists "settings_admin_update" on public.platform_settings;
create policy "settings_read" on public.platform_settings for select to anon, authenticated using (true);
create policy "settings_admin_update" on public.platform_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "notifications_read" on public.notifications;
drop policy if exists "notifications_admin_write" on public.notifications;
create policy "notifications_read" on public.notifications for select to authenticated using (is_active or public.is_admin());
create policy "notifications_admin_write" on public.notifications for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "subs_select_own_or_admin" on public.subscriptions;
drop policy if exists "subs_insert_own" on public.subscriptions;
drop policy if exists "subs_delete_own" on public.subscriptions;
create policy "subs_select_own_or_admin" on public.subscriptions for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "subs_insert_own" on public.subscriptions for insert to authenticated with check (user_id = auth.uid());
create policy "subs_delete_own" on public.subscriptions for delete to authenticated using (user_id = auth.uid());

-- Storage: صور عامة القراءة، الكتابة للأدمن فقط (3MB، JPG/PNG/WebP)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media','media',true,3145728,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "media_read" on storage.objects;
drop policy if exists "media_admin_insert" on storage.objects;
drop policy if exists "media_admin_update" on storage.objects;
drop policy if exists "media_admin_delete" on storage.objects;
create policy "media_read" on storage.objects for select using (bucket_id = 'media');
create policy "media_admin_insert" on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_admin());
create policy "media_admin_update" on storage.objects for update to authenticated using (bucket_id = 'media' and public.is_admin());
create policy "media_admin_delete" on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_admin());

-- منح الأدمن (بعد إنشاء حسابك من الموقع) — نفّذ هذا السطر وحده في SQL Editor:
-- update public.profiles set role = 'admin' where email = 'your@email.com';


-- =====================================================================
-- v2: الإعجابات والتعليقات + التحديث اللحظي (آمن لإعادة التشغيل)
-- =====================================================================
alter table public.lessons add column if not exists like_count int not null default 0;
alter table public.lessons add column if not exists comment_count int not null default 0;

create table if not exists public.lesson_likes (
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (lesson_id, user_id)
);
create table if not exists public.lesson_comments (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null default '',
  author_is_admin boolean not null default false,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists lesson_likes_user_idx on public.lesson_likes (user_id);
create index if not exists lesson_comments_lesson_idx on public.lesson_comments (lesson_id, created_at);

-- لا تُحدَّث updated_at عند تغيّر العدّادات فقط
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  if (to_jsonb(new) - 'like_count' - 'comment_count' - 'updated_at') is distinct from (to_jsonb(old) - 'like_count' - 'comment_count' - 'updated_at') then
    new.updated_at = now();
  end if;
  return new;
end $$;

-- اسم كاتب التعليق يُؤخذ من الحساب (لا يمكن انتحاله) + منع الإغراق
create or replace function public.comment_fill_author() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if exists (select 1 from public.lesson_comments where user_id = new.user_id and created_at > now() - interval '3 seconds') then
    raise exception 'slow_down';
  end if;
  select first_name, last_name, role into p from public.profiles where id = new.user_id;
  new.author_name := coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), 'طالب');
  new.author_is_admin := coalesce(p.role = 'admin', false);
  new.body := btrim(new.body);
  return new;
end $$;
drop trigger if exists comment_fill_author_trg on public.lesson_comments;
create trigger comment_fill_author_trg before insert on public.lesson_comments for each row execute function public.comment_fill_author();

-- عدّادات الإعجاب والتعليق
create or replace function public.bump_lesson_counts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'lesson_likes' then
    if tg_op = 'INSERT' then update public.lessons set like_count = like_count + 1 where id = new.lesson_id;
    else update public.lessons set like_count = greatest(like_count - 1, 0) where id = old.lesson_id; end if;
  else
    if tg_op = 'INSERT' then update public.lessons set comment_count = comment_count + 1 where id = new.lesson_id;
    else update public.lessons set comment_count = greatest(comment_count - 1, 0) where id = old.lesson_id; end if;
  end if;
  return null;
end $$;
drop trigger if exists lesson_likes_count_trg on public.lesson_likes;
create trigger lesson_likes_count_trg after insert or delete on public.lesson_likes for each row execute function public.bump_lesson_counts();
drop trigger if exists lesson_comments_count_trg on public.lesson_comments;
create trigger lesson_comments_count_trg after insert or delete on public.lesson_comments for each row execute function public.bump_lesson_counts();

-- إعادة حساب العدّادات (للأمان عند إعادة التشغيل)
update public.lessons l set
  like_count = (select count(*) from public.lesson_likes x where x.lesson_id = l.id),
  comment_count = (select count(*) from public.lesson_comments x where x.lesson_id = l.id);

grant select, insert, delete on public.lesson_likes to authenticated;
grant select, insert, delete on public.lesson_comments to authenticated;
alter table public.lesson_likes enable row level security;
alter table public.lesson_comments enable row level security;

drop policy if exists "likes_select_own_or_admin" on public.lesson_likes;
drop policy if exists "likes_insert_own" on public.lesson_likes;
drop policy if exists "likes_delete_own" on public.lesson_likes;
create policy "likes_select_own_or_admin" on public.lesson_likes for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "likes_insert_own" on public.lesson_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.lessons l where l.id = lesson_id));
create policy "likes_delete_own" on public.lesson_likes for delete to authenticated using (user_id = auth.uid());

drop policy if exists "comments_select" on public.lesson_comments;
drop policy if exists "comments_insert_own" on public.lesson_comments;
drop policy if exists "comments_delete_own_or_admin" on public.lesson_comments;
create policy "comments_select" on public.lesson_comments for select to authenticated using (exists (select 1 from public.lessons l where l.id = lesson_id));
create policy "comments_insert_own" on public.lesson_comments for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.lessons l where l.id = lesson_id));
create policy "comments_delete_own_or_admin" on public.lesson_comments for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- Realtime: تحديث لحظي للعدّادات والتعليقات والإشعارات
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['lessons','lesson_comments','notifications'] loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', t);
      exception when duplicate_object then null;
      end;
    end loop;
  end if;
end $$;
