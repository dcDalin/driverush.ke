import { Spinner } from "@workspace/ui/components/ui/spinner";
import { isRouteErrorResponse, Outlet, useRouteError } from "react-router";

export function RootLayout() {
  return <Outlet />;
}

/** Shown while the first page's loader runs. */
export function RootLoading() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <Spinner />
    </main>
  );
}

export function RootError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : "Something went wrong.";
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <p className="text-muted-foreground">{message}</p>
    </main>
  );
}
