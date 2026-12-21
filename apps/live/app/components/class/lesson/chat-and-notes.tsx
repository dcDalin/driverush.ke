/**
 * A learner's chat and class notes, one tab each: the notes are the
 * class's steps, what the instructor said and pointed out, and each
 * poll's answer (docs/live/live-together.md).
 */
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/ui/tabs";
import { cn } from "@workspace/ui/lib/utils";

import { useClass } from "~/lib/class/store";

import { Chat } from "../chat";
import { ClassNotes } from "./lesson-layer";

export function ChatAndNotes({ className }: { className?: string }) {
  const notes = useClass((s) => s.notes.length);
  return (
    <Tabs defaultValue="chat" className={cn("gap-2", className)}>
      <TabsList className="w-full shrink-0">
        <TabsTrigger value="chat" className="min-h-8 text-xs">
          Chat
        </TabsTrigger>
        <TabsTrigger value="notes" className="min-h-8 text-xs">
          Notes
          {notes ? (
            <span className="text-[11px] text-ink-3 tabular-nums">{notes}</span>
          ) : null}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="chat" className="min-h-0 flex-1">
        <Chat staff={false} />
      </TabsContent>
      <TabsContent value="notes" className="min-h-0 flex-1">
        <ClassNotes />
      </TabsContent>
    </Tabs>
  );
}
