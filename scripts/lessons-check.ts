/**
 * `npm run lessons:check`: every problem in the theory lessons, listed
 * (`app/lib/lesson/lessons-check.ts`). The same check runs in `npm test`.
 */
import { join } from "node:path";

import { checkLessons } from "../app/lib/lesson/lessons-check";

const problems = checkLessons(join(import.meta.dirname, "..", "app"));
if (problems.length > 0) {
  console.error(
    `${problems.length} lesson problem(s):\n- ${problems.join("\n- ")}`,
  );
  process.exit(1);
}
console.log("Lessons: all good.");
