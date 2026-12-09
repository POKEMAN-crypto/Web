-- Coloured card sleeves. Every pocket has a sleeve; "clear" (the default)
-- looks like before, other colours are chosen per card as an extra.
-- Moving a card keeps its sleeve, and share links show it.

alter table public.binder_slots
  add column sleeve text not null default 'clear'
  check (sleeve in ('clear', 'black', 'white', 'red', 'blue', 'green', 'yellow', 'purple', 'pink', 'gold'));

-- Same as before, now carrying the sleeve along with the card.
create or replace function public.move_binder_card(
  p_binder    uuid,
  p_from_page smallint,
  p_from_slot smallint,
  p_to_page   smallint,
  p_to_slot   smallint
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  src       public.binder_slots%rowtype;
  dst       public.binder_slots%rowtype;
  had_dst   boolean;
begin
  if p_from_page = p_to_page and p_from_slot = p_to_slot then
    return;
  end if;

  select * into src from public.binder_slots
   where binder_id = p_binder and page = p_from_page and slot = p_from_slot
   for update;
  if not found then
    raise exception 'That card was moved or removed. Reload the page and try again.'
      using errcode = 'check_violation';
  end if;

  select * into dst from public.binder_slots
   where binder_id = p_binder and page = p_to_page and slot = p_to_slot
   for update;
  had_dst := found;

  delete from public.binder_slots
   where binder_id = p_binder
     and ((page = p_from_page and slot = p_from_slot) or (page = p_to_page and slot = p_to_slot));

  insert into public.binder_slots (binder_id, page, slot, card_id, condition, variant, sleeve, created_at)
  values (p_binder, p_to_page, p_to_slot, src.card_id, src.condition, src.variant, src.sleeve, src.created_at);

  if had_dst then
    insert into public.binder_slots (binder_id, page, slot, card_id, condition, variant, sleeve, created_at)
    values (p_binder, p_from_page, p_from_slot, dst.card_id, dst.condition, dst.variant, dst.sleeve, dst.created_at);
  end if;
end;
$$;

-- Same as before, now including each pocket's sleeve.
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
    ), '[]'::jsonb)
  )
  from public.binder_links l
  join public.binders b on b.id = l.binder_id
  left join public.profiles p on p.id = b.owner_id
  where p_token ~ '^[A-Za-z0-9_-]{22}$'
    and l.token = p_token;
$$;
