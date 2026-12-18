/**
 * A head script, first paint's hint for the road signs (owner, 2026-12-05:
 * nothing may flip as progress is read). The signs page is public and
 * prerendered for a first visit ("Start 10 signs", "0 of 145"); a learner
 * whose phone has sign progress gets `<html data-signs="pelican 3d">` (the
 * trainers with any), so those parts wait as skeletons until the page has
 * read the progress (`sign-progress.css`). The same for a practice streak
 * still alive (`<html data-streak>`, by `liveStreak`'s rule: practised
 * today or yesterday, or the days missed since covered by freezes), whose
 * "7 days in a row" line under the trainers is held until it is read.
 * Only a hint: the page decides.
 */
import { STREAK_KEY } from "./practice-streak";
import { PROGRESS_KEYS } from "./progress/keys";

/** The trainers, by their slug on the page, and where each keeps its signs. */
const TRAINERS = {
  pelican: PROGRESS_KEYS.pelican,
  "3d": PROGRESS_KEYS.signs3d,
} as const;

export const SIGNS_INIT_SCRIPT = [
  `try{var k=${JSON.stringify(TRAINERS)},t=[];for(var n in k){var s=JSON.parse(localStorage.getItem(k[n])||"{}").state;if(s&&s.progress&&Object.keys(s.progress).length)t.push(n)}if(t.length)document.documentElement.setAttribute("data-signs",t.join(" "))}catch(e){}`,
  // Days between the streak's last day and today, both local midnights.
  `try{var v=JSON.parse(localStorage.getItem(${JSON.stringify(STREAK_KEY)})||"null");if(v&&v.days>0&&typeof v.lastDay=="string"){var p=v.lastDay.split("-"),n=new Date(),g=Math.round((new Date(n.getFullYear(),n.getMonth(),n.getDate())-new Date(+p[0],+p[1]-1,+p[2]))/864e5);if(g>=0&&g<=1+(v.freezes||0))document.documentElement.setAttribute("data-streak","")}}catch(e){}`,
].join("");
