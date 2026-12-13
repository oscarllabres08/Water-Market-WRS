-- Instant reply for customer support chats.
-- A published FAQ answer is sent when the question matches, in English or Tagalog.
-- Otherwise the customer gets a short greeting from the WaterMarket team.
-- Run 0026_support_chat.sql first if you have not already.
-- Run this whole file again in the Supabase SQL Editor if you already ran an older copy.

do $$
declare
  v_name text;
begin
  for v_name in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.support_messages'::regclass
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%sender%'
  loop
    execute format('alter table public.support_messages drop constraint %I', v_name);
  end loop;
end $$;

alter table public.support_messages
  add constraint support_messages_sender_check
  check (sender in ('customer', 'admin', 'system'));

create or replace function public.support_match_faq(p_body text)
returns text
language plpgsql
stable
security definer
set search_path = public
set row_security = off
as $$
declare
  v_norm text;
  v_faq record;
  v_question text;
  v_words text[];
  v_message_words text[];
  v_word text;
  v_hits int;
  v_important int;
  v_score numeric;
  v_best numeric := 0;
  v_answer text;
begin
  v_norm := trim(regexp_replace(lower(coalesce(p_body, '')), '[^a-z0-9 ]', ' ', 'g'));
  v_norm := trim(regexp_replace(v_norm, '\s+', ' ', 'g'));
  if v_norm = '' then
    return null;
  end if;
  if v_norm ~ '^(hi|hello|hey|kamusta|kumusta|musta|good day|good morning|good afternoon|good evening|magandang umaga|magandang hapon|magandang gabi)( po| there| team)?$' then
    return null;
  end if;

  v_norm := ' ' || v_norm || ' ';
  v_norm := replace(v_norm, ' paano ', ' how ');
  v_norm := replace(v_norm, ' pano ', ' how ');
  v_norm := replace(v_norm, ' nasaan ', ' where ');
  v_norm := replace(v_norm, ' saan ', ' where ');
  v_norm := replace(v_norm, ' tubig ', ' water ');
  v_norm := replace(v_norm, ' yelo ', ' ice ');
  v_norm := replace(v_norm, ' labada ', ' laundry ');
  v_norm := replace(v_norm, ' kanselahin ', ' cancel ');
  v_norm := replace(v_norm, ' ikansel ', ' cancel ');
  v_norm := replace(v_norm, ' magdownload ', ' download ');
  v_norm := replace(v_norm, ' idownload ', ' download ');
  v_norm := replace(v_norm, ' application ', ' app ');
  v_norm := trim(regexp_replace(v_norm, '\s+', ' ', 'g'));

  v_message_words := regexp_split_to_array(v_norm, ' ');

  for v_faq in
    select question, answer
    from public.support_faqs
    where is_published
  loop
    v_question := trim(regexp_replace(lower(v_faq.question), '[^a-z0-9 ]', ' ', 'g'));
    v_question := trim(regexp_replace(v_question, '\s+', ' ', 'g'));
    v_question := ' ' || v_question || ' ';
    v_question := replace(v_question, ' paano ', ' how ');
    v_question := replace(v_question, ' pano ', ' how ');
    v_question := replace(v_question, ' nasaan ', ' where ');
    v_question := replace(v_question, ' saan ', ' where ');
    v_question := replace(v_question, ' tubig ', ' water ');
    v_question := replace(v_question, ' yelo ', ' ice ');
    v_question := replace(v_question, ' labada ', ' laundry ');
    v_question := replace(v_question, ' kanselahin ', ' cancel ');
    v_question := replace(v_question, ' ikansel ', ' cancel ');
    v_question := replace(v_question, ' magdownload ', ' download ');
    v_question := replace(v_question, ' idownload ', ' download ');
    v_question := replace(v_question, ' application ', ' app ');
    v_question := trim(regexp_replace(v_question, '\s+', ' ', 'g'));
    if v_question = '' then
      continue;
    end if;

    if v_norm = v_question then
      v_score := 1;
    elsif char_length(v_question) >= 12 and position(v_question in v_norm) > 0 then
      v_score := 0.92;
    elsif char_length(v_norm) >= 12 and position(v_norm in v_question) > 0 then
      v_score := 0.85;
    else
      v_words := regexp_split_to_array(v_question, ' ');
      v_hits := 0;
      v_important := 0;
      foreach v_word in array v_words loop
        if char_length(v_word) >= 3
          and v_word not in (
            'how', 'the', 'do', 'to', 'for', 'and', 'ng', 'mag', 'ang', 'mga', 'sa', 'ba', 'po',
            'na', 'opo', 'naman', 'can', 'what', 'is', 'it', 'an', 'of', 'my', 'me', 'you', 'your',
            'our', 'we', 'from', 'with', 'this', 'that', 'please', 'pls', 'ko', 'mo', 'yung', 'ung'
          )
        then
          v_important := v_important + 1;
          if v_word = any (v_message_words) then
            v_hits := v_hits + 1;
          end if;
        end if;
      end loop;
      v_score := case
        when v_important > 0 and v_hits = v_important then 0.95
        when v_important = 0 or v_hits = 0 then 0
        else v_hits::numeric / v_important
      end;
    end if;

    if v_score >= 0.6 and v_score > v_best then
      v_best := v_score;
      v_answer := v_faq.answer;
    end if;
  end loop;

  return v_answer;
end;
$$;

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
