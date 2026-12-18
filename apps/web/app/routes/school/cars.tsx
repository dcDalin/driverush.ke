/**
 * `/school/:schoolId/cars` (owner, 2026-12-16): the school's own cars on the
 * Model Town Board, for its owner and admins. Every vehicle a learner can
 * drive, in the school's livery, each one to turn round in 3D, then the
 * roof board and the classroom's pictures.
 *
 * No loader: the frame reads the school's live livery with everything else
 * (`fleet`, streamed; drafts are DriveRush's until published, row level
 * security keeps them out). DriveRush makes and publishes liveries
 * (`docs/schools/media.md`), so the page shows and explains; it changes
 * nothing.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { CarIcon } from "@workspace/ui/components/icons/icons";
import { Skeleton } from "@workspace/ui/components/ui/skeleton";
import { Link } from "react-router";

import { PageHeader, Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { FleetGallery } from "~/components/livery/fleet-gallery";
import { shownLivery } from "~/lib/board/fleet";
import { helpPath } from "~/lib/help-sections";
import { kenyaDate } from "~/lib/kenya-dates";
import { useSchool } from "~/lib/school/use-school";

export function meta() {
  return [
    { title: "Your cars | School dashboard | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

function NoLivery() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl bg-paper-2/60 px-6 py-10 text-center">
      <Icon icon={CarIcon} size={32} className="text-ink-3" />
      <p className="m-0 max-w-md text-[15px] font-semibold text-ink">
        Your cars are not on the board yet
      </p>
      <p className="m-0 max-w-md text-[14px] leading-snug text-ink-3">
        DriveRush makes your school's cars from photos of your real ones and
        puts them on the board for you. They show here as soon as they are live.{" "}
        <Link
          to={helpPath("your-cars-on-the-board")}
          className="underline underline-offset-2"
        >
          How it works
        </Link>
      </p>
    </div>
  );
}

function GallerySkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="aspect-[8/6] rounded-2xl" />
      ))}
    </div>
  );
}

export default function SchoolCars() {
  const d = useSchool();
  return (
    <>
      <PageHeader
        title="Your cars"
        description="Your school on DriveRush's 3D Model Town Board: every car your learners can drive, in your livery. Your students drive these while their pass with you runs. Open a car to turn it round."
      />
      <Streamed resolve={d.fleet} fallback={<GallerySkeleton />}>
        {(liveries) => {
          const live = shownLivery(liveries.filter((l) => l.status === "live"));
          if (!live) return <NoLivery />;
          return (
            <Section
              title={live.label}
              description={
                live.publishedAt
                  ? `On the board since ${kenyaDate(new Date(live.publishedAt), { day: "numeric", month: "long", year: "numeric" })}. To change it, send DriveRush photos of your cars.`
                  : "To change it, send DriveRush photos of your cars."
              }
            >
              <FleetGallery livery={live} name={d.school.name} />
            </Section>
          );
        }}
      </Streamed>
    </>
  );
}
