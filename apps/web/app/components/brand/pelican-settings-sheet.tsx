import {
  CheckIcon,
  FocusIcon,
  ShuffleIcon,
  SoundIcon,
  TrafficLightIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/ui/sheet";
import * as React from "react";

import { ConfirmAction } from "~/components/brand/confirm-action";
import {
  ChipToggle,
  SelectRow,
  SettingSection,
  SliderRow,
  ToggleRow,
} from "~/components/brand/setting-controls";
import {
  SIGN_CATEGORIES,
  type SignCategory,
  type SignCategoryId,
} from "~/lib/image-focus";
import { masteredCount } from "~/lib/pelican-progress";
import { ALL_CHARTS } from "~/lib/pelican-settings";
import { usePelicanStore } from "~/lib/pelican-store";

/** The trainer's right-side settings sheet — entirely driven by the Zustand store. */
export function PelicanSettingsSheet() {
  const settings = usePelicanStore((s) => s.settings);
  const progress = usePelicanStore((s) => s.progress);
  const board = usePelicanStore((s) => s.board);
  const open = usePelicanStore((s) => s.settingsOpen);
  const setOpen = usePelicanStore((s) => s.setSettingsOpen);
  const setSetting = usePelicanStore((s) => s.setSetting);
  const resetSettings = usePelicanStore((s) => s.resetSettings);
  const resetProgress = usePelicanStore((s) => s.resetProgress);

  const allRegions = React.useMemo(() => board?.regions ?? [], [board]);
  const charts = board?.charts ?? [];
  // The class chips count, and play, only the chosen chart's signs.
  const regions = React.useMemo(
    () =>
      settings.chart === ALL_CHARTS
        ? allRegions
        : allRegions.filter((r) => r.chart === settings.chart),
    [allRegions, settings.chart],
  );
  const shuffled = settings.order === "shuffle";

  const countByCat = React.useMemo(() => {
    const m = new Map<SignCategoryId, number>();
    for (const r of regions) m.set(r.category, (m.get(r.category) ?? 0) + 1);
    return m;
  }, [regions]);

  const visibleCats: SignCategory[] = React.useMemo(
    () =>
      // Only classes the chosen chart has: chart 2 is warning and information.
      SIGN_CATEGORIES.filter((c) => (countByCat.get(c.id) ?? 0) > 0),
    [countByCat],
  );
  const universeIds = React.useMemo(
    () => visibleCats.map((c) => c.id),
    [visibleCats],
  );

  const allSelected = settings.categories.length === 0;
  const isCatActive = (id: SignCategoryId) =>
    allSelected || settings.categories.includes(id);

  const toggleCat = (id: SignCategoryId) => {
    const current = allSelected ? universeIds : settings.categories;
    const next = current.includes(id)
      ? current.filter((x) => x !== id)
      : [...current, id];
    if (next.length === 0) return; // never zero
    setSetting({ categories: next.length === universeIds.length ? [] : next });
  };

  const practiceCount = allSelected
    ? regions.length
    : regions.filter((r) => settings.categories.includes(r.category)).length;
  const mastered = masteredCount(
    progress,
    allRegions.map((r) => r.id),
  );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="right" className="w-full max-w-md p-0">
        <SheetHeader>
          <SheetTitle>Trainer settings</SheetTitle>
        </SheetHeader>

        <SheetBody className="space-y-4 p-4">
          {/* ---- What to practise ---- */}
          <SettingSection
            title="What to practise"
            description={`${practiceCount} of ${allRegions.length} sign${allRegions.length === 1 ? "" : "s"}`}
            icon={TrafficLightIcon}
            action={
              <ChipToggle
                active={allSelected}
                onToggle={() => setSetting({ categories: [] })}
              >
                All
              </ChipToggle>
            }
          >
            {charts.length > 1 ? (
              <div
                role="group"
                aria-label="Chart"
                className="mb-3 flex flex-wrap gap-1.5"
              >
                {[
                  {
                    id: ALL_CHARTS,
                    label: "Both charts",
                    n: allRegions.length,
                  },
                  ...charts.map((c, i) => ({
                    id: c.id,
                    label: `Chart ${i + 1}: ${c.label}`,
                    n: allRegions.filter((r) => r.chart === c.id).length,
                  })),
                ].map((c) => (
                  <ChipToggle
                    key={c.id}
                    active={settings.chart === c.id}
                    onToggle={() => setSetting({ chart: c.id })}
                  >
                    {`${c.label} · ${c.n}`}
                  </ChipToggle>
                ))}
              </div>
            ) : null}
            {regions.length === 0 ? (
              <p className="font-sans text-[10.5px] font-medium tracking-wider text-ink-3 uppercase">
                No signs on the board yet
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {visibleCats.map((c) => {
                  const mappedN = countByCat.get(c.id) ?? 0;
                  return (
                    <ChipToggle
                      key={c.id}
                      active={isCatActive(c.id)}
                      onToggle={() => toggleCat(c.id)}
                    >
                      {c.label}
                      {` · ${mappedN}`}
                    </ChipToggle>
                  );
                })}
              </div>
            )}
          </SettingSection>

          {/* ---- Order ---- */}
          <SettingSection title="Order" icon={ShuffleIcon}>
            <SelectRow
              label="Sign order"
              value={settings.order}
              options={[
                { value: "sequential", label: "Sequential · board order" },
                { value: "shuffle", label: "Shuffled · random each run" },
              ]}
              onValueChange={(v) => setSetting({ order: v })}
            />
            <ToggleRow
              label="Reverse"
              description={
                shuffled ? "Off while shuffled" : "Play the list last to first"
              }
              checked={settings.reverse}
              onCheckedChange={(b) => setSetting({ reverse: b })}
              disabled={shuffled}
            />
          </SettingSection>

          {/* ---- Reveal ---- */}
          <SettingSection title="Reveal" icon={FocusIcon}>
            <SelectRow
              label="Reveal mode"
              value={settings.revealMode}
              options={[
                { value: "auto", label: "Auto · reveal after a timer" },
                { value: "manual", label: "Manual · tap to reveal" },
              ]}
              onValueChange={(v) => setSetting({ revealMode: v })}
            />
            {settings.revealMode === "auto" && (
              <SliderRow
                label="Reveal after"
                value={settings.revealDelay}
                min={1}
                max={10}
                step={0.5}
                unit="s"
                onValueChange={(n) => setSetting({ revealDelay: n })}
              />
            )}
            <ToggleRow
              label="Auto-advance"
              description={
                settings.selfGrading
                  ? "Not used while self-grading: a Knew it / Missed it tap moves you on"
                  : "Move to the next sign after the answer shows"
              }
              checked={settings.autoAdvance && !settings.selfGrading}
              onCheckedChange={(b) => setSetting({ autoAdvance: b })}
              disabled={settings.selfGrading}
            />
            {settings.autoAdvance && !settings.selfGrading && (
              <SliderRow
                label="Advance after"
                value={settings.autoAdvanceDelay}
                min={1}
                max={10}
                step={1}
                unit="s"
                onValueChange={(n) => setSetting({ autoAdvanceDelay: n })}
              />
            )}
          </SettingSection>

          {/* ---- Self-grading ---- */}
          <SettingSection title="Self-grading" icon={CheckIcon}>
            <ToggleRow
              label="Track what you know"
              description="After each sign, mark whether you knew it"
              checked={settings.selfGrading}
              onCheckedChange={(b) => setSetting({ selfGrading: b })}
            />
            <p className="text-[11.5px] leading-snug text-ink-2">
              When on, each answer shows <strong>Knew it</strong> /{" "}
              <strong>Missed it</strong>. Missed signs come back later in the
              run, so a run only ends once you've recalled every sign. Recall a
              sign cleanly a couple of times and it counts as{" "}
              <strong>known</strong>: a meter that builds across runs (a miss
              only nudges it down a notch). Saved on this device only.
            </p>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-paper-3 px-3 py-2">
              <span className="font-sans text-[10.5px] font-medium tracking-wider text-ink-2 uppercase">
                Known {mastered} / {regions.length}
              </span>
              <ConfirmAction
                title="Reset your progress on all signs?"
                description="Every sign marked as known starts again. This cannot be undone."
                confirm="Reset"
                onConfirm={resetProgress}
              >
                <Button variant="paper" size="sm">
                  Reset mastery
                </Button>
              </ConfirmAction>
            </div>
          </SettingSection>

          {/* ---- Audio & visuals ---- */}
          <SettingSection title="Audio & visuals" icon={SoundIcon}>
            <ToggleRow
              label="Play sound"
              description="Camera whoosh, reveal chime, and a sign's audio (if it has one)"
              checked={settings.playAudio}
              onCheckedChange={(b) => setSetting({ playAudio: b })}
            />
            <SliderRow
              label="Blur"
              value={settings.blurIntensity}
              min={0}
              max={20}
              step={1}
              unit="px"
              onValueChange={(n) => setSetting({ blurIntensity: n })}
            />
            <SliderRow
              label="Dim"
              value={settings.dimIntensity}
              min={0}
              max={1}
              step={0.05}
              format={(v) => `${Math.round(v * 100)}%`}
              onValueChange={(n) => setSetting({ dimIntensity: n })}
            />
          </SettingSection>
        </SheetBody>

        <SheetFooter>
          <ConfirmAction
            title="Reset all trainer settings to their defaults?"
            description="Your progress on the signs stays as it is."
            confirm="Reset"
            onConfirm={resetSettings}
          >
            <Button variant="ghost" size="sm">
              Reset all settings
            </Button>
          </ConfirmAction>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
