-- Friends and notifications.
--
-- * friendships: one row per pair of collectors: a pending request, a
--   friendship, or a declined request. Only the two people see it, and the
--   person who was declined is not told. Writes go through
--   send_friend_request, respond_to_friend_request and remove_friend.
-- * notifications: what happened to a user, filled in by triggers (friend
--   requests and acceptances, trade offers and their answers, binders shared
--   with them). Users read their own; mark_notifications_read marks them seen.

-- ---------------------------------------------------------------------------
-- Friendships
-- ---------------------------------------------------------------------------

create table public.friendships (
  -- The pair, smaller id first, so each pair has one row.
  user_a       uuid not null references public.profiles (id) on delete cascade,
  user_b       uuid not null references public.profiles (id) on delete cascade,
  requested_by uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  primary key (user_a, user_b),
  check (user_a < user_b),
  check (requested_by in (user_a, user_b)),
  check ((status = 'pending') = (responded_at is null))
);

create index friendships_user_b_idx on public.friendships (user_b);
create index friendships_requested_by_idx on public.friendships (requested_by);

alter table public.friendships enable row level security;

create policy "Both people see their friendship" on public.friendships
  for select to authenticated
  using (
    (user_a = (select auth.uid()) or user_b = (select auth.uid()))
    and (status <> 'declined' or requested_by <> (select auth.uid()))
  );

revoke all on public.friendships from anon, authenticated;
grant select on public.friendships to authenticated;
grant select, insert, update, delete on public.friendships to service_role;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  -- Who did it.
  actor_id   uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('friend_request', 'friend_accepted', 'trade_offer', 'trade_accepted',
                                           'trade_declined', 'trade_cancelled', 'binder_shared')),
  trade_id   uuid references public.trades (id) on delete cascade,
  binder_id  uuid references public.binders (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at    timestamptz,
  check ((kind like 'trade\_%') = (trade_id is not null)),
  check ((kind = 'binder_shared') = (binder_id is not null)),
  check (user_id <> actor_id)
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_actor_idx on public.notifications (actor_id);
create index notifications_trade_idx on public.notifications (trade_id) where trade_id is not null;
create index notifications_binder_idx on public.notifications (binder_id) where binder_id is not null;

alter table public.notifications enable row level security;

create policy "Users see their notifications" on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant select, insert, update, delete on public.notifications to service_role;

-- Everything up to and including p_until is seen (later ones stay new).
create function public.mark_notifications_read(p_until timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications n
     set read_at = now()
   where n.user_id = (select auth.uid()) and n.read_at is null and n.created_at <= p_until;
$$;

-- ---------------------------------------------------------------------------
-- Friend requests
-- ---------------------------------------------------------------------------

-- Accepts a pending request: shared by answering it and by asking back.
create function private.accept_friendship(p_me uuid, p_requester uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.friendships f
     set status = 'accepted', responded_at = now()
   where f.user_a = least(p_me, p_requester) and f.user_b = greatest(p_me, p_requester);
  -- The request is dealt with.
  update public.notifications n set read_at = now()
   where n.user_id = p_me and n.actor_id = p_requester and n.kind = 'friend_request' and n.read_at is null;
  insert into public.notifications (user_id, actor_id, kind) values (p_requester, p_me, 'friend_accepted');
end;
$$;

-- Asks someone to be friends. If they already asked, that makes you friends.
-- Returns 'pending' or 'accepted'.
create function public.send_friend_request(p_user uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me  uuid := auth.uid();
  pair public.friendships;
begin
  if me is null then
    raise exception 'Sign in to add friends.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = me) then
    raise exception 'Pick a username before adding friends.' using errcode = '42501';
  end if;
  if p_user is null or p_user = me or not exists (select 1 from public.profiles p where p.id = p_user) then
    raise exception 'That collector can''t be added.' using errcode = '23514';
  end if;
  if (select count(*) from public.friendships f where f.requested_by = me and f.status = 'pending') >= 50 then
    raise exception 'You have 50 requests waiting. Cancel some before sending more.' using errcode = '23514';
  end if;

  insert into public.friendships (user_a, user_b, requested_by)
  values (least(me, p_user), greatest(me, p_user), me)
  on conflict (user_a, user_b) do nothing
  returning * into pair;
  if found then
    insert into public.notifications (user_id, actor_id, kind) values (p_user, me, 'friend_request');
    return 'pending';
  end if;

  select * into pair from public.friendships f
   where f.user_a = least(me, p_user) and f.user_b = greatest(me, p_user)
     for update;
  if not found then
    raise exception 'Something changed. Please try again.' using errcode = '23514';
  end if;
  if pair.status = 'accepted' then
    return 'accepted';
  end if;
  if pair.status = 'pending' then
    if pair.requested_by = me then
      return 'pending';
    end if;
    perform private.accept_friendship(me, p_user);
    return 'accepted';
  end if;

  -- Declined: whoever declined may ask at any time; the other waits 30 days.
  if pair.requested_by = me and pair.responded_at > now() - interval '30 days' then
    raise exception 'You can''t send this collector a request right now.' using errcode = '23514';
  end if;
  update public.friendships f
     set status = 'pending', requested_by = me, created_at = now(), responded_at = null
   where f.user_a = pair.user_a and f.user_b = pair.user_b;
  insert into public.notifications (user_id, actor_id, kind) values (p_user, me, 'friend_request');
  return 'pending';
end;
$$;

-- Accepts or declines a request someone sent you.
create function public.respond_to_friend_request(p_user uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in to answer requests.' using errcode = '42501';
  end if;
  perform 1 from public.friendships f
   where f.user_a = least(me, p_user) and f.user_b = greatest(me, p_user)
     and f.status = 'pending' and f.requested_by = p_user and p_user <> me
     for update;
  if not found then
    raise exception 'This request is no longer there.' using errcode = '23514';
  end if;

  if coalesce(p_accept, false) then
    perform private.accept_friendship(me, p_user);
  else
    update public.friendships f
       set status = 'declined', responded_at = now()
     where f.user_a = least(me, p_user) and f.user_b = greatest(me, p_user);
    delete from public.notifications n
     where n.user_id = me and n.actor_id = p_user and n.kind = 'friend_request';
  end if;
end;
$$;

-- Ends a friendship, or takes back a request you sent.
create function public.remove_friend(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in to manage friends.' using errcode = '42501';
  end if;
  delete from public.friendships f
   where f.user_a = least(me, p_user) and f.user_b = greatest(me, p_user)
     and (f.status = 'accepted' or (f.status = 'pending' and f.requested_by = me));
  if found then
    delete from public.notifications n
     where n.kind in ('friend_request', 'friend_accepted')
       and ((n.user_id = me and n.actor_id = p_user) or (n.user_id = p_user and n.actor_id = me));
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Notifications about trades and shared binders
-- ---------------------------------------------------------------------------

create function private.notify_trade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, actor_id, kind, trade_id)
    values (new.recipient_id, new.sender_id, 'trade_offer', new.id);
  elsif old.status = 'pending' and new.status = 'cancelled' then
    insert into public.notifications (user_id, actor_id, kind, trade_id)
    values (new.recipient_id, new.sender_id, 'trade_cancelled', new.id);
  elsif old.status = 'pending' and new.status in ('accepted', 'declined') then
    insert into public.notifications (user_id, actor_id, kind, trade_id)
    values (new.sender_id, new.recipient_id, 'trade_' || new.status, new.id);
  end if;
  if tg_op = 'UPDATE' and old.status = 'pending' and new.status <> 'pending' then
    -- The offer itself needs nothing more from its recipient.
    update public.notifications n set read_at = now()
     where n.trade_id = new.id and n.kind = 'trade_offer' and n.read_at is null;
  end if;
  return null;
end;
$$;

create trigger trades_notify_offer after insert on public.trades
  for each row execute function private.notify_trade();
create trigger trades_notify_answer after update of status on public.trades
  for each row execute function private.notify_trade();

create function private.notify_binder_share()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, actor_id, kind, binder_id)
    select new.user_id, b.owner_id, 'binder_shared', b.id
      from public.binders b
      join public.profiles p on p.id = b.owner_id
     where b.id = new.binder_id and b.owner_id <> new.user_id;
  else
    delete from public.notifications n
     where n.user_id = old.user_id and n.binder_id = old.binder_id and n.kind = 'binder_shared';
  end if;
  return null;
end;
$$;

create trigger binder_shares_notify after insert or delete on public.binder_shares
  for each row execute function private.notify_binder_share();

revoke execute on function private.accept_friendship(uuid, uuid), private.notify_trade(), private.notify_binder_share()
  from public, anon, authenticated;
revoke execute on function public.send_friend_request(uuid), public.respond_to_friend_request(uuid, boolean),
  public.remove_friend(uuid), public.mark_notifications_read(timestamptz) from public, anon;
grant execute on function public.send_friend_request(uuid), public.respond_to_friend_request(uuid, boolean),
  public.remove_friend(uuid), public.mark_notifications_read(timestamptz) to authenticated;
