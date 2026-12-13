-- Chat alerts go to the store owner and admin staff only.
-- Riders do not receive them, and the rider app is not pinged.
-- Run 0026, 0027, and 0028 first.
-- Run this whole file in the Supabase SQL Editor.

create or replace function public.support_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_thread public.support_threads%rowtype;
  v_preview text;
  v_reply text;
  v_customer_messages int;
  v_recent_staff boolean;
begin
  select * into v_thread from public.support_threads where id = new.thread_id;
  v_preview := left(trim(new.body), 180);

  update public.support_threads
  set
    last_body = v_preview,
    last_sender = new.sender,
    last_message_at = new.created_at,
    status = 'open',
    admin_unread = admin_unread + case when new.sender = 'customer' then 1 else 0 end,
    customer_unread = customer_unread + case when new.sender in ('admin', 'system') then 1 else 0 end
  where id = new.thread_id;

  if new.sender = 'customer' then
    -- No data.app = seller, so this row does not push to the rider app.
    insert into public.notifications (recipient_id, kind, title, body, data)
    select
      p.user_id,
      'support_chat',
      'New support message',
      coalesce(v_thread.visitor_name, 'A visitor') || ': ' || v_preview,
      jsonb_build_object('threadId', new.thread_id, 'source', v_thread.source)
    from public.profiles p
    left join auth.users u on u.id = p.user_id
    where p.role = 'seller'
      and coalesce(p.seller_join_status, 'approved') = 'approved'
      and coalesce(u.raw_user_meta_data->>'signup_channel', '') <> 'rider'
      and (
        coalesce(p.seller_team_role, 'owner') = 'owner'
        or coalesce(u.raw_user_meta_data->>'signup_channel', '') = 'admin'
      );

    select exists (
      select 1
      from public.support_messages
      where thread_id = new.thread_id
        and id <> new.id
        and (
          (sender = 'admin' and created_at > now() - interval '30 minutes')
          or (sender = 'system' and created_at > now() - interval '30 minutes')
        )
    )
    into v_recent_staff;

    if not v_recent_staff then
      v_reply := public.support_match_faq(new.body);
      if v_reply is null then
        select count(*)::int
        into v_customer_messages
        from public.support_messages
        where thread_id = new.thread_id
          and sender = 'customer';

        if v_customer_messages <= 1 then
          v_reply := 'Good day! This is the WaterMarket team. Thank you for reaching out. Tell us how we can help with water refilling, ice, laundry, or a delivery, and a teammate will reply shortly.';
        else
          v_reply := 'Thank you for your message. The WaterMarket team will reply shortly.';
        end if;
      end if;

      insert into public.support_messages (thread_id, sender, body)
      values (new.thread_id, 'system', left(v_reply, 2000));
    end if;
  elsif v_thread.customer_id is not null then
    insert into public.notifications (recipient_id, kind, title, body, data)
    values (
      v_thread.customer_id,
      'support_chat',
      case when new.sender = 'system' then 'WaterMarket' else 'Support replied' end,
      v_preview,
      jsonb_build_object('app', 'customer', 'threadId', new.thread_id)
    );
  end if;

  return new;
end;
$$;

-- Remove chat alerts already sent to rider accounts.
delete from public.notifications n
using public.profiles p
left join auth.users u on u.id = p.user_id
where n.recipient_id = p.user_id
  and n.kind = 'support_chat'
  and (
    coalesce(u.raw_user_meta_data->>'signup_channel', '') = 'rider'
    or (
      p.seller_team_role = 'staff'
      and coalesce(u.raw_user_meta_data->>'signup_channel', '') <> 'admin'
    )
  );
