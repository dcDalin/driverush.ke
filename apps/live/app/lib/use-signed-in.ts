import { useRouteLoaderData } from "react-router";

import type { SignedIn } from "./auth";

/** The signed-in person and the settings, read once by the root's loader. */
export function useSignedIn(): SignedIn {
  const signedIn = useRouteLoaderData<SignedIn>("root");
  if (!signedIn) throw new Error("useSignedIn outside the signed-in app.");
  return signedIn;
}
