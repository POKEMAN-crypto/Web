-- Master Set goals and badges.
--
-- A Master Set binder is created for one card set. Its pockets are fixed to
-- every version of every card in the set (normal, holo, reverse holo and 1st
-- edition, where they exist), in set-number order, and stored as targets when
-- the binder is created. A pocket only takes its own card and version, so the
-- binder's progress is simply its filled pockets out of its targets.
--
-- Completing a set earns a badge (a Master Set Star). Badges are awarded only
-- here, by a trigger, never by the client. An earned badge can be placed on a
-- binder's front cover and moved around by its owner.

-- ---------------------------------------------------------------------------
-- Goal binders and their target pockets
-- ---------------------------------------------------------------------------
alter table public.binders
  add column goal_set_id text references public.card_sets (id) on delete set null;

-- One Master Set binder per person per set. Not user-editable (no column grant):
-- only start_master_set sets it.
create unique index binders_owner_goal_idx on public.binders (owner_id, goal_set_id) where goal_set_id is not null;

create table public.binder_targets (
  binder_id uuid not null references public.binders (id) on delete cascade,
  page      smallint not null check (page >= 0),
  slot      smallint not null check (slot between 0 and 11),
  card_id   text not null references public.cards (id) on delete restrict,
  variant   text not null check (variant in ('normal', 'holo', 'reverse', 'first_edition')),
  primary key (binder_id, page, slot)
);

alter table public.binder_targets enable row level security;
create policy "People read targets of binders they may see" on public.binder_targets
  for select to anon, authenticated using (private.can_view_binder(binder_id));

revoke all on public.binder_targets from anon, authenticated;
grant select on public.binder_targets to anon, authenticated;
grant select, insert, update, delete on public.binder_targets to service_role;

-- Every version of every card in a set, in set-number order, numbered from 0.
-- Cards without version data count once, as "normal" (as check_binder_slot allows).
create function private.master_set_targets(p_set_id text)
returns table (n integer, card_id text, variant text)
language sql
stable
set search_path = ''
as $$
  select (row_number() over (order by c.sort_number nulls last, c.local_id, v.ord) - 1)::integer,
         c.id,
         v.variant
  from public.cards c
  cross join lateral (
    values
      ('normal', 0, c.has_normal or not (c.has_holo or c.has_reverse or c.has_first_edition)),
      ('holo', 1, c.has_holo),
      ('reverse', 2, c.has_reverse),
      ('first_edition', 3, c.has_first_edition)
  ) as v (variant, ord, present)
  where c.set_id = p_set_id and v.present;
$$;

-- Creates the signed-in user's Master Set binder for a set, or returns the one
-- they already have. security definer because targets are not user-writable;
-- it acts only for auth.uid().
create function public.start_master_set(p_set_id text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := auth.uid();
  s      public.card_sets%rowtype;
  total  integer;
  pages  integer;
  bid    uuid;
begin
  if uid is null then
    raise exception 'Sign in to start a Master Set' using errcode = 'insufficient_privilege';
  end if;

  select * into s from public.card_sets where id = p_set_id;
  if not found then
    raise exception 'Set not found' using errcode = 'foreign_key_violation';
  end if;

  select id into bid from public.binders where owner_id = uid and goal_set_id = p_set_id;
  if found then
    return bid;
  end if;

  select count(*) into total from private.master_set_targets(p_set_id);
  if total = 0 then
    raise exception 'This set has no cards yet' using errcode = 'check_violation';
  end if;
  pages := greatest(2, ceil(total / 9.0)::integer);
  if pages > 200 then
    raise exception 'This set is too big for one binder' using errcode = 'check_violation';
  end if;

  insert into public.binders (owner_id, name, pockets, page_count, goal_set_id)
  values (uid, left(s.name, 60), 9, pages, p_set_id)
  on conflict (owner_id, goal_set_id) where goal_set_id is not null do nothing
  returning id into bid;
  if bid is null then
    -- Started twice at the same moment: the other call made it.
    select id into bid from public.binders where owner_id = uid and goal_set_id = p_set_id;
    return bid;
  end if;

  insert into public.binder_targets (binder_id, page, slot, card_id, variant)
  select bid, t.n / 9, t.n % 9, t.card_id, t.variant
  from private.master_set_targets(p_set_id) t;

  return bid;
end;
$$;

revoke execute on function public.start_master_set(text) from public, anon;
grant execute on function public.start_master_set(text) to authenticated, service_role;

-- In a Master Set binder a pocket takes only its own card and version.
create function private.check_goal_slot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.binder_targets%rowtype;
begin
  if not exists (select 1 from public.binders where id = new.binder_id and goal_set_id is not null) then
    return new;
  end if;
  select * into t from public.binder_targets where binder_id = new.binder_id and page = new.page and slot = new.slot;
  if not found or t.card_id <> new.card_id or t.variant <> new.variant then
    raise exception 'In a Master Set binder each pocket takes only its own card'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger binder_slots_goal_check before insert or update on public.binder_slots
  for each row execute function private.check_goal_slot();

-- A Master Set binder has exactly the pages its set needs.
create function private.check_goal_binder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.goal_set_id is not null and new.page_count <> old.page_count then
    raise exception 'A Master Set binder''s pages can''t be changed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger binders_goal_check before update on public.binders
  for each row execute function private.check_goal_binder();

-- ---------------------------------------------------------------------------
-- Badges
-- ---------------------------------------------------------------------------
create table public.badges (
  code        text primary key check (code ~ '^[a-z0-9_]{2,40}$'),
  name        text not null,
  description text not null
);

insert into public.badges (code, name, description) values
  ('master_set_star', 'Master Set Star', 'Completed a Master Set: every version of every card in a set.');

alter table public.badges enable row level security;
create policy "Badges are public" on public.badges for select to anon, authenticated using (true);
revoke all on public.badges from anon, authenticated;
grant select on public.badges to anon, authenticated;
grant select, insert, update, delete on public.badges to service_role;

-- Badges people have earned. Written only by the award trigger below.
create table public.user_badges (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  badge_code text not null references public.badges (code) on delete restrict,
  set_id     text references public.card_sets (id) on delete set null,
  earned_at  timestamptz not null default now(),
  unique nulls not distinct (user_id, badge_code, set_id)
);


-- Earned badges placed on a binder's front cover; x and y are fractions of the
-- cover's width and height. Each earned badge sits on at most one binder.
create table public.binder_badges (
  user_badge_id uuid primary key references public.user_badges (id) on delete cascade,
  binder_id     uuid not null references public.binders (id) on delete cascade,
  x             real not null check (x between 0 and 1),
  y             real not null check (y between 0 and 1)
);

create index binder_badges_binder_idx on public.binder_badges (binder_id);

-- Earned badges are private, except one placed on a binder the reader may see.
alter table public.user_badges enable row level security;
create policy "People read own badges and badges on visible binders" on public.user_badges
  for select to anon, authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.binder_badges bb where bb.user_badge_id = id and private.can_view_binder(bb.binder_id))
  );
revoke all on public.user_badges from anon, authenticated;
grant select on public.user_badges to anon, authenticated;
grant select, insert, update, delete on public.user_badges to service_role;

alter table public.binder_badges enable row level security;
create policy "People see badges on binders they may see" on public.binder_badges
  for select to anon, authenticated using (private.can_view_binder(binder_id));
create policy "Owners place their badges on their binders" on public.binder_badges
  for insert to authenticated
  with check (
    private.owns_binder(binder_id)
    and exists (select 1 from public.user_badges ub where ub.id = user_badge_id and ub.user_id = (select auth.uid()))
  );
create policy "Owners move badges on their binders" on public.binder_badges
  for update to authenticated using (private.owns_binder(binder_id)) with check (private.owns_binder(binder_id));
create policy "Owners take badges off their binders" on public.binder_badges
  for delete to authenticated using (private.owns_binder(binder_id));

revoke all on public.binder_badges from anon, authenticated;
grant select on public.binder_badges to anon, authenticated;
grant insert (user_badge_id, binder_id, x, y), update (x, y), delete on public.binder_badges to authenticated;
grant select, insert, update, delete on public.binder_badges to service_role;

-- When the last pocket of a Master Set binder is filled, its owner earns the
-- set's star, which goes on the binder's cover (top right) to start with.
-- Earned stays earned: removing a card later doesn't take the star away.
create function private.award_master_set()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  b      public.binders%rowtype;
  need   integer;
  have   integer;
  badge  uuid;
begin
  select * into b from public.binders where id = new.binder_id;
  if not found or b.goal_set_id is null then
    return null;
  end if;
  select count(*) into need from public.binder_targets where binder_id = b.id;
  select count(*) into have from public.binder_slots where binder_id = b.id;
  if need = 0 or have < need then
    return null;
  end if;

  insert into public.user_badges (user_id, badge_code, set_id)
  values (b.owner_id, 'master_set_star', b.goal_set_id)
  on conflict (user_id, badge_code, set_id) do nothing
  returning id into badge;
  if badge is not null then
    insert into public.binder_badges (user_badge_id, binder_id, x, y) values (badge, b.id, 0.8, 0.12);
  end if;
  return null;
end;
$$;

create trigger binder_slots_award after insert on public.binder_slots
  for each row execute function private.award_master_set();

revoke execute on function private.master_set_targets(text), private.check_goal_slot(), private.check_goal_binder(),
  private.award_master_set() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Share links: also the binder's goal, its targets and its badges.
-- ---------------------------------------------------------------------------
create or replace function public.get_shared_binder(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', b.id,
    'name', b.name,
    'pockets', b.pockets,
    'page_count', b.page_count,
    'cover_color', b.cover_color,
    'cover_design', b.cover_design,
    'goal_set_id', b.goal_set_id,
    'owner_username', p.username,
    'owner_display_name', p.display_name,
    'slots', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'page', s.page,
          'slot', s.slot,
          'condition', s.condition,
          'variant', s.variant,
          'sleeve', s.sleeve,
          'card', jsonb_build_object(
            'id', c.id,
            'display_name', c.display_name,
            'name', c.name,
            'rarity', c.rarity,
            'image_url', c.image_url,
            'image_source', c.image_source,
            'set_name', cs.name,
            'has_normal', c.has_normal,
            'has_holo', c.has_holo,
            'has_reverse', c.has_reverse,
            'has_first_edition', c.has_first_edition
          )
        )
        order by s.page, s.slot
      )
      from public.binder_slots s
      join public.cards c on c.id = s.card_id
      join public.card_sets cs on cs.id = c.set_id
      where s.binder_id = b.id
    ), '[]'::jsonb),
    'targets', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'page', t.page,
          'slot', t.slot,
          'variant', t.variant,
          'card', jsonb_build_object(
            'id', c.id,
            'display_name', c.display_name,
            'name', c.name,
            'rarity', c.rarity,
            'image_url', c.image_url,
            'image_source', c.image_source,
            'set_name', cs.name,
            'has_normal', c.has_normal,
            'has_holo', c.has_holo,
            'has_reverse', c.has_reverse,
            'has_first_edition', c.has_first_edition
          )
        )
        order by t.page, t.slot
      )
      from public.binder_targets t
      join public.cards c on c.id = t.card_id
      join public.card_sets cs on cs.id = c.set_id
      where t.binder_id = b.id
    ), '[]'::jsonb),
    'badges', coalesce((
      select jsonb_agg(jsonb_build_object('id', bb.user_badge_id, 'badge', ub.badge_code, 'x', bb.x, 'y', bb.y))
      from public.binder_badges bb
      join public.user_badges ub on ub.id = bb.user_badge_id
      where bb.binder_id = b.id
    ), '[]'::jsonb)
  )
  from public.binder_links l
  join public.binders b on b.id = l.binder_id
  left join public.profiles p on p.id = b.owner_id
  where p_token ~ '^[A-Za-z0-9_-]{22}$'
    and l.token = p_token;
$$;
