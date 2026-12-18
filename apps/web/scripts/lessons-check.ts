/**
 * `npm run lessons:check`: every problem in the lessons, listed: the theory
 * course and the Model Town Board course (`app/lib/lesson/lessons-check.ts`).
 * The same check runs in `npm test`.
 */
import { join } from "node:path";

import {
  checkBoardLessons,
  checkLessons,
} from "../app/lib/lesson/lessons-check";

const app = join(import.meta.dirname, "..", "app");
const problems = [...checkLessons(app), ...checkBoardLessons(app)];
if (problems.length > 0) {
  console.error(
    `${problems.length} lesson problem(s):\n- ${problems.join("\n- ")}`,
  );
  process.exit(1);
}
console.log("Lessons: all good.");
