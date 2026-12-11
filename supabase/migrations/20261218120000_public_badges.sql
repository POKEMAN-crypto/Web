-- Badges on profiles: everyone can see the badges of anyone with a profile
-- (profiles are public). Reading only; badges are still awarded only by the
-- trigger. Badges of people without a profile stay as private as before.
create policy "Badges of people with a profile are public" on public.user_badges
  for select to anon, authenticated
  using (exists (select 1 from public.profiles p where p.id = user_badges.user_id));
