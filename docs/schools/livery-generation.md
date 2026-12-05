# Making liveries (locally), then sending them to the hosted project

A livery is how a partner's cars look on the Model Town Board: the paint on
each car, the board on the roof (if their cars have one), the classroom's
banner and posters, the marks on the table, and the pictures the site shows.
They are made on a laptop from what the partner gives us, checked on the
local stack, then uploaded to the hosted project. Nothing is committed to
`public/`, and no deploy is needed: a livery is data
([media.md](media.md)).

How it goes (owner, 2026-12-04): the owner hands over the partner's cars
and brand (below); Claude, in this repo, writes the design and builds the
livery folder; it is checked locally; then it is sent to the hosted project
from the console or a terminal.

## 1. What to hand over

One brief per partner. The more of it there is, the closer the cars are to
the real ones.

| What                    | Why                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| Name, short name (slug) | The slug names every folder (`aa`, `stega`, `faras`)                                                        |
| Kind                    | A **driving school** (a full livery), or a **partner** such as a ride-hailing app (an exclusive livery)     |
| Logo                    | SVG best; a large PNG is traced into a vector (`trace.mjs`, needs `brew install potrace`)                   |
| Brand colours and fonts | Hex values; font files if they are not Google Fonts                                                         |
| Photos of the real cars | Front, both sides, rear and roof of each kind of car they run; saved as `reference-*.jpg` beside the design |
| Which board vehicles    | Any of the eight below; a school usually wants them all, each fitted to its real car where there is one     |
| Roof board: yes or no   | Many cars have none (ride-hailing cars, some schools). With one: a photo, and its words                     |
| Words for the room      | Phone, website, tagline: the banner and the two posters (schools only)                                      |

The board's vehicles (`app/lib/board/cars.ts`): saloon, hatchback, wagon,
pickup, SUV, van, lorry and crossover. Each is a real Kenyan road model;
a partner's real car is painted onto the nearest one (Stega's real fleet,
one car per vehicle, is the example: `scripts/sponsor-art/stega/`).

## 2. Two kinds of livery

|                               | A driving school                                                | A partner (ride-hailing app, brand)                                     |
| ----------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Stored as                     | `school_liveries`, its files in the school-media bucket         | an exclusive-livery promotion (`promos`, kind `livery`), in promo-media |
| Cars painted                  | Every board vehicle given                                       | The saloon, and any other vehicles it runs (`wrap_<car>`)               |
| Roof board                    | Optional                                                        | Optional                                                                |
| Room (banner, posters, marks) | Yes                                                             | No                                                                      |
| Who sees it                   | Learners on that school's pass; every learner while it sponsors | Learners with no pass, taking turns with the others (at most 5 live)    |
| Folder                        | `seed/fixtures/liveries/<slug>/`                                | `seed/fixtures/promos/<slug>/promo.json` and its pictures               |
| Sent with                     | the console's Livery tab, or `npm run livery:publish`           | the console's Promotions page, or `npm run promo:publish`               |

Ride-hailing partners (Faras, Yego and the like) are partners: their cars
wear no roof board, so their promotion has a wrap and no `top_board`.
Exclusive liveries and their rules: [promotions.md](promotions.md).

A partner's exclusive livery paints the saloon (`wrap`, the one it needs)
and any other vehicles it has wraps for (`wrap_hatchback`, `wrap_suv`, ...;
owner, 2026-12-04). A learner who has not picked a car gets one of the
wrapped ones; one who picked another vehicle sees it plain. Faras, the
first premium client, wraps the saloon, hatchback, SUV and pickup.

## 3. Make it locally

### 3.1 The design

Everything for one partner lives in `scripts/sponsor-art/`:

- `<slug>.json`: the brand file. `design` points at the design module
  (`"faras/design.mjs"`), `fonts` names files in
  `scripts/sponsor-art/fonts/`, `colors.base` is the body colour. A partner
  with no design of its own can use a ready style instead (`style`: sweep,
  split or heritage, from `scripts/sponsor-art/styles/`) with its
  `wordmark` and `tagline`.
- `<slug>/design.mjs`, drawn in metres on each car's real panels
  (`scripts/sponsor-art/lib.mjs`: `kit`, `lockup`, `line`, `loadFont`). It
  exports:
  - the paint for each car (`default({ k, fonts, brand })`);
  - `logo({ fonts, mono })`;
  - `banner({ fonts })` and `posters({ fonts })` (schools);
  - `TOP_BOARD` and `topBoard({ fonts })`: **leave both out for cars with
    no roof board**; no `topboard.webp` is made then;
  - `COLORS`.
- `<slug>/trace.mjs` traces the logo into an SVG; `reference-*.jpg` are the
  photos the paint is copied from.
- A hand-made `<slug>/<car>.png` or `.svg` replaces the design for that car.

### 3.2 Build the folder

```bash
npm run build:sponsors <slug>
```

`scripts/build-sponsor-art.mjs` reads the brand file and the design and
writes `seed/fixtures/liveries/<slug>/`:

- `<car>-wrap4-hi.webp` (2048) and `-lo.webp` (1024) for each car;
- `banner-hi.webp`, `banner-lo.webp`, `poster-logo.webp`,
  `poster-lessons.webp`;
- `logo.webp` and `logo-mono.webp` (the marks drawn on the table);
- `topboard.webp`, only when the design has a roof board.

`--cars saloon,van` builds only those cars; `--style split` tries a style.
"wrap4" is the cars' UV layout (`?v=4` in `cars.ts`): a new layout is new
file names everywhere.

Then write `livery.json` beside them by hand (the build does not):

```json
{
  "label": "Their real fleet (2026-12-04)",
  "base": "#f7f7f4",
  "rail": { "gold": "#e8212b", "red": "#2c63d8" },
  "topBoard": { "width": 1.35, "height": 0.45, "cut": 0.05, "edge": "#2c63d8" },
  "brand": { "paint": "#e8212b", "ink": "#1e69a7" },
  "note": "What it copies, and from where."
}
```

`topBoard` is only read when the folder has `topboard.webp`; leave the
default in for a livery with none. `brand` is read by the full local seed
only; the console and `livery:publish` take the school's brand colours from
its profile.

A partner's brand file says `"promo": true` and lists its vehicles in
`cars`: the build then writes its wraps and `logo.webp` straight into
`seed/fixtures/promos/<slug>/` (no room art, no `logo-mono.webp`, no
`livery.json`). Its `promo.json` names the saloon's wrap under `wrap`, the
others under `wraps`, and leaves out `top_board` for cars with none:
`seed/fixtures/promos/faras/` and `scripts/sponsor-art/faras/` are the
example.

### 3.3 Check it on the local stack

With the local stack up (`npm run db:start`) and the dev server running:

1. Publish it locally (a school must exist locally with that slug: the full
   seed has the six sponsors; a new one is made in the console first):

   ```bash
   npm run livery:publish <slug> -- --live
   ```

   A partner: `npm run promo:publish <slug> -- --live`.

2. Look at it:
   - `/tools/sponsor?id=<slug>`: every part (each car, the roof board, the
     room);
   - `/model-town-board/play?sponsor=<slug>`: on the board, driving (signed
     in as staff: the board ignores `?sponsor=` from anyone else);
   - optionally `npm run render:sponsor <slug>` (Blender; five cars).
3. The car menu's pictures: `npm run build:car-thumbs` (into
   `<slug>/thumbs/`).
4. The board pictures (the site's picture of the board and the share card):
   on the school's Livery tab in the local console, **Board pictures**
   ([media.md](media.md#board-pictures-from-the-console-owner-2026-12-04)).
   For the folder too (the full seed uploads them):
   `SPONSOR=<slug> SCALE=2 npm run build:og -- board-3d`, then
   `node scripts/school-stills.mjs <slug> public/og/board-3d-<slug>.png`
   and delete that PNG.
5. `npm test`: `app/lib/board/livery-files.test.ts` holds every folder in
   `seed/fixtures/liveries/` to the folder's rules (every part there, all
   cars, a readable `livery.json`).

Sizes to keep to: a car's paint 40 to 200 KB, the roof board, banner and
posters 20 to 45 KB each, logos 15 to 30 KB, every file under 5 MB
([media.md](media.md#formats-owner-2026-11-29)).

## 4. Send it to the hosted project

The partner must exist there first: a school is made in the hosted console
(**New school**, the same slug), a partner as an advertiser in
**Promotions**.

### From the console (no terminal)

- **A school:** its page, **Livery** tab, **Upload livery**, and pick the
  folder (`seed/fixtures/liveries/<slug>/`). A folder without a roof board
  is fine: the form says so. With no stills in it, the console goes straight
  on to **Board pictures**, takes them in the browser and saves them. Then
  **Preview** and **Publish**.
- **A partner:** **Promotions**, its promotion, upload the saloon wrap
  (`saloon-wrap4-hi.webp`), each other vehicle's (`Car wrap: hatchback`,
  ...), the logo and, if any, the roof board; switch it on.

### From a terminal

Add the hosted project's public settings to `.env.local` (Supabase
dashboard, Project Settings, API):

```
LIVERY_SUPABASE_URL=https://<project>.supabase.co
LIVERY_SUPABASE_PUBLISHABLE_KEY=<publishable key>
LIVERY_STAFF_EMAIL=<your staff email>
```

Then, for each:

```bash
npm run livery:publish <slug> -- --hosted
```

```bash
npm run promo:publish <slug> -- --hosted
```

It signs in as you (staff, your password typed and never stored), asks you
to type the slug, uploads only the files the bucket lacks and saves a
**draft**. `--live` publishes it at once and replaces the school's live
livery; without it, preview and publish in the console. Run it from the
checkout that has the new folder: another checkout's folder is older.

## 5. Gotchas

- Vehicles stay ones common on Kenyan roads; a partner's car is fitted to
  the nearest board vehicle, never a new model just for them.
- A car is never shown plain then painted: the board waits for the model,
  the paint and the roof board together (8 seconds at most).
- A 2048 wrap is about 21 MB of graphics memory; line-ups wear the 1024 one.
- Never put a partner's art in `public/`, and never commit `marketing/`
  (render checks land there).
- The hosted board shows plain cars until a livery is published there.
