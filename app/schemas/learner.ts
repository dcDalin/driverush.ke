/**
 * The learner's own one-tap changes: choosing which pass (track) the app
 * loads. The database checks the track is theirs.
 */
import { z } from "zod";

import { IdSchema } from "./fields";

export const ChooseTrackSchema = z.object({
  intent: z.literal("choose"),
  trackId: IdSchema,
});
export type ChooseTrackSchemaTypes = z.infer<typeof ChooseTrackSchema>;
