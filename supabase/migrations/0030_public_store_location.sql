-- Save the station pin from Admin Settings, and let the public contact page read that same pin.
-- Any approved store owner or admin staff can save it. The row updated is the store account.
-- Run this file in the Supabase SQL Editor, then tap Use current location again.

create or replace function public.seller_save_store_location(
  p_latitude double precision,
  p_longitude double precision,
  p_address text
)
returns jsonb
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_business uuid := public.seller_business_id(auth.uid());
  v_address text := nullif(left(trim(coalesce(p_address, '')), 240), '');
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'message', 'Sign in to save the store location.');
  end if;
  if v_business is null then
    return jsonb_build_object('ok', false, 'message', 'This account cannot update the store.');
  end if;
  if not exists (
    select 1
    from public.profiles p
    left join auth.users u on u.id = p.user_id
    where p.user_id = auth.uid()
      and p.role = 'seller'
      and coalesce(p.seller_join_status, 'approved') = 'approved'
      and (
        coalesce(p.seller_team_role, 'owner') = 'owner'
        or (
          p.seller_team_role = 'staff'
          and coalesce(u.raw_user_meta_data->>'signup_channel', '') = 'admin'
        )
      )
  ) then
    return jsonb_build_object('ok', false, 'message', 'Only the station can save the store location.');
  end if;
  if p_latitude is null or p_longitude is null or p_latitude = 0 or p_longitude = 0 then
    return jsonb_build_object('ok', false, 'message', 'Location is missing.');
  end if;

  update public.profiles
  set
    latitude = p_latitude,
    longitude = p_longitude,
    store_address = v_address,
    updated_at = now()
  where user_id = v_business
    and role = 'seller';

  if not found then
    return jsonb_build_object('ok', false, 'message', 'Store profile was not found.');
  end if;

  return jsonb_build_object(
    'ok', true,
    'latitude', p_latitude,
    'longitude', p_longitude,
    'store_address', v_address
  );
end;
$$;

create or replace function public.public_store_location()
returns jsonb
language sql
stable
security definer
set search_path = public
set row_security = off
as $$
  select jsonb_build_object(
    'latitude', p.latitude,
    'longitude', p.longitude,
    'store_address', p.store_address
  )
  from public.profiles p
  where p.user_id = (
    select o.user_id
    from public.profiles o
    where o.role = 'seller'
      and o.seller_team_role = 'owner'
      and coalesce(o.seller_join_status, 'approved') = 'approved'
    order by o.created_at asc
    limit 1
  );
$$;

revoke all on function public.seller_save_store_location(double precision, double precision, text) from public;
revoke all on function public.public_store_location() from public;

grant execute on function public.seller_save_store_location(double precision, double precision, text) to authenticated, service_role;
grant execute on function public.public_store_location() to anon, authenticated, service_role;
