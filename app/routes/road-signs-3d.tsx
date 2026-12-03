import { useEffect } from "react";
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  ArrowLeftIcon,
  PelicanIcon,
  SettingsIcon,
} from "~/components/brand/icons";
import { Sign3DPlayer } from "~/components/brand/sign-3d-player";
import { Sign3DSettingsSheet } from "~/components/brand/sign-3d-settings-sheet";
import { SignCredit } from "~/components/brand/sign-credit";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { LoadingPanel } from "~/components/brand/traffic-loader";
import { TrainerGuide } from "~/components/brand/trainer-guide";
import { PageHero } from "~/components/page/page-hero";
import { Button } from "~/components/ui/button";
import signs3dJson from "~/data/road-signs-3d.json";
import { stagger } from "~/lib/motion";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import type { DayRounds } from "~/lib/signs/limits";
import { useSignRounds } from "~/lib/signs/use-sign-rounds";
import type { Signs3DData } from "~/lib/signs-3d";
import { getPracticeSigns, useSigns3DStore } from "~/lib/signs-3d-store";
import { breadcrumbLd, pageMeta, ROAD_SIGN_KEYWORDS } from "~/lib/site";
import { useTrainerLink } from "~/lib/use-trainer-link";

import type { Route } from "./+types/road-signs-3d";

const board = signs3dJson as Signs3DData;

const PATH = "/road-signs/3d";
const CODES_3D = new Set(board.signs.map((s) => s.code ?? ""));

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({
      title: "3D road signs: spin Kenyan signs in 3D",
      description:
        "Recognise Kenyan road signs in 3D from any angle. Name each one before the answer shows, and the ones you miss come back sooner. Free, no signup.",
      path: PATH,
      ogImage: ogCardPath("signs3d"),
      ogImageAlt: ogCardAlt("signs3d"),
      extraKeywords: [
        "3D road signs",
        "recognise road signs Kenya",
        "Kenya road signs from angles",
        "NTSA road signs practice",
        ...ROAD_SIGN_KEYWORDS,
      ],
    }),
    {
      "script:ld+json": breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Road signs", url: "/road-signs" },
        { name: "3D signs", url: PATH },
      ]),
    },
  ];
}

/** The day's rounds, saved in the trainer's own (synced) store. */
const saveRounds = (rounds: DayRounds) => useSigns3DStore.setState({ rounds });

export default function ThreeDSigns() {
  const assetStatus = useSigns3DStore((s) => s.assetStatus);
  const start = useSigns3DStore((s) => s.start);
  const exit = useSigns3DStore((s) => s.exit);
  const categories = useSigns3DStore((s) => s.settings.categories);
  const setSettingsOpen = useSigns3DStore((s) => s.setSettingsOpen);

  // The trainer is client-side. Nothing blocks Start, but saved progress stays
  // off the first paint because `assetStatus` starts "idle".
  useEffect(() => {
    const store = useSigns3DStore.getState();
    store.configure(board);
    store.preload();
  }, []);

  const ready = assetStatus === "ready";
  // Without a pass, 3 rounds a day (owner, 2026-12-03): every new run
  // goes through the day's count (`~/lib/signs/use-sign-rounds`).
  const rounds = useSigns3DStore((s) => s.rounds);
  const gate = useSignRounds({
    trainer: "signs3d",
    rounds,
    save: saveRounds,
    start,
  });
  const { link, startRun } = useTrainerLink(board.signs, {
    ready: ready && gate.ready,
    start: gate.begin,
    exit,
  });
  const practiceCount = getPracticeSigns(board, categories).length;

  return (
    <>
      <SiteNav />
      <main className="min-h-screen text-ink">
        <div className="mx-auto w-full max-w-3xl px-5 pt-4 pb-20 sm:px-9 sm:pt-6">
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/road-signs"
              className="inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold text-ink-3 outline-none hover:text-ink focus-visible:text-ink"
            >
              <Icon icon={ArrowLeftIcon} size={16} />
              All signs
            </Link>
            <span className="text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
              Trainer № 02
            </span>
          </div>

          <PageHero
            size="md"
            className="px-0 pt-6 pb-8 sm:px-0 sm:pt-8"
            eyebrow={<SignCredit size="sm" />}
            title={
              <>
                3D road <em>signs</em>
              </>
            }
            lede="One sign at a time, modelled on its post. Spin it and read it from any angle, like on the road, then name it before the answer shows."
          />

          {!ready ? (
            <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-3xl bg-ink">
              <LoadingPanel label="Loading" size="lg" onDark />
            </div>
          ) : practiceCount === 0 ? (
            <div className="flex flex-col items-center gap-4 rounded-3xl border border-line bg-surface px-6 py-12 text-center shadow-[0_3px_0_0_var(--color-paper-lip)]">
              <span className="text-[15px] font-semibold text-ink-2">
                No signs match your category filter
              </span>
              <Button
                variant="ink"
                size="lg"
                onClick={() => setSettingsOpen(true)}
              >
                <Icon icon={SettingsIcon} size={16} />
                Open settings
              </Button>
            </div>
          ) : (
            <div className="dr-rise" style={stagger(1)}>
              <Sign3DPlayer link={link} onStart={startRun} gate={gate} />
            </div>
          )}

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <span className="text-[14px] font-semibold text-ink-3">
              Same signs, on the chart
            </span>
            <Button variant="paper" size="sm" className="rounded-full" asChild>
              <Link to="/road-signs/pelican">
                <Icon icon={PelicanIcon} size={14} />
                Pelican chart
              </Link>
            </Button>
          </div>

          <TrainerGuide
            name="3D signs"
            codes={CODES_3D}
            steps={[
              {
                title: "Choose your signs",
                body: `Drill all ${board.signs.length} signs, or open the settings and pick one class at a time. Keep them in order or shuffle them for each run.`,
              },
              {
                title: "One sign, on its post",
                body: "Each sign is modelled in 3D on its own post. The camera rests off to one side and looks up at it, the way you see a sign from the driver's seat.",
              },
              {
                title: "Spin it and name it",
                body: "Drag to turn the sign and read it from any angle. Name it before the answer shows, either after a short timer or when you tap.",
              },
              {
                title: "Mark whether you knew it",
                body: "Tap Knew it or Missed it. Missed signs come back later in the run, so you finish only when you've recalled each one.",
              },
              {
                title: "Build a separate known meter",
                body: "Spotting a sign on a post is a different skill from naming it on a chart, so the 3D trainer keeps its own progress. It's saved on this device, with no account needed.",
              },
            ]}
            why={{
              title: "Why practise the signs in 3D",
              body: [
                "On the road you rarely see a sign square on and close up. You see it at an angle, from a distance, against the sky or trees, sometimes half hidden behind a matatu. A flat picture in a book doesn't prepare you for that.",
                "Turning a sign trains you to read it in the order that works when you're driving: the shape first, then the colour, then the symbol. By the time you can make out the symbol, you should already know what kind of sign it is and be easing off if you need to.",
              ],
            }}
            tips={[
              "Spin each sign until it's nearly edge on. If you can still tell what it is from the outline and colour, you've learned it properly.",
              "Turn on auto-spin in the settings if you'd rather watch than drag.",
              "Use the chart to learn the names, then come here to check you can spot them in a more real setting.",
              "Mark yourself strictly. A sign you only got after a long look counts as missed.",
              "Open the page for any sign you keep missing. Each one explains the look-alikes that trip people up.",
            ]}
          />
        </div>

        <Sign3DSettingsSheet />
      </main>
      <SiteFooter />
    </>
  );
}
