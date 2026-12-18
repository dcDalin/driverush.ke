/**
 * One house icon per site tab, shared by the phone's tab bar and the top
 * bar (which shows them alone on a tablet, where the words do not fit).
 */
import {
  BookIcon,
  GridIcon,
  HomeIcon,
  type IconDef,
  RoadIcon,
  WarningIcon,
} from "@workspace/ui/components/icons/icons";

import type { SiteTabId } from "~/lib/nav";

export const SITE_TAB_ICONS: Record<SiteTabId, IconDef> = {
  home: HomeIcon,
  theory: BookIcon,
  board: RoadIcon,
  signs: WarningIcon,
  learn: GridIcon,
};
