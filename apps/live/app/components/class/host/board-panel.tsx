import { TIME_SCALES } from "@workspace/live-protocol/board";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/ui/alert-dialog";
import { Button } from "@workspace/ui/components/ui/button";
import { Label } from "@workspace/ui/components/ui/label";
import { Separator } from "@workspace/ui/components/ui/separator";
import { Switch } from "@workspace/ui/components/ui/switch";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";

import { useClass } from "~/lib/class/store";

import { RulesPanel } from "./rules-panel";

const SPEED_WORDS = { 1: "1×", 0.5: "½×", 0.25: "¼×" } as const;

/**
 * The board's settings for everyone: the world (paused, slowed, the
 * referee), the start and finish, clearing up, and the rules judged.
 */
export function BoardPanel() {
  const world = useClass((s) => s.room.board.world);
  const rules = useClass((s) => s.room.rules);
  const hasFinish = useClass((s) => s.room.board.finish !== null);
  const inkCount = useClass((s) => s.room.board.ink.length);
  const send = useClass((s) => s.send);
  const setTool = useClass((s) => s.setTool);
  const setWorld = (change: Partial<typeof world>) =>
    send({
      type: "op",
      clientOpId: crypto.randomUUID(),
      op: { type: "world.set", world: change },
    });

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto pr-1">
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="world-paused">Pause the board</Label>
          <Switch
            id="world-paused"
            checked={world.paused}
            onCheckedChange={(paused) => setWorld({ paused })}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Label>Speed</Label>
          <ToggleGroup
            type="single"
            value={String(world.timeScale)}
            onValueChange={(value) =>
              value &&
              setWorld({
                timeScale: Number(value) as (typeof TIME_SCALES)[number],
              })
            }
            aria-label="Speed"
          >
            {TIME_SCALES.map((scale) => (
              <ToggleGroupItem
                key={scale}
                value={String(scale)}
                className="px-3"
              >
                {SPEED_WORDS[scale]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <Label htmlFor="world-referee">The referee</Label>
            <p className="mt-0.5 text-xs text-ink-3">
              Calls each mistake for the whole class.
            </p>
          </div>
          <Switch
            id="world-referee"
            checked={world.referee}
            onCheckedChange={(referee) => setWorld({ referee })}
          />
        </div>
      </section>

      <Separator />

      <section className="flex flex-col gap-2">
        <h3 className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">
          Start and finish
        </h3>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="paper" onClick={() => setTool("start")}>
            Put the start
          </Button>
          <Button size="sm" variant="paper" onClick={() => setTool("finish")}>
            Put the finish
          </Button>
          {hasFinish ? (
            <Button
              size="sm"
              variant="quiet"
              onClick={() =>
                send({
                  type: "op",
                  clientOpId: crypto.randomUUID(),
                  op: { type: "finish.set", point: null },
                })
              }
            >
              No finish
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-ink-3">
          Then tap the board where it goes. The car starts each turn from the
          start, facing the way of the lane.
        </p>
      </section>

      <Separator />

      <section className="flex flex-col gap-2">
        <h3 className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">
          Clear up
        </h3>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="paper"
            disabled={inkCount === 0}
            onClick={() =>
              send({
                type: "op",
                clientOpId: crypto.randomUUID(),
                op: { type: "ink.clear" },
              })
            }
          >
            Rub out all drawing
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="paper">
                Clear the board
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Clear the board for everyone?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Every piece, drawing, label, the start and the finish come
                  off. The rules and the referee stay as they are.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep it</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() =>
                    send({
                      type: "op",
                      clientOpId: crypto.randomUUID(),
                      op: { type: "board.reset" },
                    })
                  }
                >
                  Clear it
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </section>

      <Separator />

      <section className="flex flex-col gap-2">
        <h3 className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">
          Rules judged
        </h3>
        <RulesPanel
          rules={rules}
          onChange={(next) => send({ type: "rules.set", rules: next })}
        />
      </section>
    </div>
  );
}
