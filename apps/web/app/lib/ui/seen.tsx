/**
 * What a streamed page read this visit, by its address (owner, 2026-12-05:
 * nothing may flash a skeleton it already had the answer for): a tab or a
 * filter come back to draws its last answer at once while the fresh one
 * streams. In memory only, never the phone's storage (dashboards hold
 * students' names and emails), and only in the browser: the server keeps
 * nothing, so the page's first HTML is the same for everyone.
 *
 *     const known = useSeen<List>("invites");
 *     <Streamed fallback={known ? <List {...known} /> : <Skeleton />}>
 *       {(list) => <><Seen name="invites" value={list} /><List {...list} /></>}
 *     </Streamed>
 */
import * as React from "react";
import { useLocation } from "react-router";

const shelves = new Map<string, Map<string, unknown>>();

function shelf(name: string) {
  let found = shelves.get(name);
  if (!found) {
    found = new Map();
    shelves.set(name, found);
  }
  return found;
}

/** This page's last answer at this address, if it was read this visit. */
export function useSeen<T>(name: string): T | undefined {
  const { pathname, search } = useLocation();
  return shelf(name).get(pathname + search) as T | undefined;
}

/** Keeps an answer for the next time this address is drawn (an effect). */
export function Seen({ name, value }: { name: string; value: unknown }) {
  const { pathname, search } = useLocation();
  const at = pathname + search;
  React.useEffect(() => {
    shelf(name).set(at, value);
  }, [name, at, value]);
  return null;
}
