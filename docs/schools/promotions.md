# Promotions: exclusive liveries and ads

DriveRush staff run two kinds of paid promotion from the console (owner,
2026-12-03), with no commit and no deploy:

- **Exclusive liveries**: car wraps (the saloon's, and any other vehicles'
  the partner runs), and a roof board if the partner's cars have one, that
  the learner's car wears when they have no running school pass. A company
  that pays for one is a premium client; the first is Faras (owner,
  2026-12-04): saloon, hatchback, SUV and pickup, no roof board. The first
  sponsor is Gonasi, the edtech platform (owner, 2026-12-10): all eight
  vehicles, no roof board, a wrap drawn in its brand since it runs no cars.
  The first paid promotion is Precision Automotive, a Nairobi garage
  (owner, 2026-12-12): all eight vehicles, no roof board, on a white body
  (no black vehicles: they read badly on the board).
  At most **5** are live at the same moment. Everyone with no running
  school pass sees them take turns, on their own paid pass too: there are
  never plain cars (owner, 2026-12-10). A ride-hailing
  partner (Faras, Yego and the like, owner 2026-12-04) has no roof board:
  its promotion has a `wrap` and no `top_board`. A school's own livery (its
  `school_liveries` row) is a different thing: only that school's learners
  with a running pass see it ([media.md](media.md)). Making either, step by
  step: [livery-generation.md](livery-generation.md).
- **Ads**: pictures a company (or a school) pays to show in places on the
  board and in lessons: a billboard, a shop board, a roof board, the
  classroom banner, a lesson card.

Every promotion belongs to an **advertiser**: a driving school (it pays as
itself) or a company. Deals are a record only: what it is worth
(`amount_kes`) and when it is paid up to (`paid_until`). No money moves
through promotions.

## Where things are

| What                                    | Where                                                                               |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| Tables, triggers, `active_promos()`     | `supabase/schemas/promos/` (enums, tables, functions, triggers, rls)                |
| The bucket                              | `supabase/schemas/storage/promo_media_bucket.sql`, and `supabase/config.toml`       |
| Media path CHECKs                       | `supabase/schemas/promos/functions/promo_media_checks.sql`                          |
| Tests                                   | `supabase/tests/database/promos.test.sql`, `app/schemas/promos.test.ts`             |
| Data layer                              | `app/database/promos/` (`queries.ts`, `mutations.ts`, `media.server.ts`)            |
| Forms and the read shape                | `app/schemas/promos.ts`                                                             |
| The app's `Promo`, the store, the cache | `app/lib/promos/` (`types.ts`, `store.ts`, `catalog.server.ts`)                     |
| The console                             | `app/routes/console/promos.tsx` and its modals, `app/components/console/promos.tsx` |
| Its actions                             | `app/lib/promos/action.server.ts`                                                   |
| Local fixtures and the publish script   | `seed/fixtures/promos/`, `seed/promo-publish.ts`, `seed/src/promos.ts`              |

## The tables

- `advertisers`: name, kind (`school` with its `school_id`, one advertiser
  per school; or `company`), contact name and email, notes. Archived, never
  deleted; archiving one switches all its promotions off.
- `promos`: advertiser, `slug` (unique), title, kind (`livery` or `ad`),
  colours (`paint`, `ink`), `media` (below), `use_school_livery`, `active`,
  `starts_at` and `ends_at` (`ends_at` null runs until switched off),
  `weight` (1 to 10), `paid_until`, `amount_kes`, `archived_at`,
  `first_active_at` (set the first time it goes on).
- `promo_placements`: an ad's places, `(promo_id, slot)` with `active`.
- `promo_audit_events`: every change to the three above, by triggers: who
  (`actor_id`), the action, and the columns that changed (`from_values`,
  `to_values`). Append-only, no foreign keys, so a deleted promotion keeps
  its history.

**Shown now** means switched on, not archived, its advertiser not archived,
and now inside `[starts_at, ends_at)`. The console takes Kenyan calendar
days: the first day's start to the last day's end (`app/lib/promos/dates.ts`).

### The rules the database holds

`private.promos_before_write()` and `private.promos_before_delete()`:

| Refusal (`P0001`)       | When                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `livery_cap`            | Switching a livery on (or moving its dates) would make 6 live at some moment: every livery on, not archived and not over is counted. |
| `promo_incomplete`      | Switching on a livery with no car wrap, or an ad with no place ticked that has its picture.                                          |
| `advertiser_archived`   | Switching on a promotion whose advertiser is archived.                                                                               |
| `not_school_advertiser` | `use_school_livery` on a company's promotion.                                                                                        |
| `promo_fixed`           | Changing a promotion's kind or advertiser (make a new one).                                                                          |
| `promo_was_live`        | Deleting a promotion that has ever been on (`first_active_at` set): archive it instead. One never switched on may be deleted.        |

`app/database/result.ts` turns each into the sentence the console's toast
shows. Archiving a promotion switches it off, which frees its place.

### Who reads and writes

Staff only (`private.is_staff`, a password or Google session), directly
through row level security, like school liveries: read, insert, edit,
switch on and off, archive, delete (one never on). `created_by` and
`first_active_at` are not granted. Learners and guests never read the
tables: they read `active_promos()`.

## What the app reads: `active_promos()`

Anyone may call it (guests included). It returns a JSON array of the
promotions shown now, heaviest `weight` first, with public fields only:
never `paid_until`, `amount_kes`, contacts or notes.

```json
[
  {
    "id": "8b04...",
    "slug": "heltz-exclusive",
    "kind": "livery",
    "title": "Heltz Driving Academy",
    "colours": { "paint": "#f4a20c", "ink": "#1d2fc2" },
    "weight": 6,
    "media": {
      "wrap": {
        "hi": "promo-media/<id>/wrap/<hex>.webp",
        "lo": "promo-media/<id>/wrap/<hex>.webp"
      },
      "top_board": {
        "path": "promo-media/<id>/top_board/<hex>.webp",
        "width": 1024,
        "height": 341,
        "metres": { "width": 1.35, "height": 0.45 },
        "cut": 0.04,
        "edge": "#e3271b"
      }
    },
    "placements": [],
    "school": { "slug": "heltz", "name": "Heltz Driving Academy" }
  }
]
```

- `media` paths carry their bucket (`promo-media/...`, or `school-media/...`
  for a school's promotion with `use_school_livery`, which wears the
  school's live livery's saloon wrap and roof board instead of its own).
- `media` keys: `wrap` (`{hi, lo}`, the saloon: the one a livery needs to go
  live), `wrap_<car>` (`{hi, lo}`, optional, for `hatchback`, `wagon`,
  `crossover`, `suv`, `pickup`, `van`, `lorry`; `PROMO_WRAP_CARS` in
  `app/schemas/promos.ts`), `top_board` (optional: Faras's cars have none),
  `billboard`, `shop_board`, `logo`, `banner` (each `{path, width, height}`).
- `placements` lists only the places switched on whose picture exists:
  `billboard` draws `billboard`, `shop_board` draws `shop_board`,
  `roof_board` draws `top_board`, `board_room_banner` draws `banner`,
  `lesson_card` draws `logo` (`private.promo_slot_media`).
- A livery without a wrap and an ad with no place to show are left out.
- `school` is set for a school advertiser, else null.

### In the app

The server reads it once every 5 minutes with the publishable key
(`loadActivePromos`, `app/lib/promos/catalog.server.ts`), turns every path
into a URL (`toPromo`, `app/lib/promos/types.ts`) and hands the list to
every page in the root loader (`promos`), which primes the store
(`primePromos`). A page older than 10 minutes refreshes it from
`/api/promos` (`app/routes/api/promos.ts`, CDN-cached like
`/api/board-schools`). A console change forgets this server's copy at once;
other servers catch up within the 5 minutes.

```ts
import { usePromos } from "~/lib/promos/store";
import { adsFor, exclusiveLiveries, pickByWeight } from "~/lib/promos/types";

const promos = usePromos();
const livery = pickByWeight(exclusiveLiveries(promos), roll); // wrap, topBoard
const billboard = pickByWeight(adsFor(promos, "billboard"), roll); // billboard.src
```

`Promo` has `id`, `slug`, `kind`, `title`, `colors` (`paint`, `ink`),
`weight`, `wrap` (`CarPaint`, the saloon's), `cars` (every vehicle it
wraps, the saloon included), `topBoard` (`TopBoard`, as the board's roof
board takes it; none for cars without one), `billboard`, `shopBoard`, `logo`, `banner` (each
`{src, width, height}`), `placements` and `school`. Which learners see an
exclusive livery (those with no running school pass) is decided where the
board picks a livery, not here. `promoSponsor` (`app/lib/promos/sponsors.ts`)
turns a company's livery into a board school with `livery.cars = cars`, so a
learner who has not picked a car gets one of the wrapped vehicles
(`board-player.tsx`) and the lesson scenes fall back to the saloon. Staff
(only staff) pin one with `?sponsor=promo-<slug>` on the board, or look at it in
`/tools/sponsor?id=promo-<slug>`.

### Where ads show, and to whom

Paid ads are shown to every learner but those on a running school pass
(`seesPromotions`: free and own-pass learners alike, owner 2026-12-10),
never on a running school pass's board or scenes, and never with
`?promos=off` (the stills' photographers) or in a `/tools/og` still. A
scene carries at most **one ad touch** besides the learner's car (owner,
2026-12-03): `pickSceneAd` (`app/lib/promos/scene-ad.ts`) takes the places
a scene has room for and draws one (ad, place) by weight, an ad in two
places no likelier than one in a single place.

| Place               | Where                                                                                                                                                                                                   | When it is drawn                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `billboard`         | The roadside billboard behind the far verge of a lesson's street scene, or the first one on a lab's open road (`world3d/brand-billboard.tsx`); with no ad it carries the visit's school, else DriveRush | One roll per page visit: every scene in the lesson shows the same |
| `shop_board`        | The first duka or block in a lesson scene: the ad's picture as a sign on its verandah, instead of a painted name (`dukas.tsx`)                                                                          | The same roll as the hoarding: a visit shows one or the other     |
| `roof_board`        | The roof of every car standing on the board's roads (a lane lesson's line-up, a task's other cars), never the learner's own, never a car in a school's paint (`table/scene.tsx`)                        | One roll per task                                                 |
| `board_room_banner` | The classroom's banners round the board (`Room`, `table/room.tsx`), only when no school hangs its own there                                                                                             | The same roll as the roof boards: a task shows one or the other   |

The lesson places share `useLessonSceneAd` (`app/components/lesson/world3d/scene-ad.ts`), drawn among the places the scene has (`LessonAdPlaces`): a street whose buildings are all houses has only its billboard, a lab road with no open stretch (so no billboard) only its dukas' boards, so the visit's ad is never rolled onto a place the scene lacks.
Each scene waits for its ad's picture behind its loader, at most 8 s, then
goes without. Every showing is counted once per view with
`analytics.promoShown({ promo, place })`.

## The bucket

`promo-media` is public, 5 MB a file, WebP, PNG and JPEG only (SVG can
carry script), like `school-media`. Paths are content names,
`<promo_id>/<kind>/<sha256, 16 hex>.<ext>`, cached for a year; the CHECKs
keep every path in its own promotion's folder. Staff list, upload, replace
and delete (`private.is_promo_path`); nobody else writes, and nobody lists.

The console's upload sends one picture to the server, which sizes it with
sharp and stores WebP with the staff member's own session
(`app/database/promos/media.server.ts`):

| Picture      | Stored at                                    |
| ------------ | -------------------------------------------- |
| `wrap`       | square only: 2048 (hi) and 1024 (lo)         |
| `wrap_<car>` | the same as `wrap`, one per vehicle          |
| `top_board`  | 1024 wide, with its metres, corner cut, edge |
| `billboard`  | 1536 x 512, cropped to fill                  |
| `shop_board` | 1024 x 384, cropped to fill                  |
| `logo`       | 512 wide, near-lossless                      |
| `banner`     | 2048 x 384, cropped to fill                  |

The file a new upload replaces is removed.

## The console

`/console/promos` (side menu: Promotions):

- The list: search by title or short name, filter by kind, status (live
  now, on, off, archived) and advertiser, all in the address. "3 of 5
  exclusive liveries live", and a warning when all 5 are taken.
- Each row's switch puts it on or off in one tap; a refusal (the cap, no
  pictures) comes back as a toast.
- New promotion (`/console/promos/new`): kind, advertiser, title, short
  name, colours, weight, first and last day, the deal, and an ad's places
  or a school's "wear the school's live livery". It is made switched off
  and opens its own page.
- A promotion (`/console/promos/<id>`): the same details, one upload per
  picture, its history, Archive or Restore, and Delete while it has never
  been on (`/console/promos/<id>/archive|restore|delete`).
- Advertisers (`/console/promos/advertisers`): the list, new and edit
  modals, archive and restore.

The overview has a "Promotions live" tile.

## Local testing

`npm run db:reset` has no promotions. Five fixtures make a working setup
(`seed/README.md`):

```bash
npm run promo:publish faras -- --live             # Faras, a premium client: saloon, hatchback, SUV and pickup, no roof board
npm run promo:publish gonasi -- --live            # Gonasi, the first sponsor: all eight vehicles, no roof board
npm run promo:publish precision -- --live         # Precision Automotive, the first paid promotion: all eight vehicles, white body
npm run promo:publish heltz-exclusive -- --live   # an exclusive livery for the seeded heltz school
npm run promo:publish savanna-tyres -- --live     # a made-up company's ad in every place: billboard, shop board, roof board, banner, lesson card
```

The full demo (`npm run db:seed`) publishes and switches on all five. A
company's livery art is made as in [livery-generation.md](livery-generation.md);
Faras is the worked example (`scripts/sponsor-art/faras.json`,
`faras/design.mjs`, `faras/trace.mjs`); Gonasi (`gonasi/`) is the one for a
partner with no cars of its own, its wrap drawn from its logo on all eight
vehicles.
