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
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` from the linked database |

Database changes live in `supabase/migrations/` and are applied with
`npx supabase db push --remote` (reads `SUPABASE_DB_PASSWORD` from the environment).

## Card data

- **Catalogue:** [TCGdex](https://tcgdex.dev), English only for now. Pokémon TCG Pocket (digital-only) is excluded.
  Japanese is supported by the schema and import (`--lang=ja`) but switched off (`ENABLED_LANGS` in
  `src/lib/catalogue/constants.ts`) because TCGdex has no image for ~70% of Japanese cards.
- **Images:** TCGdex; for English cards TCGdex has no image of, [pokemontcg.io](https://pokemontcg.io) is used after
  confirming the image exists. The source is stored per card (`cards.image_source`).
- **Names:** `Name (SETCODE number)`, using TCGdex's official set abbreviation. Sets without one fall back to
  `Name (number)`; verified Cardmarket codes can be added in `data/set-code-overrides.json`.
- Rarity spellings are normalized during import (see `RARITY_FIXES` in `scripts/import-catalogue.mjs`).

The catalogue is read-only for app users (row-level security); only the import script, using the secret key, writes it.

## Accounts and binders

- **Sign-in:** email one-time link (Supabase Auth, no passwords). `src/proxy.ts` keeps the session cookie fresh;
  pages, server actions and row-level security each check the user themselves. Supabase's built-in email sender
  allows only a few emails per hour; configure custom SMTP before launch.
- **Binders** (`binders`, `binder_slots`): private to their owner (row-level security). 9- or 12-pocket pages,
  20 pages to start, up to 200. Each filled pocket stores a card, its condition (Cardmarket scale MT–PO) and its
  variant; the database rejects pockets outside the binder and variants the card doesn't come in.
- **Binder view:** a two-page spread on wide screens, one page on phones. Pages turn by drag/swipe, the Prev/Next
  buttons or the arrow keys (`use-page-flip.ts`); all of a binder's filled pockets load at once so turning needs no
  request. Clicking a card opens the inspector: tilt with mouse or finger, with a foil effect chosen from the copy's
  variant and the card's rarity (`src/lib/cards/foil.ts`, styles under `.holo-card` in `globals.css`).
