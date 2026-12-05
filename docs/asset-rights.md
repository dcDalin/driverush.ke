# Asset rights

Who made what DriveRush uses, and what we're allowed to do with it. Keep this up
to date when an asset or an agreement changes. No personal contact details here.

## Pelican Signs name and logo

- **Position:** Pelican Signs agreed to DriveRush using their name and logo. They get free promotion and we get a known brand. No money changes hands, so it is not a partnership and must not be described as one.
- **Used in:** the "Pelican chart" trainer name and URL, the credit line, and the logos on the chart and 3D sign posts.
- **Agreed on:** _to fill in: date_
- **Agreed by:** _to fill in: role at Pelican Signs_
- **In writing:** _to fill in: where the confirmation is kept_

## Chart and 3D models

- **Made by:** the DriveRush team, in-house. Files: `public/assets/road-signs/road-signs.v2.svg`, `public/assets/road-signs/models/`.
- **Contractors:** _to fill in: anyone paid to draw or model these, and where the assignment of rights is kept_
- Do not credit Pelican Signs as the author of this artwork.
- **Missing:** the 3D model for M.5 (Pass to the left). `M_5.glb` was an exact copy of the M.7 bicycle, so it was deleted and M.5 is out of the 3D trainer until it's re-exported. Add it back in `app/data/road-signs-3d.json` or `/tools/sign-3d`. The chart trainer still has M.5.

## Model Town Board

- **Made by:** the DriveRush team's own code, except the cars (below).
- **The board** (roads, markings, kerbs, the parking zone, the stopping box) is drawn by `app/lib/board/full-board.ts`. Its layout follows the boards Kenyan driving schools paint, and its proportions were measured off a reference drawing of one. No artwork was copied from either.
- **The cars** (since 2026-11-21) are free models from Sketchfab, downloaded with the owner's account: five cars on 2026-11-21, a van, a lorry and a crossover on 2026-11-22. Each one's licence was read on its page that day.
  - **Saloon:** "2014 Toyota Corolla E180 EU (with interior)" by Armored Wave, CC BY 4.0. https://sketchfab.com/3d-models/2014-toyota-corolla-e180-eu-with-interior-36f95efb0585464cae43a25a3b3392e8. The author says it is free to use in any project. In a comment, they ask users to remove Toyota's logos and lettering; the model's own pictures carry none, and anything modelled in its bodywork is covered by our paint.
  - **Hatchback:** "2016 Nissan Note" by snowcappedandescrash (also shown as franco/billowous), Sketchfab Free Standard. https://sketchfab.com/3d-models/2016-nissan-note-3929336debbf45a8a2e4096f1fdf5baa. The author says it was "modeled by me" in Blender and is free to use as long as nobody else takes credit. It carries a NoAI tag: not for AI training or datasets. Its materials suggest it was also used in a Roblox game. It has no wheels, so it wears the saloon's.
  - **Wagon:** "Toyota Probox" by tnikita (Ford mondeo; the file credits "mamont nikita"), CC BY 4.0. https://sketchfab.com/3d-models/toyota-probox-1b48dd220c69495e8f278376fb7a3add. It has no description. It is a SketchUp model built partly from 3D Warehouse parts, so the uploader may not be the original author of every part.
  - **Pickup:** "Toyota Hilux" by David_Holiday, CC BY 4.0. https://sketchfab.com/3d-models/toyota-hilux-417915f419f945c8a424b2a7943eb25a. Its original file is a SketchUp .kmz, which may come from 3D Warehouse.
  - **SUV:** "Urban '10 - Low poly model" by Daniel Zhabotinsky, CC BY 4.0. https://sketchfab.com/3d-models/urban-10-low-poly-model-2866efdfa943484391ef8313768e074d. A generic design by its author, who gives "unconditional permission" to use and change it.
  - **Van:** "Low Poly 2013 Toyota HiAce" by Alvin.Woodly, CC BY 4.0. https://sketchfab.com/3d-models/low-poly-2013-toyota-hiace-f83b4ed4d8534efb81def77b6c1b642d. The author describes it as their low poly HiAce, "scaled to somewhat realistic measurements"; its parts carry plain modelling names. True to size on the board.
  - **Lorry:** "Isuzu truck" by igbalabdrahmane, CC BY 4.0. https://sketchfab.com/3d-models/isuzu-truck-434367858e7240b2b93db7bedb431157. A light lorry with drop sides and a canvas cover. It has no description; its materials carry drawing-office (CAD) library names, so it is not a game model, but the uploader may not be its first author. True to size on the board.
  - **Crossover:** "Nissan X-Trail" (the first shape, 2001 to 2007) by Ruleta (romanian_guy_0069), CC BY 4.0, downloaded on 2026-11-22. https://sketchfab.com/3d-models/nissan-x-trail-11073bb28ecf42d3855457d61ea116bd. It has no description. Its original file is a .3ds with SketchUp part names, so like the wagon and the pickup it may come from 3D Warehouse and the uploader may not be its first author.
  - **Turned down:** a "2007 Toyota Yaris Hatchback" and a "2017 Toyota RAV4" (both Free Standard). Their files carry game-mod and ripping-tool part names, so they are probably taken from games. Kept out of the repository and out of the app. On 2026-11-22, a "2013 Toyota Land Cruiser Prado" by Romanov_13 (CC BY): its parts carry Roblox export names. An "Isuzu Elf truck XYZ" minibus by ann_fenek (CC BY) was on the board for a few hours that day and taken off at the owner's word: clean, but not good-looking enough. A "Phoenix '93" sports coupe by Daniel Zhabotinsky was built and dropped before it went on: clean, but not a car seen on Kenyan roads. Also passed over that day without downloading: a "2008 Toyota Vitz RS" of 395,000 triangles with tuning-shop parts (a game mod by the look of it); a "2006 Isuzu Elf" tagged with a racing game's name, a Prado that looked like a game export, and an Isuzu flatbed generated with an AI tool.
  - **What we changed** (`scripts/build-real-cars.mjs`): the cabin insides, engines and number plates removed; a dark block in the cabin; fewer triangles; smaller pictures; the bodywork made plain white for the board's paint and schools' wraps. Badges a model has are kept.
  - **Credit:** CC BY 4.0 asks for the author's name, a link to the model and the licence, and a note that it was changed. The board's settings sheet does this under "Your car" (`ModelCredit`), from the `model` entries in `app/lib/board/cars.ts`.
  - **Free Standard:** commercial use is allowed. The files must not be passed on on their own. Inside the app is fine.
  - **In the repository:** only the built models in `public/assets/board/cars/`. The downloads stay outside it, in `~/Downloads/board-cars/<car>/` on the owner's machine.
  - **Fallback:** if a model can't be fetched, the board draws the saloon modelled in our own code in `app/components/board/table/car-from-code.tsx`.
- **Retired on 2026-11-21:** the "LowPoly_Cars_01" pack's saloon, SUV and pickup (added on 2026-11-11, `scripts/build-board-cars.mjs`). The owner states the pack is free for commercial use; where it came from was never recorded.
- The table, its wood and the floor are drawn in code in `app/components/board/board-table.tsx`.
- **The theory lessons' vehicles** (since 2026-12-01) are these same models, photographed by the scenes' camera from 16 headings by scripts/build-lesson-iso.mjs (removed with the 2.5D scenes, 2026-12-03) into `public/assets/lesson/iso/`. Nothing new was downloaded for them. They are pictures of CC BY models, so the credit above covers them too: the lessons need the same `ModelCredit` shown somewhere a learner can reach (_to do: it is only in the board's settings sheet today_).
- **Removed on 2026-11-11:** the cars and trees from Kenney's "Racing Pack" (CC0), used by the earlier 2D game. They are no longer in the repository.

## Theory lessons: people, trees and buildings

- **What they are:** the little people, trees, buildings, lamps, cones and barriers in the theory lessons' scenes and the course covers. Pictures of 3D models, made by scripts/build-lesson-iso.mjs (removed with the 2.5D scenes, 2026-12-03) into `public/assets/lesson/iso/` (leaves and house roofs recoloured).
- **Where the models come from:** Kenney's free kits, downloaded from kenney.nl on 2026-12-01 with the owner's go-ahead. Each kit's own `License.txt` says Creative Commons Zero (CC0): free for commercial use, no credit required.
  - **Mini Characters** (2.0), https://kenney.nl/assets/mini-characters: the people until 2026-12-02; no longer used (replaced by Quaternius', below).
  - **Nature Kit** (2.1), https://kenney.nl/assets/nature-kit: trees and bushes.
  - **City Kit (Commercial)** (2.1), https://kenney.nl/assets/city-kit-commercial: shops and blocks.
  - **City Kit (Roads)**, https://kenney.nl/assets/city-kit-roads: street lamps, cones, barriers, poles.
  - **City Kit (Suburban)**, https://kenney.nl/assets/city-kit-suburban: houses, garden trees, fences, planters.
  - **Car Kit**, https://kenney.nl/assets/car-kit: downloaded, not used (the lessons use the board's own cars).
- **In the repository:** the pictures, and the models the 3D scenes load with each kit's colour sheet (public/assets/lesson/models/ (removed with the 2.5D scenes, 2026-12-03), copied by scripts/build-lesson-models.mjs (removed with the 2.5D scenes, 2026-12-03); CC0 allows it). The kits themselves stay outside it, in `~/Downloads/lesson-assets/<kit>/` on the owner's machine (the scripts read them from there, or from `LESSON_ASSETS`).
- **Credit:** none is required. Kenney asks for none; a mention is a courtesy we can add with the car models' credit.
- **The people** (since 2026-12-02): Quaternius' realistic characters, CC0 (quaternius.com/license.html: free for commercial use, no credit required), downloaded with the owner's go-ahead on 2026-12-02 from Poly Pizza, where Quaternius publishes them one by one: "Animated Woman" (https://poly.pizza/m/qJ2gsTUBHL; the woman), "Animated Woman" (https://poly.pizza/m/nIItLV9nxS; the woman in a dress), "Casual Character" (https://poly.pizza/m/kZ3DmIoGip; the man) and "Hoodie Character" (https://poly.pizza/m/gKLBoRsyKe; drawn smaller as the child). Seven more of his were downloaded to compare and not used. scripts/build-lesson-people.mjs (removed with the 2.5D scenes, 2026-12-03) keeps each one's walk and relaxed stand, gives skin and hair the tones of a Kenyan street, and packs them (about 185 KB each, from about 1.4 MB). The downloads stay outside the repository, in `~/Downloads/lesson-assets/quaternius-people/`; the packed files are copied into public/assets/lesson/models/quaternius/ (removed with the 2.5D scenes, 2026-12-03) by `build-lesson-models.mjs`. The boda boda's rider is the same man, posed seated by code (app/components/lesson/scene3d/rider-pose.ts (removed with the 2.5D scenes, 2026-12-03)).
- **Not covered yet:** a boda boda with its rider is still drawn by hand. No free model of one was found (searched again 2026-12-01: only .blend files and licences other than CC0).
- **Physics:** until 2026-12-03 the scenes' traffic ran on planck.js (MIT); it now runs on Rapier (below).
- **The ground** (tar, grass, paving) is three photographed textures from Poly Haven, downloaded on 2026-12-01 with the owner's go-ahead, all CC0 (polyhaven.com/license: no credit required, commercial use allowed): "Aerial Asphalt 01" by Rob Tuytel (https://polyhaven.com/a/aerial_asphalt_01), "Leafy Grass" and "Concrete Pavement" by Charlotte Baglioni (https://polyhaven.com/a/leafy_grass, https://polyhaven.com/a/concrete_pavement). scripts/build-lesson-ground.mjs (removed with the 2.5D scenes, 2026-12-03) cuts them to small tiles tinted to the board's paint, in `public/assets/lesson/ground/`. The downloads stay outside the repository, in `~/Downloads/lesson-assets/textures/`.

## Theory lessons in 3D (since 2026-12-03)

The theory scenes are real 3D (`app/components/lesson/world3d/`), built by `npm run build:lesson-world` (`scripts/build-lesson-world.mjs`) from downloads kept outside the repository in `~/Downloads/lesson-assets/world/`, fetched on 2026-12-03 with the owner's go-ahead. Everything is credited on `/credits` (`app/guides/credits.mdx`).

- **People and animals:** Microsoft Rocketbox (https://github.com/microsoft/Microsoft-Rocketbox), MIT licence (the licence text must ship: it is on `/credits`). Avatars Male_Adult_04, Male_Adult_12, Male_Adult_18, Female_Party_02, Female_Adult_11, Male_Child_02 (chosen for African skin tones); clips m/f_walk_neutral_01 (root travel removed), m/f_idle_neutral_01, m_run_fast_01; animals Goat_Brown_01, Donkey_Grey_01, Bird_Chicken_Brown_01, Cow_Brown_01 (no clips). Converted from FBX with FBX2glTF (npm `fbx2gltf`, BSD), textures to WebP.
- **Surfaces, skies, props:** Poly Haven (https://polyhaven.com), CC0: textures worn_asphalt, sparse_grass, red_laterite_soil_stones, concrete_pavement, painted_plaster_wall, corrugated_iron, rusty_corrugated_iron, painted_metal_shutter; HDRIs rural_asphalt_road (day), sunset_jhbcentral (dusk), preller_drive (night); models street_lamp_02 (not used: a Victorian lantern), shrub_03, football.
- **Built in our own code:** dukas, two-storey blocks and houses with their mabati roofs and hand-painted name boards (made-up Swahili names, no real business), the Kenyan streetlight, roads, kerbs and markings, the boda boda.
- **Cars:** the board's own models (above).
- **Physics:** Rapier by Dimforge (https://rapier.rs, `@dimforge/rapier3d-deterministic-compat`), Apache License 2.0. Used only at build time and in the authoring tools; phones play the baked runs.
- **Sketchfab picks** (downloaded by the owner on 2026-12-03, all CC BY 4.0, credited on `/credits`; built by `npm run build:lesson-world` from `~/Downloads/lesson-assets/world/sketchfab/`): Pulsar 135 LS by EmanuelRestrepoVelez (the boda's bike), Zebu Bull by MilySonaManohar (cattle, its walk clip only), Acacia tree by evolveduk, the Gravel Rally tree pack by deni_spa (hedge cypress, plantation pine, locust, fruit tree, bush, scrub; one shared file), concrete road barrier photoscanned by widthRider (graffiti still on its texture, not used yet).
- **Downloaded, not used:** the "Isuzu NQR Kenyan nganya" bus by samydepapelo3 (242k triangles that will not simplify, and part names like `Meshpart13Mtl` and `i_airbag_0` that look ripped from a game), the scanned Indian Auto Rickshaw (the scan takes its ground and a wall with it), a second concrete barrier by lahoainhan, Isuzu D-Max by niev (the research flagged the uploader's catalogue as of unclear origin), Realistic Tree by danielpetrov (too heavy; the tree pack replaces it).
- **Size budget** (owner 2026-12-03: users' phones are normal ones): the build fails when a file is over its kind's budget (`BUDGET_KB` in the script): a texture 120 KB, a person 320 KB, an animal 120 KB, a model 320 KB, the vegetation file 600 KB.
- **Turned down:** Sketchfab uploaders whose catalogues are game rips (supercarmodels, Tyler_Dave, nguyenhoanglam20100609, vj32621); Mixamo (no redistribution of the files); RenderPeople free (no redistribution); Ready Player Me (closed).

## The car's cabin (theory chapter 5, since 2026-12-05)

- **Source:** the board's saloon model again, "2014 Toyota Corolla E180 EU (with interior)" by Armored Wave, CC BY 4.0 (credit above). The owner downloaded it again on 2026-12-05 to `~/Downloads/cabin/corolla-e180/` (outside the repository); its `license.txt` says CC BY 4.0, commercial use allowed, credit required.
- **What we changed** (`npm run build:cockpit`, `scripts/build-cockpit.mjs`): the cabin is cut out of the car and turned over into a right-hand-drive one, with the pedals, steering wheel and dials slid across instead and the switchgear's lettering put right in its picture; the left-hand-drive footrest is removed; moving parts are made separate. A manual's gear lever, boot and clutch pedal are added in our own code (`app/components/lesson/cabin/made-parts.tsx`), with the model's own materials.
- **Badges:** Toyota's badge stays on the steering wheel, as in the board's cabin (owner, 2026-11-27). The author asks users to remove Toyota's logos and lettering; the owner's call is recorded here.
- **In the repository:** only the built files, `public/assets/lesson/cabin/cabin.<hash>.glb` and `cabin-low.<hash>.glb`.
- **Turned down on 2026-12-05:** the Toyota AE86 by TinoD2 (CC BY; owner: too old), the Volvo S90 Recharge by lazercar (CC BY; built and shown, owner: too modern), the Honda e by Xlay3D (electric), a generic hatchback rig by Kinetic Vehicles (Free Standard; a budget look), paid models of Kenyan-street Toyotas (3dmodels.org, Squir: their licences want the file protected from extraction). Also passed over as of unclear origin: niev's and Res1n's "HQ interior" uploads (named as Squir's paid models), geyges' 2024-26 cars, RPMRender (tags its uploads "Ripper"), a Volvo V50 (its page says it is ripped from a GTA5 mod), a Chevrolet Malibu (its page says it came from a piracy site).

## Driving schools' brands (Model Town Board sponsors)

- **What they are:** each school's name, logo and car paint, copied from the school's own car and logo so the board car is recognisably theirs. Drawn by `scripts/sponsor-art/<id>/design.mjs`, built by `npm run build:sponsors` into `seed/fixtures/liveries/<id>/`, and published to Supabase Storage (the `school-media` bucket) with `npm run livery:publish <id>` (`docs/schools/media.md`). Schools' own logo uploads (dashboard, Profile) are theirs and stored there too.
- **Heltz Driving Academy:** copied from the owner's photo of their car (`scripts/sponsor-art/heltz/reference.jpg`). Their real car has no roof board; the one on the board cars is our design in their look (owner, 2026-11-21).
  - **Agreement and artwork:** _to fill in: who at Heltz agreed, when, and where their artwork files are kept_
- **Top Gear Driving School** (added 2026-11-21): copied from three photos of their cars and their logo, supplied by the owner (`scripts/sponsor-art/topgear/reference-*.{png,jpg}`, `logo.jpg`). The TG mark is traced from their logo. Their door lettering has no free match, so its letters are drawn to the photo's shapes.
  - **Agreement and artwork:** _to fill in: who at Top Gear agreed, when, and where their artwork files are kept_
- **Blixen Auto Driving School (B.A.D.S)** (added 2026-11-22): copied from photos of their cars and their logo, supplied by the owner (`scripts/sponsor-art/blixen/reference-*.jpg`, `logo.jpg`). The photos were cropped to the cars and the roof board before they were added, so no person appears in them. Their steering-wheel logo and the big BADS are traced from their logo. Their phone number is on the paint as on their cars, and the board links to their site, bads.co.ke (owner, 2026-11-22).
  - **Agreement and artwork:** _to fill in: who at Blixen agreed, when, and where their artwork files are kept_
- **AA Driving School (AA Kenya)** (added 2026-11-22): copied from photos of their cars and their logo, supplied by the owner (`scripts/sponsor-art/aa/reference-*.jpg`, `logo.png`). The one photo with people in it was cropped to the roof board and the bonnet before it was added. Their logo, lion included, is traced from the one they publish. The board links to their site, aakenya.co.ke. AA Kenya is a large organisation with a well-known mark: have their agreement in writing before relying on this.
  - **Agreement and artwork:** _to fill in: who at AA Kenya agreed, when, and where their artwork files are kept_
- **Petanns Driving School** (Petanns Kenya, "Shule Ya Wakenya"; added 2026-11-22): copied from photos of their cars and their emblem, supplied by the owner (`scripts/sponsor-art/petanns/reference-*.jpg`, `logo.jpg`). Their emblem is shown as their own picture; it has a photograph of a car in it, whose own rights are theirs to answer for. Its outline is traced for one-colour places. Their phone number is on the paint as on their cars. Their real cars carry no roof board; the one on the board cars is our design in their look. No link: none of their material shows a site.
  - **Agreement and artwork:** _to fill in: who at Petanns agreed, when, and where their artwork files are kept_
- **Stega Driving School** (Nairobi, est. 1995; added 2026-11-26): copied from street photos of their real fleet and the logo on their own site (`scripts/sponsor-art/stega/reference-*.jpg`, `logo.png`). Stega runs several paint jobs, so each board vehicle wears the Stega car closest to it, redrawn clean from the photos (owner, 2026-11-26): the red Demio, the blue Fielder, the white and turquoise Axio, the white splash Axio, the Team STEGA Mazda and their white truck. Their logo is traced from their site's (`trace.mjs`). Their roof board, a blue oval with STEGA in yellow bulb letters, is copied from their cars, not our design. Their phone number is on the paint as on their cars, and the board links to their site, stegadrivingschool.com. Not copied from the photos: number plates, the other traffic and the people in the street, lettering on glass.
  - **Agreement and artwork:** _to fill in: who at Stega agreed, when, where the car photos came from, and where their artwork files are kept_
- **Typefaces standing in for the schools' lettering** (all SIL Open Font License, files and licences in `scripts/sponsor-art/fonts/`): Rubik Mono One and Righteous (Heltz); Anton, Alfa Slab One and Arvo Bold (Top Gear); Poppins and Michroma (Blixen); Poppins (AA); Alfa Slab One, Kaushan Script and Poppins (Petanns); Black Ops One, Alfa Slab One, Anton and Poppins (Stega). Only pictures made with them are shipped, never the font files.
- **If a school's sponsorship ends:** in the console, End its sponsorship (its cars stop taking turns) and Retire its livery if its own learners should stop seeing it too; then remove its files from the bucket through the Storage API (`docs/schools/media.md`).

## Voice clips

- **Made with:** ElevenLabs, on a paid plan. The clips in `public/assets/road-signs/sounds/` carry ElevenLabs content tags.
- **Receipt:** _to fill in: where the proof of the paid plan is kept_
- **File names:** some clip names don't match their sign's code, because the chart's codes are one off from the source list. M.7 plays `M.6.mp3`, M.8 plays `M.7.mp3`, M.9 plays `M.8.mp3`, and P.16 and P.17 play each other's. `audioSrc` in the data files is the source of truth. `P.38.mp3` is unused.

## Promo video music

- **Made by:** the DriveRush team, in-house. The three music beds in `marketing/social/music/` are generated by `marketing/social/make-music.mjs` from code alone. No samples, loops or third-party recordings.
- The videos' other sounds are the app's own effects and voice clips (see Voice clips).
- **Mixkit (videos 18 to 20, added 2026-11-16):** music `mk-midnight-funk` ("Midnight Funk", Michael Ramir C., Mixkit #1147), `mk-sweet-september` ("Sweet September", Arulo, #282), `mk-complicated` ("Complicated", Arulo, #281), and the effects in `marketing/social/sfx/` (#1061 tick, #577 drum roll, #2903 whoosh impact, #1490 whoosh, #3005 pop, #2870 correct tone, #948 buzzer, #600 bell). Mixkit Stock Music Free License and Sound Effects Free License, read on mixkit.co/license on 2026-11-16: commercial use in social media video posts and online marketing ads allowed, no credit needed; not allowed: redistributing the files on their own, remixing the music into a music-only track, registering them with a rights management service. So the raw files are never passed on, and only the finished videos are posted. The whole `marketing/` folder is kept out of git (`.gitignore`). A claim on a post goes to team@mixkit.co.
- **Mixkit (film 39, added 2026-11-27):** music `mk-feast-from-the-east` ("Feast From The East", Michael Ramir C., Mixkit #829) and the effects `beep` (#988 alarm clock beep), `riser` (#1144 short space stutter intro rise), `sub` (#2299 short bass hit), `coin` (#1992 coin win notification) and `glitch` (#2951 digital glitch break) in `marketing/social/sfx/`, same licences and rules as above.
- **Mixkit (film 40, added 2026-11-27):** music `mk-savana` ("Savana", Andrew Ev, Mixkit #186), same licence and rules as above.

## Sign notes

- **Source:** written in DriveRush's own words on 2026-11-04, from NTSA / Highway Code material. Same instructions, no new facts.
- **Stored in:** `app/data/road-signs-pelican.json` and `app/data/road-signs-3d.json`. Keep the two identical by sign code.

## If Pelican's permission ever ends

1. Remove `SignCredit` and the footer line that says the name and logo are used with permission.
2. Rename the trainer in the copy, and move `/road-signs/pelican` to a new URL with a 301.
3. Remove the logo from the 3D models: it's one material per model (`lambert8_Pelican_Logo*`), on 78 of 84 models, about 4% of the geometry.
4. Remove the Hi-Way Signs banner and Pelican logo from the chart: 31 elements around x 826-1077, y 463-673. No sign overlaps them.
5. Remove "Pelican" from the SEO keywords in `app/lib/site.ts`, the social cards and the blog posts, then regenerate the cards with `npm run build:og`.
