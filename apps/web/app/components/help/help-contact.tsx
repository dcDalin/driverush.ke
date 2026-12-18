/**
 * The foot of every help page: when the guide did not answer it, how to
 * reach DriveRush. WhatsApp first: it is how most schools already talk.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  MailIcon,
  PhoneIcon,
  WhatsappIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";

import { analytics } from "~/lib/analytics";
import { SITE } from "~/lib/site";

const WHATSAPP = `https://wa.me/${SITE.contact.phone.replace(/^\+/, "")}`;

export function HelpContact({
  location,
  className,
}: {
  /** Where on the site, for the contact click's analytics. */
  location: string;
  className?: string;
}) {
  return (
    <aside
      aria-label="Talk to us"
      className={cn(
        "rounded-3xl border border-line bg-surface px-5 py-5 lip-paper sm:px-6",
        className,
      )}
    >
      <p className="m-0 text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
        Still stuck?
      </p>
      <p className="m-0 mt-1 text-[15.5px] leading-snug font-semibold text-ink">
        Tell us your school&apos;s name and what you were trying to do.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="green" size="sm" asChild className="rounded-full">
          <a
            href={WHATSAPP}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              analytics.contactClicked({ channel: "whatsapp", location })
            }
          >
            <Icon icon={WhatsappIcon} size={16} />
            WhatsApp us
          </a>
        </Button>
        <Button variant="paper" size="sm" asChild className="rounded-full">
          <a
            href={`tel:${SITE.contact.phone}`}
            onClick={() =>
              analytics.contactClicked({ channel: "phone", location })
            }
          >
            <Icon icon={PhoneIcon} size={16} />
            {SITE.contact.phoneDisplay}
          </a>
        </Button>
        <Button variant="paper" size="sm" asChild className="rounded-full">
          <a
            href={`mailto:${SITE.contact.email}`}
            onClick={() =>
              analytics.contactClicked({ channel: "email", location })
            }
          >
            <Icon icon={MailIcon} size={16} />
            Email us
          </a>
        </Button>
      </div>
    </aside>
  );
}
