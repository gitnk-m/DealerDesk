-- DealerDesk · Master screens
-- 1. master_dealer_list(): every dealer with its subscription status and user counts, in one request.
-- 2. Master visits (action 'master_access') stay in the activity log but only Master can read them.

create or replace function public.master_dealer_list()
returns table (
  id                    uuid,
  name                  text,
  city                  text,
  phone                 text,
  email                 text,
  is_trial              boolean,
  subscription_start    date,
  subscription_end      date,
  executive_limit       integer,
  service_reminder_days integer,
  suspended             boolean,
  notes                 text,
  status                text,
  admins                integer,
  executives            integer,
  created_at            timestamptz,
  version               integer
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_master() then
    raise exception 'Only DealerDesk staff can do this.' using errcode = '42501';
  end if;
  return query
    select d.id, d.name, d.city, d.phone, d.email, d.is_trial,
           d.subscription_start, d.subscription_end, d.executive_limit, d.service_reminder_days,
           d.suspended, d.notes,
           public.subscription_status(d.id),
           (select count(*)::int from public.profiles p
             where p.dealer_id = d.id and p.role = 'admin' and p.active and p.deleted_at is null),
           (select count(*)::int from public.profiles p
             where p.dealer_id = d.id and p.role = 'executive' and p.active and p.deleted_at is null),
           d.created_at, d.version
      from public.dealers d
     where d.deleted_at is null
     order by d.name;
end $$;

revoke execute on function public.master_dealer_list() from public, anon, authenticated;
grant execute on function public.master_dealer_list() to authenticated;

-- Admins no longer see Master's visits to their data.
drop policy activity_log_select on public.activity_log;
create policy activity_log_select on public.activity_log for select to authenticated
  using (
    public.is_master()
    or (public.is_admin() and dealer_id = public.my_dealer_id() and action <> 'master_access')
  );
