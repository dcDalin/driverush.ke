/**
 * A learner's invite link and the ways to send it (owner, 2026-12-03),
 * WhatsApp first as links travel in Kenya: copy, WhatsApp, and the phone's
 * own share sheet where it has one. Each sends `invite_shared` with its
 * channel. The link is the learner's own (`/i/<code>`); the words with it
 * are `inviteMessage`.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CopyIcon,
  ShareIcon,
  WhatsappIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Input } from "@workspace/ui/components/ui/input";
import * as React from "react";
import { toast } from "sonner";

import { analytics } from "~/lib/analytics";
import { inviteMessage } from "~/lib/invites/code";

export function InviteShare({
  url,
  surface,
}: {
  url: string;
  /** Where it is, for `invite_shared`. */
  surface: string;
}) {
  const message = inviteMessage(url);
  // The phone's share sheet exists only in some browsers: known once mounted.
  const [canShare, setCanShare] = React.useState(false);
  React.useEffect(() => {
    setCanShare(typeof navigator.share === "function");
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied. Paste it to a friend.");
      analytics.inviteShared({ channel: "copy", surface });
    } catch {
      toast.error("Couldn't copy. Press and hold the link to copy it.");
    }
  }

  async function share() {
    try {
      await navigator.share({ title: "DriveRush", text: message });
      analytics.inviteShared({ channel: "native", surface });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast.error("Couldn't open sharing. Copy the link instead.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Input
        readOnly
        value={url}
        aria-label="Your invite link"
        onFocus={(event) => event.currentTarget.select()}
        className="font-mono text-[14px]"
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="rush"
          className="rounded-full"
          onClick={copy}
        >
          <Icon icon={CopyIcon} size={16} />
          Copy link
        </Button>
        <Button asChild variant="paper" className="rounded-full">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              analytics.inviteShared({ channel: "whatsapp", surface })
            }
          >
            <Icon icon={WhatsappIcon} size={16} />
            Send on WhatsApp
          </a>
        </Button>
        {canShare ? (
          <Button
            type="button"
            variant="paper"
            className="rounded-full"
            onClick={share}
          >
            <Icon icon={ShareIcon} size={16} />
            Share
          </Button>
        ) : null}
      </div>
    </div>
  );
}
