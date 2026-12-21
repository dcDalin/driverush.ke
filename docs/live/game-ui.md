# The class's game interface: a blueprint

The owner asked (2026-12-19) for the live class to look and work like a
strategy or builder game made by a studio, not a web page: "emulate the
ui/ux of strategy games", "it still feels very rookie", "overhaul it like
a pro". This page is what we learnt from the genre and the rules the
screens follow. It covers the computer frame (860 px wide and 560 px high,
or more: `apps/live/app/lib/class/game-frame.ts`); tablets and phones keep
their touch layout (`classroom.md`).

We take conventions from the genre, never one game's look, art, names or
layout.

## What we studied

- Strategy games: the build sidebar of the Command & Conquer line, the
  command card and console of StarCraft II and Warcraft III, Age of Empires
  II and IV, Company of Heroes 2 and 3, Supreme Commander.
- Builders and sims: The Sims 4's build and buy, Cities: Skylines I and II,
  Planet Coaster and Planet Zoo, Two Point Hospital, Factorio, Anno 1800,
  Frostpunk, Mini Motorways, Townscaper.
- Two-role sessions: virtual tabletops (Foundry VTT, Roll20, Owlbear Rodeo,
  Tabletop Simulator, Fantasy Grounds), esports spectating (Dota 2,
  Counter-Strike, StarCraft II observers), party and classroom games
  (Kahoot, Jackbox, Among Us meetings, Gartic Phone, Minecraft Education).
- Game UX writing: Celia Hodent's usability heuristics, "Beyond the HUD"
  (diegetic, spatial, meta and screen interface), designing for peripheral
  vision, "Juice it or lose it" and its answer.
- Accessibility: the Xbox Accessibility Guidelines (text 101, contrast 102,
  captions 104, input 107, motion 117), the Game Accessibility Guidelines,
  AbleGamers' player experience patterns.

Sources we leaned on most:

- Strategy game interface do's and don'ts:
  <https://www.gamedeveloper.com/design/ui-strategy-game-design-dos-and-don-ts>
- Designing a heads-up display for peripheral vision:
  <https://www.gamedeveloper.com/design/perceiving-without-looking-designing-huds-for-peripheral-vision>
- Reducing visual confusion:
  <https://www.gamedeveloper.com/design/how-to-reduce-visual-confusion-in-your-game>
- A reference write-up of a classic sidebar's layout values:
  <https://iron-curtain-engine.github.io/iron-curtain-design-docs/player-flow/reference-ui.html>
- Factorio's undo and redo: <https://factorio.com/blog/post/fff-412>
- Cities: Skylines II tutorials and hints:
  <https://colossalorder.fi/news/behind-the-scenes-6-tutorials-advisor/>
- Foundry VTT's roles and turn tracker:
  <https://foundryvtt.com/article/users/>,
  <https://foundryvtt.com/article/combat/>
- Xbox Accessibility Guidelines:
  <https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101>

## The rules

1. **The board is the hero.** It is the brightest, most saturated thing on
   the screen; the frame is dark and quiet and passes a greyscale test.
   Nothing covers the middle of the board. The frame takes about a fifth
   of the screen at most.
2. **One frame, each part one job.** A top bar for the class (its state,
   the wheel, the instructor's own controls); a sidebar for the map and
   the room (Build first for the instructor); a console under the board,
   never under the sidebar, for what is picked and its orders. Panels are
   joined to the screen's edges as one frame, not cards floating on a
   background.
3. **Same world, gated powers.** The instructor and the learner have the
   same frame. A learner's console has their own keys (hand, the wheel,
   signal, views) where the instructor's has orders.
4. **Build tiles are pictures.** Lit three-quarter pictures on a 5:4 tile,
   a short name on a band along the bottom, the real length in the corner,
   in tabs that never scroll (Vehicles, On the road, The drive). Size and
   what it is in the tooltip, not on the tile.
5. **Placing is drag and drop, only** (owner, 2026-12-19: "it MUST be drag
   and drop"). Builders also allow click to arm; ours does not: a click on
   a tile says to drag it.
6. **Validity shows before you let go.** The piece rides over the board
   facing its lane on a footprint plate, green where it can go and red
   where it cannot, and a chip by the piece says why in two or three words
   ("Roads only", "Something's there"). Colour is never the only sign.
7. **A bad drop leaves nothing behind.** Letting go where the piece cannot
   go puts nothing down, says why once, and the tile is ready again.
8. **Orders sit in a fixed 5 by 3 grid.** An order keeps its square
   whatever is picked: turning is always top left, Let go (Esc) bottom
   left, Take off or Clear always bottom right. Empty squares are drawn
   as empty sockets, so the grid never shifts. Every order has a key, shown
   on the key and in its tooltip.
9. **Tooltips have one anatomy.** Name and key on the first line, one or
   two lines of what it does, a reason line when it cannot be used. They
   wait a moment before opening and stay quick between neighbours.
10. **The wheel is always in sight.** Who drives and the turn's time sit in
    the middle of the top bar, quiet until the last fifth of the turn, then
    amber. The driven car is marked on the board itself.
11. **Alerts are short lines, not pop-ups.** A raised hand, a request to
    drive, a refusal: one line with an icon at the board's top left, gone
    after a few seconds, never over the middle. Nothing that needs no
    answer interrupts.
12. **Hints follow the hand.** A strip along the board's bottom edge says
    the two or three keys that matter now (dragging, a piece picked,
    nothing picked), in place of paragraphs.
13. **The camera's own buttons live on the map**, not over the board:
    closer, further, the whole board, the roundabout, the angle, turning
    and saved views ([live-together.md](live-together.md)). The one
    exception is the compass, on the board only while it is turned, as a
    map app's: on a phone there is no map.
14. **Every state has an icon and a word as well as a colour.** Teal is
    picked or on, amber asks for attention, red takes away or is live,
    green is talking or allowed.
15. **Readable.** Labels 12 px semibold and body 13 to 14 px in the frame,
    tabular numbers for times and counts, contrast at least 4.5:1 for text
    and 3:1 for icons, a dark backplate behind anything over the board.
    Motion respects reduced motion.

## The frame

```
┌ top bar: state · title │ the wheel (driver, time) │ own controls · End ┐
├──────────────────────────────────────────────┬────────────────────────┤
│ alerts                         board status  │ map (view buttons)     │
│                                              │ camera · on stage      │
│                 THE BOARD                    │ tabs: Build Room Chat  │
│                                              │       Poll Rules       │
│ hints for what is in hand                    │ the tab's content      │
├──────────────────────────────────────────────┤                        │
│ portrait │ name, lines │ 5 × 3 orders        │                        │
└──────────────────────────────────────────────┴────────────────────────┘
```

- Top bar 44 px. Sidebar 272 px, 320 px from 1280 px wide. Console 168 px,
  keys 48 px, 52 px on a screen 800 px high or more.
- The learner's console: portrait, where they stand (waiting, watching,
  next, in line, driving) and their keys. Their mic, sound and saving data
  are in the top bar.

## What we chose not to copy

- Click to arm a piece and click to place it (rule 5).
- Grid hotkeys (Q W E R across the grid): the console keeps letters that
  name the order (V move, P draw, R arrow), easier for an instructor who
  plays no games.
- All-caps labels and ornate metal frames: sentence case and flat dark
  steel read better and age better.
