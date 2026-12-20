-- DealerDesk · demo data for the "Demo Motors" dealer
--
-- Fills ONE dealer, named exactly "Demo Motors", with sample data so every screen has something
-- to show: catalogue, vendors, financiers, stock, customers, enquiries, bookings, sales, services,
-- notifications and activity. Dates are worked out from the day you run it, so something is always
-- due today, overdue or coming up.
--
-- Before running:
--   1. As Master, add a dealer named "Demo Motors".
--   2. Add its admin, sign in as that admin and add 3 executives.
-- Then paste this whole file into the Supabase SQL Editor and run it once.
--
-- Safety:
--   * Stops unless "Demo Motors" exists with an active admin and at least 3 active executives.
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
  v_execs    public.profiles[];
  v_owners   uuid[];
  v_names    text[];
  v_roles    text[];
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
  v_oname    text;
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
  select id into v_dealer from public.dealers where lower(trim(name)) = 'demo motors' and deleted_at is null;
  if v_dealer is null then
    raise exception 'No dealer named "Demo Motors". As Master, add it first, then run this again.';
  end if;
  if (select count(*) from public.dealers where lower(trim(name)) = 'demo motors' and deleted_at is null) > 1 then
    raise exception 'There is more than one dealer named "Demo Motors". Keep one and run this again.';
  end if;

  select * into v_admin from public.profiles
   where dealer_id = v_dealer and role = 'admin' and active and deleted_at is null
   order by created_at limit 1;
  if v_admin.id is null then
    raise exception 'Demo Motors has no active admin. As Master, add its admin first.';
  end if;

  select array_agg(p order by p.created_at) into v_execs
    from (select * from public.profiles
           where dealer_id = v_dealer and role = 'executive' and active and deleted_at is null
           order by created_at limit 3) p;
  if coalesce(array_length(v_execs, 1), 0) < 3 then
    raise exception 'Demo Motors needs 3 active executives (it has %). Sign in as its admin and add them.',
      coalesce(array_length(v_execs, 1), 0);
  end if;

  if exists (select 1 from public.manufacturers where dealer_id = v_dealer)
     or exists (select 1 from public.vehicles where dealer_id = v_dealer)
     or exists (select 1 from public.customers where dealer_id = v_dealer) then
    raise exception 'Demo Motors already has data, so the demo data was not added again.';
  end if;

  -- owner slots used below: 1-3 = the executives, 4 = the admin
  v_owners := array[v_execs[1].id, v_execs[2].id, v_execs[3].id, v_admin.id];
  v_names  := array[v_execs[1].full_name, v_execs[2].full_name, v_execs[3].full_name, v_admin.full_name];
  v_roles  := array['executive', 'executive', 'executive', 'admin'];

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
    v_owner := v_owners[s.slot];
    v_oname := v_names[s.slot];
    v_orole := v_roles[s.slot];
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

    insert into public.enquiries (dealer_id, customer_id, owner_id, model_id, variant_id, colour, source, status,
                                  lost_reason, next_follow_up_on, closed_at, created_at, updated_at, created_by)
    values (v_dealer, v_cust, v_owner, (v_mod ->> s.model)::uuid,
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

      insert into public.bookings (dealer_id, customer_id, owner_id, enquiry_id, variant_id, colour, booked_on,
                                   expected_delivery_on, status, created_at, updated_at, created_by)
      values (v_dealer, v_cust, v_owner, v_enq, (v_var ->> (s.model || '|' || s.variant))::uuid, s.colour, d - s.a,
              case when s.stage in ('needs_vehicle', 'blocked') then d + 3 + s.n % 10 end, 'needs_vehicle',
              ((d - s.a) + time '12:30') at time zone 'Asia/Kolkata', ((d - s.a) + time '12:30') at time zone 'Asia/Kolkata', v_owner)
      returning id into v_bk;
      insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
      values (v_dealer, v_owner, v_orole, 'booking_created', 'booking', v_bk,
              format('Booking created: %s, %s', v_label, s.colour), ((d - s.a) + time '12:30') at time zone 'Asia/Kolkata');

      if s.stage = 'cancelled' then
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
            values (v_dealer, v_owner, v_orole, 'insurance_saved', 'retail', v_ret,
                    format('Insurance saved: %s, policy POL%s', (array['United India Insurance', 'ICICI Lombard', 'Bajaj Allianz'])[1 + s.n % 3],
                           lpad((780000 + s.n)::text, 8, '0')),
                    ((d - i) + time '17:00') at time zone 'Asia/Kolkata');
          end if;
          if s.stage in ('ret_done', 'returned') then
            insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
            values (v_dealer, v_owner, v_orole, 'registration_saved', 'retail', v_ret,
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
                          ((sv.due_on + 3) + time '11:00') at time zone 'Asia/Kolkata', v_owner);
                  insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
                  values (v_dealer, v_owner, v_orole, 'service_skipped', 'vehicle_service', sv.id,
                          format('%s skipped: Serviced elsewhere', sv.name), ((sv.due_on + 3) + time '11:00') at time zone 'Asia/Kolkata');
                else
                  update public.vehicle_services set outcome = 'done', done_on = sv.due_on + (sv.seq % 4),
                         km_reading = coalesce(sv.due_after_km, 1000) + 40 * sv.seq + s.n,
                         updated_at = ((sv.due_on + (sv.seq % 4)) + time '16:00') at time zone 'Asia/Kolkata' where id = sv.id;
                  insert into public.follow_ups (dealer_id, customer_id, owner_id, service_id, outcome, note, created_at, created_by)
                  values (v_dealer, v_cust, v_owner, sv.id, 'done', 'Came in for the service. All fine.',
                          ((sv.due_on + (sv.seq % 4)) + time '16:00') at time zone 'Asia/Kolkata', v_owner);
                  insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
                  values (v_dealer, v_owner, v_orole, 'service_done', 'vehicle_service', sv.id,
                          format('%s done on %s', sv.name, to_char(sv.due_on + (sv.seq % 4), 'DD/MM/YYYY')),
                          ((sv.due_on + (sv.seq % 4)) + time '16:00') at time zone 'Asia/Kolkata');
                end if;
              elsif not v_open_seen and s.p is not null then
                v_open_seen := true;
                update public.vehicle_services set next_follow_up_on = d + s.p where id = sv.id;
                insert into public.follow_ups (dealer_id, customer_id, owner_id, service_id, outcome, note, next_follow_up_on, created_at, created_by)
                values (v_dealer, v_cust, v_owner, sv.id, 'follow_up', 'Called. Busy this week, asked to call again.',
                        d + s.p, ((d - 4) + time '11:30') at time zone 'Asia/Kolkata', v_owner);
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
  --    The database sends "Matching vehicle received" to the executive and the admin.
  -- ---------------------------------------------------------------------------------------------
  alter table public.vehicles enable trigger vehicles_touch;
  alter table public.vehicles enable trigger vehicles_notify_matching;
  v_n := v_n + 1;
  insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on, created_by)
  values (v_dealer, (v_var ->> 'Jupiter|ZX')::uuid, v_vendor[2], 'Mint Blue',
          'MDEMO26A' || lpad(v_n::text, 9, '0'), 'DMENG' || lpad(v_n::text, 7, '0'), d, v_admin.id);

  -- ---------------------------------------------------------------------------------------------
  -- 7. A customer moved between executives, and recent sign-ins
  -- ---------------------------------------------------------------------------------------------
  insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, details, created_at)
  select v_dealer, v_admin.id, 'admin', 'customer_moved', 'customer', c.id,
         format('Customer %s moved from %s to %s. Reason: Lives near %s''s area', c.name, v_names[3], v_names[1], v_names[1]),
         jsonb_build_object('from_owner_id', v_owners[3], 'to_owner_id', v_owners[1]),
         ((d - 30) + time '10:00') at time zone 'Asia/Kolkata'
    from public.customers c where c.dealer_id = v_dealer and c.name = 'Manoj Kumar';

  for i in 1 .. 4 loop
    insert into public.activity_log (dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at)
    select v_dealer, v_owners[i], v_roles[i], 'login', 'profile', v_owners[i], format('%s signed in', v_names[i]),
           ((d - g) + (time '09:00' + make_interval(mins => 7 * i))) at time zone 'Asia/Kolkata'
      from generate_series(1, 6) g;
  end loop;

  -- ---------------------------------------------------------------------------------------------
  -- 8. Switch the triggers back on
  -- ---------------------------------------------------------------------------------------------
  alter table public.customers        enable trigger customers_touch;
  alter table public.enquiries        enable trigger enquiries_touch;
  alter table public.bookings         enable trigger bookings_touch;
  alter table public.retails          enable trigger retails_touch;
  alter table public.vehicle_services enable trigger vehicle_services_touch;
  alter table public.retails          enable trigger retails_to_enquiry;

  raise notice 'Demo Motors is ready: % bikes, 40 customers, % sales.', v_n, v_inv;
end $$;
