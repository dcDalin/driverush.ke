# UI components

Every control is a shadcn component from `packages/ui/src/components/ui/`
(`@workspace/ui`, shared by both apps), in the house look: house icons
(`@workspace/ui/components/icons/icon` + `icons.ts`, never an icon pack),
house colour tokens (`bg-{voice}` with `text-{voice}-foreground`),
raised buttons and tiles (see Depth), 44 px touch targets, and one
placeholder rule (owner, 2026-12-05):

- a part whose shape is known (a card, a list, a stat, a table, lines of
  text) waits as a **skeleton** the size of what replaces it, so nothing
  jumps: `Skeleton`, `SkeletonText`, `SkeletonCard`, `SkeletonRows`,
  `SkeletonStat`, `SkeletonTable` inside a `SkeletonGroup` that says what is
  loading (`packages/ui/src/components/ui/skeleton.tsx`), usually as `<Streamed>`'s
  fallback (`docs/forms-and-data.md`, Loading data fast). Draw what the
  page already knows for real (titles, labels, names from the frame) and
  hold as many rows as the answer will have when a count says; a part of
  fixed shape too rich to draw twice (a console page of charts and tables)
  waits as `SkeletonGhost`: the real part drawn from typical stand-in
  figures, every run of text a bar (`.dr-ghost` in `app/motion.css`);
- a full-screen wait (the 3D board, a lesson, a game, a map) shows the
  **traffic-light loader** (`LoadingPanel`, `TrafficLoader`);
- a button that waits shows shadcn's **spinner** (`Button isLoading`).

A traffic light anywhere else (a lesson's scene, an answer, the light a
learner sets) is the loader's own signal head, held still:
`TrafficSignal` (or `SignalHeadArt` inside an SVG) from
`packages/ui/src/components/brand/traffic-loader.tsx`, with the lamps to light.

## The look

Clean, like Brilliant (owner, 2026-12-03: "simplistic, clean", the whole
site), in DriveRush's colours. Pages are calm: lots of room, one column,
few borders, one main action.

- **Headlines** are the serif (`font-headline`, Instrument Serif, normal
  weight, tight tracking), with the phrase that matters in an `<em>`:
  italic, and in rush on a page's own headline. Everything else is Inter
  (`font-sans`), and `font-display` (Inter Tight) for small titles in cards.
  The fonts are served from the site itself (`packages/ui/src/styles/fonts.css`, owner,
  2026-12-10), each with a fallback face sized to match, so the text does
  not move when the font arrives; never add a Google Fonts link back.
- **Money** is IBM Plex Mono (owner, 2026-12-10: every amount in the app):
  `<Money>` (`packages/ui/src/components/ui/money.tsx`) around a written amount
  (`<Money>{kes(n)}</Money>`, or `<Money kes={n} />`), or `font-money` on a
  whole money column, a chart's readout or a skeleton's stand-in amount.
  It keeps an amount on one line. Charts take `money` (`GroupedBars`,
  `TrendLines`); `Waterfall`, `MrrMovements` and the cohort grid are money
  already. Text nobody sees drawn (an aria-label, a `title`, a CSV, an
  email) keeps the plain formatters (`money`, `kes`). Latin only and four
  static weights, not preloaded: a page without an amount loads none of it.
- **The top of a page** is `PageHero` (`app/components/page/page-hero.tsx`):
  a small uppercase line, the serif headline, a lede in `text-ink-3`, the
  page's one main action (a `rush` pill, `rounded-full`) and at most one
  quiet second, then what the page leads with (`children`). `size="lg"` for
  a landing, `md` for a course or list page; `align="start"` for a reading
  page.
- **A section** is `PageSection` (`page-section.tsx`): a centred serif title,
  a short lede, then the content in one column (`wide` max-w-5xl for cards,
  `narrow` max-w-3xl for reading). No grey bands, no ink blocks, no rules
  between sections: room does the separating (`py-14 sm:py-20`).
- **Cards** are `rounded-3xl border border-line bg-surface`, standing on a
  2-3px `--paper-lip` edge (`shadow-[0_3px_0_0_var(--color-paper-lip)]`); a
  card you tap is `raised` (see Depth). Pictures inside sit in a
  `rounded-2xl` frame.
- **Colour** is mostly ground, ink and one accent: `bg-paper`, `bg-surface`,
  `text-ink` / `text-ink-2` / `text-ink-3`, rush for the one action and the
  headline's phrase, Kenya green for progress. State colours only for state.
- **Chrome:** the header is a floating pill (`AppBar`); the phone tab bar
  is light with a soft pill under the current tab; the footer is quiet, on
  the page's ground.
- **Copy** stays short: one line of lede, no pitches, no em dashes.
- **Lesson emphasis** (owner, 2026-12-04): what you must not do in ink
  capitals over a thin rush line, limits in ink capitals, numbers with
  their units on a plate, an author's bold as an amber highlighter stroke;
  set when drawn (`docs/lessons.md`, "Type and emphasis").
- **The Model Town Board** looks like a theory lesson (product,
  2026-12-05): its cards, popups and panels follow the site's theme, light
  or dark, on the same tokens (`bg-surface`, `border-line`, the paper lip).
  Labels over a card are the lesson's eyebrow (`font-display`, bold,
  `tracking-wider`, capitals, `text-ink-2`), titles and popup headings the
  serif (`font-headline`), everything else Inter, no monospace. Ink is the
  thing to do next, rush a primary step on a popup, green and red only for
  passed and stopped, info blue for a hint and the pins and cars to pick
  (`state-now`, as a lesson's hotspots), warning amber for a lost star. Only
  what is drawn on the table keeps its own colours (`game-wrong`,
  `game-goal`, the route line).

## Depth

What can be pressed stands up; what you type into or read lies flat
(owner, 2026-12-02, replacing the flat buttons of 2026-11-11).

- **Raised:** buttons (every filled and outlined `Button` variant), answer
  tiles (`AnswerButton`, toggle items, Sort bins, Order and FillBlank
  chips), and cards you tap (`Item` as a link or button, the course tree's
  cards, home's course tiles, the board's level tiles). They stand on a lip
  in a darker shade of their own colour and sink onto it when pressed: the
  `raised` utility with a `lip-*` colour (`lip-rush`, `lip-ink`,
  `lip-green`, `lip-amber`, `lip-gold`, `lip-paper`, `lip-tile`,
  `lip-tile-picked`, `lip-tile-right`, `lip-tile-wrong`) and `lip-sm` or
  `lip-lg` for the height, all in `packages/ui/src/styles/globals.css` (the
  design system both apps import).
- **Resting:** a `Card` stands on a 2px edge of `--paper-lip`, not pressed.
- **Flat:** inputs, textareas, selects (a 2px border, rush on focus), text
  buttons (`ghost`, `link`, `quiet`, `quiet-rush`), and
  everything that is only read.
- A lip is always darker than what it holds up, in both themes. `cn`
  knows the `lip-*` and `rounded-soft` names, so a later one wins.

### Field heights

A field is as tall as the buttons in its form (owner, 2026-12-03): one
scale for both, `sm` 36px, `default` 44px, `lg` 52px, `xl` 56px. `Input`,
`SelectTrigger` and the code boxes (`InputOTPSlot`) read it from
`<ControlSize size="...">` (`packages/ui/src/components/ui/control-size.tsx`), so a
form whose buttons are `xl` (the sign-in sheet, the pass offers) says so
once; one field can pass its own (`fieldSize` on `Input`, `size` on
`SelectTrigger`). Never set a field's height with a class. Phones get 16px
type in every field, so iOS does not zoom the page on focus.

## Page chrome

The site's top bar (`SiteNav`), footer (`SiteFooter`) and phone tab bar
(`TabBar`) are drawn once by a layout route, as React Router intends, never
by a page:

- `app/routes/layouts/site-layout.tsx` wraps every site page in `SiteFrame`
  (`app/components/brand/site-frame.tsx`) and fades only its outlet
  (`PageTransition`, `app/components/brand/page-transition.tsx`), so the bars
  stay mounted while its pages change.
- `app/routes/layouts/account-layout.tsx` groups the pages about one person
  (the pass, their schools): `privatePage` middleware and
  `handle: { footer: false }` (`SiteHandle` in `app/lib/nav.ts`).
- The game, the dashboards and the tools sit outside the site's layout in
  `app/routes.ts`, with their own chrome or none. `app/routes.test.ts` says
  which pages are where.
- Errors keep the chrome: the site layout's boundary and the root's draw
  `RouteError` inside `SiteFrame`; a dashboard's boundary keeps its menu
  when the frame loaded.

## Adding a component

Add it in shadcn's own shape by hand (the kit imports from the `radix-ui`
package); do not run `npx shadcn add`, which would pull in an icon pack.
Swap its icons for house ones and its colours for house tokens.

## What to reach for

| Need                                | Use                                                                                                                                                                                                                                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Any button                          | `Button` (`rush`, `ink`, `paper`, `ghost`, `amber`, `green`, `link`, `quiet`, `quiet-rush`; sizes up to `icon`, `stamp`, and `xl`, the full-width pill at the foot of a lesson step). `isLoading` while its action runs: disabled, with a spinner (`Spinner`, `packages/ui/src/components/ui/spinner.tsx`). |
| A button shaped like something else | `asChild` on `Button`, `Item` or `Card` with one child.                                                                                                                                                                                                                                                     |
| A form field                        | The field kit, `@workspace/ui/components/ui/forms/server` (route actions) or `/client` (browser forms): `InputField`, `TextareaField`, `SelectField`, `CheckboxField`, `CheckboxGroupField`, `SwitchField`, `OtpField`. Label, error and description are wired for screen readers.                          |
| A one-time code                     | `OtpField` (shadcn input-otp).                                                                                                                                                                                                                                                                              |
| A list row                          | `Item` (`default`, `outline`, `muted`).                                                                                                                                                                                                                                                                     |
| A panel                             | `Card`.                                                                                                                                                                                                                                                                                                     |
| On/off, pick one                    | `Toggle`, `ToggleGroup`, `Switch`.                                                                                                                                                                                                                                                                          |
| A menu                              | `DropdownMenu`.                                                                                                                                                                                                                                                                                             |
| Tabs                                | `Tabs`.                                                                                                                                                                                                                                                                                                     |
| A confirm                           | `AlertDialog`.                                                                                                                                                                                                                                                                                              |
| A side panel                        | `Sheet`.                                                                                                                                                                                                                                                                                                    |
| A part that streams in              | `<Streamed resolve fallback>` (`app/components/data/streamed.tsx`) with a skeleton from `packages/ui/src/components/ui/skeleton.tsx` as the fallback.                                                                                                                                                       |
| A message after an action           | `toast` (sonner); from an action, remix-toast's `dataWithSuccess` / `dataWithError`.                                                                                                                                                                                                                        |

## Kept custom on purpose

These draw something shadcn has no part for, so they stay plain elements
(owner, 2026-11-24; still true after the 2026-11-25 overhaul):

- markers pinned to the 3D table: pins (`board-spot-picks`), line-up cars
  (`board-car-picks`), the finish chip (`board-finish-cue`);
- the game's expandable task card (`board-player`);
- the joystick: a 3D stick drawn in the table's canvas (`drive-stick`, a
  drei `Hud`), its words kept in the page (`board-controls`);
- image overlay boxes (`image-region-editor`) and the tap-anywhere reveal
  area (`image-focus-player`);
- the 3D scenes, the canvas and the SVG brand art.

The internal tools' list rows are `Item` too (#7).
