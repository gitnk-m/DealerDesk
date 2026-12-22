-- DealerDesk · security fixes from docs/REVIEW.md (approved 22/12/2026)
--
-- S4  A password reset signs the person out of every device: end_user_sessions(), for the
--     reset-password Edge Function only (service role).
-- S5  A disabled login can't edit its own profile row any more.
-- S6  Subscription status can only be asked for your own dealer, or by Master. The Edge Functions
--     (service role, no signed-in user) still ask for any dealer.
-- S8  The trigger function check_retail_active() can't be called directly by anyone.
--
-- S1 (Master reads enforced by the database) was reviewed and accepted as is: only Trulle Tech
-- holds the Master login, and opening a dealer from the Master screens is still logged.

-- S6 -------------------------------------------------------------------------
create or replace function public.subscription_status(p_dealer_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    -- A signed-in user asking about another dealer learns nothing: it reads as suspended.
    when auth.uid() is not null and not public.is_master()
         and p_dealer_id is distinct from public.my_dealer_id() then 'suspended'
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

-- S5 -------------------------------------------------------------------------
drop policy profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (
    (id = auth.uid() and active and deleted_at is null)
    or public.is_master()
    or (public.is_admin() and dealer_id = public.my_dealer_id() and public.dealer_access(dealer_id) = 'full')
  );

-- S8 -------------------------------------------------------------------------
revoke execute on function public.check_retail_active() from public, anon, authenticated;

-- S4 -------------------------------------------------------------------------
-- Ends every session of a login (refresh tokens go with them), so other devices are signed out
-- when their current access token runs out (within the hour). A disabled login is cut off at once
-- by the database rules, as before.
create or replace function public.end_user_sessions(p_user_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  delete from auth.sessions where user_id = p_user_id;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.end_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.end_user_sessions(uuid) to service_role;
