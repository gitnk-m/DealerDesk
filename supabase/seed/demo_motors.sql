-- DealerDesk · demo data for the "Demo Motors" dealer
--
-- Fills ONE dealer, named exactly "Demo Motors", with sample data so every screen has something
-- to show: catalogue, vendors, financiers, staff names, stock, customers, enquiries, bookings, sales, receipts, services,
-- notifications and activity. Dates are worked out from the day you run it, so something is always
-- due today, overdue or coming up.
--
-- Before running:
--   1. As Master, add a dealer named "Demo Motors".
--   2. Add its admin, sign in as that admin and add the Sale, Service and Backoffice logins.
-- Then paste this whole file into the Supabase SQL Editor and run it once.
--
-- Safety:
--   * Stops unless "Demo Motors" exists with all four logins active.
--   * Stops if Demo Motors already has catalogue, stock or customers (so it can't run twice).
--   * Touches no other dealer. Everything runs as one step: if anything fails, nothing is saved.
--   * While it runs, it briefly switches off the triggers that stamp "created" times (and the
--     "matching bike received" alert) so the demo records can carry past dates. They are switched
--     back on before it ends, in the same step.
--
-- Not a migration: it is never run automatically.

do $$
declare
  d          date := public.today_ist();
  v_dealer   uuid;
  v_admin    public.profiles;
  v_sale     uuid;
  v_service  uuid;
  v_back     uuid;
  v_staff    uuid[];
  v_missing  text;
  v_price    jsonb := '{"Activa 6G": 82000, "Shine 100": 66000, "SP 125": 91000, "Jupiter": 79000, "Apache RTR 160": 124000, "Pulsar 150": 113000, "Platina 110": 71000}';
  v_ex       integer;
  v_topay    integer;   -- on-road price less exchange
  v_down     integer;
  v_adv      integer;   -- booking advance
  v_short    integer;   -- what the customer still owes
  v_mod      jsonb := '{}';
  v_var      jsonb := '{}';
  v_vendor   uuid[];
  v_fin      uuid[];
  v_id       uuid;
  v_cust     uuid;
  v_enq      uuid;
  v_bk       uuid;
  v_veh      uuid;
  v_ret      uuid;
  v_owner    uuid;
  v_orole    text;
  v_label    text;
  v_chassis  text;
  v_n        integer := 0;     -- running vehicle number for chassis / engine numbers
  v_inv      integer := 0;     -- running invoice number
  s          record;
  m          record;
  sv         record;
  i          integer;
  v_closed   integer;
  v_open_seen boolean;
begin
  -- ---------------------------------------------------------------------------------------------
  -- 1. Checks
  -- ---------------------------------------------------------------------------------------------
  select id into v_dealer from public.dealers where lower(regexp_replace(trim(name), '\s+', ' ', 'g')) = 'demo motors' and deleted_at is null;
  if v_dealer is null then
    raise exception 'No dealer named "Demo Motors". Dealers found: %. As Master, add it (or fix its name), then run this again.',
      coalesce((select string_agg('"' || name || '"', ', ' order by name) from public.dealers where deleted_at is null), 'none');
  end if;
  if (select count(*) from public.dealers where lower(regexp_replace(trim(name), '\s+', ' ', 'g')) = 'demo motors' and deleted_at is null) > 1 then
    raise exception 'There is more than one dealer named "Demo Motors". Keep one and run this again.';
  end if;

  select * into v_admin from public.profiles
   where dealer_id = v_dealer and role = 'admin' and active and deleted_at is null
   order by created_at limit 1;
  if v_admin.id is null then
    raise exception 'Demo Motors has no active admin. As Master, add its admin first.';
  end if;

  select id into v_sale    from public.profiles where dealer_id = v_dealer and role = 'sale'       and active and deleted_at is null;
  select id into v_service from public.profiles where dealer_id = v_dealer and role = 'service'    and active and deleted_at is null;
  select id into v_back    from public.profiles where dealer_id = v_dealer and role = 'backoffice' and active and deleted_at is null;
  v_missing := concat_ws(', ', case when v_sale is null then 'Sale' end, case when v_service is null then 'Service' end,
                               case when v_back is null then 'Backoffice' end);
  if v_missing <> '' then
    raise exception 'Demo Motors is missing these logins: %. Sign in as its admin and add them in Logins.', v_missing;
  end if;

  if exists (select 1 from public.manufacturers where dealer_id = v_dealer)
     or exists (select 1 from public.vehicles where dealer_id = v_dealer)
     or exists (select 1 from public.customers where dealer_id = v_dealer) then
    raise exception 'Demo Motors already has data, so the demo data was not added again.';
  end if;

  -- who handled each customer, by the slot numbers used below: 1-3 = staff names, 4 = entered by the admin
  insert into public.staff_names (dealer_id, name, created_by) values
    (v_dealer, 'Karthik R', v_admin.id), (v_dealer, 'Priya S', v_admin.id), (v_dealer, 'Vignesh M', v_admin.id);
  select array_agg(id order by name) into v_staff from public.staff_names where dealer_id = v_dealer;

  -- receipts and refunds are collected here first, then numbered by date at the end
  create temp table demo_pay (booking_id uuid, kind text, party text, amount integer, method text, paid_on date, note text, by_id uuid, by_role text) on commit drop;

  -- let the demo records carry past dates (switched back on at the end)
  alter table public.customers        disable trigger customers_touch;
  alter table public.enquiries        disable trigger enquiries_touch;
  alter table public.bookings         disable trigger bookings_touch;
  alter table public.vehicles         disable trigger vehicles_touch;
  alter table public.retails          disable trigger retails_touch;
  alter table public.vehicle_services disable trigger vehicle_services_touch;
  alter table public.retails          disable trigger retails_to_enquiry;   -- its history rows are written below, with the right dates
  alter table public.vehicles         disable trigger vehicles_notify_matching;  -- only the bike in section 6 should raise an alert

  -- ---------------------------------------------------------------------------------------------
  -- 2. Catalogue: makes, models (with service schedules) and variants
  -- ---------------------------------------------------------------------------------------------
  for m in
    select * from (values
      ('Honda', 'Activa 6G',      array['Standard', 'Deluxe', 'H-Smart'], 4),
      ('Honda', 'Shine 100',      array['Standard'],                      4),
      ('Honda', 'SP 125',         array['Drum', 'Disc'],                  4),
      ('TVS',   'Jupiter',        array['Base', 'ZX', 'Classic'],         4),
      ('TVS',   'Apache RTR 160', array['Drum', 'Disc'],                  5),
      ('Bajaj', 'Pulsar 150',     array['Single Disc', 'Twin Disc'],      5),
      ('Bajaj', 'Platina 110',    array['Drum', 'ES'],                    4)
    ) t(make, model, variants, services)
  loop
    select id into v_id from public.manufacturers where dealer_id = v_dealer and name = m.make;
    if v_id is null then
      insert into public.manufacturers (dealer_id, name, created_by) values (v_dealer, m.make, v_admin.id) returning id into v_id;
    end if;
    insert into public.models (dealer_id, manufacturer_id, name, created_by)
    values (v_dealer, v_id, m.model, v_admin.id) returning id into v_id;
    v_mod := v_mod || jsonb_build_object(m.model, v_id);

    insert into public.model_services (dealer_id, model_id, seq, name, due_after_days, due_after_km, service_type, created_by)
    select v_dealer, v_id, x.seq, x.name, x.days, x.km, x.kind, v_admin.id
      from (values (1, '1st service', 30, 1000, 'free'), (2, '2nd service', 120, 4000, 'free'),
                   (3, '3rd service', 240, 8000, 'free'), (4, '4th service', 365, 12000, 'paid'),
                   (5, '5th service', 480, 16000, 'paid')) x(seq, name, days, km, kind)
     where x.seq <= m.services;

    for i in 1 .. array_length(m.variants, 1) loop
      insert into public.variants (dealer_id, model_id, name, created_by)
      values (v_dealer, v_id, m.variants[i], v_admin.id) returning id into v_veh;
      v_var := v_var || jsonb_build_object(m.model || '|' || m.variants[i], v_veh);
    end loop;

    insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
    values (v_dealer, v_admin.id, 'admin', 'model_created', 'model', v_id,
            format('Model %s added with %s services in its schedule', m.model, m.services),
            ((d - 430) + time '11:00') at time zone 'Asia/Kolkata');
  end loop;

  -- ---------------------------------------------------------------------------------------------
  -- 3. Vendors and financiers
  -- ---------------------------------------------------------------------------------------------
  insert into public.vendors (dealer_id, name, contact_person, mobile, city, gstin, created_by)
  values (v_dealer, 'Sri Balaji Honda Distributors', 'Venkatesh R', '9842011001', 'Vellore', '33AABCS1234F1Z5', v_admin.id)
  returning id into v_id;
  v_vendor := array[v_id];
  insert into public.vendors (dealer_id, name, contact_person, mobile, city, created_by)
  values (v_dealer, 'Kanchi TVS & Bajaj Agencies', 'Prakash M', '9842011002', 'Kanchipuram', v_admin.id)
  returning id into v_id;
  v_vendor := v_vendor || v_id;

  insert into public.financiers (dealer_id, name, contact_person, mobile, city, created_by)
  values (v_dealer, 'Shriram Finance', 'Saravanan K', '9842022001', 'Arani', v_admin.id) returning id into v_id;
  v_fin := array[v_id];
  insert into public.financiers (dealer_id, name, contact_person, mobile, city, created_by)
  values (v_dealer, 'Hero FinCorp', 'Divakar S', '9842022002', 'Vellore', v_admin.id) returning id into v_id;
  v_fin := v_fin || v_id;
  insert into public.financiers (dealer_id, name, city, created_by)
  values (v_dealer, 'IDFC First Bank', 'Tiruvannamalai', v_admin.id) returning id into v_id;
  v_fin := v_fin || v_id;

  -- ---------------------------------------------------------------------------------------------
  -- 4. Bikes in stock (not tied to any booking)
  -- ---------------------------------------------------------------------------------------------
  for s in
    select * from (values
      ('Activa 6G', 'Standard', 'Pearl White', 3), ('Activa 6G', 'Standard', 'Black', 12),
      ('Activa 6G', 'Deluxe', 'Matte Grey', 6),    ('Shine 100', 'Standard', 'Black', 18),
      ('Shine 100', 'Standard', 'Imperial Red', 2),('SP 125', 'Disc', 'Matte Axis Grey', 9),
      ('Jupiter', 'Classic', 'Titanium Grey', 25), ('Jupiter', 'Base', 'Starlight Blue', 4),
      ('Apache RTR 160', 'Drum', 'Gloss Black', 33),('Pulsar 150', 'Single Disc', 'Black Red', 7),
      ('Platina 110', 'ES', 'Ebony Black', 64),    ('Platina 110', 'Drum', 'Cocktail Wine Red', 1)
    ) t(model, variant, colour, days_ago)
  loop
    v_n := v_n + 1;
    insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on,
                                 status, created_at, updated_at, created_by)
    values (v_dealer, (v_var ->> (s.model || '|' || s.variant))::uuid,
            v_vendor[case when s.model in ('Activa 6G', 'Shine 100', 'SP 125') then 1 else 2 end],
            s.colour, 'MDEMO26A' || lpad(v_n::text, 9, '0'), 'DMENG' || lpad(v_n::text, 7, '0'), d - s.days_ago,
            'in_stock', ((d - s.days_ago) + time '10:00') at time zone 'Asia/Kolkata',
            ((d - s.days_ago) + time '10:00') at time zone 'Asia/Kolkata', v_admin.id);
  end loop;

  -- one bike sent back to the vendor
  v_n := v_n + 1;
  insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on, status,
                               returned_on, return_reason, created_at, updated_at, created_by)
  values (v_dealer, (v_var ->> 'SP 125|Drum')::uuid, v_vendor[1], 'Striking Green',
          'MDEMO26A' || lpad(v_n::text, 9, '0'), 'DMENG' || lpad(v_n::text, 7, '0'), d - 50, 'returned_to_vendor',
          d - 20, 'Paint damage on the tank; the vendor is replacing it',
          ((d - 50) + time '10:00') at time zone 'Asia/Kolkata', ((d - 20) + time '16:00') at time zone 'Asia/Kolkata', v_admin.id)
  returning id, chassis_no into v_veh, v_chassis;
  insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
  values (v_dealer, v_admin.id, 'admin', 'vehicle_returned_to_vendor', 'vehicle', v_veh,
          format('%s returned to Sri Balaji Honda Distributors: Paint damage on the tank; the vendor is replacing it', v_chassis),
          ((d - 20) + time '16:00') at time zone 'Asia/Kolkata');

  -- ---------------------------------------------------------------------------------------------
  -- 5. Customers and their stories: enquiry → follow-ups → booking → sale → services
  --    a / b / c / p mean different things per stage (see each branch).
  -- ---------------------------------------------------------------------------------------------
  for s in
    select * from (values
      -- n, name,               town,            owner, stage,          model,            variant,       colour,              source,     a,   b,  c,  p
      ( 1, 'Arun Kumar',         'Arani',          1, 'fu_today',      'Activa 6G',      'Deluxe',      'Matte Grey',        'walk_in',  6,  0,  0,  null::int),
      ( 2, 'Meena Rajendran',    'Polur',          2, 'fu_today',      'Jupiter',        'ZX',          'Starlight Blue',    'phone',    3,  0,  0,  null),
      ( 3, 'Siva Prakasam',      'Cheyyar',        3, 'fu_today',      'Shine 100',      'Standard',    'Black',             'walk_in', 10,  0,  0,  null),
      ( 4, 'Lakshmi Narayanan',  'Arani',          4, 'fu_today',      'SP 125',         'Disc',        'Matte Axis Grey',   'referral', 4,  0,  0,  null),
      ( 5, 'Bala Murugan',       'Vandavasi',      1, 'fu_overdue',    'Pulsar 150',     'Single Disc', 'Black Red',         'walk_in', 12,  2,  0,  null),
      ( 6, 'Kavitha Selvam',     'Arani',          2, 'fu_overdue',    'Activa 6G',      'H-Smart',     'Pearl White',       'phone',    9,  4,  0,  null),
      ( 7, 'Ramesh Babu',        'Tiruvannamalai', 3, 'fu_overdue',    'Apache RTR 160', 'Disc',        'Racing Red',        'walk_in', 15,  1,  0,  null),
      ( 8, 'Priya Dharshini',    'Arani',          1, 'fu_upcoming',   'Jupiter',        'Classic',     'Titanium Grey',     'walk_in',  2,  3,  0,  null),
      ( 9, 'Gopinath S',         'Polur',          2, 'fu_upcoming',   'Platina 110',    'ES',          'Ebony Black',       'referral', 5,  2,  0,  null),
      (10, 'Saranya Mohan',      'Cheyyar',        3, 'fu_upcoming',   'Activa 6G',      'Standard',    'Pearl White',       'phone',    1,  6,  0,  null),
      (11, 'Vignesh Kannan',     'Arcot',          1, 'fu_upcoming',   'Pulsar 150',     'Twin Disc',   'Sapphire Blue',     'walk_in',  8,  10, 0,  null),
      (12, 'Revathi Ganesan',    'Arani',          4, 'fu_upcoming',   'Shine 100',      'Standard',    'Imperial Red',      'walk_in',  3,  1,  0,  null),
      (13, 'Karthikeyan P',      'Vellore',        2, 'fu_upcoming',   'SP 125',         'Drum',        null,                'phone',    1,  4,  0,  null),
      (14, 'Anitha Raj',         'Arani',          3, 'fu_upcoming',   'Jupiter',        null,          null,                'other',    6,  7,  0,  null),
      (15, 'Dinesh Kumar',       'Polur',          1, 'fu_upcoming',   'Activa 6G',      'Deluxe',      'Rebel Red',         'walk_in',  2,  2,  0,  null),
      (16, 'Suresh Venkat',      'Vandavasi',      2, 'lost',          'Apache RTR 160', 'Drum',        'Gloss Black',       'walk_in', 20, 0,  0,  null),
      (17, 'Malathi Sekar',      'Arani',          3, 'lost',          'Activa 6G',      'Standard',    'Black',             'phone',   35, 0,  0,  null),
      (18, 'Prabhu Raman',       'Cheyyar',        1, 'lost',          'Pulsar 150',     'Twin Disc',   'Black Red',         'walk_in', 14, 0,  0,  null),
      (19, 'Deepa Sundar',       'Arani',          2, 'cancelled',     'Jupiter',        'Base',        'Mint Blue',         'walk_in', 18, 0,  0,  null),
      (20, 'Manikandan R',       'Polur',          4, 'cancelled',     'Shine 100',      'Standard',    'Genny Grey',        'referral',26, 0,  0,  null),
      (21, 'Sathish Kumar',      'Arani',          1, 'needs_vehicle', 'Jupiter',        'ZX',          'Mint Blue',         'walk_in',  9, 0,  0,  null),
      (22, 'Bhuvana Shankar',    'Vellore',        2, 'needs_vehicle', 'Apache RTR 160', 'Disc',        'Racing Red',        'phone',   11, 0,  0,  null),
      (23, 'Murali Krishnan',    'Tiruvannamalai', 3, 'needs_vehicle', 'Pulsar 150',     'Twin Disc',   'Sapphire Blue',     'walk_in',  5, 0,  0,  null),
      (24, 'Jayanthi Ravi',      'Arani',          4, 'needs_vehicle', 'Activa 6G',      'H-Smart',     'Rebel Red',         'walk_in',  3, 0,  0,  null),
      (25, 'Naveen Raj',         'Cheyyar',        1, 'blocked',       'SP 125',         'Disc',        'Matte Axis Grey',   'walk_in',  7, 0,  0,  null),
      (26, 'Uma Maheswari',      'Arani',          2, 'blocked',       'Activa 6G',      'Deluxe',      'Pearl White',       'referral', 4, 0,  0,  null),
      (27, 'Senthil Nathan',     'Polur',          3, 'blocked',       'Platina 110',    'Drum',        'Ebony Black',       'walk_in', 10, 0,  0,  null),
      (28, 'Hari Haran',         'Arani',          1, 'ret_ins',       'Shine 100',      'Standard',    'Black',             'walk_in',  2, 1,  0,  null),
      (29, 'Gayathri Devi',      'Vandavasi',      2, 'ret_ins',       'Jupiter',        'Classic',     'Titanium Grey',     'phone',    4, 2,  0,  null),
      (30, 'Rajesh Kanna',       'Arani',          4, 'ret_ins',       'Pulsar 150',     'Single Disc', 'Black Red',         'walk_in',  5, 3,  0,  null),
      (31, 'Vasanth Kumar',      'Cheyyar',        3, 'ret_reg',       'Activa 6G',      'Standard',    'Matte Grey',        'walk_in',  9, 1,  0,  null),
      (32, 'Nithya Prakash',     'Arani',          1, 'ret_reg',       'SP 125',         'Drum',        'Striking Green',    'referral',12, 2,  0,  null),
      (33, 'Ashok Raja',         'Polur',          2, 'ret_reg',       'Apache RTR 160', 'Drum',        'Gloss Black',       'walk_in', 15, 3,  0,  null),
      -- older sales: a = days since sale, b = services already closed, c = which one was skipped, p = planned call (days from today)
      (34, 'Selvi Murugesan',    'Arani',          1, 'ret_done',      'Activa 6G',      'Deluxe',      'Pearl White',       'walk_in',400, 3,  3,  null),
      (35, 'Rajkumar T',         'Tiruvannamalai', 2, 'ret_done',      'Pulsar 150',     'Single Disc', 'Black Red',         'walk_in',238, 2,  0,  null),
      (36, 'Shanthi Balu',       'Cheyyar',        3, 'ret_done',      'Jupiter',        'Base',        'Starlight Blue',    'phone',  125, 1,  0,  null),
      (37, 'Manoj Kumar',        'Arani',          1, 'ret_done',      'Shine 100',      'Standard',    'Imperial Red',      'walk_in',150, 1,  0,  0),
      (38, 'Kalaiselvi R',       'Polur',          2, 'ret_done',      'Platina 110',    'ES',          'Ebony Black',       'referral',25, 0,  0,  null),
      (39, 'Ganesh Moorthy',     'Arani',          4, 'ret_done',      'SP 125',         'Disc',        'Matte Axis Grey',   'walk_in', 60, 1,  0,  null),
      (40, 'Pandiyan S',         'Vellore',        3, 'returned',      'Activa 6G',      'Standard',    'Black',             'walk_in', 40, 10, 0,  null)
    ) t(n, name, town, slot, stage, model, variant, colour, source, a, b, c, p)
    order by n
  loop
    v_owner := case when s.slot = 4 then v_admin.id else v_sale end;
    v_orole := case when s.slot = 4 then 'admin' else 'sale' end;
    v_label := concat_ws(' ', s.model, s.variant);

    -- how long ago the customer first came in
    i := case
           when s.stage like 'fu_%' then s.a + 1
           when s.stage in ('lost', 'cancelled', 'needs_vehicle', 'blocked') then s.a + 2
           when s.stage in ('ret_ins', 'ret_reg', 'ret_done', 'returned') then s.a + 6
         end;

    insert into public.customers (dealer_id, owner_id, name, mobile, address, notes, created_at, updated_at, created_by)
    values (v_dealer, v_owner, s.name, '98430' || lpad((20000 + s.n)::text, 5, '0'), s.town,
            case s.n when 2 then 'Calls after 6 pm' when 9 then 'Wants exchange offer on old bike' when 26 then 'Prefers WhatsApp' end,
            ((d - i) + time '10:15') at time zone 'Asia/Kolkata', ((d - i) + time '10:15') at time zone 'Asia/Kolkata', v_owner)
    returning id into v_cust;

    insert into public.enquiries (dealer_id, customer_id, owner_id, staff_name_id, model_id, variant_id, colour, source, status,
                                  lost_reason, next_follow_up_on, closed_at, created_at, updated_at, created_by)
    values (v_dealer, v_cust, v_owner, v_staff[s.slot], (v_mod ->> s.model)::uuid,
            case when s.variant is not null then (v_var ->> (s.model || '|' || s.variant))::uuid end, s.colour, s.source,
            'open', null, d + 7, null,
            ((d - i) + time '10:30') at time zone 'Asia/Kolkata', ((d - i) + time '10:30') at time zone 'Asia/Kolkata', v_owner)
    returning id into v_enq;

    -- first call, a day after the visit
    insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, next_follow_up_on, created_at, created_by)
    values (v_dealer, v_cust, v_owner, v_enq, 'follow_up',
            (array['Came to the showroom, took a test ride. Checking with family.',
                   'Asked for the on-road price and EMI options.',
                   'Interested, waiting for salary. Will call back.',
                   'Compared with another brand. Liked the mileage here.'])[1 + s.n % 4],
            d - i + 3, ((d - i + 1) + time '11:00') at time zone 'Asia/Kolkata', v_owner);

    if s.stage like 'fu_%' then
      -- a = days since the last call; b = days overdue (fu_overdue) or days ahead (fu_upcoming)
      update public.enquiries set next_follow_up_on = case s.stage when 'fu_today' then d when 'fu_overdue' then d - s.b else d + s.b end
       where id = v_enq;
      if s.a > 1 then
        insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, next_follow_up_on, created_at, created_by)
        values (v_dealer, v_cust, v_owner, v_enq, 'follow_up',
                (array['Called. Wants to see the new colour when it arrives.',
                       'Spoke to the customer''s father. Will visit this weekend.',
                       'Asked to call again after the festival.'])[1 + s.n % 3],
                case s.stage when 'fu_today' then d when 'fu_overdue' then d - s.b else d + s.b end,
                ((d - s.a) + time '15:30') at time zone 'Asia/Kolkata', v_owner);
      end if;

    elsif s.stage = 'lost' then
      update public.enquiries
         set status = 'lost', lost_reason = (array['Bought elsewhere', 'Price', 'Postponed'])[1 + s.n % 3],
             next_follow_up_on = null, closed_at = ((d - s.a) + time '12:00') at time zone 'Asia/Kolkata'
       where id = v_enq;
      insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_at, created_by)
      values (v_dealer, v_cust, v_owner, v_enq, 'lost',
              (array['Bought elsewhere: got a better exchange offer at another dealer.',
                     'Price: budget is lower, may come back later.',
                     'Postponed: plans to buy next year.'])[1 + s.n % 3],
              ((d - s.a) + time '12:00') at time zone 'Asia/Kolkata', v_owner);
      insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
      values (v_dealer, v_owner, v_orole, 'enquiry_lost', 'enquiry', v_enq,
              format('Enquiry marked lost: %s', (array['Bought elsewhere', 'Price', 'Postponed'])[1 + s.n % 3]),
              ((d - s.a) + time '12:00') at time zone 'Asia/Kolkata');

    else
      -- every other stage starts with a booking, a days ago
      update public.enquiries set status = 'booked', next_follow_up_on = null,
             closed_at = ((d - s.a) + time '12:30') at time zone 'Asia/Kolkata' where id = v_enq;
      insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_at, created_by)
      values (v_dealer, v_cust, v_owner, v_enq, 'booked', format('Booked: %s, %s', v_label, s.colour),
              ((d - s.a) + time '12:30') at time zone 'Asia/Kolkata', v_owner);

      insert into public.bookings (dealer_id, customer_id, owner_id, staff_name_id, enquiry_id, variant_id, colour, booked_on,
                                   expected_delivery_on, status, created_at, updated_at, created_by)
      values (v_dealer, v_cust, v_owner, v_staff[s.slot], v_enq, (v_var ->> (s.model || '|' || s.variant))::uuid, s.colour, d - s.a,
              case when s.stage in ('needs_vehicle', 'blocked') then d + 3 + s.n % 10 end, 'needs_vehicle',
              ((d - s.a) + time '12:30') at time zone 'Asia/Kolkata', ((d - s.a) + time '12:30') at time zone 'Asia/Kolkata', v_owner)
      returning id into v_bk;
      insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
      values (v_dealer, v_owner, v_orole, 'booking_created', 'booking', v_bk,
              format('Booking created: %s, %s', v_label, s.colour), ((d - s.a) + time '12:30') at time zone 'Asia/Kolkata');

      -- a booking advance, taken by Sale
      v_adv := case when s.stage in ('ret_ins', 'ret_reg', 'ret_done', 'returned') and s.n in (34, 35) then 0
                    when s.n in (22, 24) then 0 else 2000 + 1000 * (s.n % 4) end;
      if v_adv > 0 then
        insert into demo_pay values (v_bk, 'receipt', 'customer', v_adv, (array['cash', 'upi', 'card'])[1 + s.n % 3], d - s.a, null, v_owner, v_orole);
      end if;

      if s.stage = 'cancelled' then
        if s.n = 20 then   -- one is settled with a part kept, the other waits under Refund pending
          insert into demo_pay values
            (v_bk, 'refund', 'customer', v_adv - 500, 'upi', d - s.a + 6, null, v_back, 'backoffice'),
            (v_bk, 'kept', 'customer', 500, null, d - s.a + 6, 'Cancellation charge', v_back, 'backoffice');
        end if;
        update public.bookings set status = 'cancelled', cancel_reason = 'Customer postponed the purchase',
               cancelled_at = ((d - s.a + 5) + time '17:00') at time zone 'Asia/Kolkata'
         where id = v_bk;
        update public.enquiries set status = 'cancelled' where id = v_enq;
        insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_at, created_by)
        values (v_dealer, v_cust, v_owner, v_enq, 'booking_cancelled', 'Booking cancelled: Customer postponed the purchase',
                ((d - s.a + 5) + time '17:00') at time zone 'Asia/Kolkata', v_owner);
        insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
        values (v_dealer, v_owner, v_orole, 'booking_cancelled', 'booking', v_bk,
                'Booking cancelled: Customer postponed the purchase', ((d - s.a + 5) + time '17:00') at time zone 'Asia/Kolkata');

      elsif s.stage <> 'needs_vehicle' then
        -- a bike arrives and is blocked for this booking
        v_n := v_n + 1;
        insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on,
                                     status, created_at, updated_at, created_by)
        values (v_dealer, (v_var ->> (s.model || '|' || s.variant))::uuid,
                v_vendor[case when s.model in ('Activa 6G', 'Shine 100', 'SP 125') then 1 else 2 end],
                s.colour, 'MDEMO26A' || lpad(v_n::text, 9, '0'), 'DMENG' || lpad(v_n::text, 7, '0'), d - s.a,
                'in_stock', ((d - s.a) + time '09:30') at time zone 'Asia/Kolkata',
                ((d - s.a) + time '09:30') at time zone 'Asia/Kolkata', v_admin.id)
        returning id, chassis_no into v_veh, v_chassis;
        update public.bookings set status = 'vehicle_blocked', vehicle_id = v_veh where id = v_bk;
        update public.vehicles set status = 'blocked', booking_id = v_bk where id = v_veh;
        insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, details, created_at)
        values (v_dealer, v_owner, v_orole, 'vehicle_blocked', 'booking', v_bk, format('Vehicle %s blocked', v_chassis),
                jsonb_build_object('vehicle_id', v_veh, 'chassis_no', v_chassis),
                ((d - s.a) + time '13:00') at time zone 'Asia/Kolkata');

        if s.stage <> 'blocked' then
          -- the sale; for recent sales a = days since the booking and the sale came b days after it
          i := case when s.stage in ('ret_ins', 'ret_reg') then s.a - s.b else s.a end;   -- days since the sale
          if s.stage in ('ret_done', 'returned') then i := s.a; end if;
          v_inv := v_inv + 1;
          insert into public.retails (dealer_id, booking_id, vehicle_id, customer_id, owner_id, invoice_no, retail_date,
                                      payment_method, financier_id, paperwork_status, insurer, policy_no, insurance_start,
                                      registration_no, status, created_at, updated_at, created_by)
          values (v_dealer, v_bk, v_veh, v_cust, v_owner, 'DM-' || lpad(v_inv::text, 4, '0'), d - i,
                  case when s.n % 2 = 0 then 'finance' else 'cash' end,
                  case when s.n % 2 = 0 then v_fin[1 + s.n % 3] end,
                  case s.stage when 'ret_ins' then 'insurance_pending' when 'ret_reg' then 'registration_pending' else 'complete' end,
                  case when s.stage <> 'ret_ins' then (array['United India Insurance', 'ICICI Lombard', 'Bajaj Allianz'])[1 + s.n % 3] end,
                  case when s.stage <> 'ret_ins' then 'POL' || lpad((780000 + s.n)::text, 8, '0') end,
                  case when s.stage <> 'ret_ins' then d - i end,
                  case when s.stage in ('ret_done', 'returned') then 'TN25' || (array['BK', 'BL', 'BM', 'BN'])[1 + s.n % 4] || lpad((1200 + s.n * 37)::text, 4, '0') end,
                  'active', ((d - i) + time '14:00') at time zone 'Asia/Kolkata', ((d - i) + time '14:00') at time zone 'Asia/Kolkata', v_owner)
          returning id into v_ret;
          -- the price; the two oldest sales are from before amounts were recorded
          if s.n not in (34, 35) then
            v_ex := (v_price ->> s.model)::integer + 1500 * (s.n % 3);
            v_topay := v_ex + 6500 + 9800 + 2500 - 1000 * (s.n % 3) - case when s.n in (30, 37) then 15000 else 0 end;
            v_down := case when s.n % 2 = 0 then 25000 end;
            update public.retails
               set ex_showroom = v_ex, insurance_amount = 6500, registration_amount = 9800, accessories_amount = 2500,
                   discount_amount = 1000 * (s.n % 3), exchange_amount = case when s.n in (30, 37) then 15000 else 0 end,
                   down_payment = v_down, finance_amount = v_topay - v_down
             where id = v_ret;
            v_short := case s.n when 29 then 40000 when 30 then 5000 when 33 then 8000 when 39 then 4000 else 0 end;
            insert into demo_pay values (v_bk, 'receipt', 'customer', coalesce(v_down, v_topay) - v_adv - v_short,
              (array['cash', 'upi', 'bank_transfer', 'cheque'])[1 + s.n % 4], d - i, null, v_back, 'backoffice');
            if v_down is not null and s.n not in (28, 30) then   -- two financiers have not paid yet
              insert into demo_pay values (v_bk, 'receipt', 'financier', v_topay - v_down, 'bank_transfer', least(d - i + 4, d), null, v_back, 'backoffice');
            end if;
            if s.stage = 'returned' then   -- the financier is paid back, the customer waits under Refund pending
              insert into demo_pay values (v_bk, 'refund', 'financier', v_topay - v_down, 'bank_transfer', d - 8, null, v_back, 'backoffice');
            end if;
          end if;
          update public.bookings set status = 'retailed' where id = v_bk;
          update public.vehicles set status = 'retailed' where id = v_veh;
          update public.enquiries set status = 'retailed' where id = v_enq;
          insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_at, created_by)
          values (v_dealer, v_cust, v_owner, v_enq, 'retailed',
                  format('Retailed: invoice DM-%s, %s', lpad(v_inv::text, 4, '0'), to_char(d - i, 'DD/MM/YYYY')),
                  ((d - i) + time '14:00') at time zone 'Asia/Kolkata', v_owner);
          insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, details, created_at)
          values (v_dealer, v_owner, v_orole, 'retailed', 'retail', v_ret,
                  format('Retailed %s (invoice DM-%s, %s)', v_chassis, lpad(v_inv::text, 4, '0'),
                         case when s.n % 2 = 0 then 'finance' else 'cash' end),
                  jsonb_build_object('vehicle_id', v_veh, 'booking_id', v_bk), ((d - i) + time '14:00') at time zone 'Asia/Kolkata');
          if s.stage <> 'ret_ins' then
            insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
            values (v_dealer, v_back, 'backoffice', 'insurance_saved', 'retail', v_ret,
                    format('Insurance saved: %s, policy POL%s', (array['United India Insurance', 'ICICI Lombard', 'Bajaj Allianz'])[1 + s.n % 3],
                           lpad((780000 + s.n)::text, 8, '0')),
                    ((d - i) + time '17:00') at time zone 'Asia/Kolkata');
          end if;
          if s.stage in ('ret_done', 'returned') then
            insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
            values (v_dealer, v_back, 'backoffice', 'registration_saved', 'retail', v_ret,
                    format('Registration number TN25%s%s saved', (array['BK', 'BL', 'BM', 'BN'])[1 + s.n % 4], lpad((1200 + s.n * 37)::text, 4, '0')),
                    ((d - i + 6) + time '12:00') at time zone 'Asia/Kolkata');
          end if;

          -- the bike's services, from its model's schedule
          insert into public.vehicle_services (dealer_id, retail_id, vehicle_id, customer_id, owner_id, seq, name, service_type,
                                               due_on, due_after_km, created_at, updated_at, created_by)
          select v_dealer, v_ret, v_veh, v_cust, v_owner, ms.seq, ms.name, ms.service_type, (d - i) + ms.due_after_days,
                 ms.due_after_km, ((d - i) + time '14:00') at time zone 'Asia/Kolkata',
                 ((d - i) + time '14:00') at time zone 'Asia/Kolkata', v_owner
            from public.model_services ms where ms.model_id = (v_mod ->> s.model)::uuid and ms.deleted_at is null;

          if s.stage = 'ret_done' then
            -- close the first b services (seq c skipped, the rest done); plan a call for the next one if p is set
            v_open_seen := false;
            for sv in select * from public.vehicle_services where retail_id = v_ret order by seq loop
              if sv.seq <= s.b then
                if sv.seq = s.c then
                  update public.vehicle_services set outcome = 'skipped', skip_reason = 'Serviced elsewhere',
                         updated_at = ((sv.due_on + 3) + time '11:00') at time zone 'Asia/Kolkata' where id = sv.id;
                  insert into public.follow_ups (dealer_id, customer_id, owner_id, service_id, outcome, note, created_at, created_by)
                  values (v_dealer, v_cust, v_owner, sv.id, 'skipped', 'Customer got it serviced at a local mechanic.',
                          ((sv.due_on + 3) + time '11:00') at time zone 'Asia/Kolkata', v_service);
                  insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
                  values (v_dealer, v_service, 'service', 'service_skipped', 'vehicle_service', sv.id,
                          format('%s skipped: Serviced elsewhere', sv.name), ((sv.due_on + 3) + time '11:00') at time zone 'Asia/Kolkata');
                else
                  update public.vehicle_services set outcome = 'done', done_on = sv.due_on + (sv.seq % 4),
                         km_reading = coalesce(sv.due_after_km, 1000) + 40 * sv.seq + s.n,
                         updated_at = ((sv.due_on + (sv.seq % 4)) + time '16:00') at time zone 'Asia/Kolkata' where id = sv.id;
                  insert into public.follow_ups (dealer_id, customer_id, owner_id, service_id, outcome, note, created_at, created_by)
                  values (v_dealer, v_cust, v_owner, sv.id, 'done', 'Came in for the service. All fine.',
                          ((sv.due_on + (sv.seq % 4)) + time '16:00') at time zone 'Asia/Kolkata', v_service);
                  insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
                  values (v_dealer, v_service, 'service', 'service_done', 'vehicle_service', sv.id,
                          format('%s done on %s', sv.name, to_char(sv.due_on + (sv.seq % 4), 'DD/MM/YYYY')),
                          ((sv.due_on + (sv.seq % 4)) + time '16:00') at time zone 'Asia/Kolkata');
                end if;
              elsif not v_open_seen and s.p is not null then
                v_open_seen := true;
                update public.vehicle_services set next_follow_up_on = d + s.p where id = sv.id;
                insert into public.follow_ups (dealer_id, customer_id, owner_id, service_id, outcome, note, next_follow_up_on, created_at, created_by)
                values (v_dealer, v_cust, v_owner, sv.id, 'follow_up', 'Called. Busy this week, asked to call again.',
                        d + s.p, ((d - 4) + time '11:30') at time zone 'Asia/Kolkata', v_service);
              end if;
            end loop;

          elsif s.stage = 'returned' then
            update public.retails set status = 'returned', returned_on = d - 10,
                   return_reason = 'Customer moved to Chennai; bike taken back', updated_at = ((d - 10) + time '15:00') at time zone 'Asia/Kolkata'
             where id = v_ret;
            update public.bookings set status = 'returned' where id = v_bk;
            update public.vehicles set status = 'in_stock', booking_id = null, returned_by_customer = true where id = v_veh;
            update public.vehicle_services set outcome = 'cancelled' where retail_id = v_ret and outcome is null;
            get diagnostics v_closed = row_count;
            insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_at, created_by)
            values (v_dealer, v_cust, v_owner, v_enq, 'bike_returned', 'Bike returned by customer: Customer moved to Chennai; bike taken back',
                    ((d - 10) + time '15:00') at time zone 'Asia/Kolkata', v_admin.id);
            insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, details, created_at)
            values (v_dealer, v_admin.id, 'admin', 'retail_returned', 'retail', v_ret,
                    format('%s returned by the customer (invoice DM-%s): Customer moved to Chennai; bike taken back. %s services cancelled; back in stock.',
                           v_chassis, lpad(v_inv::text, 4, '0'), v_closed),
                    jsonb_build_object('vehicle_id', v_veh, 'booking_id', v_bk), ((d - 10) + time '15:00') at time zone 'Asia/Kolkata');
          end if;
        end if;
      end if;
    end if;
  end loop;

  -- ---------------------------------------------------------------------------------------------
  -- 6. A bike arriving today that matches a waiting booking (Sathish Kumar: Jupiter ZX, Mint Blue).
  --    The database sends "Matching vehicle received" to the Sale login and the admin.
  -- ---------------------------------------------------------------------------------------------
  alter table public.vehicles enable trigger vehicles_touch;
  alter table public.vehicles enable trigger vehicles_notify_matching;
  v_n := v_n + 1;
  insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on, created_by)
  values (v_dealer, (v_var ->> 'Jupiter|ZX')::uuid, v_vendor[2], 'Mint Blue',
          'MDEMO26A' || lpad(v_n::text, 9, '0'), 'DMENG' || lpad(v_n::text, 7, '0'), d, v_admin.id);

  -- ---------------------------------------------------------------------------------------------
  -- 7. Switch the triggers back on
  -- ---------------------------------------------------------------------------------------------
  alter table public.customers        enable trigger customers_touch;
  alter table public.enquiries        enable trigger enquiries_touch;
  alter table public.bookings         enable trigger bookings_touch;
  alter table public.retails          enable trigger retails_touch;
  alter table public.vehicle_services enable trigger vehicle_services_touch;
  alter table public.retails          enable trigger retails_to_enquiry;

  insert into public.payments (dealer_id, booking_id, kind, number, party, amount, method, paid_on, note, created_at, created_by, created_by_role)
  select v_dealer, booking_id, kind, case when kind <> 'kept' then row_number() over (partition by kind order by paid_on, booking_id, party) end,
         party, amount, method, paid_on, note, (paid_on + time '14:30') at time zone 'Asia/Kolkata', by_id, by_role
    from demo_pay;

  -- ---------------------------------------------------------------------------------------------
  -- 8. Spare parts: opening stock, two deliveries, one adjustment. Some are low, one is out of stock, one is hidden.
  -- ---------------------------------------------------------------------------------------------
  update public.vendors set supplies_parts = true where id = v_vendor[1];
  insert into public.vendors (dealer_id, name, contact_person, mobile, city, supplies_parts, created_by)
  values (v_dealer, 'Arani Auto Spares', 'Mohan S', '9842011003', 'Arani', true, v_admin.id) returning id into v_id;

  -- opening stock | delivery 1 (Sri Balaji, 20 days ago) | delivery 2 (Arani Auto Spares, 5 days ago)
  create temp table demo_part (no text, name text, cat text, unit text, price integer, level numeric, loc text, model text, o numeric, r1 numeric, r2 numeric) on commit drop;
  insert into demo_part values
    ('06430-KWP-900', 'Brake shoe set, rear',    'brakes',      'set',   425,  6, 'R1, shelf 2', 'Activa 6G',      10, 10, null),
    ('43150-KWP-305', 'Brake cable, front',      'brakes',      'piece', 145,  5, 'R1, shelf 3', 'Activa 6G',       2, 2, null),
    ('N9200-250',     'Disc brake pads',         'brakes',      'set',   390,  4, 'R1, shelf 2', 'Apache RTR 160',  6, null, 6),
    ('31916-KRM-841', 'Spark plug',              'engine',      'piece', 120, 10, 'R2, shelf 1', null,             25, 20, null),
    ('17211-KZK-900', 'Air filter element',      'engine',      'piece', 235,  5, 'R2, shelf 2', 'SP 125',          1, null, 2),
    ('22535-KWP',     'Clutch shoe set',         'engine',      'set',   890,  2, 'R2, shelf 3', 'Activa 6G',       2, null, 3),
    ('JK-5310',       'Clutch cable',            'engine',      'piece', 160,  5, 'R2, shelf 3', 'Pulsar 150',      8, null, null),
    ('YTX4L-BS',      'Battery 12V 4Ah',         'electricals', 'piece', 1350, 3, 'R3, shelf 1', null,              5, null, 4),
    ('34901-KPL',     'Headlight bulb',          'electricals', 'piece', 95,  10, 'R3, shelf 2', null,             12, null, 15),
    ('35010-DEMO',    'Lock set',                'electricals', 'set',   780,  1, 'R3, shelf 3', 'Shine 100',       0, null, null),
    ('88210-KWP',     'Mirror, right',           'body',        'piece', 210,  4, 'R4, shelf 1', 'Activa 6G',       7, null, null),
    ('88220-KWP',     'Mirror, left',            'body',        'piece', 210,  4, 'R4, shelf 1', 'Activa 6G',       6, null, null),
    ('OIL-10W30-1',   'Engine oil 10W-30',       'oils',        'litre', 420, 10, 'R5',          null,             18.5, 24, null),
    ('OIL-GEAR',      'Gear oil',                'oils',        'litre', 380,  2, 'R5',          null,              4.6, null, null),
    ('ACC-SEAT-01',   'Seat cover',              'accessories', 'piece', 650, null, 'Counter',   null,              9, null, 6),
    ('ACC-GRIP-01',   'Handle grip pair',        'accessories', 'set',   180, null, 'Counter',   null,             14, null, null),
    ('OLD-CARB-77',   'Carburettor kit (old model)', 'other',   'set',   540, null, 'R6',        null,              1, null, null);
  insert into public.parts (dealer_id, part_no, name, category, unit, price, reorder_level, location, model_ids, created_by)
  select v_dealer, x.no, x.name, x.cat, x.unit, x.price, x.level, x.loc,
         coalesce((select array_agg(mo.id) from public.models mo where mo.dealer_id = v_dealer and mo.name = x.model), '{}'), v_back
    from demo_part x;
  insert into public.part_movements (dealer_id, part_id, kind, quantity, created_at, created_by, created_by_role)
  select v_dealer, p.id, 'opening', x.o, ((d - 40) + time '11:00') at time zone 'Asia/Kolkata', v_back, 'backoffice'
    from demo_part x join public.parts p on p.dealer_id = v_dealer and p.part_no = x.no where x.o > 0;

  insert into public.part_receipts (dealer_id, vendor_id, invoice_no, received_on, created_at, created_by, created_by_role)
  values (v_dealer, v_vendor[1], 'SB-2207', d - 20, ((d - 20) + time '12:00') at time zone 'Asia/Kolkata', v_back, 'backoffice') returning id into v_bk;
  insert into public.part_receipts (dealer_id, vendor_id, invoice_no, received_on, created_at, created_by, created_by_role)
  values (v_dealer, v_id, 'AAS/118', d - 5, ((d - 5) + time '16:00') at time zone 'Asia/Kolkata', v_back, 'backoffice') returning id into v_ret;
  insert into public.part_receipt_lines (receipt_id, part_id, dealer_id, quantity)
  select r.id, p.id, v_dealer, r.q from demo_part x join public.parts p on p.dealer_id = v_dealer and p.part_no = x.no
    cross join lateral (values (v_bk, x.r1), (v_ret, x.r2)) r (id, q) where r.q is not null;
  insert into public.part_movements (dealer_id, part_id, kind, quantity, receipt_id, created_at, created_by, created_by_role)
  select v_dealer, l.part_id, 'received', l.quantity, r.id, r.created_at, v_back, 'backoffice'
    from public.part_receipt_lines l join public.part_receipts r on r.id = l.receipt_id where r.dealer_id = v_dealer order by r.received_on;
  insert into public.part_movements (dealer_id, part_id, kind, quantity, note, created_at, created_by, created_by_role)
  select v_dealer, id, 'damaged', -2, 'Broken in the rack', ((d - 3) + time '10:00') at time zone 'Asia/Kolkata', v_admin.id, 'admin'
    from public.parts where dealer_id = v_dealer and part_no = '88210-KWP';
  update public.parts set deleted_at = now() where dealer_id = v_dealer and part_no = 'OLD-CARB-77';

  -- ---------------------------------------------------------------------------------------------
  -- 9. Counter sales of parts: ten bills over two weeks, two of them with a return
  -- ---------------------------------------------------------------------------------------------
  create temp table demo_bill (no integer, ago integer, method text, mobile text) on commit drop;
  insert into demo_bill values (1, 13, 'cash', null), (2, 11, 'upi', '9843020039'), (3, 9, 'cash', null), (4, 6, 'card', '9843020033'), (5, 4, 'cash', null),
    (6, 3, 'upi', null), (7, 2, 'cash', '9843020030'), (8, 1, 'upi', null), (9, 0, 'cash', null), (10, 0, 'upi', '9843020029');
  create temp table demo_bill_line (no integer, part text, q numeric, back numeric) on commit drop;
  insert into demo_bill_line values (1, '31916-KRM-841', 2, null), (2, '06430-KWP-900', 1, null), (2, 'OIL-10W30-1', 1, null), (3, 'ACC-GRIP-01', 1, null),
    (4, 'YTX4L-BS', 1, null), (5, '34901-KPL', 2, 1), (5, '31916-KRM-841', 1, null), (6, 'ACC-SEAT-01', 1, 1), (7, 'N9200-250', 1, null), (7, 'OIL-10W30-1', 0.8, null),
    (8, '88220-KWP', 1, null), (9, 'OIL-GEAR', 0.5, null), (9, '31916-KRM-841', 1, null), (10, '22535-KWP', 1, null), (10, 'JK-5310', 1, null);
  insert into public.part_bills (dealer_id, number, customer_id, customer_name, customer_mobile, sold_on, method, total, fully_returned, created_at, created_by, created_by_role)
  select v_dealer, x.no, c.id, c.name, c.mobile, d - x.ago, x.method,
         (select sum(round(p.price * l.q)) from demo_bill_line l join public.parts p on p.dealer_id = v_dealer and p.part_no = l.part where l.no = x.no),
         x.no = 6, ((d - x.ago) + time '10:00' + x.no * interval '12 minutes') at time zone 'Asia/Kolkata', v_service, 'service'
    from demo_bill x left join public.customers c on c.dealer_id = v_dealer and c.mobile = x.mobile;
  insert into public.part_bill_lines (bill_id, part_id, dealer_id, quantity, price, amount)
  select b.id, p.id, v_dealer, l.q, p.price, round(p.price * l.q)
    from demo_bill_line l join public.part_bills b on b.dealer_id = v_dealer and b.number = l.no join public.parts p on p.dealer_id = v_dealer and p.part_no = l.part;
  insert into public.part_movements (dealer_id, part_id, kind, quantity, bill_id, created_at, created_by, created_by_role)
  select v_dealer, l.part_id, 'sold', -l.quantity, b.id, b.created_at, v_service, 'service'
    from public.part_bill_lines l join public.part_bills b on b.id = l.bill_id where b.dealer_id = v_dealer order by b.number;
  insert into public.part_returns (dealer_id, bill_id, returned_on, reason, method, total, created_at, created_by, created_by_role)
  select v_dealer, b.id, d - 1, case b.number when 5 then 'One bulb too many' else 'Wrong size' end, b.method, sum(l.back * p.price), ((d - 1) + time '15:00') at time zone 'Asia/Kolkata', v_service, 'service'
    from demo_bill_line l join public.part_bills b on b.dealer_id = v_dealer and b.number = l.no join public.parts p on p.dealer_id = v_dealer and p.part_no = l.part
   where l.back is not null group by b.id;
  insert into public.part_return_lines (return_id, part_id, dealer_id, quantity, amount)
  select r.id, p.id, v_dealer, l.back, l.back * p.price
    from demo_bill_line l join public.part_bills b on b.dealer_id = v_dealer and b.number = l.no join public.part_returns r on r.bill_id = b.id
    join public.parts p on p.dealer_id = v_dealer and p.part_no = l.part where l.back is not null;
  insert into public.part_movements (dealer_id, part_id, kind, quantity, bill_id, note, created_at, created_by, created_by_role)
  select v_dealer, l.part_id, 'sale_return', l.quantity, r.bill_id, r.reason, r.created_at, v_service, 'service'
    from public.part_return_lines l join public.part_returns r on r.id = l.return_id where r.dealer_id = v_dealer;

  -- ---------------------------------------------------------------------------------------------
  -- 10. Workshop: four bikes in it (one late), three delivered, one cancelled. Two are outside bikes.
  -- ---------------------------------------------------------------------------------------------
  insert into public.workshop_bikes (dealer_id, registration_no, chassis_no, engine_no, model_name, colour, created_by)
  values (v_dealer, 'TN23AQ5518', 'MBLHA10AMDEMO5518', 'HA10EJDEMO5518', 'Hero Splendor Plus', 'Black', v_service),
         (v_dealer, 'TN25K7702', 'ME1RG0721DEMO', 'RG07DEMO7702', 'Yamaha FZ', 'Matte Grey', v_service);
  -- pick: which sold bike (by registration, 1 is the first), or an outside bike. at: hours after midnight on the promised day
  create temp table demo_job (no integer, pick integer, outside text, mobile text, name text, ago integer, type text, km integer, status text, due integer, at integer,
                              complaints text[], work text[], labour integer, method text, bill integer, notes text) on commit drop;
  insert into demo_job values
    (1, 1, null, null, null, 12, 'free', 710, 'delivered', 12, 17, '{"General check"}', '{"First free service","Chain cleaned"}', 0, 'cash', 11, null),
    (2, null, 'TN25K7702', '9843055011', 'Prakash V', 6, 'repair', 31240, 'delivered', 5, 13, '{"Front brake weak"}', '{"Brake pads replaced"}', 250, 'upi', 12, 'Front tyre wearing out, change within 1,000 km'),
    (3, 2, null, null, null, 2, 'paid', 5230, 'delivered', 1, 18, '{"Engine noise","Low mileage"}', '{"General service","Oil changed"}', 450, 'cash', 13, null),
    (4, 3, null, null, null, 1, 'repair', 8120, 'cancelled', 0, 12, '{}', '{}', null, null, null, null),
    (5, null, 'TN23AQ5518', '9843055012', 'Velu S', 1, 'repair', 42890, 'in_progress', 1, 17, '{"Clutch slips when starting on a slope"}', '{"Clutch opened"}', null, null, null, null),
    (6, 3, null, null, null, 0, 'warranty', 6420, 'in_progress', -1, 11, '{"Headlight goes off on bad roads"}', '{}', null, null, null, null),
    (7, 4, null, null, null, 0, 'paid', 9870, 'open', -1, 17, '{"Brake makes a sound","Horn weak"}', '{}', null, null, null, null),
    (8, 5, null, null, null, 0, 'free', 690, 'ready', -1, 10, '{}', '{"First free service"}', null, null, null, null);
  insert into public.customers (dealer_id, owner_id, name, mobile, created_by)
  select v_dealer, v_service, name, mobile, v_service from demo_job where mobile is not null;
  alter table public.job_cards disable trigger job_cards_touch;
  insert into public.job_cards (dealer_id, number, vehicle_id, bike_id, registration_no, chassis_no, model_name, colour, sold_on, customer_id, customer_name, customer_mobile,
                                km_reading, job_type, complaints, promised_at, notes, status, labour, parts_total, total, method, bill_no, bill_manual,
                                delivered_on, delivered_at, delivered_by_role, cancelled_on, cancel_reason, created_at, created_by, created_by_role)
  select v_dealer, x.no, r.vehicle_id, w.id, coalesce(r.registration_no, w.registration_no), coalesce(r.chassis_no, w.chassis_no), coalesce(r.label, w.model_name),
         coalesce(r.colour, w.colour), r.retail_date, c.id, c.name, c.mobile, x.km, x.type, x.complaints,
         ((d - x.due) + x.at * interval '1 hour') at time zone 'Asia/Kolkata', x.notes, x.status, x.labour, case when x.bill is not null then 0 end, x.labour,
         case when x.labour > 0 then x.method end, x.bill, case when x.bill is not null then false end, case when x.bill is not null then d - x.due end,
         case when x.bill is not null then ((d - x.due) + x.at * interval '1 hour') at time zone 'Asia/Kolkata' end, case when x.bill is not null then 'service' end,
         case when x.status = 'cancelled' then d - x.ago end, case when x.status = 'cancelled' then 'Wrong bike chosen' end,
         least(now(), ((d - x.ago) + time '09:30' + x.no * interval '5 minutes') at time zone 'Asia/Kolkata'), v_service, 'service'
    from demo_job x
    left join public.workshop_bikes w on w.dealer_id = v_dealer and w.registration_no = x.outside
    left join (select t.*, row_number() over (order by t.retail_date, t.registration_no) as n
                 from (select rr.vehicle_id, rr.registration_no, rr.retail_date, rr.customer_id, v.chassis_no, v.colour, concat_ws(' ', mk.name, mo.name, va.name) as label
                         from public.retails rr join public.vehicles v on v.id = rr.vehicle_id join public.variants va on va.id = v.variant_id
                         join public.models mo on mo.id = va.model_id join public.manufacturers mk on mk.id = mo.manufacturer_id
                        where rr.dealer_id = v_dealer and rr.status = 'active' and rr.registration_no is not null) t) r on r.n = x.pick
    join public.customers c on c.dealer_id = v_dealer and (c.id = r.customer_id or c.mobile = x.mobile);
  insert into public.job_card_work (job_card_id, dealer_id, text)
  select j.id, v_dealer, w.text from demo_job x join public.job_cards j on j.dealer_id = v_dealer and j.number = x.no cross join lateral unnest(x.work) with ordinality w (text, i) order by x.no, w.i;
  create temp table demo_job_part (no integer, part text, q numeric, free boolean) on commit drop;
  insert into demo_job_part values (1, 'OIL-10W30-1', 0.8, false), (2, 'N9200-250', 1, false), (3, 'OIL-10W30-1', 1, false), (3, '31916-KRM-841', 1, false),
    (5, '22535-KWP', 1, false), (6, '34901-KPL', 1, true), (8, 'OIL-10W30-1', 0.8, false);
  insert into public.job_card_parts (job_card_id, part_id, dealer_id, quantity, price, under_warranty, amount)
  select j.id, p.id, v_dealer, l.q, p.price, l.free, case when l.free then 0 else round(p.price * l.q) end
    from demo_job_part l join public.job_cards j on j.dealer_id = v_dealer and j.number = l.no join public.parts p on p.dealer_id = v_dealer and p.part_no = l.part;
  insert into public.part_movements (dealer_id, part_id, kind, quantity, job_card_id, created_at, created_by, created_by_role)
  select v_dealer, l.part_id, 'job_used', -l.quantity, j.id, j.created_at, v_service, 'service'
    from public.job_card_parts l join public.job_cards j on j.id = l.job_card_id where j.dealer_id = v_dealer order by j.number;
  update public.job_cards j set parts_total = t.amount, total = t.amount + j.labour, method = (select method from demo_job where no = j.number)
    from (select job_card_id, sum(amount) as amount from public.job_card_parts group by job_card_id) t where t.job_card_id = j.id and j.dealer_id = v_dealer and j.status = 'delivered';
  -- Free and Paid service job cards hold the bike's oldest open service; a delivered one closed it
  update public.job_cards j set service_id = o.id
    from (select distinct on (vs.vehicle_id) vs.id, vs.vehicle_id as bike from public.vehicle_services vs
           where vs.dealer_id = v_dealer and vs.outcome is null and vs.deleted_at is null order by vs.vehicle_id, vs.due_on, vs.seq) o
   where o.bike = j.vehicle_id and j.dealer_id = v_dealer and j.job_type in ('free', 'paid') and j.status <> 'cancelled';
  update public.vehicle_services vs set outcome = 'done', done_on = j.delivered_on, km_reading = j.km_reading, next_follow_up_on = null
    from public.job_cards j where j.service_id = vs.id and j.dealer_id = v_dealer and j.status = 'delivered';
  alter table public.job_cards enable trigger job_cards_touch;

  raise notice 'Demo Motors is ready: % bikes, 42 customers, % sales, 17 spare parts, 10 parts bills, 8 job cards.', v_n, v_inv;
end $$;
