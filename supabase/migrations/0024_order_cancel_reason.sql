-- Optional reason when a customer or the store cancels an order.
-- The customer is notified, and so is every admin and rider on the store.
-- Run this file by itself in the Supabase SQL Editor.
-- If you already ran an older copy of this file, also run 0025_cancel_notify_admin_rider.sql.

alter table public.orders
  add column if not exists cancel_reason text;

create or replace function public.notify_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_status_label text;
  v_reason text;
  v_customer_body text;
  v_seller_body text;
begin
  if new.status is distinct from old.status then
    v_status_label := replace(new.status::text, '_', ' ');
    v_reason := nullif(trim(coalesce(new.cancel_reason, '')), '');

    if new.status = 'cancelled' then
      v_customer_body := 'Your order was cancelled.';
      if auth.uid() is not distinct from new.customer_id then
        v_seller_body := coalesce(new.customer_name, 'A customer') || ' cancelled their order.';
      else
        v_seller_body := coalesce(new.customer_name, 'Customer') || '''s order was cancelled.';
      end if;
      if v_reason is not null then
        v_customer_body := v_customer_body || ' Reason: ' || v_reason;
        v_seller_body := v_seller_body || ' Reason: ' || v_reason;
      end if;
    else
      v_customer_body := 'Your order is now ' || v_status_label || '.';
      v_seller_body := coalesce(new.customer_name, 'Customer') || '''s order is now ' || v_status_label || '.';
    end if;

    if new.customer_id is not null then
      insert into public.notifications(recipient_id, order_id, kind, title, body, data)
      values (
        new.customer_id,
        new.id,
        'order_status',
        case when new.status = 'cancelled' then 'Order cancelled' else 'Order update' end,
        v_customer_body,
        jsonb_build_object(
          'orderId', new.id,
          'app', 'customer',
          'status', new.status::text,
          'cancelReason', v_reason
        )
      );
    end if;

    if new.seller_id is not null then
      insert into public.notifications(recipient_id, order_id, kind, title, body, data)
      values (
        new.seller_id,
        new.id,
        'order_activity',
        'Order ' || v_status_label,
        v_seller_body,
        jsonb_build_object(
          'orderId', new.id,
          'app', 'seller',
          'status', new.status::text,
          'customerName', new.customer_name,
          'cancelReason', v_reason
        )
      );

      -- Owner is notified above. Staff admins and riders share the store and
      -- read their own inbox, so a customer cancel has to be copied to them.
      if new.status = 'cancelled' then
        insert into public.notifications(recipient_id, order_id, kind, title, body, data)
        select
          p.user_id,
          new.id,
          'order_activity',
          'Order cancelled',
          v_seller_body,
          jsonb_build_object(
            'orderId', new.id,
            'app', 'seller',
            'status', new.status::text,
            'customerName', new.customer_name,
            'cancelReason', v_reason
          )
        from public.profiles p
        where p.user_id is distinct from new.seller_id
          and p.user_id is distinct from new.customer_id
          and p.role = 'seller'
          and coalesce(p.seller_join_status, 'approved') = 'approved'
          and public.seller_business_id(p.user_id) = new.seller_id;
      end if;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.cancel_customer_order(p_order_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_customer uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to cancel an order.';
  end if;

  select status::text, customer_id
  into v_status, v_customer
  from public.orders
  where id = p_order_id;

  if v_customer is null or v_customer <> auth.uid() then
    raise exception 'Order not found.';
  end if;

  if v_status in ('delivered', 'cancelled') then
    raise exception 'This order can no longer be cancelled.';
  end if;

  update public.orders
  set
    status = 'cancelled',
    cancel_reason = nullif(trim(coalesce(p_reason, '')), '')
  where id = p_order_id;
end;
$$;

revoke all on function public.cancel_customer_order(uuid, text) from public;
grant execute on function public.cancel_customer_order(uuid, text) to authenticated;
grant execute on function public.cancel_customer_order(uuid, text) to service_role;
