/**
 * Short links for DriveRush's own social accounts (owner, 2026-12-11):
 * `driverush.ke/tiktok` goes in the TikTok bio and captions, where a typed or
 * tapped address carries no tags of its own. Each lands on the ads' page
 * (`/start`) with its tags, so the console's growth page counts it as a
 * campaign, not a direct visit. A 302: the campaign behind a link may change.
 */
import { type LoaderFunctionArgs, redirect } from "react-router";

const LINKS: Record<string, string> = {
  tiktok: "utm_source=tiktok&utm_medium=social&utm_campaign=tiktok-bio",
};

export function loader({ url }: LoaderFunctionArgs) {
  const tags = LINKS[url.pathname.split("/")[1] ?? ""];
  throw redirect(tags ? `/start?${tags}` : "/", 302);
}
