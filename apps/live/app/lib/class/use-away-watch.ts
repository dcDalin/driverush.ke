/**
 * Tells the class when this screen has it out of sight (another tab,
 * another app, the phone locked), and when it is back: the instructor sees
 * who is away, and a learner coming back is shown what they missed
 * (docs/live/live-together.md).
 */
import { useEffect } from "react";

import { useClassStore } from "./store";

/** Tells the class when this screen's class is out of sight, and back. */
export function useAwayWatch() {
  const store = useClassStore();
  useEffect(() => {
    const check = () => store.getState().setAway(document.hidden);
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [store]);
}
