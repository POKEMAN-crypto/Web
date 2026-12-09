-- Trades between collectors.
--
-- A trade offer is sent by one user to another. It lists cards the sender
-- gives (from their own binders) and cards they ask for (from the recipient's
-- binders they can see: public or shared with them). Either side may be
-- empty, not both. When the recipient accepts, every card moves at once:
-- the sender's cards into a binder the recipient picks, the recipient's
-- cards into the binder the sender picked when offering. Each card keeps its
-- condition, version and sleeve.
--
-- Items are snapshots of pockets. Accepting re-checks that each pocket still
-- holds that exact card with its owner; if anything moved, nothing happens.
--
-- Tables are read-only to users (sender and recipient see their trades);
-- all changes go through create_trade, respond_to_trade and cancel_trade.

create table public.trades (
  id               uuid primary key default gen_random_uuid(),
  sender_id        uuid not null references public.profiles (id) on delete cascade,
  recipient_id     uuid not null references public.profiles (id) on delete cascade,
  -- Where the cards the sender asked for go. Required when they asked for any.
  sender_binder_id uuid references public.binders (id) on delete set null,
  status           text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at       timestamptz not null default now(),
  responded_at     timestamptz,
  check (sender_id <> recipient_id)
);

create index trades_recipient_idx on public.trades (recipient_id, created_at desc);
create index trades_sender_idx on public.trades (sender_id, created_at desc);

create table public.trade_items (
  trade_id    uuid not null references public.trades (id) on delete cascade,
  position    smallint not null check (position between 0 and 39),
  -- true: the sender gives it; false: the sender asks for it.
  from_sender boolean not null,
  binder_id   uuid references public.binders (id) on delete set null,
  page        smallint not null,
  slot        smallint not null,
  card_id     text not null references public.cards (id) on delete restrict,
  condition   text not null,
  variant     text not null,
  sleeve      text not null,
  primary key (trade_id, position)
);

create index trade_items_card_idx on public.trade_items (card_id);

alter table public.trades enable row level security;
alter table public.trade_items enable row level security;

create policy "Traders see their trades" on public.trades
  for select to authenticated
  using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create policy "Traders see their trade cards" on public.trade_items
  for select to authenticated
  using (exists (
    select 1 from public.trades t
    where t.id = trade_id and (t.sender_id = (select auth.uid()) or t.recipient_id = (select auth.uid()))
  ));

revoke all on public.trades, public.trade_items from anon, authenticated;
grant select on public.trades, public.trade_items to authenticated;
grant select, insert, update, delete on public.trades, public.trade_items to service_role;

-- ---------------------------------------------------------------------------
-- Sending an offer
-- ---------------------------------------------------------------------------

-- p_offer / p_request: JSON arrays of pockets, [{"binder_id": "...", "page": 0, "slot": 3}, ...].
create function public.create_trade(p_recipient uuid, p_offer jsonb, p_request jsonb, p_receive_binder uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me        uuid := auth.uid();
  offer     jsonb := coalesce(p_offer, '[]'::jsonb);
  request   jsonb := coalesce(p_request, '[]'::jsonb);
  new_trade uuid;
  pos       smallint := 0;
  item      jsonb;
  side      boolean;
  s         public.binder_slots%rowtype;
  owner     uuid;
begin
  if me is null then
    raise exception 'Sign in to send a trade offer.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.profiles where id = me) then
    raise exception 'Pick a username first, so they can see who the offer is from.' using errcode = 'check_violation';
  end if;
  if p_recipient is null or p_recipient = me or not exists (select 1 from public.profiles where id = p_recipient) then
    raise exception 'Choose someone else to trade with.' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(offer) <> 'array' or jsonb_typeof(request) <> 'array' then
    raise exception 'That offer isn''t valid.' using errcode = 'check_violation';
  end if;
  if jsonb_array_length(offer) + jsonb_array_length(request) = 0 then
    raise exception 'Pick at least one card to give or to ask for.' using errcode = 'check_violation';
  end if;
  if jsonb_array_length(offer) > 20 or jsonb_array_length(request) > 20 then
    raise exception 'A trade can have at most 20 cards on each side.' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.trades t where t.sender_id = me and t.status = 'pending') >= 30 then
    raise exception 'You have 30 offers waiting for an answer. Cancel some before sending more.' using errcode = 'check_violation';
  end if;

  if jsonb_array_length(request) > 0 then
    if p_receive_binder is null or not exists (
      select 1 from public.binders b where b.id = p_receive_binder and b.owner_id = me and b.goal_set_id is null
    ) then
      raise exception 'Choose one of your binders (not a Master Set) for the cards you get.' using errcode = 'check_violation';
    end if;
  else
    p_receive_binder := null;
  end if;

  insert into public.trades (sender_id, recipient_id, sender_binder_id)
  values (me, p_recipient, p_receive_binder)
  returning id into new_trade;

  foreach side in array array[true, false] loop
    for item in select value from jsonb_array_elements(case when side then offer else request end) loop
      select * into s from public.binder_slots
       where binder_id = (item ->> 'binder_id')::uuid
         and page = (item ->> 'page')::smallint
         and slot = (item ->> 'slot')::smallint;
      if not found then
        raise exception 'A card in this offer was moved or removed. Reload the page and try again.' using errcode = 'check_violation';
      end if;
      select b.owner_id into owner from public.binders b where b.id = s.binder_id;
      if side and owner <> me then
        raise exception 'You can only give cards from your own binders.' using errcode = 'check_violation';
      end if;
      if not side and (owner <> p_recipient or not private.can_view_binder(s.binder_id)) then
        raise exception 'You can only ask for cards from their binders you can see.' using errcode = 'check_violation';
      end if;
      if exists (
        select 1 from public.trade_items i
        where i.trade_id = new_trade and i.binder_id = s.binder_id and i.page = s.page and i.slot = s.slot
      ) then
        raise exception 'The same card is in the offer twice.' using errcode = 'check_violation';
      end if;

      insert into public.trade_items (trade_id, position, from_sender, binder_id, page, slot, card_id, condition, variant, sleeve)
      values (new_trade, pos, side, s.binder_id, s.page, s.slot, s.card_id, s.condition, s.variant, s.sleeve);
      pos := pos + 1;
    end loop;
  end loop;

  return new_trade;
end;
$$;

-- ---------------------------------------------------------------------------
-- Accepting: move every card, or none
-- ---------------------------------------------------------------------------

-- Puts one side's cards into the first empty pockets of a binder, adding
-- pages (two at a time, up to 200) when it is full.
create function private.place_trade_cards(p_trade uuid, p_from_sender boolean, p_binder uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b        public.binders%rowtype;
  it       public.trade_items%rowtype;
  free_at  integer;
  to_page  integer;
  to_slot  integer;
begin
  select * into b from public.binders where id = p_binder for update;
  for it in
    select * from public.trade_items where trade_id = p_trade and from_sender = p_from_sender order by position
  loop
    select n into free_at
      from generate_series(0, 200 * b.pockets - 1) n
     where not exists (
       select 1 from public.binder_slots s
        where s.binder_id = b.id and s.page = n / b.pockets and s.slot = n % b.pockets
     )
     order by n
     limit 1;
    if free_at is null then
      raise exception 'The binder "%" is full. Choose another one.', b.name using errcode = 'check_violation';
    end if;
    to_page := free_at / b.pockets;
    to_slot := free_at % b.pockets;
    if to_page >= b.page_count then
      update public.binders set page_count = least(200, to_page + 1 + (to_page + 1) % 2)
       where id = b.id
       returning * into b;
    end if;
    insert into public.binder_slots (binder_id, page, slot, card_id, condition, variant, sleeve)
    values (b.id, to_page, to_slot, it.card_id, it.condition, it.variant, it.sleeve);
  end loop;
end;
$$;

-- p_binder: where the recipient's new cards go (needed when they get any).
create function public.respond_to_trade(p_trade uuid, p_accept boolean, p_binder uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me     uuid := auth.uid();
  t      public.trades%rowtype;
  it     public.trade_items%rowtype;
  cur    public.binder_slots%rowtype;
  owner  uuid;
  gets   boolean;
  gives  boolean;
begin
  select * into t from public.trades where id = p_trade for update;
  if not found or me is null or t.recipient_id <> me then
    raise exception 'Trade offer not found.' using errcode = 'check_violation';
  end if;
  if t.status <> 'pending' then
    raise exception 'This offer has already been answered or cancelled.' using errcode = 'check_violation';
  end if;

  if not coalesce(p_accept, false) then
    update public.trades set status = 'declined', responded_at = now() where id = t.id;
    return;
  end if;

  gets := exists (select 1 from public.trade_items where trade_id = t.id and from_sender);
  gives := exists (select 1 from public.trade_items where trade_id = t.id and not from_sender);

  if gets and (p_binder is null or not exists (
    select 1 from public.binders b where b.id = p_binder and b.owner_id = me and b.goal_set_id is null
  )) then
    raise exception 'Choose one of your binders (not a Master Set) for the cards you get.' using errcode = 'check_violation';
  end if;
  if gives and (t.sender_binder_id is null or not exists (
    select 1 from public.binders b where b.id = t.sender_binder_id and b.owner_id = t.sender_id
  )) then
    raise exception 'The binder they picked for your cards no longer exists, so this offer can''t go through.' using errcode = 'check_violation';
  end if;

  -- Every pocket must still hold the offered card, owned by the same person.
  for it in select * from public.trade_items where trade_id = t.id order by position loop
    select * into cur from public.binder_slots
     where binder_id = it.binder_id and page = it.page and slot = it.slot
     for update;
    select b.owner_id into owner from public.binders b where b.id = it.binder_id;
    if cur.card_id is null or cur.card_id <> it.card_id or cur.condition <> it.condition or cur.variant <> it.variant
       or owner is distinct from (case when it.from_sender then t.sender_id else t.recipient_id end) then
      raise exception 'Some cards in this offer were moved or removed since it was sent, so it can''t go through.'
        using errcode = 'check_violation';
    end if;
  end loop;

  delete from public.binder_slots bs
   using public.trade_items i
   where i.trade_id = t.id and bs.binder_id = i.binder_id and bs.page = i.page and bs.slot = i.slot;

  if gets then
    perform private.place_trade_cards(t.id, true, p_binder);
  end if;
  if gives then
    perform private.place_trade_cards(t.id, false, t.sender_binder_id);
  end if;

  update public.trades set status = 'accepted', responded_at = now() where id = t.id;
end;
$$;

create function public.cancel_trade(p_trade uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.trades
     set status = 'cancelled', responded_at = now()
   where id = p_trade and sender_id = (select auth.uid()) and status = 'pending';
  if not found then
    raise exception 'This offer has already been answered or cancelled.' using errcode = 'check_violation';
  end if;
end;
$$;

revoke execute on function private.place_trade_cards(uuid, boolean, uuid) from public, anon, authenticated;
revoke execute on function public.create_trade(uuid, jsonb, jsonb, uuid), public.respond_to_trade(uuid, boolean, uuid),
  public.cancel_trade(uuid) from public, anon;
grant execute on function public.create_trade(uuid, jsonb, jsonb, uuid), public.respond_to_trade(uuid, boolean, uuid),
  public.cancel_trade(uuid) to authenticated, service_role;
