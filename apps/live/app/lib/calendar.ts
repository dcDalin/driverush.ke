/**
 * A class as a calendar event (an .ics file the phone's calendar opens),
 * with a reminder 15 minutes before: when the room opens for learners.
 */
import { endsAt, type LiveClass } from "./classes";

const stamp = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

/** Commas, semicolons and backslashes escaped, lines kept to one. */
const text = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/[,;]/g, (c) => `\\${c}`)
    .replace(/\n/g, " ");

export function classCalendar(liveClass: LiveClass, url: string, now: Date) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DriveRush//Live//EN",
    "BEGIN:VEVENT",
    `UID:${liveClass.id}@live.driverush.ke`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(liveClass.startsAt)}`,
    `DTEND:${stamp(endsAt(liveClass))}`,
    `SUMMARY:${text(`${liveClass.title} (live class)`)}`,
    `DESCRIPTION:${text(`${liveClass.about} With ${liveClass.instructor}, ${liveClass.school}. Join: ${url}`)}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${text(`${liveClass.title} opens now`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

/** Hands the browser the class as a file to open in the calendar. */
export function addToCalendar(liveClass: LiveClass, url: string) {
  const file = new Blob([classCalendar(liveClass, url, new Date())], {
    type: "text/calendar",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = `${liveClass.id}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
