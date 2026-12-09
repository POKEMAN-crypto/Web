-- Cards can take their image from TCGdex or, where TCGdex has none, from pokemontcg.io.
-- image_url holds a base URL; the app appends the size/format suffix for the source.

alter table public.cards
  add column image_source text not null default 'tcgdex'
  check (image_source in ('tcgdex', 'pokemontcg'));

-- Return type changes, so the function is recreated.
drop function public.search_cards(text[], text, integer, integer);

create function public.search_cards(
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
  image_source text,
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
         c.rarity, c.image_url, c.image_source, c.has_holo, c.has_reverse, sc.score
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
