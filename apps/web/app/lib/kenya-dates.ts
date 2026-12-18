/**
 * Dates as the site writes them ("9 Sep 2026", "9 Sep, 18:05"), the same
 * on the server and on every phone.
 *
 * `Intl` answers from the ICU data of whatever runs it, and versions
 * disagree: Node's says "Sept" for en-KE where a phone's may say "Sep", and
 * newer data puts a narrow no-break space where older puts a plain one. A
 * page drawn on the server and hydrated on a phone that disagree breaks
 * (React #418, /console/growth on an iPhone, 2026-12-09). So every date in
 * a page goes through here: en-KE, the short month always "Sep", plain
 * spaces, and a 24-hour clock unless the caller asks otherwise.
 */

type KenyaDates = {
  format: (date: Date | number) => string;
};

/** A month part as the site spells it: "Sept" (newer ICU data) is "Sep". */
function month(value: string): string {
  return value === "Sept" ? "Sep" : value;
}

/** No-break spaces (U+00A0, U+202F). */
const NO_BREAK = new RegExp(`[${String.fromCharCode(0xa0, 0x202f)}]`, "g");

/** No-break spaces as plain ones. */
function spaces(value: string): string {
  return value.replace(NO_BREAK, " ");
}

/** `new Intl.DateTimeFormat("en-KE", options)`, written the same everywhere. */
export function kenyaDates(options: Intl.DateTimeFormatOptions): KenyaDates {
  const clock =
    (options.hour !== undefined || options.timeStyle !== undefined) &&
    options.hourCycle === undefined &&
    options.hour12 === undefined
      ? { hourCycle: "h23" as const }
      : {};
  const intl = new Intl.DateTimeFormat("en-KE", { ...options, ...clock });
  return {
    format: (date) =>
      intl
        .formatToParts(date)
        .map((part) =>
          part.type === "month" ? month(part.value) : spaces(part.value),
        )
        .join(""),
  };
}

/** One date, once: `date.toLocaleDateString("en-KE", options)`, the same everywhere. */
export function kenyaDate(
  date: Date | number,
  options: Intl.DateTimeFormatOptions,
): string {
  return kenyaDates(options).format(date);
}
