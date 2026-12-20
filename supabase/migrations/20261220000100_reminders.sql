-- DealerDesk · Daily reminders in the bell, and subscription warnings.
--
-- make_my_reminders() is called by the app when a person opens it. The first call of the day (India time)
-- puts that day's reminders in their bell; later calls that day do nothing.
--   Executives: their own follow-ups due, bookings with a bike in stock, paperwork pending, services to call.
--   Admins: the same four for the whole dealership, plus subscription warnings for their dealership.
--   Master: subscription warnings for every dealership.
-- One summary per topic, only when something is due. Each day's reminders replace the previous day's.
-- Subscription warnings: 30, 7 and 1 days before the end date, and once in the grace period; each only once.

alter table public.notifications add column reminder_on date;
alter table public.notifications add column reminder_key text;
create unique index notifications_reminder_key_uq on public.notifications (recipient_id, reminder_key) where reminder_key is not null;

-- Who has had today's reminders made. Written only by make_my_reminders.
create table public.reminder_runs (
  profile_id uuid not null references public.profiles (id),
  run_on     date not null,
  primary key (profile_id, run_on)
);
alter table public.reminder_runs enable row level security;
revoke all on public.reminder_runs from anon, authenticated;

-- Which warning a subscription is due for today: '30', '7', '1', 'grace', or null.
create or replace function public.subscription_warning(p_end date, p_today date) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_end - p_today between 8 and 30 then '30'
    when p_end - p_today between 2 and 7 then '7'
    when p_end - p_today between 0 and 1 then '1'
    when p_today - p_end between 1 and 7 then 'grace'
  end
$$;

create or replace function public.make_my_reminders() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  v_today date := public.today_ist();
  v_team boolean;
  v_days integer;
  v_made integer := 0;
  n_due integer; n_overdue integer;
  n_block integer;
  n_ins integer; n_reg integer;
  n_svc integer; n_svc_overdue integer;
  d record;
  v_warn text;
  v_rows integer;
begin
  select * into p from public.profiles where id = auth.uid() and active and deleted_at is null;
  if p.id is null then
    return 0;
  end if;
  insert into public.reminder_runs (profile_id, run_on) values (p.id, v_today) on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return 0; -- already made today
  end if;

  -- earlier daily reminders make way for today's
  delete from public.notifications
   where recipient_id = p.id and reminder_on is not null;

  -- ------------------------------------------------------------------ Master
  if p.role = 'master' then
    for d in
      select id, name, subscription_end, public.subscription_warning(subscription_end, v_today) as warn
        from public.dealers where deleted_at is null and not suspended
    loop
      continue when d.warn is null;
      insert into public.notifications (dealer_id, recipient_id, kind, title, body, entity_type, entity_id, reminder_key)
      values (d.id, p.id, 'subscription_ending',
              case when d.warn = 'grace' then format('%s: subscription ended', d.name)
                   else format('%s: subscription ends on %s', d.name, to_char(d.subscription_end, 'DD/MM/YYYY')) end,
              case when d.warn = 'grace'
                   then format('Ended on %s. They can only view records until %s.', to_char(d.subscription_end, 'DD/MM/YYYY'), to_char(d.subscription_end + 7, 'DD/MM/YYYY'))
                   else format('%s left.', case when d.subscription_end - v_today = 1 then '1 day' else (d.subscription_end - v_today) || ' days' end) end,
              'dealer', d.id, format('subscription:%s:%s:%s', d.id, d.subscription_end, d.warn))
      on conflict do nothing;
      get diagnostics v_rows = row_count;
      v_made := v_made + v_rows;
    end loop;
    return v_made;
  end if;

  -- ------------------------------------------------------------------ Admins and executives
  if public.dealer_access(p.dealer_id) = 'blocked' then
    return 0;
  end if;
  v_team := p.role = 'admin';
  select service_reminder_days into v_days from public.dealers where id = p.dealer_id;

  select count(*) filter (where next_follow_up_on <= v_today), count(*) filter (where next_follow_up_on < v_today)
    into n_due, n_overdue
    from public.enquiries
   where dealer_id = p.dealer_id and (v_team or owner_id = p.id) and status = 'open' and deleted_at is null;

  select count(*) into n_block
    from public.bookings b
   where b.dealer_id = p.dealer_id and (v_team or b.owner_id = p.id) and b.status = 'needs_vehicle' and b.deleted_at is null
     and exists (select 1 from public.vehicles v
                  where v.dealer_id = b.dealer_id and v.status = 'in_stock' and v.deleted_at is null
                    and v.variant_id = b.variant_id and lower(v.colour) = lower(b.colour));

  select count(*) filter (where paperwork_status = 'insurance_pending'), count(*) filter (where paperwork_status = 'registration_pending')
    into n_ins, n_reg
    from public.retails
   where dealer_id = p.dealer_id and (v_team or owner_id = p.id) and status = 'active' and deleted_at is null;

  -- same rule as the Services screen: a planned call date wins; otherwise the reminder window
  select count(*) filter (where case when next_follow_up_on is not null then next_follow_up_on <= v_today
                                     else due_on - v_days <= v_today end),
         count(*) filter (where case when next_follow_up_on is not null then next_follow_up_on < v_today
                                     else due_on < v_today end)
    into n_svc, n_svc_overdue
    from public.vehicle_services
   where dealer_id = p.dealer_id and (v_team or owner_id = p.id) and outcome is null and deleted_at is null;

  if n_due > 0 then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'followups_due',
            format('%s follow-up%s due%s', n_due, case when n_due = 1 then '' else 's' end, case when v_team then ' across the team' else ' today' end),
            case when n_overdue > 0 then format('%s overdue.', n_overdue) else 'None overdue.' end, v_today);
    v_made := v_made + 1;
  end if;
  if n_block > 0 then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'bikes_to_block',
            format('%s waiting booking%s %s a bike in stock', n_block, case when n_block = 1 then '' else 's' end, case when n_block = 1 then 'has' else 'have' end),
            'Block the bike so it is kept for the customer.', v_today);
    v_made := v_made + 1;
  end if;
  if n_ins + n_reg > 0 then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'paperwork_pending',
            format('%s sale%s waiting for paperwork', n_ins + n_reg, case when n_ins + n_reg = 1 then '' else 's' end),
            concat_ws(', ',
              case when n_ins > 0 then format('%s for insurance', n_ins) end,
              case when n_reg > 0 then format('%s for registration', n_reg) end) || '.',
            v_today);
    v_made := v_made + 1;
  end if;
  if n_svc > 0 then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'services_to_call',
            format('%s service%s to call about', n_svc, case when n_svc = 1 then '' else 's' end),
            case when n_svc_overdue > 0 then format('%s overdue.', n_svc_overdue) else 'None overdue.' end, v_today);
    v_made := v_made + 1;
  end if;

  -- subscription warnings: admins only
  if v_team then
    select id, subscription_end, public.subscription_warning(subscription_end, v_today) as warn into d
      from public.dealers where id = p.dealer_id and not suspended;
    if d.warn is not null then
      insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_key)
      values (p.dealer_id, p.id, 'subscription_ending',
              case when d.warn = 'grace' then 'Your DealerDesk subscription has ended'
                   else format('Your DealerDesk subscription ends on %s', to_char(d.subscription_end, 'DD/MM/YYYY')) end,
              case when d.warn = 'grace'
                   then format('Your team can only view records until %s. Contact Trulle Tech to renew.', to_char(d.subscription_end + 7, 'DD/MM/YYYY'))
                   else format('%s left. Contact Trulle Tech to renew.', case when d.subscription_end - v_today = 1 then '1 day' else (d.subscription_end - v_today) || ' days' end) end,
              format('subscription:%s:%s:%s', d.id, d.subscription_end, d.warn))
      on conflict do nothing;
      get diagnostics v_rows = row_count;
      v_made := v_made + v_rows;
    end if;
  end if;

  return v_made;
end $$;

revoke execute on function public.subscription_warning(date, date) from public, anon, authenticated;
revoke execute on function public.make_my_reminders() from public, anon, authenticated;
grant execute on function public.make_my_reminders() to authenticated;
