/**
 * Whether the person is signed in, as the chrome should treat it: behind
 * the wall the page's own answer (`useMe`, from the server, so the first
 * paint already knows), elsewhere the browser's session once it is read.
 * On a public page before then: not yet (a guest's links).
 */
import { useSession } from "~/lib/auth/session";
import { useMe } from "~/lib/auth/use-me";

export function useSignedIn(): boolean {
  const me = useMe();
  const session = useSession();
  return me !== null || session.status === "signed-in";
}
