import { Badge } from "@workspace/ui/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/ui/card";
import { useLoaderData } from "react-router";

import { fetchHealth } from "~/lib/health";

export async function loader() {
  return { health: await fetchHealth() };
}

export function Component() {
  const { health } = useLoaderData<typeof loader>();
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Hello from DriveRush Live</CardTitle>
          <CardDescription>
            Live Model Town Board classes, taught by driving schools. Coming
            soon.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-2 text-sm">
          {health ? (
            <>
              <Badge variant="green">Worker up</Badge>
              <span className="text-muted-foreground">
                {health.env}
                {health.colo ? `, ${health.colo}` : ""}
              </span>
            </>
          ) : (
            <Badge variant="amber">Worker not answering</Badge>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
