/**
 * Which frame a page is in, for the root's page transition: the first route
 * under the root (the site's layout, the console, one school's dashboard, the
 * tools, the game) and the part of the address it matched. Moving between
 * frames, or to another school's dashboard, is a new page; moving inside one
 * is left to the frame (the site's layout fades its pages, `PageTransition`;
 * a dashboard swaps its outlet without a fade).
 */
type Match = { id: string; pathname: string };

export function frameKey(matches: readonly Match[]): string {
  const frame = matches[1];
  return frame ? `${frame.id}:${frame.pathname}` : "root";
}
