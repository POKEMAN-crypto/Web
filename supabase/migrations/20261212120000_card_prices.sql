-- Cardmarket prices, from Cardmarket's public daily price guide
-- (downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json),
-- loaded by scripts/import-prices.mjs for the products our cards point to
-- (cards.cardmarket_id). Prices are in euros.
--
-- Cardmarket keeps one product per card; its "foil" figures (the -holo fields
-- in the file) are for the reverse holo of that card. The guide has no separate
-- 1st Edition prices and no prices per condition.

create table public.card_prices (
  cardmarket_id  integer primary key,
  avg            numeric(12, 2),  -- average sell price
  low            numeric(12, 2),  -- lowest current offer ("From")
  trend          numeric(12, 2),
  avg1           numeric(12, 2),
  avg7           numeric(12, 2),
  avg30          numeric(12, 2),
  avg_foil       numeric(12, 2),
  low_foil       numeric(12, 2),
  trend_foil     numeric(12, 2),
  avg1_foil      numeric(12, 2),
  avg7_foil      numeric(12, 2),
  avg30_foil     numeric(12, 2),
  guide_date     timestamptz not null  -- when Cardmarket made the price guide
);

alter table public.card_prices enable row level security;

create policy "Card prices are readable by everyone"
  on public.card_prices for select
  to anon, authenticated
  using (true);

revoke insert, update, delete, truncate on public.card_prices from anon, authenticated;
grant select on public.card_prices to anon, authenticated;
