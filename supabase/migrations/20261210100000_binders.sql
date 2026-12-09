-- Binders: named, owned by one user, with pages of 9 (3×3) or 12 (4×3) pockets.
-- Each filled pocket (slot) holds one catalogue card with its condition and variant.
-- Row-level security restricts every row to its owner.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.binders (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  pockets     smallint not null check (pockets in (9, 12)),
  page_count  smallint not null default 20 check (page_count between 2 and 200),
  cover_color text not null default 'black'
              check (cover_color in ('black', 'red', 'blue', 'green', 'purple', 'yellow', 'white')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index binders_owner_idx on public.binders (owner_id, created_at desc);

create table public.binder_slots (
  binder_id  uuid not null references public.binders (id) on delete cascade,
  page       smallint not null check (page >= 0),
  slot       smallint not null check (slot between 0 and 11),
  card_id    text not null references public.cards (id) on delete restrict,
  condition  text not null check (condition in ('MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO')),
  variant    text not null check (variant in ('normal', 'holo', 'reverse', 'first_edition')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (binder_id, page, slot)
);

create index binder_slots_card_idx on public.binder_slots (card_id);

-- ---------------------------------------------------------------------------
-- Integrity triggers
-- ---------------------------------------------------------------------------
create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger binders_touch before update on public.binders
  for each row execute function public.touch_updated_at();
create trigger binder_slots_touch before update on public.binder_slots
  for each row execute function public.touch_updated_at();

-- Binders: cap per user on insert; pocket count is fixed; pages that still
-- hold cards can't be removed.
create function public.check_binder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.binders where owner_id = new.owner_id) >= 100 then
      raise exception 'You can have at most 100 binders' using errcode = 'check_violation';
    end if;
  else
    if new.owner_id <> old.owner_id then
      raise exception 'A binder''s owner can''t be changed' using errcode = 'check_violation';
    end if;
    if new.pockets <> old.pockets then
      raise exception 'A binder''s pocket layout can''t be changed' using errcode = 'check_violation';
    end if;
    if new.page_count < old.page_count and exists (
      select 1 from public.binder_slots s where s.binder_id = new.id and s.page >= new.page_count
    ) then
      raise exception 'Remove the cards from those pages first' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

create trigger binders_check before insert or update on public.binders
  for each row execute function public.check_binder();

-- Slots: must fall inside the binder's pages and pockets, and the variant must
-- exist for the card (cards without variant data accept only "normal").
create function public.check_binder_slot()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  b public.binders%rowtype;
  c public.cards%rowtype;
begin
  select * into b from public.binders where id = new.binder_id;
  if not found then
    raise exception 'Binder not found' using errcode = 'foreign_key_violation';
  end if;
  if new.page >= b.page_count or new.slot >= b.pockets then
    raise exception 'That pocket doesn''t exist in this binder' using errcode = 'check_violation';
  end if;

  select * into c from public.cards where id = new.card_id;
  if not found then
    raise exception 'Card not found' using errcode = 'foreign_key_violation';
  end if;
  if not (
    (new.variant = 'normal' and (c.has_normal or not (c.has_holo or c.has_reverse or c.has_first_edition)))
    or (new.variant = 'holo' and c.has_holo)
    or (new.variant = 'reverse' and c.has_reverse)
    or (new.variant = 'first_edition' and c.has_first_edition)
  ) then
    raise exception 'That variant doesn''t exist for this card' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger binder_slots_check before insert or update on public.binder_slots
  for each row execute function public.check_binder_slot();

-- ---------------------------------------------------------------------------
-- Row-level security: owners only. (select auth.uid()) is evaluated once per
-- statement rather than per row.
-- ---------------------------------------------------------------------------
alter table public.binders enable row level security;
alter table public.binder_slots enable row level security;

create policy "Owners read their binders" on public.binders
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "Owners create binders" on public.binders
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Owners update their binders" on public.binders
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owners delete their binders" on public.binders
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy "Owners read their slots" on public.binder_slots
  for select to authenticated
  using (exists (select 1 from public.binders b where b.id = binder_id and b.owner_id = (select auth.uid())));
create policy "Owners fill their slots" on public.binder_slots
  for insert to authenticated
  with check (exists (select 1 from public.binders b where b.id = binder_id and b.owner_id = (select auth.uid())));
create policy "Owners update their slots" on public.binder_slots
  for update to authenticated
  using (exists (select 1 from public.binders b where b.id = binder_id and b.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.binders b where b.id = binder_id and b.owner_id = (select auth.uid())));
create policy "Owners empty their slots" on public.binder_slots
  for delete to authenticated
  using (exists (select 1 from public.binders b where b.id = binder_id and b.owner_id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- Privileges: signed-in users only; anonymous visitors get nothing.
-- Users may change only a binder's name, colour and page count.
-- ---------------------------------------------------------------------------
revoke all on public.binders, public.binder_slots from anon, authenticated;
grant select, insert, delete on public.binders to authenticated;
grant update (name, cover_color, page_count) on public.binders to authenticated;
grant select, insert, update, delete on public.binder_slots to authenticated;
grant select, insert, update, delete on public.binders, public.binder_slots to service_role;

revoke execute on function public.touch_updated_at(), public.check_binder(), public.check_binder_slot() from public, anon, authenticated;
