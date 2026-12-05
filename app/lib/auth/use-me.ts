/**
 * The signed-in person on a page behind the wall (`routes/layouts/signed-in`):
 * their name, username and privacy, from the layout's loader. Null on a
 * public page.
 */
import { useMatches } from "react-router";

export type Me = {
  id: string;
  email: string | null;
  fullName: string | null;
  username: string | null;
  isPrivate: boolean;
  avatarUrl: string | null;
  /** DriveRush staff (su or admin), from the session's role. */
  staff: boolean;
};

/** The two ids the wall has in `routes.ts`. */
export const SIGNED_IN_ROUTE_IDS = ["signed-in-site", "signed-in-app"] as const;

export function useMe(): Me | null {
  const matches = useMatches();
  for (const match of matches) {
    if ((SIGNED_IN_ROUTE_IDS as readonly string[]).includes(match.id)) {
      return (match.loaderData as { me?: Me } | undefined)?.me ?? null;
    }
  }
  return null;
}
