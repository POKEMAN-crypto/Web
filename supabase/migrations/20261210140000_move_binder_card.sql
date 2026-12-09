-- Move a card to another pocket of the same binder, swapping with the card
-- already there, as one atomic step (a half-done swap must never lose a card).
--
-- security invoker: runs as the signed-in user, so row-level security limits
-- it to their own binders; a pocket in someone else's binder reads as empty.
-- The binder_slots triggers still check that the target pocket exists.

create function public.move_binder_card(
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

  insert into public.binder_slots (binder_id, page, slot, card_id, condition, variant, created_at)
  values (p_binder, p_to_page, p_to_slot, src.card_id, src.condition, src.variant, src.created_at);

  if had_dst then
    insert into public.binder_slots (binder_id, page, slot, card_id, condition, variant, created_at)
    values (p_binder, p_from_page, p_from_slot, dst.card_id, dst.condition, dst.variant, dst.created_at);
  end if;
end;
$$;

revoke execute on function public.move_binder_card(uuid, smallint, smallint, smallint, smallint) from public, anon;
grant execute on function public.move_binder_card(uuid, smallint, smallint, smallint, smallint) to authenticated, service_role;
