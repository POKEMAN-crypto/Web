-- Phase 4: profiles and sharing.
--
-- * profiles: a public username (and optional display name) per user. Only
--   these two fields are public; email and account details never are.
-- * binders.is_public: public binders are listed on the owner's profile and
--   anyone, signed in or not, can view them.
-- * binder_shares: the owner shares a binder with specific users; it shows
--   under their "Shared with me", even while the binder is private.
-- * binder_links: one secret link per binder (16 random bytes, made by the
--   app), so anyone with the link can view it, public or not. Viewers of a
--   link never read the tables: get_shared_binder() needs the exact token.
--
-- Viewing is always read-only: insert, update and delete stay owner-only.


-- Helper functions live in a schema the API doesn't expose. They are security
-- definer so policies can look at other tables without recursive policy checks.
create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  username     text not null unique
               check (username ~ '^[a-z0-9_]{3,20}$')
               check (username not in ('admin', 'administrator', 'moderator', 'support', 'help', 'root', 'system',
                                       'staff', 'official', 'tcgbinder', 'me', 'settings', 'profile', 'api')),
  display_name text check (display_name is null or char_length(btrim(display_name)) between 1 and 40),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;

create policy "Profiles are public" on public.profiles
  for select to anon, authenticated using (true);
create policy "Users create their profile" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "Users edit their profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

revoke all on public.profiles from anon, authenticated;
grant select (id, username, display_name, created_at) on public.profiles to anon, authenticated;
grant insert (username, display_name), update (username, display_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;

-- ---------------------------------------------------------------------------
-- Public binders
-- ---------------------------------------------------------------------------
alter table public.binders add column is_public boolean not null default false;
create index binders_public_owner_idx on public.binders (owner_id, created_at desc) where is_public;
grant update (is_public) on public.binders to authenticated;

-- Public binders appear on a profile, so the owner needs a username first.
create function private.check_binder_public()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_public and not exists (select 1 from public.profiles p where p.id = new.owner_id) then
    raise exception 'Pick a username first, so people can find your binder on your profile.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger binders_check_public before insert or update of is_public on public.binders
  for each row execute function private.check_binder_public();

-- ---------------------------------------------------------------------------
-- Sharing with people
-- ---------------------------------------------------------------------------
create table public.binder_shares (
  binder_id  uuid not null references public.binders (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (binder_id, user_id)
);

create index binder_shares_user_idx on public.binder_shares (user_id, created_at desc);

create function private.owns_binder(p_binder uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.binders b where b.id = p_binder and b.owner_id = (select auth.uid()));
$$;

create function private.binder_shared_with_me(p_binder uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.binder_shares s where s.binder_id = p_binder and s.user_id = (select auth.uid()));
$$;

create function private.can_view_binder(p_binder uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.binders b
    where b.id = p_binder
      and (b.owner_id = (select auth.uid()) or b.is_public
           or exists (select 1 from public.binder_shares s where s.binder_id = b.id and s.user_id = (select auth.uid())))
  );
$$;

-- Not with yourself, and at most 50 people per binder.
create function private.check_binder_share()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.binders b where b.id = new.binder_id and b.owner_id = new.user_id) then
    raise exception 'That''s your own binder.' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.binder_shares s where s.binder_id = new.binder_id) >= 50 then
    raise exception 'A binder can be shared with at most 50 people.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger binder_shares_check before insert on public.binder_shares
  for each row execute function private.check_binder_share();

alter table public.binder_shares enable row level security;

create policy "Owners and recipients see shares" on public.binder_shares
  for select to authenticated using (user_id = (select auth.uid()) or private.owns_binder(binder_id));
create policy "Owners share their binders" on public.binder_shares
  for insert to authenticated with check (private.owns_binder(binder_id));
create policy "Owners and recipients remove shares" on public.binder_shares
  for delete to authenticated using (user_id = (select auth.uid()) or private.owns_binder(binder_id));

revoke all on public.binder_shares from anon, authenticated;
grant select, delete on public.binder_shares to authenticated;
grant insert (binder_id, user_id) on public.binder_shares to authenticated;
grant select, insert, update, delete on public.binder_shares to service_role;

-- ---------------------------------------------------------------------------
-- Who can read binders and their pockets: owners, anyone for public binders,
-- and the people a binder is shared with. Writing stays owner-only.
-- ---------------------------------------------------------------------------
drop policy "Owners read their binders" on public.binders;
create policy "People read binders they may see" on public.binders
  for select to anon, authenticated
  using (owner_id = (select auth.uid()) or is_public or private.binder_shared_with_me(id));

drop policy "Owners read their slots" on public.binder_slots;
create policy "People read pockets of binders they may see" on public.binder_slots
  for select to anon, authenticated
  using (private.can_view_binder(binder_id));

grant select on public.binders, public.binder_slots to anon;

-- ---------------------------------------------------------------------------
-- Share links
-- ---------------------------------------------------------------------------
create table public.binder_links (
  binder_id  uuid primary key references public.binders (id) on delete cascade,
  token      text not null unique check (token ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now()
);

alter table public.binder_links enable row level security;

create policy "Owners read their links" on public.binder_links
  for select to authenticated using (private.owns_binder(binder_id));
create policy "Owners create links" on public.binder_links
  for insert to authenticated with check (private.owns_binder(binder_id));
create policy "Owners change links" on public.binder_links
  for update to authenticated using (private.owns_binder(binder_id)) with check (private.owns_binder(binder_id));
create policy "Owners delete links" on public.binder_links
  for delete to authenticated using (private.owns_binder(binder_id));

revoke all on public.binder_links from anon, authenticated;
grant select, delete on public.binder_links to authenticated;
grant insert (binder_id, token), update (token) on public.binder_links to authenticated;
grant select, insert, update, delete on public.binder_links to service_role;

-- One binder, read only, for whoever holds its link. Returns no owner details
-- beyond the public username.
create function public.get_shared_binder(p_token text)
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
    'owner_username', p.username,
    'owner_display_name', p.display_name,
    'slots', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'page', s.page,
          'slot', s.slot,
          'condition', s.condition,
          'variant', s.variant,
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
    ), '[]'::jsonb)
  )
  from public.binder_links l
  join public.binders b on b.id = l.binder_id
  left join public.profiles p on p.id = b.owner_id
  where p_token ~ '^[A-Za-z0-9_-]{22}$'
    and l.token = p_token;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema private from public;
grant execute on function private.owns_binder(uuid), private.binder_shared_with_me(uuid), private.can_view_binder(uuid)
  to anon, authenticated, service_role;
revoke execute on function public.get_shared_binder(text) from public;
grant execute on function public.get_shared_binder(text) to anon, authenticated, service_role;
