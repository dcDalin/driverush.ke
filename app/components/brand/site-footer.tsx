/**
 * Shared site footer: the trainers, the contact details, and who the signs are
 * credited to. One source of truth so every primary route shares the same chrome.
 */
import { Link } from "react-router";

import { BoardSchools } from "~/components/board/sponsor-credit";
import { Icon } from "~/components/brand/icon";
import { MailIcon, PhoneIcon } from "~/components/brand/icons";
import { Logo } from "~/components/brand/logo";
import { PoweredByGonasi } from "~/components/brand/powered-by-gonasi";
import { SignCredit } from "~/components/brand/sign-credit";
import { ThemeSwitch } from "~/components/brand/theme-switch";
import { THEORY_PATH } from "~/content/theory/course";
import { analytics } from "~/lib/analytics";
import {
  BOARD_GUIDES,
  BOARD_PATH,
  BOARD_QUESTIONS_PDF,
} from "~/lib/board-guides";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { SIGN_CLASS_PAGES } from "~/lib/sign-class-pages";
import { SIGN_SOURCE } from "~/lib/sign-credits";
import { SITE } from "~/lib/site";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

const Container = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto w-full max-w-6xl px-5 sm:px-9">{children}</div>
);

/**
 * The site's foot: quiet and light, on the page's own ground (owner,
 * 2026-12-03: clean, like Brilliant), with every link search needs.
 */
export function SiteFooter() {
  return (
    <footer className="mt-10 border-t border-line bg-paper py-16 text-ink-2">
      <Container>
        <div className="grid gap-6 border-b border-line pb-7 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo variant="plain" height={36} tight themed />
            <p className="mt-4 max-w-sm font-serif text-base leading-snug opacity-80">
              {theoryOn()
                ? "Practise the Model Town Board, learn every Kenyan road sign and play the driving theory, for the NTSA test."
                : "Practise the Model Town Board and memorise Kenyan road signs for the NTSA test."}
            </p>

            <h3 className="m-0 mt-6 mb-3 font-sans text-[12px] font-semibold tracking-wider text-ink uppercase">
              Contact
            </h3>
            <ul className="m-0 list-none p-0">
              <li className="py-1">
                <a
                  href={`tel:${SITE.contact.phone}`}
                  onClick={() =>
                    analytics.contactClicked({
                      channel: "phone",
                      location: "footer",
                    })
                  }
                  className="inline-flex items-center gap-2 font-mono text-xs tracking-wide opacity-85 hover:underline"
                >
                  <Icon icon={PhoneIcon} size={14} />
                  {SITE.contact.phoneDisplay}
                </a>
              </li>
              <li className="py-1">
                <a
                  href={`mailto:${SITE.contact.email}`}
                  onClick={() =>
                    analytics.contactClicked({
                      channel: "email",
                      location: "footer",
                    })
                  }
                  className="inline-flex items-center gap-2 font-mono text-xs tracking-wide break-all opacity-85 hover:underline"
                >
                  <Icon icon={MailIcon} size={14} />
                  {SITE.contact.email}
                </a>
              </li>
            </ul>
          </div>
          <FooterCol
            heading="Train"
            // The board first, then the signs, then theory (owner,
            // 2026-12-03).
            items={[
              { label: "Model Town Board", href: BOARD_PATH },
              { label: "3D signs", href: "/road-signs/3d" },
              { label: "Pelican chart", href: "/road-signs/pelican" },
              { label: "All signs", href: "/road-signs" },
              ...SIGN_CLASS_PAGES.map((page) => ({
                label: page.name,
                href: page.path,
              })),
              ...(theoryOn()
                ? [{ label: "Driving theory", href: THEORY_PATH }]
                : []),
            ]}
          />
          <FooterCol
            heading="Model Town Board"
            items={[
              ...BOARD_GUIDES.map((guide) => ({
                label: guide.name,
                href: guide.path,
              })),
              { label: "Questions PDF", href: BOARD_QUESTIONS_PDF },
            ]}
          />
          <FooterCol
            heading="Guides"
            items={[
              { label: "All guides", href: "/guides" },
              { label: "NTSA test", href: "/ntsa-test" },
              { label: "NTSA questions", href: "/ntsa-test/questions" },
              { label: "Driving schools", href: "/driving-schools-kenya" },
              { label: "Blog", href: "/blogs" },
            ]}
          />
          <FooterCol
            heading="DriveRush"
            items={[
              { label: "About", href: "/about" },
              { label: "How we compare", href: "/derevaprep-alternative" },
              { label: "Privacy", href: "/privacy" },
              { label: "Credits", href: "/credits" },
            ]}
          />
        </div>

        <div className="border-b border-line py-6">
          <h3 className="m-0 font-sans text-[12px] font-semibold tracking-wider text-ink uppercase">
            Driving schools on the board
          </h3>
          <p className="m-0 mt-2 max-w-xl font-serif text-sm leading-snug opacity-80">
            The learner cars on the{" "}
            <Link
              prefetch={linkPrefetch()}
              to={BOARD_PATH}
              className="underline underline-offset-2 hover:opacity-80"
            >
              Model Town Board
            </Link>{" "}
            wear the colours of these Kenyan driving schools.
          </p>
          <BoardSchools className="mt-4" />
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line py-5">
          <SignCredit size="sm" />
          <span className="font-sans text-[10.5px] font-medium tracking-wider uppercase opacity-70">
            Based on the{" "}
            <a
              href={SIGN_SOURCE.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                analytics.partnerClicked({
                  name: SIGN_SOURCE.name,
                  url: SIGN_SOURCE.href,
                })
              }
              className="underline-offset-2 hover:underline"
            >
              {SIGN_SOURCE.name}
            </a>
          </span>
          <span className="font-sans text-[10.5px] font-medium tracking-wider uppercase opacity-70">
            Not affiliated with the NTSA
          </span>
        </div>

        <div className="flex flex-col items-start gap-5 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-5">
            <PoweredByGonasi
              variant="lockup"
              tone="on-light"
              utmMedium="home_footer"
            />
            <ThemeSwitch />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-sans text-[11px] font-medium tracking-wider uppercase opacity-60">
            <span>© 2026 DriveRush.ke</span>
            <span aria-hidden>·</span>
            <span>Learn · Drive · Succeed</span>
            <span aria-hidden>·</span>
            <span>Nairobi · KE</span>
          </div>
        </div>
      </Container>
    </footer>
  );
}

function FooterCol({
  heading,
  items,
}: {
  heading: string;
  items: Array<{ label: string; href: string }>;
}) {
  return (
    <div>
      <h3 className="m-0 mb-3 font-sans text-[12px] font-semibold tracking-wider text-ink uppercase">
        {heading}
      </h3>
      <ul className="m-0 list-none p-0">
        {items.map((it) => {
          // A file (such as a PDF) is not a page the router can show.
          const isInternal =
            it.href.startsWith("/") && !/\.[a-z0-9]+$/i.test(it.href);
          return (
            <li key={it.label} className="py-1">
              {isInternal ? (
                <Link
                  prefetch={linkPrefetch()}
                  to={it.href}
                  className="font-mono text-xs tracking-wide opacity-85 hover:underline"
                >
                  {it.label}
                </Link>
              ) : (
                <a
                  href={it.href}
                  className="font-mono text-xs tracking-wide opacity-85 hover:underline"
                >
                  {it.label}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
