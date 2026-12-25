-- v5: شغّله بعد update-v4.sql
alter table public.app_control
  add column if not exists loader_seconds int not null default 2 check (loader_seconds between 1 and 8),
  add column if not exists wa_enabled boolean not null default true,
  add column if not exists wa_number text not null default '',
  add column if not exists wa_message text not null default 'السلام عليكم',
  add column if not exists wa_color text not null default '#25d366',
  add column if not exists wa_size int not null default 56 check (wa_size between 40 and 80);
update public.app_control set wa_number = whatsapp where wa_number = '';
create or replace function public.ui_config() returns json language sql security definer stable set search_path=public as $$
  select json_build_object('ui_scale',ui_scale,'show_emergency',show_emergency,'show_comments',show_comments,'show_contest',show_contest,'loader_image',loader_image,
    'loader_seconds',loader_seconds,'wa_enabled',wa_enabled,'wa_number',wa_number,'wa_message',wa_message,'wa_color',wa_color,'wa_size',wa_size) from app_control where id=1 $$;
