import { LoadingPanel } from "@workspace/ui/components/brand/traffic-loader";
import { Button } from "@workspace/ui/components/ui/button";
import { Toaster } from "@workspace/ui/components/ui/sonner";
import {
  isRouteErrorResponse,
  Link,
  Outlet,
  useRouteError,
} from "react-router";

export function RootLayout() {
  return (
    <>
      <Outlet />
      {/* Top centre, under the class's header: the bottom is the class's
          controls and the right its chat. */}
      <Toaster position="top-center" offset={{ top: 64 }} />
    </>
  );
}

/** Shown while the first page's loader runs (a full-screen wait). */
export function RootLoading() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <LoadingPanel label="Opening DriveRush Live" />
    </main>
  );
}

export function RootError() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-headline text-4xl tracking-tight text-ink">
        {missing ? "Not found" : "Something went wrong"}
      </h1>
      <p className="text-ink-3">
        {missing
          ? "That class or recording is not here. It may have been moved or removed."
          : "Try again in a moment. If it keeps happening, tell your school."}
      </p>
      <Button asChild variant="rush" className="rounded-full">
        <Link to="/" reloadDocument>
          My classes
        </Link>
      </Button>
    </main>
  );
}
