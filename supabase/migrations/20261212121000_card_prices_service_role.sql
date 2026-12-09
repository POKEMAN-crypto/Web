-- scripts/import-prices.mjs writes prices with the secret key (service_role),
-- which this project doesn't grant table privileges to by default.
grant select, insert, update, delete on public.card_prices to service_role;
