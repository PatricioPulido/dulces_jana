-- Dulces Jana · esquema para el panel de administración
-- Tablas con prefijo dulces_ para poder convivir con otras tablas del mismo
-- proyecto de Supabase. Lectura pública; escritura solo para correos en dulces_admins.

create table if not exists public.dulces_admins (
  email text primary key
);

create or replace function public.dulces_es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.dulces_admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.dulces_es_admin() from public;
grant execute on function public.dulces_es_admin() to anon, authenticated;

create table if not exists public.dulces_categorias (
  id text primary key,
  nombre text not null,
  orden int not null default 0
);

create table if not exists public.dulces_productos (
  id text primary key,
  nombre text not null,
  categoria text references public.dulces_categorias(id) on update cascade,
  descripcion text not null default '',
  imagen text not null default '',
  foco text not null default '50% 50%',
  alt text not null default '',
  etiqueta text,
  precio int,
  destacado boolean not null default false,
  activo boolean not null default true,
  orden int not null default 0,
  updated_at timestamptz not null default now()
);

-- Ajustes generales del sitio: fotos de portada, días de anticipación, etc.
create table if not exists public.dulces_ajustes (
  clave text primary key,
  valor jsonb not null
);

alter table public.dulces_admins enable row level security;
alter table public.dulces_categorias enable row level security;
alter table public.dulces_productos enable row level security;
alter table public.dulces_ajustes enable row level security;

create policy "admins se ven a sí mismos" on public.dulces_admins
  for select to authenticated using ((select public.dulces_es_admin()));

create policy "lectura pública" on public.dulces_categorias
  for select to anon, authenticated using (true);
create policy "admins editan" on public.dulces_categorias
  for all to authenticated
  using ((select public.dulces_es_admin())) with check ((select public.dulces_es_admin()));

create policy "lectura pública de activos" on public.dulces_productos
  for select to anon, authenticated using (activo or (select public.dulces_es_admin()));
create policy "admins insertan" on public.dulces_productos
  for insert to authenticated with check ((select public.dulces_es_admin()));
create policy "admins actualizan" on public.dulces_productos
  for update to authenticated
  using ((select public.dulces_es_admin())) with check ((select public.dulces_es_admin()));
create policy "admins borran" on public.dulces_productos
  for delete to authenticated using ((select public.dulces_es_admin()));

create policy "lectura pública" on public.dulces_ajustes
  for select to anon, authenticated using (true);
create policy "admins editan" on public.dulces_ajustes
  for all to authenticated
  using ((select public.dulces_es_admin())) with check ((select public.dulces_es_admin()));

create index if not exists dulces_productos_categoria_idx on public.dulces_productos (categoria);

create or replace function public.dulces_touch()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;
drop trigger if exists dulces_productos_touch on public.dulces_productos;
create trigger dulces_productos_touch before update on public.dulces_productos
  for each row execute function public.dulces_touch();

-- Fotos: bucket público, solo admins suben, cambian o borran.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dulces-jana', 'dulces-jana', true, 5242880, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

create policy "dulces: admins suben fotos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'dulces-jana' and (select public.dulces_es_admin()));
create policy "dulces: admins cambian fotos" on storage.objects
  for update to authenticated
  using (bucket_id = 'dulces-jana' and (select public.dulces_es_admin()));
create policy "dulces: admins borran fotos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'dulces-jana' and (select public.dulces_es_admin()));
