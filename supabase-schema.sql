-- موزه خاطره‌ها: این اسکریپت را در Supabase > SQL Editor اجرا کنید.
-- پیش از اجرا، ایمیل مدیر را در policyها جایگزین کنید.
create table if not exists public.artworks (
  id text primary key,
  title text not null,
  description text default '',
  room text default 'تالار نخست',
  sort_order integer not null default 0,
  image_url text not null,
  is_deleted boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.artworks add column if not exists is_deleted boolean not null default false;
grant select on public.artworks to anon, authenticated;
grant insert, update, delete on public.artworks to authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;
alter table public.artworks enable row level security;
alter table public.site_settings enable row level security;
drop policy if exists "Public can read artworks" on public.artworks;
create policy "Public can read artworks" on public.artworks for select using (true);
drop policy if exists "Admin can manage artworks" on public.artworks;
create policy "Admin can manage artworks" on public.artworks for all
using (auth.jwt() ->> 'email' = 'YOUR_ADMIN_EMAIL@example.com')
with check (auth.jwt() ->> 'email' = 'YOUR_ADMIN_EMAIL@example.com');
drop policy if exists "Public can read site settings" on public.site_settings;
create policy "Public can read site settings" on public.site_settings for select using (true);
drop policy if exists "Admin can manage site settings" on public.site_settings;
create policy "Admin can manage site settings" on public.site_settings for all
using (auth.jwt() ->> 'email' = 'YOUR_ADMIN_EMAIL@example.com')
with check (auth.jwt() ->> 'email' = 'YOUR_ADMIN_EMAIL@example.com');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('artworks', 'artworks', true, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 10485760;
drop policy if exists "Public can view artwork files" on storage.objects;
create policy "Public can view artwork files" on storage.objects for select
using (bucket_id = 'artworks');
drop policy if exists "Admin can upload artwork files" on storage.objects;
create policy "Admin can upload artwork files" on storage.objects for insert
with check (bucket_id = 'artworks' and auth.jwt() ->> 'email' = 'YOUR_ADMIN_EMAIL@example.com');
drop policy if exists "Admin can update artwork files" on storage.objects;
create policy "Admin can update artwork files" on storage.objects for update
using (bucket_id = 'artworks' and auth.jwt() ->> 'email' = 'YOUR_ADMIN_EMAIL@example.com')
with check (bucket_id = 'artworks' and auth.jwt() ->> 'email' = 'YOUR_ADMIN_EMAIL@example.com');
drop policy if exists "Admin can delete artwork files" on storage.objects;
create policy "Admin can delete artwork files" on storage.objects for delete
using (bucket_id = 'artworks' and auth.jwt() ->> 'email' = 'YOUR_ADMIN_EMAIL@example.com');
