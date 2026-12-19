import { useClass } from "~/lib/class/store";

import { PanelHeading, SettingRow } from "../setting-row";
import { RulesPanel } from "./rules-panel";

/**
 * How the board judges, for everyone: the referee and the rules. Pausing,
 * speed, the start and finish and clearing up each have one home of their
 * own (the control bar, the put-down menu, the tools' Clear), not here too.
 */
export function BoardPanel() {
  const world = useClass((s) => s.room.board.world);
  const rules = useClass((s) => s.room.rules);
  const send = useClass((s) => s.send);

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto pr-1">
      <SettingRow
        id="world-referee"
        title="The referee"
        hint="Calls each mistake for the whole class."
        checked={world.referee}
        onChange={(referee) =>
          send({
            type: "op",
            clientOpId: crypto.randomUUID(),
            op: { type: "world.set", world: { referee } },
          })
        }
      />
      <section className="flex flex-col gap-3">
        <PanelHeading>Rules judged</PanelHeading>
        <RulesPanel
          rules={rules}
          onChange={(next) => send({ type: "rules.set", rules: next })}
        />
      </section>
    </div>
  );
}
