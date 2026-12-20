/**
 * Tells the host what happens in the room while their eyes are on the
 * board: a hand up, someone asking to drive, a message while the chat is
 * not on screen. A toast with the one thing to do about it, and a soft
 * chime for the first two. The toaster reads them out to screen readers.
 */
import type { Person } from "@workspace/live-protocol/room";
import { useEffect } from "react";

import { toast } from "~/lib/class/notify";

import { chime } from "./chime";
import { useClassStore } from "./store";

const firstName = (p: Person) => p.name.split(" ")[0] ?? p.name;

export function useRoomAlerts(enabled: boolean) {
  const store = useClassStore();
  useEffect(() => {
    if (!enabled) return;
    return store.subscribe((now, before) => {
      if (now.room.status !== "live") return;
      const send = now.send;
      for (const p of Object.values(now.room.people)) {
        if (p.role !== "learner") continue;
        const was = before.room.people[p.id];
        if (p.hand !== null && was?.hand == null) {
          chime();
          toast(`${firstName(p)} raised a hand`, {
            id: `hand:${p.id}`,
            action: {
              label: "Let them speak",
              onClick: () => {
                send({ type: "permit", userId: p.id, speak: true });
                send({ type: "hand.lower", userId: p.id });
              },
            },
          });
        }
        if (p.asked !== null && was?.asked == null) {
          chime();
          toast(`${firstName(p)} asks to drive`, {
            id: `ask:${p.id}`,
            action: {
              label: "Give the wheel",
              onClick: () =>
                send({
                  type: "control.give",
                  userId: p.id,
                  minutes: now.room.turnMinutes,
                }),
            },
          });
        }
      }
      const fresh = now.room.chat.slice(before.room.chat.length);
      const chatOnScreen =
        now.panel === "chat" && (now.sheetOpen || window.innerWidth >= 1024);
      if (!chatOnScreen) {
        for (const m of fresh) {
          if (m.by === now.me || m.staff) continue;
          toast(m.name, {
            id: "chat",
            description:
              m.text.length > 80 ? `${m.text.slice(0, 79)}…` : m.text,
            action: {
              label: "Open chat",
              onClick: () => now.openPanel("chat"),
            },
          });
        }
      }
    });
  }, [enabled, store]);
}
