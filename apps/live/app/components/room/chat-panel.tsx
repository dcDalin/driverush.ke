import { Button } from "@workspace/ui/components/ui/button";
import { Input } from "@workspace/ui/components/ui/input";
import { useState } from "react";

import { type ChatLine, chatText } from "~/lib/room";

/** The class's chat: everyone's lines, newest at the bottom, and a box. */
export function ChatPanel({
  lines,
  onSend,
}: {
  lines: ChatLine[];
  onSend: (text: string) => void;
}) {
  const [draft, setDraft] = useState("");
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <ol
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto"
        aria-label="Chat"
      >
        {lines.map((line) => (
          <li
            key={line.id}
            className={
              line.mine
                ? "self-end rounded-xl bg-rush/10 px-3 py-2 text-sm"
                : "self-start rounded-xl bg-paper-2 px-3 py-2 text-sm"
            }
          >
            <span className="block text-[11px] font-medium text-ink-3">
              {line.mine ? "You" : line.from}
            </span>
            {line.text}
          </li>
        ))}
      </ol>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const text = chatText(draft);
          if (!text) return;
          onSend(text);
          setDraft("");
        }}
      >
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Say something to the class"
          aria-label="Message"
          maxLength={280}
        />
        <Button type="submit" variant="ink" disabled={!chatText(draft)}>
          Send
        </Button>
      </form>
    </div>
  );
}
