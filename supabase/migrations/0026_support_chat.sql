-- Live support chat for the public website and the customer app.
-- Admins read and reply in WRS Management → Chat support.
-- Run this file by itself in the Supabase SQL Editor.

create table if not exists public.support_threads (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('website', 'app')),
  guest_key text unique,
  customer_id uuid unique references public.profiles(user_id) on delete cascade,
  visitor_name text not null,
  visitor_contact text,
  status text not null default 'open' check (status in ('open', 'closed')),
  last_body text,
  last_sender text,
  last_message_at timestamptz not null default now(),
  admin_unread integer not null default 0,
  customer_unread integer not null default 0,
  created_at timestamptz not null default now(),
  constraint support_threads_who check (
    (source = 'website' and guest_key is not null and customer_id is null)
    or (source = 'app' and customer_id is not null and guest_key is null)
  )
);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.support_threads(id) on delete cascade,
  sender text not null check (sender in ('customer', 'admin')),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.support_faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists support_messages_thread_idx
  on public.support_messages (thread_id, created_at);

create index if not exists support_threads_recent_idx
  on public.support_threads (last_message_at desc);

alter table public.support_threads enable row level security;
alter table public.support_messages enable row level security;
alter table public.support_faqs enable row level security;

drop policy if exists "support threads customer read" on public.support_threads;
create policy "support threads customer read"
  on public.support_threads for select to authenticated
  using (customer_id = auth.uid());

drop policy if exists "support threads customer update" on public.support_threads;
create policy "support threads customer update"
  on public.support_threads for update to authenticated
  using (customer_id = auth.uid())
  with check (customer_id = auth.uid());

drop policy if exists "support threads seller all" on public.support_threads;
create policy "support threads seller all"
  on public.support_threads for all to authenticated
  using (public.is_seller(auth.uid()))
  with check (public.is_seller(auth.uid()));

drop policy if exists "support messages customer read" on public.support_messages;
create policy "support messages customer read"
  on public.support_messages for select to authenticated
  using (
    exists (
      select 1 from public.support_threads t
      where t.id = thread_id and t.customer_id = auth.uid()
    )
  );

drop policy if exists "support messages customer insert" on public.support_messages;
create policy "support messages customer insert"
  on public.support_messages for insert to authenticated
  with check (
    sender = 'customer'
    and exists (
      select 1 from public.support_threads t
      where t.id = thread_id and t.customer_id = auth.uid()
    )
  );

drop policy if exists "support messages seller all" on public.support_messages;
create policy "support messages seller all"
  on public.support_messages for all to authenticated
  using (public.is_seller(auth.uid()))
  with check (public.is_seller(auth.uid()) and sender = 'admin');

drop policy if exists "support faqs read" on public.support_faqs;
create policy "support faqs read"
  on public.support_faqs for select to anon, authenticated
  using (is_published or public.is_seller(auth.uid()));

drop policy if exists "support faqs seller write" on public.support_faqs;
create policy "support faqs seller write"
  on public.support_faqs for all to authenticated
  using (public.is_seller(auth.uid()))
  with check (public.is_seller(auth.uid()));

grant select, update on public.support_threads to authenticated;
grant select, insert on public.support_messages to authenticated;
grant select, insert, update, delete on public.support_threads to authenticated;
grant select, insert, update, delete on public.support_messages to authenticated;
grant select on public.support_faqs to anon, authenticated;
grant select, insert, update, delete on public.support_faqs to authenticated;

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
    customer_unread = customer_unread + case when new.sender = 'admin' then 1 else 0 end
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
  elsif v_thread.customer_id is not null then
    insert into public.notifications (recipient_id, kind, title, body, data)
    values (
      v_thread.customer_id,
      'support_chat',
      'Support replied',
      v_preview,
      jsonb_build_object('app', 'customer', 'threadId', new.thread_id)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists support_messages_notify on public.support_messages;
create trigger support_messages_notify
  after insert on public.support_messages
  for each row execute function public.support_on_message();

create or replace function public.support_guest_send(
  p_key text,
  p_name text,
  p_contact text,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_name text := left(trim(coalesce(p_name, '')), 80);
  v_contact text := nullif(left(trim(coalesce(p_contact, '')), 40), '');
  v_body text := trim(coalesce(p_body, ''));
  v_thread uuid;
  v_recent int;
  v_message public.support_messages%rowtype;
begin
  if p_key is null or p_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception 'Start the chat again.';
  end if;
  if v_name = '' then
    raise exception 'Add your name so the station knows who is writing.';
  end if;
  if v_body = '' or char_length(v_body) > 2000 then
    raise exception 'Write a message up to 2000 characters.';
  end if;

  insert into public.support_threads (source, guest_key, visitor_name, visitor_contact)
  values ('website', p_key, v_name, v_contact)
  on conflict (guest_key) do update
    set
      visitor_name = excluded.visitor_name,
      visitor_contact = coalesce(excluded.visitor_contact, public.support_threads.visitor_contact)
  returning id into v_thread;

  select count(*)::int into v_recent
  from public.support_messages
  where thread_id = v_thread
    and sender = 'customer'
    and created_at > now() - interval '10 minutes';

  if v_recent >= 40 then
    raise exception 'Too many messages. Try again in a few minutes.';
  end if;

  if exists (
    select 1 from public.support_messages
    where thread_id = v_thread
      and sender = 'customer'
      and created_at > now() - interval '1 second'
  ) then
    raise exception 'Wait a moment, then send again.';
  end if;

  insert into public.support_messages (thread_id, sender, body)
  values (v_thread, 'customer', v_body)
  returning * into v_message;

  return jsonb_build_object(
    'thread_id', v_thread,
    'id', v_message.id,
    'sender', v_message.sender,
    'body', v_message.body,
    'created_at', v_message.created_at
  );
end;
$$;

create or replace function public.support_guest_messages(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_thread public.support_threads%rowtype;
begin
  if p_key is null or p_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    return jsonb_build_object('thread', null, 'messages', '[]'::jsonb);
  end if;

  select * into v_thread from public.support_threads where guest_key = p_key;
  if not found then
    return jsonb_build_object('thread', null, 'messages', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'thread', jsonb_build_object(
      'id', v_thread.id,
      'visitor_name', v_thread.visitor_name,
      'visitor_contact', v_thread.visitor_contact,
      'customer_unread', v_thread.customer_unread,
      'status', v_thread.status
    ),
    'messages', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', m.id,
            'sender', m.sender,
            'body', m.body,
            'created_at', m.created_at
          )
          order by m.created_at
        )
        from public.support_messages m
        where m.thread_id = v_thread.id
      ),
      '[]'::jsonb
    )
  );
end;
$$;

create or replace function public.support_guest_mark_read(p_key text)
returns void
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
begin
  if p_key is null then
    return;
  end if;
  update public.support_threads
  set customer_unread = 0
  where guest_key = p_key;
end;
$$;

create or replace function public.support_app_send(p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_uid uuid := auth.uid();
  v_body text := trim(coalesce(p_body, ''));
  v_name text;
  v_phone text;
  v_thread uuid;
  v_recent int;
  v_message public.support_messages%rowtype;
begin
  if v_uid is null then
    raise exception 'Sign in to chat with the station.';
  end if;
  if not exists (
    select 1 from public.profiles
    where user_id = v_uid and role = 'customer'
  ) then
    raise exception 'Chat is for customer accounts.';
  end if;
  if v_body = '' or char_length(v_body) > 2000 then
    raise exception 'Write a message up to 2000 characters.';
  end if;

  select
    coalesce(nullif(trim(display_name), ''), 'Customer'),
    nullif(trim(phone), '')
  into v_name, v_phone
  from public.profiles
  where user_id = v_uid;

  insert into public.support_threads (source, customer_id, visitor_name, visitor_contact)
  values ('app', v_uid, coalesce(v_name, 'Customer'), v_phone)
  on conflict (customer_id) do update
    set
      visitor_name = excluded.visitor_name,
      visitor_contact = coalesce(excluded.visitor_contact, public.support_threads.visitor_contact)
  returning id into v_thread;

  select count(*)::int into v_recent
  from public.support_messages
  where thread_id = v_thread
    and sender = 'customer'
    and created_at > now() - interval '10 minutes';

  if v_recent >= 40 then
    raise exception 'Too many messages. Try again in a few minutes.';
  end if;

  insert into public.support_messages (thread_id, sender, body)
  values (v_thread, 'customer', v_body)
  returning * into v_message;

  return jsonb_build_object(
    'thread_id', v_thread,
    'id', v_message.id,
    'sender', v_message.sender,
    'body', v_message.body,
    'created_at', v_message.created_at
  );
end;
$$;

revoke all on function public.support_guest_send(text, text, text, text) from public;
revoke all on function public.support_guest_messages(text) from public;
revoke all on function public.support_guest_mark_read(text) from public;
revoke all on function public.support_app_send(text) from public;

grant execute on function public.support_guest_send(text, text, text, text) to anon, authenticated, service_role;
grant execute on function public.support_guest_messages(text) to anon, authenticated, service_role;
grant execute on function public.support_guest_mark_read(text) to anon, authenticated, service_role;
grant execute on function public.support_app_send(text) to authenticated, service_role;

insert into public.support_faqs (question, answer, sort_order)
select question, answer, sort_order
from (
  values
    (
      'How do I order water?',
      'Download the WaterMarket customer app from the Water page, or call the station and we will take the order.',
      1
    ),
    (
      'How do I order ice or book laundry?',
      'Open Ice or Laundry on this website, choose what you need, and tell us where to bring it.',
      2
    ),
    (
      'Where is the station?',
      'Ilang-Ilang Road, Andagao, Kalibo, Aklan. We are open Monday to Saturday, 7 AM to 7 PM, and Sunday, 8 AM to 5 PM.',
      3
    ),
    (
      'Can I cancel an order?',
      'Yes. Open My Orders in the customer app and cancel before it is delivered. Add a reason if you want the station to see why.',
      4
    )
) as seed(question, answer, sort_order)
where not exists (select 1 from public.support_faqs);

do $$
begin
  alter publication supabase_realtime add table public.support_threads;
exception
  when duplicate_object then null;
  when others then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.support_messages;
exception
  when duplicate_object then null;
  when others then null;
end $$;
