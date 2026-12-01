/**
 * The signed-in person's own private realtime topic, `user:<id>` (the
 * database lets only them listen, and no client send:
 * `supabase/schemas/realtime/school_broadcasts.sql`). One channel per page,
 * shared: progress sync listens for `progress` (another phone saved), the
 * bell for `notification` (owner, 2026-11-30). Messages carry no data, only
 * a nudge to read again.
 *
 * A listener also hears "ready" each time the channel (re)connects, so it
 * can read what it missed while the connection was down, without relying
 * on Broadcast Replay (still in public alpha).
 */
import { loadClient } from "~/lib/auth/session";

type Handler = () => void;
type Client = Awaited<ReturnType<typeof loadClient>>;
type Channel = ReturnType<Client["channel"]>;
type Topic = {
  userId: string;
  listeners: Map<string, Set<Handler>>;
  client: Client | null;
  channel: Channel | null;
  closed: boolean;
};

let current: Topic | null = null;

function open(userId: string): Topic {
  if (current?.userId === userId && !current.closed) return current;
  close();
  const topic: Topic = {
    userId,
    listeners: new Map(),
    client: null,
    channel: null,
    closed: false,
  };
  current = topic;
  void (async () => {
    try {
      const client = await loadClient();
      const { data } = await client.auth.getSession();
      if (topic.closed || !data.session) return;
      await client.realtime.setAuth(data.session.access_token);
      if (topic.closed) return;
      // realtime-js hands back an existing channel of the same name, and a
      // closed one takes no new listeners: take any old one away first.
      for (const old of client.getChannels())
        if (old.topic === `realtime:user:${userId}`)
          await client.removeChannel(old);
      if (topic.closed) return;
      topic.client = client;
      topic.channel = client
        .channel(`user:${userId}`, { config: { private: true } })
        .on("broadcast", { event: "*" }, (message: { event?: string }) => {
          for (const handler of topic.listeners.get(message.event ?? "") ?? [])
            handler();
        })
        .subscribe((status: string) => {
          if (status !== "SUBSCRIBED") return;
          for (const handler of topic.listeners.get("ready") ?? []) handler();
        });
    } catch {
      // No realtime: focus and coming back online still read again.
    }
  })();
  return topic;
}

function close() {
  if (!current) return;
  current.closed = true;
  const { client, channel } = current;
  if (client && channel) void client.removeChannel(channel);
  current = null;
}

/**
 * Calls `handler` on each `event` sent to this person (and on "ready" when
 * the channel connects). Returns the way to stop; the channel closes when
 * no one listens any more.
 */
export function onUserEvent(
  userId: string,
  event: string,
  handler: Handler,
): () => void {
  const topic = open(userId);
  const set = topic.listeners.get(event) ?? new Set<Handler>();
  set.add(handler);
  topic.listeners.set(event, set);
  return () => {
    set.delete(handler);
    const empty = [...topic.listeners.values()].every((s) => s.size === 0);
    if (empty && current === topic) close();
  };
}
