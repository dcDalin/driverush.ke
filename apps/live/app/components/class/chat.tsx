import {
  CHAT_MAX,
  type ChatMode,
  chatText,
} from "@workspace/live-protocol/room";
import { Icon } from "@workspace/ui/components/icons/icon";
import { DeleteIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Input } from "@workspace/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/ui/select";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { useClass } from "~/lib/class/store";

const MODE_WORDS: Record<ChatMode, string> = {
  on: "Everyone can chat",
  slow: "Slow: one message in 10 s",
  hosts: "Only instructors",
  off: "Chat closed",
};

const time = new Intl.DateTimeFormat("en-KE", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Africa/Nairobi",
});

/**
 * The class's chat: messages, newest at the bottom (kept in view unless
 * the reader scrolled up), and the box to write in. Staff see the chat's
 * mode and can take a message down.
 */
export function Chat({ staff }: { staff: boolean }) {
  const chat = useClass((s) => s.room.chat);
  const me = useClass((s) => s.me);
  const mode = useClass((s) => s.room.chatMode);
  const send = useClass((s) => s.send);
  const setShown = useClass((s) => s.setChatShown);
  const list = useRef<HTMLOListElement>(null);
  const stuck = useRef(true);

  // Open, the chat counts as read.
  useEffect(() => {
    setShown(true);
    return () => setShown(false);
  }, [setShown]);

  useLayoutEffect(() => {
    const el = list.current;
    if (el && stuck.current) el.scrollTop = el.scrollHeight;
  }, [chat.length]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {staff ? (
        <Select
          value={mode}
          onValueChange={(value) =>
            send({ type: "chat.mode", mode: value as ChatMode })
          }
        >
          <SelectTrigger
            className="h-9 w-full text-sm"
            aria-label="Who can chat"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(MODE_WORDS) as ChatMode[]).map((m) => (
              <SelectItem key={m} value={m}>
                {MODE_WORDS[m]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : mode !== "on" ? (
        <p className="rounded-lg bg-amber/15 px-3 py-1.5 text-xs text-ink-2">
          {MODE_WORDS[mode]}
        </p>
      ) : null}
      <ol
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget;
          stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain pr-1"
        aria-label="Chat messages"
        aria-live="polite"
      >
        {chat.length === 0 ? (
          <li className="m-auto max-w-56 text-center text-sm text-ink-3">
            Messages to the class show here.
          </li>
        ) : null}
        {chat.map((m) => {
          const mine = m.by === me;
          return (
            <li
              key={m.id}
              className={cn(
                "group relative max-w-[88%] rounded-2xl px-3 py-1.5 text-sm text-ink",
                mine
                  ? "self-end rounded-br-md bg-rush/10"
                  : m.staff
                    ? "self-start rounded-bl-md bg-plate-blue/10"
                    : "self-start rounded-bl-md bg-paper-2",
              )}
            >
              <span className="flex items-baseline gap-2 text-[11px] text-ink-3">
                <span className="font-semibold text-ink-2">
                  {mine ? "You" : m.name}
                </span>
                {m.staff && !mine ? (
                  <span className="font-semibold text-plate-blue">
                    Instructor
                  </span>
                ) : null}
                <span>{time.format(m.at)}</span>
              </span>
              <span className="break-words">{m.text}</span>
              {staff ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Take down ${m.name}'s message`}
                  className="absolute -top-2 -right-2 size-7 rounded-full bg-surface opacity-0 shadow group-hover:opacity-100 focus-visible:opacity-100"
                  onClick={() => send({ type: "chat.delete", id: m.id })}
                >
                  <Icon icon={DeleteIcon} size={14} />
                </Button>
              ) : null}
            </li>
          );
        })}
      </ol>
      <Composer staff={staff} mode={mode} />
    </div>
  );
}

function Composer({ staff, mode }: { staff: boolean; mode: ChatMode }) {
  const send = useClass((s) => s.send);
  const [draft, setDraft] = useState("");
  const closed = !staff && (mode === "off" || mode === "hosts");
  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const text = chatText(draft);
        if (!text) return;
        send({ type: "chat.send", text });
        setDraft("");
      }}
    >
      <Input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={closed ? "The chat is closed" : "Message the class"}
        aria-label="Message"
        maxLength={CHAT_MAX}
        disabled={closed}
        enterKeyHint="send"
      />
      <Button type="submit" variant="ink" disabled={closed || !chatText(draft)}>
        Send
      </Button>
    </form>
  );
}
