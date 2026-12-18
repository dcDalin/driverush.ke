import { useEffect, useState } from "react";

/** The time, again every `everyMs`: labels like "Starts in 4 min" stay true. */
export function useNow(start: Date, everyMs = 15_000) {
  const [now, setNow] = useState(start);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), everyMs);
    return () => window.clearInterval(timer);
  }, [everyMs]);
  return now;
}
