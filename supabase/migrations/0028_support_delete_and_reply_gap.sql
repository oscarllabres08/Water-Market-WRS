-- Delete a support conversation, and stop repeating the instant reply.
-- The system replies once, then waits. Another instant reply is sent only when
-- 30 minutes have passed with no message from live staff and no earlier instant reply.
-- Run 0026_support_chat.sql and 0027_support_auto_reply.sql first.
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
    insert into public.notifications (recipient_id, kind, title, body, data)
    select
      p.user_id,
      'support_chat',
      'New support message',
      coalesce(v_thread.visitor_name, 'A visitor') || ': ' || v_preview,
      jsonb_build_object('app', 'seller', 'threadId', new.thread_id, 'source', v_thread.source)
    from public.profiles p
    left join auth.users u on u.id = p.user_id
    where p.role = 'seller'
      and coalesce(p.seller_join_status, 'approved') = 'approved'
      and (
        coalesce(p.seller_team_role, 'owner') = 'owner'
        or p.seller_team_role is null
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

create or replace function public.support_delete_thread(p_thread_id uuid)
returns void
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
begin
  if p_thread_id is null then
    return;
  end if;

  delete from public.notifications
  where kind = 'support_chat'
    and coalesce(data->>'threadId', '') = p_thread_id::text;

  delete from public.support_threads
  where id = p_thread_id;
end;
$$;

create or replace function public.support_guest_delete(p_key text)
returns void
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_thread uuid;
begin
  if p_key is null or p_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    return;
  end if;

  select id into v_thread
  from public.support_threads
  where guest_key = p_key;

  if v_thread is null then
    return;
  end if;

  perform public.support_delete_thread(v_thread);
end;
$$;

create or replace function public.support_app_delete()
returns void
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
  v_thread uuid;
begin
  if v_uid is null then
    raise exception 'Sign in to delete this conversation.';
  end if;

  select id into v_thread
  from public.support_threads
  where customer_id = v_uid;

  if v_thread is null then
    return;
  end if;

  perform public.support_delete_thread(v_thread);
end;
$$;

create or replace function public.support_admin_delete(p_thread_id uuid)
returns void
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
begin
  if not public.is_seller(auth.uid()) then
    raise exception 'Only the station can delete a conversation.';
  end if;
  if p_thread_id is null then
    return;
  end if;
  if not exists (select 1 from public.support_threads where id = p_thread_id) then
    return;
  end if;

  perform public.support_delete_thread(p_thread_id);
end;
$$;

revoke all on function public.support_delete_thread(uuid) from public;
revoke all on function public.support_guest_delete(text) from public;
revoke all on function public.support_app_delete() from public;
revoke all on function public.support_admin_delete(uuid) from public;

grant execute on function public.support_delete_thread(uuid) to service_role;
grant execute on function public.support_guest_delete(text) to anon, authenticated, service_role;
grant execute on function public.support_app_delete() to authenticated, service_role;
grant execute on function public.support_admin_delete(uuid) to authenticated, service_role;
