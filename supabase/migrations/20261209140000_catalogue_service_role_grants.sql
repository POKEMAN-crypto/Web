-- The import script writes the catalogue with the secret key (service_role).
-- New Supabase projects no longer grant table privileges to service_role by default.
grant select, insert, update, delete on public.card_sets, public.cards to service_role;
grant execute on function public.search_cards(text[], text, integer, integer) to service_role;
