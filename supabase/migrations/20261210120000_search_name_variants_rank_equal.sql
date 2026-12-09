-- Searching a Pokemon's name returns every card of it: "umbreon" ranks
-- Umbreon V, Umbreon VMAX, Umbreon ex and Umbreon LV.X the same as plain
-- Umbreon (a name that starts with the word counts as an exact match), and
-- names with the word later (Dark Umbreon) just below. Ties now go to the
-- newest set instead of the shortest name, which buried every V/VMAX/ex
-- under dozens of plain prints. Signature and return type are unchanged.

-- Calling a pg_trgm function loads the extension in this session, which defines
-- pg_trgm.word_similarity_threshold so the function below may set it.
select extensions.similarity('a', 'a');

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
  image_source text,
  has_normal        boolean,
  has_holo          boolean,
  has_reverse       boolean,
  has_first_edition boolean,
  score             integer
)
language plpgsql
stable
security invoker
set search_path = public, extensions
set pg_trgm.word_similarity_threshold = 0.4
as $$
declare
  filters text := '';
  t       text;
  pattern text;
begin
  if p_tokens is null or cardinality(p_tokens) not between 1 and 8 then
    return;
  end if;

  -- Tokens are inlined as quoted literals (%L) so the planner can use the trigram
  -- indexes; LIKE wildcards inside a token are escaped.
  foreach t in array p_tokens loop
    if t is null or t = '' or length(t) > 40 then
      return;
    end if;
    pattern := '%' || replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    if length(t) >= 3 then
      filters := filters || format(' and (c.search_text like %L or %L <%% c.name_norm)', pattern, t);
    else
      filters := filters || format(' and c.search_text like %L', pattern);
    end if;
  end loop;

  return query execute
    'select c.id, c.lang, c.set_id, s.name, c.set_code, c.local_id, c.name, c.display_name,
            c.rarity, c.image_url, c.image_source, c.has_normal, c.has_holo, c.has_reverse,
            c.has_first_edition, sc.score
     from public.cards c
     join public.card_sets s on s.id = c.set_id
     cross join lateral (
       select round(100 * sum(
         case
           when tok = c.number_norm or tok = lower(c.set_code)        then 5
           -- "umbreon" matches Umbreon, Umbreon V, Umbreon VMAX, Umbreon ex... equally
           when c.name_norm = tok or c.name_norm like tok || '' %''   then 5
           -- a whole word later in the name: Dark Umbreon, Espeon & Umbreon GX
           when '' '' || c.name_norm || '' '' like ''% '' || tok || '' %'' then 4.5
           when c.name_norm like tok || ''%''                         then 4
           when '' '' || c.name_norm like ''% '' || tok || ''%''         then 3.5
           when c.search_text like ''%'' || tok || ''%''              then 3
           when tok <% c.name_norm                             then 2 * word_similarity(tok, c.name_norm)
           else -1000
         end
       ))::integer as score
       from unnest($1) as tok
     ) sc
     where ($2::text is null or c.lang = $2)' || filters || '
       and sc.score > 0
     order by sc.score desc, s.release_date desc nulls last,
              c.sort_number nulls last, c.local_id
     limit $3 offset $4'
  using p_tokens, p_lang, least(greatest(p_limit, 1), 100), greatest(p_offset, 0);
end;
$$;

revoke execute on function public.search_cards(text[], text, integer, integer) from public;
grant execute on function public.search_cards(text[], text, integer, integer) to anon, authenticated, service_role;
