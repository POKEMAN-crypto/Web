-- Bulk boxes: boxes of 1 to 5 rows holding loose cards in order, front to
-- back, with labelled dividers between them.
--
-- * bulk_boxes: private to their owner, who creates, edits and deletes them
--   directly under row-level security.
-- * bulk_box_items: one row per card copy or divider. Its place is row_index
--   plus position (any number; smaller is nearer the front). Cards and
--   dividers go in through add_bulk_cards and add_bulk_divider and move with
--   move_bulk_item; owners may edit their details and delete them directly.

create table public.bulk_boxes (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  color      text not null default 'white'
             check (color in ('white', 'kraft', 'black', 'red', 'blue', 'green', 'purple', 'pink')),
  row_count  smallint not null default 4 check (row_count between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index bulk_boxes_owner_idx on public.bulk_boxes (owner_id, created_at desc);

create table public.bulk_box_items (
  id         uuid primary key default gen_random_uuid(),
  box_id     uuid not null references public.bulk_boxes (id) on delete cascade,
  row_index  smallint not null check (row_index between 0 and 4),
  position   double precision not null,
  kind       text not null check (kind in ('card', 'divider')),
  -- Cards
  card_id    text references public.cards (id) on delete restrict,
  condition  text check (condition in ('MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO')),
  variant    text check (variant in ('normal', 'holo', 'reverse', 'first_edition')),
  -- Dividers
  label      text check (char_length(label) <= 24),
  color      text check (color in ('white', 'black', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink')),
  created_at timestamptz not null default now(),
  check (
    case kind
      when 'card' then card_id is not null and condition is not null and variant is not null and label is null and color is null
      else card_id is null and condition is null and variant is null and label is not null and color is not null
    end
  )
);

create index bulk_box_items_place_idx on public.bulk_box_items (box_id, row_index, position, id);
create index bulk_box_items_card_idx on public.bulk_box_items (card_id) where card_id is not null;

-- ---------------------------------------------------------------------------
-- Integrity
-- ---------------------------------------------------------------------------

create trigger bulk_boxes_touch before update on public.bulk_boxes
  for each row execute function public.touch_updated_at();

create function private.check_bulk_box()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.bulk_boxes b where b.owner_id = new.owner_id) >= 30 then
      raise exception 'You can have at most 30 bulk boxes.' using errcode = 'check_violation';
    end if;
  elsif new.row_count < old.row_count and exists (
    select 1 from public.bulk_box_items i where i.box_id = new.id and i.row_index >= new.row_count
  ) then
    raise exception 'Empty the last rows before removing them.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger bulk_boxes_check before insert or update on public.bulk_boxes
  for each row execute function private.check_bulk_box();

-- The variant must exist for the card (cards without variant data are "normal").
create function private.check_bulk_item()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  c public.cards%rowtype;
begin
  if new.kind = 'card' then
    select * into c from public.cards where id = new.card_id;
    if not found then
      raise exception 'Card not found.' using errcode = 'check_violation';
    end if;
    if not (
      (new.variant = 'normal' and (c.has_normal or not (c.has_holo or c.has_reverse or c.has_first_edition)))
      or (new.variant = 'holo' and c.has_holo)
      or (new.variant = 'reverse' and c.has_reverse)
      or (new.variant = 'first_edition' and c.has_first_edition)
    ) then
      raise exception 'That variant doesn''t exist for this card.' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

create trigger bulk_box_items_check before insert or update of card_id, variant on public.bulk_box_items
  for each row execute function private.check_bulk_item();

-- ---------------------------------------------------------------------------
-- Row-level security and privileges: owners only
-- ---------------------------------------------------------------------------

alter table public.bulk_boxes enable row level security;
alter table public.bulk_box_items enable row level security;

create policy "Owners read their boxes" on public.bulk_boxes
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "Owners create boxes" on public.bulk_boxes
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Owners update their boxes" on public.bulk_boxes
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owners delete their boxes" on public.bulk_boxes
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy "Owners read their box items" on public.bulk_box_items
  for select to authenticated
  using (exists (select 1 from public.bulk_boxes b where b.id = box_id and b.owner_id = (select auth.uid())));
create policy "Owners edit their box items" on public.bulk_box_items
  for update to authenticated
  using (exists (select 1 from public.bulk_boxes b where b.id = box_id and b.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.bulk_boxes b where b.id = box_id and b.owner_id = (select auth.uid())));
create policy "Owners take out their box items" on public.bulk_box_items
  for delete to authenticated
  using (exists (select 1 from public.bulk_boxes b where b.id = box_id and b.owner_id = (select auth.uid())));

revoke all on public.bulk_boxes, public.bulk_box_items from anon, authenticated;
grant select, delete on public.bulk_boxes to authenticated;
grant insert (name, color, row_count), update (name, color, row_count) on public.bulk_boxes to authenticated;
grant select, delete on public.bulk_box_items to authenticated;
grant update (condition, variant, label, color) on public.bulk_box_items to authenticated;
grant select, insert, update, delete on public.bulk_boxes, public.bulk_box_items to service_role;

-- ---------------------------------------------------------------------------
-- Filling and rearranging
-- ---------------------------------------------------------------------------

-- The user's box, locked so two changes at once can't overfill a row; its row count.
create function private.lock_my_bulk_box(p_box uuid)
returns smallint
language plpgsql
security definer
set search_path = ''
as $$
declare
  n smallint;
begin
  select b.row_count into n from public.bulk_boxes b
   where b.id = p_box and b.owner_id = auth.uid()
     for update;
  if n is null then
    raise exception 'Box not found.' using errcode = 'check_violation';
  end if;
  return n;
end;
$$;

create function private.check_bulk_rows(p_box uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.bulk_box_items i where i.box_id = p_box group by i.row_index having count(*) > 800) then
    raise exception 'A row holds at most 800 cards and dividers. Pick another row.' using errcode = 'check_violation';
  end if;
end;
$$;

-- A position right in front of item p_before in a row, or behind everything (null).
create function private.bulk_position(p_box uuid, p_row smallint, p_before uuid, p_moving uuid)
returns double precision
language plpgsql
security definer
set search_path = ''
as $$
declare
  target double precision;
  prev   double precision;
begin
  if p_before is null then
    return coalesce((select max(i.position) + 1 from public.bulk_box_items i
                      where i.box_id = p_box and i.row_index = p_row), 0);
  end if;
  for attempt in 1..2 loop
    select i.position into target from public.bulk_box_items i
     where i.id = p_before and i.box_id = p_box and i.row_index = p_row;
    if not found then
      raise exception 'The row changed meanwhile. Please try again.' using errcode = 'check_violation';
    end if;
    select max(i.position) into prev from public.bulk_box_items i
     where i.box_id = p_box and i.row_index = p_row and i.id is distinct from p_moving
       and (i.position, i.id) < (target, p_before);
    if prev is null then
      return target - 1;
    end if;
    if target - prev > 0.000001 then
      return (target + prev) / 2;
    end if;
    -- No space left between them: space the row out again.
    update public.bulk_box_items i set position = n.rn
      from (select x.id, row_number() over (order by x.position, x.id) as rn
              from public.bulk_box_items x where x.box_id = p_box and x.row_index = p_row) n
     where i.id = n.id;
  end loop;
  raise exception 'The row changed meanwhile. Please try again.' using errcode = 'check_violation';
end;
$$;

-- Puts cards in: p_cards is [{card_id, variant, condition, count}], at the back
-- of a row in the given order, or (p_row null) thrown in anywhere at random.
create function public.add_bulk_cards(p_box uuid, p_row integer, p_cards jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n     smallint := private.lock_my_bulk_box(p_box);
  total integer;
begin
  if p_row is not null and (p_row < 0 or p_row >= n) then
    raise exception 'That row doesn''t exist.' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_cards) is distinct from 'array' or jsonb_array_length(p_cards) not between 1 and 60 then
    raise exception 'Pick 1 to 60 different cards.' using errcode = 'check_violation';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_cards) as c(card_id text, variant text, condition text, count integer)
              where c.card_id is null or c.variant is null or c.condition is null
                 or c.count is null or c.count not between 1 and 99) then
    raise exception 'One of the cards isn''t valid.' using errcode = 'check_violation';
  end if;
  select sum(c.count) into total from jsonb_to_recordset(p_cards) as c(count integer);
  if total > 800 then
    raise exception 'Add at most 800 cards at a time.' using errcode = 'check_violation';
  end if;

  insert into public.bulk_box_items (box_id, row_index, position, kind, card_id, condition, variant)
  select p_box, s.r,
         case when p_row is null
              then coalesce(e.lo, 0) - 1 + random() * (coalesce(e.hi, 0) - coalesce(e.lo, 0) + 2)
              else coalesce(e.hi, 0) + s.ord end,
         'card', s.card_id, s.condition, s.variant
    from (select c.value ->> 'card_id' as card_id, c.value ->> 'condition' as condition, c.value ->> 'variant' as variant,
                 row_number() over (order by c.ordinality, g.i) as ord,
                 coalesce(p_row, floor(random() * n)::integer)::smallint as r
            from jsonb_array_elements(p_cards) with ordinality as c,
                 generate_series(1, (c.value ->> 'count')::integer) as g(i)) s
    left join (select i.row_index, min(i.position) as lo, max(i.position) as hi
                 from public.bulk_box_items i where i.box_id = p_box group by i.row_index) e
      on e.row_index = s.r;

  perform private.check_bulk_rows(p_box);
  return total;
end;
$$;

-- Adds a divider in front of item p_before, or at the back of the row (null).
create function public.add_bulk_divider(p_box uuid, p_row integer, p_before uuid, p_label text, p_color text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  n      smallint := private.lock_my_bulk_box(p_box);
  new_id uuid;
begin
  if p_row is null or p_row < 0 or p_row >= n then
    raise exception 'That row doesn''t exist.' using errcode = 'check_violation';
  end if;
  insert into public.bulk_box_items (box_id, row_index, position, kind, label, color)
  values (p_box, p_row, private.bulk_position(p_box, p_row::smallint, p_before, null), 'divider', btrim(coalesce(p_label, '')), p_color)
  returning id into new_id;
  perform private.check_bulk_rows(p_box);
  return new_id;
end;
$$;

-- Moves a card or divider in front of item p_before, or to the back of the row (null).
create function public.move_bulk_item(p_item uuid, p_row integer, p_before uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  box   uuid;
  n     smallint;
  place double precision;
begin
  select i.box_id into box from public.bulk_box_items i
    join public.bulk_boxes b on b.id = i.box_id
   where i.id = p_item and b.owner_id = auth.uid();
  if box is null then
    raise exception 'That isn''t in the box anymore.' using errcode = 'check_violation';
  end if;
  n := private.lock_my_bulk_box(box);
  if p_row is null or p_row < 0 or p_row >= n then
    raise exception 'That row doesn''t exist.' using errcode = 'check_violation';
  end if;
  if p_before = p_item then
    return;
  end if;
  -- First, since it may space the row out again, this item included.
  place := private.bulk_position(box, p_row::smallint, p_before, p_item);
  update public.bulk_box_items i set row_index = p_row, position = place where i.id = p_item;
  perform private.check_bulk_rows(box);
end;
$$;

revoke execute on function private.check_bulk_box(), private.check_bulk_item(), private.lock_my_bulk_box(uuid),
  private.check_bulk_rows(uuid), private.bulk_position(uuid, smallint, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.add_bulk_cards(uuid, integer, jsonb), public.add_bulk_divider(uuid, integer, uuid, text, text),
  public.move_bulk_item(uuid, integer, uuid) from public, anon;
grant execute on function public.add_bulk_cards(uuid, integer, jsonb), public.add_bulk_divider(uuid, integer, uuid, text, text),
  public.move_bulk_item(uuid, integer, uuid) to authenticated;
