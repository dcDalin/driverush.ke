/**
 * The schools that dress the board (`board_schools()`, as the main site's
 * `getBoardSchools`): each active school's profile and live livery, as
 * school-media paths. Public, so it needs no sign-in.
 */
import {
  type BoardSchool,
  parseBoardSchools,
} from "@workspace/board-3d/school-schema";

import type { LiveSupabase } from "./supabase";

export async function getBoardSchools(
  supabase: LiveSupabase,
): Promise<BoardSchool[]> {
  const { data, error } = await supabase.rpc("board_schools");
  if (error) throw new Error(`board_schools: ${error.message}`);
  return parseBoardSchools(data);
}
