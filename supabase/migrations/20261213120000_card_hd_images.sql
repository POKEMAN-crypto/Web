-- HD card pictures and a home for pictures we host ourselves.
--
-- cards.image_hd_url: a full URL of a larger picture (pokemontcg.io / Scrydex,
-- or our own copy), used by the big views (card page, inspector). Grids keep
-- the light image_url. Filled by scripts/import-catalogue.mjs.
--
-- image_source gains the value 'url': image_url is then a complete URL rather
-- than a base the app adds a size suffix to (see cardImageUrl).
--
-- Storage bucket card-images: public, read-only for everyone; pictures of
-- cards no image service offers, copied once by the import (secret key), so
-- visitors never load them from the community site they came from.

alter table public.cards add column image_hd_url text;

alter table public.cards drop constraint cards_image_source_check;
alter table public.cards add constraint cards_image_source_check check (image_source in ('tcgdex', 'pokemontcg', 'url'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-images', 'card-images', true, 2097152, array['image/webp'])
on conflict (id) do nothing;
