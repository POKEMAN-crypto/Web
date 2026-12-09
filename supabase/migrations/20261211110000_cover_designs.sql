-- Laser-etched cover designs. Each binder has one; "none" (the default) is a
-- plain cover, so existing binders look as before. Owners can change it.

alter table public.binders
  add column cover_design text not null default 'none'
  check (cover_design in ('none', 'flame', 'water', 'leaf', 'bolt', 'psychic', 'moon', 'peaks', 'star'));

grant update (cover_design) on public.binders to authenticated;

-- Same as before, now including the cover design.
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
