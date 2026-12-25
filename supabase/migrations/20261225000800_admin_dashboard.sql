-- DealerDesk · Version 2: the Admin's dashboard (docs/V2_BUILD_ORDER.md, "The Admin's dashboard")
--
--   * admin_dashboard(): every figure on it, counted here, so the app no longer loads whole lists to count them.
--   * dashboard_search(): its search box, asked only when something is typed.

/* One month's figures, first to last day included. Parts sold: counter sales less returns, plus the parts on delivered job cards. */
create function public.dashboard_month(p_dealer_id uuid, p_from date, p_to date, p_shop boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'enquiries', (select count(*) from public.enquiries where dealer_id = p_dealer_id and deleted_at is null
                     and (created_at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'bookings', (select count(*) from public.bookings where dealer_id = p_dealer_id and deleted_at is null and booked_on between p_from and p_to),
    'retailed', (select count(*) from public.retails where dealer_id = p_dealer_id and deleted_at is null and status <> 'returned'
                    and retail_date between p_from and p_to),
    'services_done', (select count(*) from public.vehicle_services where dealer_id = p_dealer_id and deleted_at is null and outcome = 'done'
                         and done_on between p_from and p_to))
  || case when p_shop then jsonb_build_object(
    'jobs_delivered', (select count(*) from public.job_cards where dealer_id = p_dealer_id and status = 'delivered' and delivered_on between p_from and p_to),
    'parts_sold', (select coalesce(sum(total), 0) from public.part_bills where dealer_id = p_dealer_id and sold_on between p_from and p_to)
                - (select coalesce(sum(total), 0) from public.part_returns where dealer_id = p_dealer_id and returned_on between p_from and p_to)
                + (select coalesce(sum(parts_total), 0) from public.job_cards where dealer_id = p_dealer_id and status = 'delivered' and delivered_on between p_from and p_to))
  else '{}'::jsonb end
$$;

/* The Admin's dashboard. p_months: 1 (this month), 3 or 6, for the charts. The workshop and parts figures are left out while they are switched off. */
create function public.admin_dashboard(p_months integer default 1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_dealer uuid := public.my_dealer_id();
  v_today date := public.today_ist();
  v_month date := date_trunc('month', public.today_ist())::date;
  v_from date;
  v_prev date;
  v_prev_to date;
  v_shop boolean;
  v_days integer;
  r jsonb;
  x jsonb;
begin
  if v_dealer is null or not public.can_read_area(v_dealer, 'settings') then
    raise exception 'Only the Admin sees this dashboard.' using errcode = '42501';
  end if;
  if p_months is null or p_months not in (1, 3, 6) then
    raise exception 'Choose 1, 3 or 6 months.' using errcode = '23514';
  end if;
  v_from := (v_month - make_interval(months => p_months - 1))::date;
  v_prev := (v_month - interval '1 month')::date;
  v_prev_to := least(v_prev + (v_today - v_month), v_month - 1); -- the same days of last month
  v_shop := public.module_on(v_dealer, 'workshop_view');
  select service_reminder_days into v_days from public.dealers where id = v_dealer;

  -- ------------------------------------------------------------ What waits now
  select jsonb_build_object('follow_ups', count(*), 'follow_ups_overdue', count(*) filter (where next_follow_up_on < v_today)) into r
    from public.enquiries where dealer_id = v_dealer and deleted_at is null and status = 'open' and next_follow_up_on <= v_today;

  select r || jsonb_build_object('waiting', count(*), 'can_block', count(*) filter (where exists (
           select 1 from public.vehicles v where v.dealer_id = v_dealer and v.status = 'in_stock' and v.deleted_at is null
              and v.variant_id = b.variant_id and lower(v.colour) = lower(b.colour)))) into r
    from public.bookings b where b.dealer_id = v_dealer and b.deleted_at is null and b.status = 'needs_vehicle';

  select r || jsonb_build_object('paperwork', count(*), 'insurance_pending', count(*) filter (where paperwork_status = 'insurance_pending')) into r
    from public.retails where dealer_id = v_dealer and deleted_at is null and status = 'active' and paperwork_status <> 'complete';

  -- the same rule as the Services screen: a planned call date wins; otherwise the reminder window
  select r || jsonb_build_object('to_call', count(*), 'services_overdue', count(*) filter (where coalesce(s.next_follow_up_on, s.due_on) < v_today)) into r
    from public.vehicle_services s
   where s.dealer_id = v_dealer and s.deleted_at is null and s.outcome is null
     and coalesce(s.next_follow_up_on, s.due_on - v_days) <= v_today
     and not exists (select 1 from public.job_cards j where j.service_id = s.id and j.status in ('open', 'in_progress', 'ready'));

  select r || jsonb_build_object('balances', count(*), 'balance_due', coalesce(sum(customer_due + financier_due), 0)) into r
    from public.booking_money where dealer_id = v_dealer and customer_due + financier_due > 0;

  if v_shop then
    select r || jsonb_build_object('in_workshop', count(*), 'ready', count(*) filter (where status = 'ready'),
             'jobs_late', count(*) filter (where status <> 'ready' and promised_at < now())) into r
      from public.job_cards where dealer_id = v_dealer and status in ('open', 'in_progress', 'ready');
    select r || jsonb_build_object('parts_low', count(*), 'parts_out', count(*) filter (where stock <= 0)) into r
      from public.parts where dealer_id = v_dealer and deleted_at is null and reorder_level is not null and stock <= reorder_level;
    select r || jsonb_build_object('bills_today', count(*), 'sold_today', coalesce(sum(total), 0)) into r
      from public.part_bills where dealer_id = v_dealer and sold_on = v_today;
  end if;

  r := jsonb_build_object('today', v_today, 'shop', v_shop, 'now', r,
    'this_month', jsonb_build_object(
      'current', public.dashboard_month(v_dealer, v_month, v_today, v_shop),
      'previous', public.dashboard_month(v_dealer, v_prev, v_prev_to, v_shop),
      'previous_month', to_char(v_prev, 'YYYY-MM'), 'previous_to', v_prev_to));

  -- ------------------------------------------------------------ The charts
  select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'),
           'retailed', (select count(*) from public.retails t where t.dealer_id = v_dealer and t.deleted_at is null and t.status <> 'returned'
                           and t.retail_date >= m::date and t.retail_date < (m + interval '1 month')::date))
         || case when v_shop then jsonb_build_object('jobs', (select count(*) from public.job_cards j where j.dealer_id = v_dealer and j.status = 'delivered'
                           and j.delivered_on >= m::date and j.delivered_on < (m + interval '1 month')::date)) else '{}'::jsonb end order by m) into x
    from generate_series(v_month - interval '5 months', v_month::timestamp, interval '1 month') m;
  r := r || jsonb_build_object('months', x);

  select jsonb_build_object('enquiries', count(*), 'booked', count(*) filter (where status in ('booked', 'retailed', 'cancelled')),
           'retailed', count(*) filter (where status = 'retailed'), 'lost', count(*) filter (where status = 'lost'), 'open', count(*) filter (where status = 'open')) into x
    from public.enquiries where dealer_id = v_dealer and deleted_at is null and (created_at at time zone 'Asia/Kolkata')::date between v_from and v_today;
  r := r || jsonb_build_object('funnel', x);

  select coalesce(jsonb_agg(jsonb_build_object('label', label, 'value', n) order by n desc, label), '[]') into x
    from (select coalesce(nullif(lost_reason, ''), 'Other') as label, count(*) as n
            from public.enquiries
           where dealer_id = v_dealer and deleted_at is null and status = 'lost'
             and (coalesce(closed_at, created_at) at time zone 'Asia/Kolkata')::date between v_from and v_today
           group by 1) l;
  r := r || jsonb_build_object('lost', x);

  select jsonb_build_object('insurance', count(*) filter (where paperwork_status = 'insurance_pending'),
           'registration', count(*) filter (where paperwork_status = 'registration_pending'), 'complete', count(*) filter (where paperwork_status = 'complete')) into x
    from public.retails where dealer_id = v_dealer and deleted_at is null and status <> 'returned' and retail_date between v_from and v_today;
  r := r || jsonb_build_object('paperwork', x);

  select coalesce(jsonb_agg(jsonb_build_object('label', label, 'value', n) order by cash desc, n desc, label), '[]') into x
    from (select t.payment_method is distinct from 'finance' as cash,
                 case when t.payment_method = 'finance' then coalesce(f.name, 'Not named') else 'Cash' end as label, count(*) as n
            from public.retails t left join public.financiers f on f.id = t.financier_id
           where t.dealer_id = v_dealer and t.deleted_at is null and t.status <> 'returned' and t.retail_date between v_from and v_today
           group by 1, 2) p;
  r := r || jsonb_build_object('paid', x);

  -- a brand counts when it has bikes here, or bikes sold or job cards in the period; bikes sold elsewhere have no brand
  select coalesce(jsonb_agg(jsonb_build_object('brand', brand, 'in_stock', in_stock, 'booked', booked, 'sold', sold)
                            || case when v_shop then jsonb_build_object('jobs', jobs) else '{}'::jsonb end
                            order by in_stock + booked desc, brand), '[]') into x
    from (select mk.name as brand,
                 count(*) filter (where v.deleted_at is null and v.status = 'in_stock') as in_stock,
                 count(*) filter (where v.deleted_at is null and v.status = 'blocked') as booked,
                 coalesce(sum(t.n), 0) as sold, coalesce(sum(j.n), 0) as jobs
            from public.vehicles v
            join public.variants va on va.id = v.variant_id
            join public.models mo on mo.id = va.model_id
            join public.manufacturers mk on mk.id = mo.manufacturer_id
            left join (select vehicle_id, count(*) as n from public.retails
                        where dealer_id = v_dealer and deleted_at is null and status <> 'returned' and retail_date between v_from and v_today group by 1) t on t.vehicle_id = v.id
            left join (select vehicle_id, count(*) as n from public.job_cards
                        where v_shop and dealer_id = v_dealer and status = 'delivered' and delivered_on between v_from and v_today group by 1) j on j.vehicle_id = v.id
           where v.dealer_id = v_dealer
           group by mk.name) b
   where in_stock + booked + sold + jobs > 0;
  r := r || jsonb_build_object('brands', x, 'over_90_days', (
    select count(*) from public.vehicles where dealer_id = v_dealer and deleted_at is null and status in ('in_stock', 'blocked') and v_today - received_on > 90));

  if v_shop then
    select coalesce(jsonb_agg(jsonb_build_object('type', type, 'parts', parts, 'labour', labour) order by parts + labour desc, type), '[]') into x
      from (select job_type as type, coalesce(sum(parts_total), 0) as parts, coalesce(sum(labour), 0) as labour
              from public.job_cards where dealer_id = v_dealer and status = 'delivered' and delivered_on between v_from and v_today group by 1
            union all
            select 'counter', (select coalesce(sum(total), 0) from public.part_bills where dealer_id = v_dealer and sold_on between v_from and v_today)
                            - (select coalesce(sum(total), 0) from public.part_returns where dealer_id = v_dealer and returned_on between v_from and v_today), 0) i
     where parts <> 0 or labour <> 0;
    r := r || jsonb_build_object('income', x);
  end if;
  return r;
end $$;

/* Letters and digits only, in capitals: "tn 25-ab 1234" is "TN25AB1234". */
create function public.search_text(p text) returns text
language sql immutable set search_path = '' as $$ select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) $$;

/*
 * A customer by a mobile number, or a bike by registration or chassis number: any part of it, from 6 letters or digits.
 * The first 10 of each; "more" says there are others. A bike's sale is its active one, else its latest.
 */
create function public.dashboard_search(p_query text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_dealer uuid := public.my_dealer_id();
  q text := public.search_text(p_query);
  v_digits text;
  v_customers jsonb;
  v_bikes jsonb;
begin
  if v_dealer is null or not public.can_read_area(v_dealer, 'enquiries') or not public.can_read_area(v_dealer, 'bookings_view') then
    raise exception 'Your login can''t search here.' using errcode = '42501';
  end if;
  if length(q) < 6 then
    raise exception 'Type at least 6 letters or digits.' using errcode = '23514';
  end if;
  v_digits := case when q ~ '^91[0-9]{10}$' then substr(q, 3) when q ~ '^0[0-9]{10}$' then substr(q, 2) when q ~ '^[0-9]+$' then q end;

  select coalesce(jsonb_agg(jsonb_build_object(
           'field', case when strpos(c.mobile, v_digits) > 0 then 'mobile' else 'second mobile' end,
           'customer', jsonb_build_object('id', c.id, 'name', c.name, 'mobile', c.mobile, 'alt_mobile', c.alt_mobile),
           'sales', (select coalesce(jsonb_agg(jsonb_build_object('model_name', concat_ws(' ', mk.name, mo.name)) order by r.retail_date desc, r.id), '[]')
                       from public.retails r join public.vehicles v on v.id = r.vehicle_id join public.variants va on va.id = v.variant_id
                       join public.models mo on mo.id = va.model_id join public.manufacturers mk on mk.id = mo.manufacturer_id
                      where r.customer_id = c.id and r.deleted_at is null)) order by c.name, c.id), '[]') into v_customers
    from (select id, name, mobile, alt_mobile from public.customers
           where dealer_id = v_dealer and deleted_at is null and (strpos(mobile, v_digits) > 0 or strpos(alt_mobile, v_digits) > 0)
           order by name, id limit 11) c;

  select coalesce(jsonb_agg(jsonb_build_object(
           'vehicle', jsonb_build_object('id', b.id, 'manufacturer_name', b.brand, 'model_name', b.model, 'variant_name', b.variant,
                                         'colour', b.colour, 'chassis_no', b.chassis_no, 'status', b.status),
           'sale', case when b.sale_id is not null then jsonb_build_object('id', b.sale_id, 'status', b.sale_status,
                                         'registration_no', b.registration_no, 'customer_name', b.customer_name) end) order by b.chassis_no, b.id), '[]') into v_bikes
    from (select v.id, v.colour, v.chassis_no, v.status, mk.name as brand, mo.name as model, va.name as variant,
                 s.id as sale_id, s.status as sale_status, s.registration_no, s.customer_name
            from public.vehicles v
            join public.variants va on va.id = v.variant_id
            join public.models mo on mo.id = va.model_id
            join public.manufacturers mk on mk.id = mo.manufacturer_id
            left join lateral (select r.id, r.status, r.registration_no, c.name as customer_name
                                 from public.retails r join public.customers c on c.id = r.customer_id
                                where r.vehicle_id = v.id and r.deleted_at is null
                                order by r.status = 'active' desc, r.retail_date desc limit 1) s on true
           where v.dealer_id = v_dealer and v.deleted_at is null
             and (strpos(public.search_text(v.chassis_no), q) > 0
                  or exists (select 1 from public.retails r where r.vehicle_id = v.id and r.deleted_at is null and strpos(public.search_text(r.registration_no), q) > 0))
           order by v.chassis_no, v.id limit 11) b;

  return jsonb_build_object('customers', v_customers - 10, 'bikes', v_bikes - 10,
                            'more', jsonb_array_length(v_customers) > 10 or jsonb_array_length(v_bikes) > 10);
end $$;

revoke all on function public.dashboard_month(uuid, date, date, boolean), public.admin_dashboard(integer), public.search_text(text),
  public.dashboard_search(text) from public, anon, authenticated;
grant execute on function public.admin_dashboard(integer), public.dashboard_search(text) to authenticated;
