/** Writes `app/lib/three/models.gen.ts` (see `scripts/model-types.ts`). */
import { writeFileSync } from "node:fs";

import { MODEL_TYPES_FILE, modelTypesSource } from "./model-types";

writeFileSync(MODEL_TYPES_FILE, await modelTypesSource());
console.log(`Wrote ${MODEL_TYPES_FILE}`);
