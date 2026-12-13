-- KG BURGERS Tracking System schema
-- Run in Supabase SQL Editor on a NEW project. Review before production.
create extension if not exists pgcrypto;

create type public.app_role as enum ('admin','driver');
create type public.delivery_status as enum ('assigned','accepted','picked_up','delivered','cancelled');
create type public.duty_status as enum ('active','ended');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  role public.app_role not null default 'driver',
  preferred_language text not null default 'en' check (preferred_language in ('en','si')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  registration_no text unique not null,
  vehicle_type text not null default 'motorcycle',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.drivers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique not null references public.profiles(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  is_active boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.duty_sessions (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  status public.duty_status not null default 'active',
  created_at timestamptz not null default now(),
  check ((status = 'active' and ended_at is null) or (status = 'ended' and ended_at is not null))
);
create unique index one_active_duty_per_driver on public.duty_sessions(driver_id) where status='active';

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  customer_phone text,
  delivery_address text not null,
  notes text,
  driver_id uuid references public.drivers(id) on delete set null,
  status public.delivery_status not null default 'assigned',
  created_by uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz,
  accepted_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.location_points (
  id uuid primary key default gen_random_uuid(),
  client_event_id uuid not null unique,
  duty_session_id uuid not null references public.duty_sessions(id) on delete cascade,
  driver_id uuid not null references public.drivers(id) on delete cascade,
  delivery_id uuid references public.deliveries(id) on delete set null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  speed_kmh double precision check (speed_kmh is null or speed_kmh >= 0),
  accuracy_m double precision check (accuracy_m is null or accuracy_m >= 0),
  recorded_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index location_points_driver_recorded_idx on public.location_points(driver_id, recorded_at desc);
create index location_points_duty_recorded_idx on public.location_points(duty_session_id, recorded_at desc);

create table public.tracking_gaps (
  id uuid primary key default gen_random_uuid(),
  duty_session_id uuid not null references public.duty_sessions(id) on delete cascade,
  driver_id uuid not null references public.drivers(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  reason text not null check (reason in ('offline','permission_disabled','gps_disabled','app_stopped','unknown')),
  created_at timestamptz not null default now()
);

create table public.speed_alerts (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers(id) on delete cascade,
  duty_session_id uuid not null references public.duty_sessions(id) on delete cascade,
  location_point_id uuid references public.location_points(id) on delete set null,
  speed_kmh double precision not null,
  limit_kmh double precision not null,
  created_at timestamptz not null default now()
);

create table public.company_settings (
  id boolean primary key default true check (id),
  speed_limit_kmh double precision not null default 50 check (speed_limit_kmh > 0),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.company_settings(id) values(true) on conflict do nothing;

create table public.delivery_events (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.deliveries(id) on delete cascade,
  actor_profile_id uuid references public.profiles(id) on delete set null,
  old_status public.delivery_status,
  new_status public.delivery_status not null,
  created_at timestamptz not null default now()
);

-- Role helpers. SECURITY DEFINER avoids profiles RLS recursion; search_path is pinned.
create or replace function public.current_app_role()
returns public.app_role language sql stable security definer set search_path = public, auth
as $$ select role from public.profiles where id = auth.uid() and is_active = true $$;

create or replace function public.current_driver_id()
returns uuid language sql stable security definer set search_path = public, auth
as $$ select d.id from public.drivers d join public.profiles p on p.id=d.profile_id where d.profile_id=auth.uid() and d.is_active=true and p.is_active=true limit 1 $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public, auth
as $$ select coalesce(public.current_app_role() = 'admin', false) $$;

revoke all on function public.current_app_role() from public;
revoke all on function public.current_driver_id() from public;
revoke all on function public.is_admin() from public;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.current_driver_id() to authenticated;
grant execute on function public.is_admin() to authenticated;

alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.drivers enable row level security;
alter table public.duty_sessions enable row level security;
alter table public.deliveries enable row level security;
alter table public.location_points enable row level security;
alter table public.tracking_gaps enable row level security;
alter table public.speed_alerts enable row level security;
alter table public.company_settings enable row level security;
alter table public.delivery_events enable row level security;

create policy profiles_read_self_or_admin on public.profiles for select to authenticated using (id=auth.uid() or public.is_admin());
create policy profiles_admin_manage on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy vehicles_admin_all on public.vehicles for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy vehicles_driver_read on public.vehicles for select to authenticated using (exists(select 1 from public.drivers d where d.profile_id=auth.uid() and d.vehicle_id=vehicles.id));
create policy drivers_admin_all on public.drivers for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy drivers_self_read on public.drivers for select to authenticated using (profile_id=auth.uid());
create policy duty_admin_read on public.duty_sessions for select to authenticated using (public.is_admin());
create policy duty_driver_read on public.duty_sessions for select to authenticated using (driver_id=public.current_driver_id());
create policy deliveries_admin_all on public.deliveries for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy deliveries_driver_read on public.deliveries for select to authenticated using (driver_id=public.current_driver_id());
create policy locations_admin_read on public.location_points for select to authenticated using (public.is_admin());
create policy locations_driver_insert_own_active on public.location_points for insert to authenticated with check (
  driver_id=public.current_driver_id() and exists (
    select 1 from public.duty_sessions s where s.id=duty_session_id and s.driver_id=public.current_driver_id() and s.status='active'
  )
);
create policy gaps_admin_read on public.tracking_gaps for select to authenticated using (public.is_admin());
create policy gaps_driver_read on public.tracking_gaps for select to authenticated using (driver_id=public.current_driver_id());
create policy alerts_admin_all on public.speed_alerts for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy settings_admin_all on public.company_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy settings_authenticated_read on public.company_settings for select to authenticated using (true);
create policy delivery_events_admin_read on public.delivery_events for select to authenticated using (public.is_admin());
create policy delivery_events_driver_read on public.delivery_events for select to authenticated using (exists(select 1 from public.deliveries d where d.id=delivery_id and d.driver_id=public.current_driver_id()));

-- Restrict direct writes; app uses RPCs for duty and delivery status changes.
grant select on public.profiles, public.vehicles, public.drivers, public.duty_sessions, public.deliveries, public.location_points, public.tracking_gaps, public.speed_alerts, public.company_settings, public.delivery_events to authenticated;
grant insert on public.location_points to authenticated;
grant insert, update, delete on public.vehicles, public.drivers, public.deliveries, public.company_settings to authenticated;

create or replace function public.start_duty(p_vehicle_id uuid default null)
returns uuid language plpgsql security definer set search_path=public, auth
as $$
declare v_driver uuid; v_session uuid;
begin
  v_driver := public.current_driver_id();
  if v_driver is null then raise exception 'Driver profile not found'; end if;
  if exists(select 1 from public.duty_sessions where driver_id=v_driver and status='active') then raise exception 'Duty already active'; end if;
  insert into public.duty_sessions(driver_id, vehicle_id) values(v_driver, coalesce(p_vehicle_id,(select vehicle_id from public.drivers where id=v_driver))) returning id into v_session;
  return v_session;
end; $$;

create or replace function public.end_duty()
returns void language plpgsql security definer set search_path=public, auth
as $$
declare v_driver uuid;
begin
  v_driver := public.current_driver_id();
  update public.duty_sessions set status='ended', ended_at=now() where driver_id=v_driver and status='active';
  if not found then raise exception 'No active duty'; end if;
end; $$;

create or replace function public.update_my_delivery_status(p_delivery_id uuid, p_status public.delivery_status)
returns void language plpgsql security definer set search_path=public, auth
as $$
declare v_driver uuid; v_old public.delivery_status;
begin
  v_driver := public.current_driver_id();
  select status into v_old from public.deliveries where id=p_delivery_id and driver_id=v_driver for update;
  if not found then raise exception 'Delivery not assigned to this driver'; end if;
  if p_status not in ('accepted','picked_up','delivered') then raise exception 'Invalid driver status'; end if;
  if not ((v_old='assigned' and p_status='accepted') or (v_old='accepted' and p_status='picked_up') or (v_old='picked_up' and p_status='delivered')) then raise exception 'Invalid status transition'; end if;
  update public.deliveries set status=p_status, updated_at=now(),
    accepted_at=case when p_status='accepted' then now() else accepted_at end,
    picked_up_at=case when p_status='picked_up' then now() else picked_up_at end,
    delivered_at=case when p_status='delivered' then now() else delivered_at end
    where id=p_delivery_id;
  insert into public.delivery_events(delivery_id,actor_profile_id,old_status,new_status) values(p_delivery_id,auth.uid(),v_old,p_status);
end; $$;

revoke all on function public.start_duty(uuid) from public;
revoke all on function public.end_duty() from public;
revoke all on function public.update_my_delivery_status(uuid, public.delivery_status) from public;
grant execute on function public.start_duty(uuid) to authenticated;
grant execute on function public.end_duty() to authenticated;
grant execute on function public.update_my_delivery_status(uuid, public.delivery_status) to authenticated;

-- Admin-only cleanup. Schedule this daily using Supabase Cron if enabled.
create or replace function public.delete_old_tracking_data()
returns bigint language plpgsql security definer set search_path=public
as $$ declare n bigint; begin
  delete from public.location_points where recorded_at < now() - interval '6 months';
  get diagnostics n = row_count;
  delete from public.tracking_gaps where coalesce(ended_at,started_at) < now() - interval '6 months';
  return n;
end; $$;
revoke all on function public.delete_old_tracking_data() from public, anon, authenticated;

-- Create first admin only after creating their Auth user. Replace email below and run once.
-- update public.profiles set role='admin' where id=(select id from auth.users where email='YOUR_ADMIN_EMAIL');
