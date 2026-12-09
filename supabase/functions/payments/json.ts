/** Paystack's answers as the database's Json (they came from JSON, so they are). */
import { z } from "zod";

import type { Json } from "../_shared/database.types.ts";

const JsonValue = z.json();

export function toJson(value: unknown): Json {
  return JsonValue.parse(JSON.parse(JSON.stringify(value ?? null)));
}
