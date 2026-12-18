/**
 * The school dashboard's Help button, beside the bell: it opens the guide
 * for the page on screen (`HELP_FOR_PAGE`), in a new tab so the dashboard
 * stays where it was while the reader follows the steps.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { InfoIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { useLocation } from "react-router";

import { helpForSchoolPath } from "~/lib/help-sections";

export function SchoolHelpButton() {
  const { pathname } = useLocation();
  return (
    <Button variant="paper" size="sm" asChild className="rounded-full">
      <a
        href={helpForSchoolPath(pathname)}
        target="_blank"
        rel="noopener"
        aria-label="Help with this page (opens in a new tab)"
      >
        <Icon icon={InfoIcon} size={16} />
        <span className="hidden sm:inline">Help</span>
      </a>
    </Button>
  );
}
