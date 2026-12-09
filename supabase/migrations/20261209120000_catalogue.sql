-- Card catalogue: sets and cards imported from TCGdex, plus search.
-- Read-only for app users; written only by the import script (secret key bypasses RLS).

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Sets
-- ---------------------------------------------------------------------------
create table public.card_sets (
  id                  text primary key,                 -- "<lang>:<tcgdex id>", e.g. "en:ex1"
  lang                text not null check (lang in ('en', 'ja')),
  tcgdex_id           text not null,
  name                text not null,
  series_id           text,
  series_name         text,
  code                text,                             -- official set code used in names, e.g. "RS"
  release_date        date,
  card_count_official integer,
  card_count_total    integer,
  logo_url            text,
  symbol_url          text,
  updated_at          timestamptz not null default now(),
  unique (lang, tcgdex_id)
);

create index card_sets_lang_release_idx on public.card_sets (lang, release_date desc);

-- ---------------------------------------------------------------------------
-- Cards
-- ---------------------------------------------------------------------------
create table public.cards (
  id                text primary key,                   -- "<lang>:<tcgdex card id>", e.g. "en:ex1-12"
  lang              text not null check (lang in ('en', 'ja')),
  set_id            text not null references public.card_sets (id) on delete cascade,
  tcgdex_id         text not null,
  local_id          text not null,                      -- number as printed, e.g. "12", "006", "TG01"
  sort_number       integer,                            -- numeric part of local_id, for ordering
  number_norm       text not null,                      -- lowercase, leading zeros stripped, for exact match
  name              text not null,
  name_norm         text not null,                      -- lowercase, diacritics stripped
  display_name      text not null,                      -- Cardmarket style, e.g. "Slaking (RS 12)"
  set_code          text,                               -- denormalized from card_sets.code
  category          text,                               -- Pokemon / Trainer / Energy
  rarity            text,
  illustrator       text,
  hp                integer,
  types             text[],
  dex_ids           integer[],
  has_normal        boolean not null default false,
  has_holo          boolean not null default false,
  has_reverse       boolean not null default false,
  has_first_edition boolean not null default false,
  cardmarket_id     integer,
  tcgplayer_id      integer,
  image_url         text,                               -- TCGdex base URL; append /high.webp or /low.webp
  search_text       text not null,                      -- normalized name + code + number + set name
  updated_at        timestamptz not null default now(),
  unique (lang, tcgdex_id)
);

create index cards_set_sort_idx on public.cards (set_id, sort_number, local_id);
create index cards_search_trgm_idx on public.cards using gin (search_text extensions.gin_trgm_ops);
create index cards_name_norm_idx on public.cards (name_norm text_pattern_ops);

-- ---------------------------------------------------------------------------
-- Access: anyone may read the catalogue; nobody but the secret key may write.
-- ---------------------------------------------------------------------------
alter table public.card_sets enable row level security;
alter table public.cards enable row level security;

create policy "Catalogue sets are readable by everyone"
  on public.card_sets for select to anon, authenticated using (true);

create policy "Catalogue cards are readable by everyone"
  on public.cards for select to anon, authenticated using (true);

revoke insert, update, delete, truncate on public.card_sets, public.cards from anon, authenticated;
grant select on public.card_sets, public.cards to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Search. Tokens are normalized by the caller (lowercase, no diacritics).
-- Every token must match something; exact number/code/name hits rank highest,
-- and fuzzy word similarity tolerates typos.
-- ---------------------------------------------------------------------------
create or replace function public.search_cards(
  p_tokens text[],
  p_lang   text    default null,
  p_limit  integer default 40,
  p_offset integer default 0
)
returns table (
  id           text,
  lang         text,
  set_id       text,
  set_name     text,
  set_code     text,
  local_id     text,
  name         text,
  display_name text,
  rarity       text,
  image_url    text,
  has_holo     boolean,
  has_reverse  boolean,
  score        integer
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select c.id, c.lang, c.set_id, s.name, c.set_code, c.local_id, c.name, c.display_name,
         c.rarity, c.image_url, c.has_holo, c.has_reverse, sc.score
  from public.cards c
  join public.card_sets s on s.id = c.set_id
  cross join lateral (
    select sum(
      case
        when t = c.number_norm or t = lower(c.set_code) then 5
        when c.name_norm = t                            then 5
        when c.name_norm like t || '%'                  then 4
        when c.search_text like '%' || t || '%'         then 3
        when t <% c.search_text                         then 1
        else -1000
      end
    )::integer as score
    from unnest(p_tokens) as t
  ) sc
  where cardinality(p_tokens) between 1 and 8
    and (p_lang is null or c.lang = p_lang)
    and sc.score > 0
  order by sc.score desc, s.release_date desc nulls last, c.sort_number nulls last, c.local_id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

revoke execute on function public.search_cards(text[], text, integer, integer) from public;
grant execute on function public.search_cards(text[], text, integer, integer) to anon, authenticated;
