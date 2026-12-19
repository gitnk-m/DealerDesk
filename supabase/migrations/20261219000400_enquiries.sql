-- Customers and enquiries screen: save a new (or existing) customer and their enquiry in one step.
-- Runs as the caller (security invoker), so row security and the table triggers apply as usual:
-- executives own what they create, and can only add enquiries for their own customers.

create or replace function public.create_enquiry(
  p_customer_id uuid,                 -- an existing customer, or null to create one from p_customer
  p_customer jsonb,                   -- { name, mobile, address, notes } when p_customer_id is null
  p_model_id uuid,
  p_variant_id uuid,
  p_colour text,
  p_source text,
  p_next_follow_up_on date
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  v_customer uuid := p_customer_id;
  v_mobile text;
  v_id uuid;
begin
  if p_model_id is null or not exists (
    select 1 from public.models where id = p_model_id and dealer_id = p.dealer_id and deleted_at is null
  ) then
    raise exception 'Choose the model the customer is interested in.' using errcode = '23514';
  end if;
  if p_source is null or p_source not in ('walk_in', 'phone', 'referral', 'other') then
    raise exception 'Choose how the customer came to you.' using errcode = '23514';
  end if;
  if p_next_follow_up_on is null or p_next_follow_up_on < public.today_ist() then
    raise exception 'Pick the date of the first follow-up (today or later).' using errcode = '23514';
  end if;

  if v_customer is null then
    v_mobile := regexp_replace(coalesce(p_customer ->> 'mobile', ''), '\D', '', 'g');
    if v_mobile !~ '^[6-9][0-9]{9}$' then
      raise exception 'Enter a 10-digit mobile number.' using errcode = '23514';
    end if;
    if char_length(public.clean_text(coalesce(p_customer ->> 'name', ''))) < 2 then
      raise exception 'Enter the customer''s name.' using errcode = '23514';
    end if;
    begin
      insert into public.customers (dealer_id, owner_id, name, mobile, address, notes)
      values (p.dealer_id, p.id, p_customer ->> 'name', v_mobile,
              nullif(public.clean_text(p_customer ->> 'address'), ''), nullif(trim(p_customer ->> 'notes'), ''))
      returning id into v_customer;
    exception when unique_violation then
      raise exception 'This customer is handled by another executive. Ask your Admin.' using errcode = '23505';
    end;
  end if;

  insert into public.enquiries (dealer_id, customer_id, model_id, variant_id, colour, source, next_follow_up_on)
  values (p.dealer_id, v_customer, p_model_id, p_variant_id, nullif(trim(p_colour), ''), p_source, p_next_follow_up_on)
  returning id into v_id;
  return v_id;
end $$;

-- create_enquiry runs as the caller, so the caller needs require_staff (it only reads their own profile).
grant execute on function public.require_staff() to authenticated;

revoke execute on function public.create_enquiry(uuid, jsonb, uuid, uuid, text, text, date) from public, anon, authenticated;
grant execute on function public.create_enquiry(uuid, jsonb, uuid, uuid, text, text, date) to authenticated;
