import { useEffect } from "react";
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  ArrowLeftIcon,
  SettingsIcon,
  Sign3DIcon,
} from "~/components/brand/icons";
import { ImageFocusPlayer } from "~/components/brand/image-focus-player";
import { PelicanSettingsSheet } from "~/components/brand/pelican-settings-sheet";
import { SignCredit } from "~/components/brand/sign-credit";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { LoadingPanel } from "~/components/brand/traffic-loader";
import { TrainerGuide } from "~/components/brand/trainer-guide";
import { PageHero } from "~/components/page/page-hero";
import { Button } from "~/components/ui/button";
import pelicanJson from "~/data/road-signs-pelican.json";
import type { ImageFocusData } from "~/lib/image-focus";
import { stagger } from "~/lib/motion";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import { getPracticeRegions, usePelicanStore } from "~/lib/pelican-store";
import { SIGN_COUNT } from "~/lib/road-signs";
import type { DayRounds } from "~/lib/signs/limits";
import { useSignRounds } from "~/lib/signs/use-sign-rounds";
import { breadcrumbLd, pageMeta, ROAD_SIGN_KEYWORDS } from "~/lib/site";
import { useTrainerLink } from "~/lib/use-trainer-link";

import type { Route } from "./+types/road-signs-pelican";

const board = pelicanJson as ImageFocusData;

const PATH = "/road-signs/pelican";
const PELICAN_CODES = new Set(board.regions.map((r) => r.code ?? ""));

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({
      title: "Pelican road signs chart: Kenya signs trainer",
      description:
        "Memorise Kenyan road signs on the Pelican chart. Name each sign before the answer shows, and the ones you miss come back sooner. Free, no signup.",
      path: PATH,
      ogImage: ogCardPath("pelican"),
      ogImageAlt: ogCardAlt("pelican"),
      extraKeywords: [
        "Kenya road signs game",
        "road signs quiz Kenya",
        "NTSA road signs practice",
        ...ROAD_SIGN_KEYWORDS,
      ],
    }),
    {
      "script:ld+json": breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Road signs", url: "/road-signs" },
        { name: "Pelican chart", url: PATH },
      ]),
    },
  ];
}

/** The day's rounds, saved in the trainer's own (synced) store. */
const saveRounds = (rounds: DayRounds) => usePelicanStore.setState({ rounds });

export default function PelicanSigns() {
  const assetStatus = usePelicanStore((s) => s.assetStatus);
  const start = usePelicanStore((s) => s.start);
  const exit = usePelicanStore((s) => s.exit);
  const categories = usePelicanStore((s) => s.settings.categories);
  const setSettingsOpen = usePelicanStore((s) => s.setSettingsOpen);

  // The trainer is client-side: stash the board and load the chart. Start waits
  // for the chart alone; the page below shows it as it arrives, and saved
  // progress stays off the first paint because `assetStatus` starts "idle".
  useEffect(() => {
    const store = usePelicanStore.getState();
    store.configure(board);
    store.preload();
  }, []);

  const ready = assetStatus === "ready";
  // Without a pass, 3 rounds a day (owner, 2026-12-03): every new run
  // goes through the day's count (`~/lib/signs/use-sign-rounds`).
  const rounds = usePelicanStore((s) => s.rounds);
  const gate = useSignRounds({
    trainer: "pelican",
    rounds,
    save: saveRounds,
    start,
  });
  const { link, startRun } = useTrainerLink(board.regions, {
    ready: ready && gate.ready,
    start: gate.begin,
    exit,
  });
  const practiceCount = getPracticeRegions(board, categories).length;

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
              Trainer № 01
            </span>
          </div>

          <PageHero
            size="md"
            className="px-0 pt-6 pb-8 sm:px-0 sm:pt-8"
            eyebrow={<SignCredit size="sm" />}
            title={
              <>
                Pelican road signs <em>chart</em>
              </>
            }
            lede="We zoom into one sign on the chart. Name it before the answer shows, then mark whether you knew it. Misses come back sooner."
          />

          {!ready ? (
            <div className="relative aspect-video w-full overflow-hidden rounded-3xl border border-line bg-white shadow-[0_3px_0_0_var(--color-paper-lip)]">
              {/* In the server's HTML, so the download starts straight away. */}
              <img
                src={board.imageSrc}
                alt=""
                width={1920}
                height={1080}
                className="block size-full object-contain opacity-30"
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <LoadingPanel label="Loading the chart" size="lg" />
              </div>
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
              <ImageFocusPlayer link={link} onStart={startRun} gate={gate} />
            </div>
          )}

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <span className="text-[14px] font-semibold text-ink-3">
              Same signs, in 3D
            </span>
            <Button variant="paper" size="sm" className="rounded-full" asChild>
              <Link to="/road-signs/3d">
                <Icon icon={Sign3DIcon} size={14} />
                Spin signs in 3D
              </Link>
            </Button>
          </div>

          <TrainerGuide
            name="Pelican chart"
            codes={PELICAN_CODES}
            steps={[
              {
                title: "Pick what to practise",
                body: `Practise all ${SIGN_COUNT} signs, or open the settings and choose one class at a time, such as warning or prohibitory signs. You can keep them in chart order or shuffle them for each run.`,
              },
              {
                title: "We zoom into one sign",
                body: "The camera moves across the chart and stops on a single sign. The rest of the chart dims and blurs, so your eyes stay on the sign in front of you.",
              },
              {
                title: "Name it before the answer shows",
                body: "Say the name out loud or in your head. The answer appears after a short timer, or when you tap if you prefer to go at your own pace. It shows the sign's name, its code and what to do when you meet it.",
              },
              {
                title: "Mark whether you knew it",
                body: "Tap Knew it or Missed it. Signs you miss come back later in the same run, so a run only ends once you've recalled every sign in it.",
              },
              {
                title: "Watch the known meter build",
                body: "Recall a sign cleanly a couple of times and it counts as known. A miss only nudges it down a notch. Your progress is saved on this device, with no account needed.",
              },
            ]}
            why={{
              title: "Why learn the signs on a chart",
              body: [
                "Seeing the signs laid out together shows you the system behind them. Triangles warn you, red rings forbid, blue circles give orders, and the two priority signs have shapes all of their own. Once you see the pattern, a sign you've never studied still tells you what kind of message it carries.",
                "A chart also gives your memory a map. You remember where a sign sat and what was next to it, which helps when two signs look alike. Naming each one before you see the answer is harder than reading a list, and that effort is what makes it stick.",
              ],
            }}
            tips={[
              "Short runs most days beat one long session the night before your test.",
              "Learn one class at a time, then switch to shuffle so the order can't give the answer away.",
              "Be strict when you mark yourself. If you hesitated or only got half the name, tap Missed it.",
              "When a sign keeps beating you, open its page from the list below. Each one explains the signs it's often confused with.",
              "Once the chart feels easy, try the same signs in 3D, where you see them from an angle like on the road.",
            ]}
          />
        </div>

        <PelicanSettingsSheet />
      </main>
      <SiteFooter />
    </>
  );
}
