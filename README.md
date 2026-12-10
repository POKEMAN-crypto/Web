# TCG Binder

A tool for Pokémon card collectors: search every card by its Cardmarket-style name
(e.g. `Slaking (RS 12)`), browse sets, and keep your cards in virtual binders.

**Stack:** Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · Supabase (Postgres)

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the Supabase values. Never commit `.env.local`.
3. Link the Supabase CLI once: `npx supabase login`, then `npx supabase link`.
4. In Supabase → Authentication → URL Configuration, add `http://localhost:3000/**` (and your production
   `SITE_URL/**`) to **Redirect URLs**, or sign-in links won't return to the site.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on http://localhost:3000 |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route types + TypeScript |
| `npm run import:catalogue` | Dry run of the card import: downloads into `.cache/` and prints a report, writes nothing |
| `npm run import:catalogue -- --write` | Import and upsert sets and cards into Supabase (English by default; `--lang=ja` for Japanese) |
| `npm run import:prices` | Dry run of the Cardmarket price import (reads `.env.local`) |
| `npm run import:prices -- --write` | Load today's Cardmarket price guide into `card_prices`; run daily |
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` from the linked database |

Database changes live in `supabase/migrations/` and are applied with
`npx supabase db push --remote` (reads `SUPABASE_DB_PASSWORD` from the environment).

## Card data

- **Catalogue:** [TCGdex](https://tcgdex.dev), English only for now. Pokémon TCG Pocket (digital-only) is excluded.
  Japanese is supported by the schema and import (`--lang=ja`) but switched off (`ENABLED_LANGS` in
  `src/lib/catalogue/constants.ts`) because TCGdex has no image for ~70% of Japanese cards.
- **Images** (`scripts/card-images.mjs`, run by the catalogue import):
  - Grids use TCGdex's pictures (`cards.image_url`).
  - For every English set [pokemontcg.io](https://pokemontcg.io) has (matched by name, id spelling, or code and
    release day; exceptions in `data/ptcg-set-map.json`), cards are matched by number and name. Each match gets
    `cards.image_hd_url` (733×1024), used by the card page and the binder inspector. Cards TCGdex has no picture
    of get pokemontcg.io's (`image_source = 'url'`: a complete URL). Sets without a TCGdex logo or symbol get
    pokemontcg.io's. Card lists are cached in `.cache/ptcg` (a day for sets under four months old, a week otherwise).
  - Cards still without a picture (recent promos, Energy sets) are copied once from Limitless TCG's scans into
    the public storage bucket `card-images` (WebP, 245 px and 734 px wide), so visitors never load them from
    Limitless. Only with `--write`.
- **Names:** `Name (SETCODE number)`, using TCGdex's official set abbreviation. Sets without one fall back to
  `Name (number)`; verified Cardmarket codes can be added in `data/set-code-overrides.json`. Sets listed under
  `numberOnly` there show the number alone, e.g. "Greninja (XY24)" for the XY promos.
- Rarity spellings are normalized during import (see `RARITY_FIXES` in `scripts/import-catalogue.mjs`).
- **Prices:** Cardmarket's public daily price guide
  (`downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json`), loaded into `card_prices`
  by `scripts/import-prices.mjs` for the products our cards point to (`cards.cardmarket_id`). The catalogue
  import (`scripts/cardmarket-match.mjs`) checks TCGdex's id against Cardmarket's public product list
  (`products_singles_6.json`): ids pointing at Japanese products or at another card (different name, or none
  of the card's attacks) are dropped, and those cards and the ones TCGdex has no id for are matched by name
  plus ability and attack names, within the expansion that fits the set. About 120 cards (mostly trainer
  kits, which TCGdex lists without attacks) stay unmatched; their pages link to a Cardmarket search instead. Cardmarket keeps one product per card: its foil figures are the
  reverse holo; it has no separate 1st Edition or per-condition prices. Card pages show Lowest (any language) / Trend /
  30-day average per version; the inspector links to the card's offers in its condition or better
  (`cardmarketUrl` in `src/lib/prices/model.ts`); binders show their value at trend prices only (cards without a trend count as unpriced). The guide's
  "low" (shown as "Lowest (any language)") is the cheapest offer in any language; the guide has no per-language figures. Cardmarket's
  API is closed to new applications and its site must not be scraped, so live per-condition prices are
  only available through those links. Check Cardmarket's terms for price data before a public launch.

The catalogue is read-only for app users (row-level security); only the import script, using the secret key, writes it.

## Accounts and binders

- **Sign-in:** email one-time link (Supabase Auth, no passwords). `src/proxy.ts` keeps the session cookie fresh;
  pages, server actions and row-level security each check the user themselves. Supabase's built-in email sender
  allows only a few emails per hour; configure custom SMTP before launch.
- **Binders** (`binders`, `binder_slots`): only the owner can change them (row-level security). 9- or 12-pocket pages,
  20 pages to start, up to 200. Each filled pocket stores a card, its condition (Cardmarket scale MT–PO) and its
  variant; the database rejects pockets outside the binder and variants the card doesn't come in.
- **Binder view:** a two-page spread on wide screens, one page on phones. Pages turn by drag/swipe, the Prev/Next
  buttons or the arrow keys (`use-page-flip.ts`); all of a binder's filled pockets load at once so turning needs no
  request. Clicking a card opens the inspector: tilt with mouse or finger, with a foil effect chosen from the copy's
  variant and the card's rarity (`src/lib/cards/foil.ts`, styles under `.holo-card` in `globals.css`).
- **Adding several cards:** in an empty pocket's card search, clicking cards picks them, one or several, across
  searches (up to 60), each with its version and one condition for all; with one picked, "Choose a sleeve…" opens
  the full pocket form. `putCards` puts them in from that pocket onwards, then into
  earlier gaps, then on new pages (10 at a time, up to 200; `placeCards` in `lib/binders/model.ts`), in one insert.
  Master Set binders don't offer it (each pocket takes its own card).
- **Sleeves** (`binder_slots.sleeve`): every pocket has a sleeve; clear is the default, colours are an extra picked
  per card in the pocket editor. Moving a card keeps its sleeve.
- **Covers** (`binders.cover_design`): a laser-etched design per binder (original line drawings themed on the
  card types, `components/binders/cover-emblem.tsx`), or plain. The open binder starts on its closed front
  cover and ends on its closed back cover; `?page=back` opens the back, no `page` opens the front. The order of
  covers and pages is in `binders/[binderId]/book-layout.ts`.
- **Master Sets** (`binders.goal_set_id`, `binder_targets`): "Start Master Set" on a set page calls
  `start_master_set`, which makes a binder named after the set with one pocket per version of every card
  (normal, holo, reverse holo, 1st edition, as the catalogue lists them), in set-number order. Missing cards
  show in grey; a pocket takes only its own card and version (database trigger), so progress is filled pockets
  out of targets. "Fill all missing cards" (`fillMasterSet`) puts every missing card in its pocket, Near Mint,
  in one insert. Which versions were printed is worked out at import time (`scripts/printed-versions.mjs`)
  from TCGplayer's listings and TCGdex's detailed versions, because TCGdex's plain flags include promo-only
  versions and miss most XY / Sun & Moon reverse holos. Sets before Legendary Collection (May 2002) get no
  reverse holos (except six Southern Islands cards both sources list); cards TCGplayer doesn't list inherit a
  reverse when nearly all listed cards of their rarity in the set have one (not basic Energy, Pokémon-ex/EX/GX/V,
  Gold or Prism Stars, or numbered subsets such as RC or TG). Pattern reverses (Poké Ball, Master Ball, Energy)
  count as one reverse. A Master Set keeps the list it was started with; re-run the import before starting
  new ones if the rule changes.
- **Badges** (`badges`, `user_badges`, `binder_badges`): completing a Master Set earns a Master Set Star,
  awarded only by a database trigger and placed on the binder's front cover, where the owner can drag it (or
  move it with the arrow keys). Earned stays earned if cards are later removed. Add future badges as rows in
  `badges`, with their own award rule.
- **Moving cards:** hold a card to lift it (`use-card-drag.ts`), drop it on another pocket to move or swap it
  (`move_binder_card`, one transaction), or outside the binder to remove it, with Undo. The card viewer also has a
  "Move to page / pocket" form for keyboard users.

## Profiles and sharing

- **Profiles** (`profiles`): a public username and optional display name, chosen at `/profile`; the profile page is
  `/u/<username>` and lists the user's public binders. People search is `/people`. Email is never shown.
- **Public binders** (`binders.is_public`): listed on the owner's profile; anyone, signed in or not, can view them.
  Needs a username first (enforced by the database).
- **Shared with people** (`binder_shares`): the owner shares by username; the binder appears under the
  recipient's "Shared with me", even while private. Owner or recipient can remove it.
- **Share links** (`binder_links`): one secret link per binder, `/share/<token>` (16 random bytes). Anyone with it can
  view the binder, public or not; the owner can make a new link or turn it off, which stops the old one at once.
  Link viewers never read the tables: `get_shared_binder(token)` returns that one binder.
- **Trades** (`trades`, `trade_items`, `/trades`): a collector offers cards from their binders for cards in another
  collector's binders they can see (public or shared with them), up to 20 on each side; either side may be empty.
  Start from a profile or someone's binder ("Offer a trade"), or a card in their binder ("Ask for this card in a
  trade"). The recipient accepts (choosing the binder their new cards go into) or declines; the sender can cancel
  until then. Accepting moves every card at once in `respond_to_trade`, keeping condition, version and sleeve,
  into the first empty pockets (adding pages when full); if any card was moved or removed since the offer, nothing
  moves. Users only read their own trades; every change goes through `create_trade`, `respond_to_trade` and
  `cancel_trade`, which re-check ownership and visibility. The header shows how many offers wait for an answer.
- Viewing someone else's binder is always read only. Policies use helper functions in the `private` schema (not
  exposed by the API). Profile, people and share pages are marked `noindex`.
