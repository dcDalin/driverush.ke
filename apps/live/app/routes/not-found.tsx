import { Button } from "@workspace/ui/components/ui/button";
import { Link } from "react-router";

import { LiveHeader } from "~/components/live-header";

/** Any address the app does not have. */
export function Component() {
  return (
    <>
      <title>Not found · DriveRush Live</title>
      <LiveHeader />
      <main className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-20 text-center">
        <h1 className="font-headline text-4xl tracking-tight text-ink">
          Nothing <em className="text-rush">here</em>
        </h1>
        <p className="text-ink-3">The link may be old, or the class gone.</p>
        <Button asChild variant="rush" className="rounded-full">
          <Link to="/">My classes</Link>
        </Button>
      </main>
    </>
  );
}
