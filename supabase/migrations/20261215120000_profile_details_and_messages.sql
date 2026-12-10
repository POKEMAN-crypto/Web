-- Profile details and messages between collectors.
--
-- * profiles: an optional bio, country (ISO 3166-1 alpha-2 code, shown as a
--   flag), profile picture and banner. All public, like the username.
-- * Storage bucket profile-images: public to read; each user may add and
--   remove files only in their own folder (<user id>/...). The app re-encodes
--   every upload as WebP on the server before storing it, and a profile can
--   only point at a file in its owner's folder.
-- * conversations / messages: one conversation per pair of users. Messages
--   are text, or trade events: sending an offer posts it into the pair's
--   conversation, and answering or withdrawing it posts that too, so offers
--   show up in the chat. Both tables are read-only to users (participants
--   only); writes go through send_message, mark_conversation_read and the
--   trade triggers.

-- ---------------------------------------------------------------------------
-- Profile details
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column bio         text check (bio is null or char_length(bio) between 1 and 300),
  add column country     text check (country is null or country ~ '^[A-Z]{2}$'),
  add column avatar_path text,
  add column banner_path text;

alter table public.profiles
  add constraint profiles_avatar_path_check
    check (avatar_path is null or avatar_path ~ ('^' || id::text || '/avatar-[a-z0-9]{8,40}\.webp$')),
  add constraint profiles_banner_path_check
    check (banner_path is null or banner_path ~ ('^' || id::text || '/banner-[a-z0-9]{8,40}\.webp$'));

grant select (bio, country, avatar_path, banner_path) on public.profiles to anon, authenticated;
grant update (bio, country, avatar_path, banner_path) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-images', 'profile-images', true, 1048576, array['image/webp'])
on conflict (id) do nothing;

create policy "Users add their profile images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users see their profile image files" on storage.objects
  for select to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users remove their profile images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Conversations and messages
-- ---------------------------------------------------------------------------

create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  -- The pair, smaller id first, so each pair has one conversation.
  user_a          uuid not null references public.profiles (id) on delete cascade,
  user_b          uuid not null references public.profiles (id) on delete cascade,
  created_at      timestamptz not null default now(),
  -- The latest message, for the inbox without reading every message.
  last_message_at timestamptz not null default now(),
  last_sender_id  uuid references public.profiles (id) on delete set null,
  last_kind       text,
  last_body       text,
  -- When each side last opened the conversation; newer messages are unread.
  user_a_read_at  timestamptz,
  user_b_read_at  timestamptz,
  check (user_a < user_b),
  unique (user_a, user_b)
);

create index conversations_user_b_idx on public.conversations (user_b, last_message_at desc);
create index conversations_user_a_idx on public.conversations (user_a, last_message_at desc);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id) on delete cascade,
  kind            text not null default 'text'
                  check (kind in ('text', 'trade_offer', 'trade_accepted', 'trade_declined', 'trade_cancelled')),
  body            text check (body is null or char_length(body) between 1 and 2000),
  trade_id        uuid references public.trades (id) on delete cascade,
  created_at      timestamptz not null default now(),
  check ((kind = 'text') = (body is not null)),
  check ((kind = 'text') = (trade_id is null))
);

create index messages_conversation_idx on public.messages (conversation_id, created_at desc);
create index messages_sender_idx on public.messages (sender_id, created_at desc);
create index messages_trade_idx on public.messages (trade_id) where trade_id is not null;

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

create policy "Participants see their conversations" on public.conversations
  for select to authenticated
  using (user_a = (select auth.uid()) or user_b = (select auth.uid()));

create policy "Participants see their messages" on public.messages
  for select to authenticated
  using (exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
  ));

revoke all on public.conversations, public.messages from anon, authenticated;
grant select on public.conversations, public.messages to authenticated;
grant select, insert, update, delete on public.conversations, public.messages to service_role;

-- The pair's conversation, made on first use.
create function private.conversation_for(p_one uuid, p_two uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  conv uuid;
begin
  insert into public.conversations (user_a, user_b)
  values (least(p_one, p_two), greatest(p_one, p_two))
  on conflict (user_a, user_b) do nothing;
  select c.id into conv from public.conversations c
   where c.user_a = least(p_one, p_two) and c.user_b = greatest(p_one, p_two);
  return conv;
end;
$$;

-- Adds a message and makes it the conversation's latest; the sender has read it.
create function private.post_message(p_conversation uuid, p_sender uuid, p_kind text, p_body text, p_trade uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  msg uuid;
begin
  insert into public.messages (conversation_id, sender_id, kind, body, trade_id)
  values (p_conversation, p_sender, p_kind, p_body, p_trade)
  returning id into msg;
  update public.conversations c
     set last_message_at = now(),
         last_sender_id  = p_sender,
         last_kind       = p_kind,
         last_body       = left(p_body, 140),
         user_a_read_at  = case when c.user_a = p_sender then now() else c.user_a_read_at end,
         user_b_read_at  = case when c.user_b = p_sender then now() else c.user_b_read_at end
   where c.id = p_conversation;
  return msg;
end;
$$;

create function public.send_message(p_recipient uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me   uuid := auth.uid();
  body text := btrim(coalesce(p_body, ''));
begin
  if me is null then
    raise exception 'Sign in to send messages' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = me) then
    raise exception 'Pick a username before sending messages' using errcode = '42501';
  end if;
  if p_recipient is null or p_recipient = me or not exists (select 1 from public.profiles p where p.id = p_recipient) then
    raise exception 'Unknown recipient' using errcode = '22023';
  end if;
  if char_length(body) < 1 or char_length(body) > 2000 then
    raise exception 'Messages are 1 to 2000 characters' using errcode = '22023';
  end if;
  -- A light brake on floods: 20 messages a minute.
  if (select count(*) from public.messages m
       where m.sender_id = me and m.kind = 'text' and m.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Too many messages; wait a moment' using errcode = 'P0001';
  end if;
  return private.post_message(private.conversation_for(me, p_recipient), me, 'text', body, null);
end;
$$;

create function public.mark_conversation_read(p_conversation uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.conversations c
     set user_a_read_at = case when c.user_a = (select auth.uid()) then now() else c.user_a_read_at end,
         user_b_read_at = case when c.user_b = (select auth.uid()) then now() else c.user_b_read_at end
   where c.id = p_conversation
     and (select auth.uid()) in (c.user_a, c.user_b);
$$;

-- Conversations with messages the signed-in user hasn't seen (for the header).
create function public.unread_conversation_count()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*)::integer from public.conversations c
   where (c.user_a = (select auth.uid()) and c.last_message_at > coalesce(c.user_a_read_at, '-infinity'))
      or (c.user_b = (select auth.uid()) and c.last_message_at > coalesce(c.user_b_read_at, '-infinity'));
$$;

-- Trade offers and their answers appear in the pair's conversation.
create function private.post_trade_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  conv uuid := private.conversation_for(new.sender_id, new.recipient_id);
begin
  if tg_op = 'INSERT' then
    perform private.post_message(conv, new.sender_id, 'trade_offer', null, new.id);
  elsif old.status = 'pending' and new.status <> 'pending' then
    perform private.post_message(
      conv,
      case when new.status = 'cancelled' then new.sender_id else new.recipient_id end,
      'trade_' || new.status,
      null,
      new.id);
  end if;
  return null;
end;
$$;

create trigger trades_post_offer after insert on public.trades
  for each row execute function private.post_trade_message();
create trigger trades_post_answer after update of status on public.trades
  for each row execute function private.post_trade_message();

revoke execute on function private.conversation_for(uuid, uuid), private.post_message(uuid, uuid, text, text, uuid),
  private.post_trade_message() from public, anon, authenticated;
revoke execute on function public.send_message(uuid, text), public.mark_conversation_read(uuid),
  public.unread_conversation_count() from public, anon;
grant execute on function public.send_message(uuid, text), public.mark_conversation_read(uuid),
  public.unread_conversation_count() to authenticated;

-- Trades from before this migration go into the conversations too, at the
-- time they happened, already read (they are on the Trades page).
do $$
declare
  t record;
  conv uuid;
begin
  for t in select * from public.trades order by created_at loop
    conv := private.conversation_for(t.sender_id, t.recipient_id);
    insert into public.messages (conversation_id, sender_id, kind, trade_id, created_at)
    values (conv, t.sender_id, 'trade_offer', t.id, t.created_at);
    if t.status <> 'pending' then
      insert into public.messages (conversation_id, sender_id, kind, trade_id, created_at)
      values (conv,
              case when t.status = 'cancelled' then t.sender_id else t.recipient_id end,
              'trade_' || t.status, t.id, coalesce(t.responded_at, t.created_at));
    end if;
  end loop;
  update public.conversations c
     set (last_message_at, last_sender_id, last_kind, last_body) =
         (select m.created_at, m.sender_id, m.kind, left(m.body, 140)
            from public.messages m where m.conversation_id = c.id
           order by m.created_at desc limit 1),
         user_a_read_at = now(),
         user_b_read_at = now();
end;
$$;
