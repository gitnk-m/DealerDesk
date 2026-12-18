-- DealerDesk · 0100 · Foundation
-- Dealers (tenants) and subscriptions, user profiles and roles, access helpers,
-- activity log and notifications. See docs/WORKFLOW.md sections 1, 8 and 10.
--
-- Security model
--   * Every business row carries dealer_id. Row Level Security (RLS) limits every
--     query to the caller's own dealer; Master can read all dealers.
--   * Clients (role "authenticated") may only change the columns listed in each
--     table's guard trigger. Status changes, ownership moves and anything that
--     must be logged go through SECURITY DEFINER functions (see 0400_actions).
--   * All ids are UUIDs that clients may generate (offline-ready). Rows are never
--     hard-deleted by clients: deleted_at marks a soft delete.

-- ---------------------------------------------------------------------------
-- Common helpers
-- ---------------------------------------------------------------------------

-- Today's date in India, whatever timezone the database runs in.
create or replace function public.today_ist() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;

-- Keeps created_*, updated_at and version correct on every insert and update.
create or replace function public.touch_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.version := 1;
    if new.created_by is null then new.created_by := auth.uid(); end if;
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.version := old.version + 1;
  end if;
  return new;
end $$;

-- True when the statement comes straight from a client (browser or API key),
-- false inside SECURITY DEFINER functions and for the service role.
create or replace function public.is_client_call() returns boolean
language sql stable set search_path = '' as $$
  select current_user in ('authenticated', 'anon')
$$;

-- Guard trigger: raises if a client changes any protected column.
-- Usage: ... execute function public.guard_columns('status', 'owner_id', ...)
create or replace function public.guard_columns() returns trigger
language plpgsql set search_path = '' as $$
declare
  col text;
begin
  if not public.is_client_call() then
    return new;
  end if;
  foreach col in array tg_argv loop
    if (to_jsonb(new) -> col) is distinct from (to_jsonb(old) -> col) then
      raise exception 'The field "%" can''t be changed here.', col
        using errcode = '42501', hint = 'Use the matching action in DealerDesk instead.';
    end if;
  end loop;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Dealers and subscriptions (managed by Master)
-- ---------------------------------------------------------------------------

create table public.dealers (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null check (char_length(trim(name)) between 2 and 120),
  city                  text,
  phone                 text,
  email                 text,
  is_trial              boolean not null default false,
  subscription_start    date not null default public.today_ist(),
  subscription_end      date not null,
  executive_limit       integer not null default 5 check (executive_limit between 0 and 100),
  service_reminder_days integer not null default 7 check (service_reminder_days between 0 and 60),
  suspended             boolean not null default false,
  notes                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  created_by            uuid,
  deleted_at            timestamptz,
  version               integer not null default 1,
  check (subscription_end >= subscription_start)
);
comment on table public.dealers is 'One row per dealership (tenant). One dealer = one showroom.';

create trigger dealers_touch before insert or update on public.dealers
  for each row execute function public.touch_row();

-- trial / active / expiring (30 days left) / grace (7 days read-only after the end) / suspended
create or replace function public.subscription_status(p_dealer_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when d.id is null or d.deleted_at is not null then 'suspended'
    when d.suspended then 'suspended'
    when public.today_ist() > d.subscription_end + 7 then 'suspended'
    when public.today_ist() > d.subscription_end then 'grace'
    when public.today_ist() >= d.subscription_end - 30 then 'expiring'
    when d.is_trial then 'trial'
    else 'active'
  end
  from (select 1) one
  left join public.dealers d on d.id = p_dealer_id
$$;

-- 'full' (can work), 'read_only' (grace period) or 'blocked' (suspended)
create or replace function public.dealer_access(p_dealer_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case public.subscription_status(p_dealer_id)
    when 'grace' then 'read_only'
    when 'suspended' then 'blocked'
    else 'full'
  end
$$;

-- ---------------------------------------------------------------------------
-- Profiles: one per login. Role and dealer decide what the user can do.
-- ---------------------------------------------------------------------------

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  dealer_id   uuid references public.dealers (id),
  role        text not null check (role in ('master', 'admin', 'executive')),
  full_name   text not null check (char_length(trim(full_name)) between 2 and 120),
  email       text,
  mobile      text check (mobile is null or mobile ~ '^[6-9][0-9]{9}$'),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  deleted_at  timestamptz,
  version     integer not null default 1,
  check ((role = 'master') = (dealer_id is null)),
  unique (id, dealer_id)
);
create index profiles_dealer_idx on public.profiles (dealer_id) where deleted_at is null;

create trigger profiles_touch before insert or update on public.profiles
  for each row execute function public.touch_row();
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_columns('id', 'dealer_id', 'role', 'email', 'deleted_at');

-- Caller helpers, used by RLS policies. A disabled or deleted user has no role.
create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p
  where p.id = auth.uid() and p.active and p.deleted_at is null
$$;

create or replace function public.my_dealer_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.dealer_id from public.profiles p
  where p.id = auth.uid() and p.active and p.deleted_at is null
$$;

create or replace function public.is_master() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.my_role() = 'master', false)
$$;

create or replace function public.is_admin() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.my_role() = 'admin', false)
$$;

-- Can the caller read this dealer's data? Master: always. Staff: own dealer, unless suspended.
create or replace function public.can_read_dealer(p_dealer_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select public.is_master()
      or (p_dealer_id = public.my_dealer_id() and public.dealer_access(p_dealer_id) <> 'blocked')
$$;

-- Can the caller change this dealer's data? Staff of that dealer, with a working subscription.
-- Master does not edit dealer business data (support access is read-only and logged).
create or replace function public.can_write_dealer(p_dealer_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select p_dealer_id = public.my_dealer_id() and public.dealer_access(p_dealer_id) = 'full'
$$;

-- Records owned by an executive: the owner, the dealer's admins, and Master can see them.
create or replace function public.can_read_owned(p_dealer_id uuid, p_owner_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select public.can_read_dealer(p_dealer_id)
     and (public.is_master() or public.is_admin() or p_owner_id = auth.uid())
$$;

create or replace function public.can_write_owned(p_dealer_id uuid, p_owner_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select public.can_write_dealer(p_dealer_id)
     and (public.is_admin() or p_owner_id = auth.uid())
$$;

-- Executive limit (5 for now, set per dealer by Master). Checked on every insert or re-enable.
create or replace function public.enforce_executive_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_limit integer;
  v_count integer;
begin
  if new.role <> 'executive' or not new.active or new.deleted_at is not null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.active and old.deleted_at is null and old.role = 'executive' then
    return new; -- was already counted
  end if;
  -- lock the dealer row so two parallel creates can't both pass the check
  select executive_limit into v_limit from public.dealers where id = new.dealer_id for update;
  select count(*) into v_count from public.profiles
   where dealer_id = new.dealer_id and role = 'executive' and active and deleted_at is null and id <> new.id;
  if v_count >= v_limit then
    raise exception 'This dealership already has % active executives, the most its subscription allows.', v_limit
      using errcode = 'P0001', hint = 'Disable an executive first, or ask DealerDesk to raise the limit.';
  end if;
  return new;
end $$;

create trigger profiles_executive_limit before insert or update of active, role, deleted_at on public.profiles
  for each row execute function public.enforce_executive_limit();

-- Only admins (for their own dealer's executives) and Master may enable or disable users.
create or replace function public.guard_profile_active() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.is_client_call() and new.active is distinct from old.active then
    if new.id = auth.uid() then
      raise exception 'You can''t disable your own login.' using errcode = '42501';
    end if;
    if not (public.is_master() or (public.is_admin() and old.role = 'executive')) then
      raise exception 'Only an admin can enable or disable users.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_guard_active before update of active on public.profiles
  for each row execute function public.guard_profile_active();

-- ---------------------------------------------------------------------------
-- Activity log: append-only. Admins read their dealer's log; Master reads all.
-- ---------------------------------------------------------------------------

create table public.activity_log (
  id           bigint generated always as identity primary key,
  dealer_id    uuid references public.dealers (id),
  actor_id     uuid,
  actor_role   text,
  action       text not null,
  entity_type  text,
  entity_id    uuid,
  summary      text not null,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index activity_log_dealer_idx on public.activity_log (dealer_id, created_at desc);
create index activity_log_entity_idx on public.activity_log (entity_id);

create or replace function public.activity_log_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'The activity log can''t be changed or deleted.' using errcode = '42501';
end $$;

create trigger activity_log_no_update before update or delete on public.activity_log
  for each row execute function public.activity_log_immutable();

-- Internal: called by actions and triggers. Not callable by clients.
create or replace function public.log_activity(
  p_dealer_id uuid, p_action text, p_entity_type text, p_entity_id uuid,
  p_summary text, p_details jsonb default '{}'::jsonb, p_actor_id uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := coalesce(p_actor_id, auth.uid());
begin
  insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, details)
  values (
    p_dealer_id, v_actor,
    (select role from public.profiles where id = v_actor),
    p_action, p_entity_type, p_entity_id, p_summary, coalesce(p_details, '{}'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------------
-- Notifications: event messages for one user (e.g. "matching vehicle received").
-- Due work (follow-ups, services, paperwork) is worked out from dates, not stored.
-- ---------------------------------------------------------------------------

create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  dealer_id     uuid references public.dealers (id),
  recipient_id  uuid not null references public.profiles (id),
  kind          text not null,
  title         text not null,
  body          text,
  entity_type   text,
  entity_id     uuid,
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);

create or replace function public.notify(
  p_dealer_id uuid, p_recipient_id uuid, p_kind text, p_title text,
  p_body text default null, p_entity_type text default null, p_entity_id uuid default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (dealer_id, recipient_id, kind, title, body, entity_type, entity_id)
  values (p_dealer_id, p_recipient_id, p_kind, p_title, p_body, p_entity_type, p_entity_id)
$$;

-- Notify a user and every active admin of the dealer (once each).
create or replace function public.notify_with_admins(
  p_dealer_id uuid, p_owner_id uuid, p_kind text, p_title text,
  p_body text default null, p_entity_type text default null, p_entity_id uuid default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (dealer_id, recipient_id, kind, title, body, entity_type, entity_id)
  select p_dealer_id, r.id, p_kind, p_title, p_body, p_entity_type, p_entity_id
  from (
    select p_owner_id as id where p_owner_id is not null
    union
    select p.id from public.profiles p
     where p.dealer_id = p_dealer_id and p.role = 'admin' and p.active and p.deleted_at is null
  ) r
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security and privileges
-- ---------------------------------------------------------------------------

alter table public.dealers enable row level security;
alter table public.profiles enable row level security;
alter table public.activity_log enable row level security;
alter table public.notifications enable row level security;

revoke all on public.dealers, public.profiles, public.activity_log, public.notifications from anon, authenticated;

grant select, insert, update on public.dealers to authenticated;
create policy dealers_select on public.dealers for select to authenticated
  using (public.is_master() or id = public.my_dealer_id());
create policy dealers_insert on public.dealers for insert to authenticated
  with check (public.is_master());
create policy dealers_update on public.dealers for update to authenticated
  using (public.is_master()) with check (public.is_master());

grant select on public.profiles to authenticated;
grant update (full_name, mobile, active) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or public.is_master()
    or (public.is_admin() and dealer_id = public.my_dealer_id())
  );
create policy profiles_update on public.profiles for update to authenticated
  using (
    id = auth.uid()
    or public.is_master()
    or (public.is_admin() and dealer_id = public.my_dealer_id() and public.dealer_access(dealer_id) = 'full')
  );

grant select on public.activity_log to authenticated;
create policy activity_log_select on public.activity_log for select to authenticated
  using (public.is_master() or (public.is_admin() and dealer_id = public.my_dealer_id()));

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy notifications_select on public.notifications for select to authenticated
  using (recipient_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
