import type { Health } from "../../worker";

/** Asks the Worker whether it is up (`/api/health`). */
export async function fetchHealth(
  fetcher: typeof fetch = fetch,
): Promise<Health | null> {
  try {
    const response = await fetcher("/api/health", {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    return (await response.json()) as Health;
  } catch {
    return null;
  }
}
