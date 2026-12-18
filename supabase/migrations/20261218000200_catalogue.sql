-- DealerDesk · 0200 · Vehicle catalogue (each dealer builds its own)
-- Manufacturer → Model (with service schedule) → Variant. Colour is not part of the
-- catalogue: it is typed in when a vehicle is received. See docs/WORKFLOW.md section 2.
-- Composite foreign keys (id, dealer_id) make it impossible to link rows across dealers.

create table public.manufacturers (
  id          uuid primary key default gen_random_uuid(),
  dealer_id   uuid not null references public.dealers (id),
  name        text not null check (char_length(trim(name)) between 1 and 80),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  deleted_at  timestamptz,
  version     integer not null default 1,
  unique (id, dealer_id)
);
create unique index manufacturers_name_uq on public.manufacturers (dealer_id, lower(trim(name))) where deleted_at is null;

create table public.models (
  id               uuid primary key default gen_random_uuid(),
  dealer_id        uuid not null references public.dealers (id),
  manufacturer_id  uuid not null,
  name             text not null check (char_length(trim(name)) between 1 and 80),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid,
  deleted_at       timestamptz,
  version          integer not null default 1,
  unique (id, dealer_id),
  foreign key (manufacturer_id, dealer_id) references public.manufacturers (id, dealer_id)
);
create unique index models_name_uq on public.models (manufacturer_id, lower(trim(name))) where deleted_at is null;

-- The service schedule entered when a model is created. Due date = retail date + due_after_days.
create table public.model_services (
  id              uuid primary key default gen_random_uuid(),
  dealer_id       uuid not null references public.dealers (id),
  model_id        uuid not null,
  seq             integer not null check (seq between 1 and 50),
  name            text not null check (char_length(trim(name)) between 1 and 60),
  due_after_days  integer not null check (due_after_days between 1 and 3650),
  due_after_km    integer check (due_after_km is null or due_after_km between 1 and 200000),
  service_type    text not null check (service_type in ('free', 'paid')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid,
  deleted_at      timestamptz,
  version         integer not null default 1,
  foreign key (model_id, dealer_id) references public.models (id, dealer_id)
);
create unique index model_services_seq_uq on public.model_services (model_id, seq) where deleted_at is null;

create table public.variants (
  id          uuid primary key default gen_random_uuid(),
  dealer_id   uuid not null references public.dealers (id),
  model_id    uuid not null,
  name        text not null check (char_length(trim(name)) between 1 and 80),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  deleted_at  timestamptz,
  version     integer not null default 1,
  unique (id, dealer_id),
  foreign key (model_id, dealer_id) references public.models (id, dealer_id)
);
create unique index variants_name_uq on public.variants (model_id, lower(trim(name))) where deleted_at is null;

do $$
declare t text;
begin
  foreach t in array array['manufacturers', 'models', 'model_services', 'variants'] loop
    execute format('create trigger %1$s_touch before insert or update on public.%1$s for each row execute function public.touch_row()', t);
    execute format('alter table public.%1$s enable row level security', t);
    execute format('revoke all on public.%1$s from anon, authenticated', t);
    execute format('grant select on public.%1$s to authenticated', t);
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (public.can_read_dealer(dealer_id))', t);
  end loop;
end $$;

create trigger manufacturers_guard before update on public.manufacturers
  for each row execute function public.guard_columns('id', 'dealer_id');
create trigger models_guard before update on public.models
  for each row execute function public.guard_columns('id', 'dealer_id', 'manufacturer_id');
create trigger variants_guard before update on public.variants
  for each row execute function public.guard_columns('id', 'dealer_id', 'model_id');

-- Admins add and rename manufacturers and variants directly; soft delete with deleted_at.
-- Models and their service schedules are saved together through create_model / set_model_services.
grant insert, update (name, deleted_at) on public.manufacturers to authenticated;
grant insert, update (name, deleted_at) on public.variants to authenticated;
grant update (name, deleted_at) on public.models to authenticated;

create policy manufacturers_insert on public.manufacturers for insert to authenticated
  with check (public.is_admin() and public.can_write_dealer(dealer_id));
create policy manufacturers_update on public.manufacturers for update to authenticated
  using (public.is_admin() and public.can_write_dealer(dealer_id));
create policy variants_insert on public.variants for insert to authenticated
  with check (public.is_admin() and public.can_write_dealer(dealer_id));
create policy variants_update on public.variants for update to authenticated
  using (public.is_admin() and public.can_write_dealer(dealer_id));
create policy models_update on public.models for update to authenticated
  using (public.is_admin() and public.can_write_dealer(dealer_id));
