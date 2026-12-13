-- When an order is cancelled, notify the store owner, every approved admin,
-- and every rider on that store. Includes the optional cancel reason.
-- Run this file by itself in the Supabase SQL Editor.
-- Run 0024_order_cancel_reason.sql first if you have not already.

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
