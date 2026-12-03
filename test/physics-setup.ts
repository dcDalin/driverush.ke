/**
 * Unit tests run the traffic physics live (`app/lib/lesson/sim/engine.ts`),
 * as the bake does: every scene test sees the runs a phone will play.
 */
import { loadRapier, runRapier } from "~/lib/lesson/sim/engine";
import { setEngine } from "~/lib/lesson/sim/runs";

await loadRapier();
setEngine(runRapier);
