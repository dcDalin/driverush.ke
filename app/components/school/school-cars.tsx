/**
 * A school's cars on its public page (owner, 2026-12-16): once the school is
 * fully set up, its page shows every board vehicle in its live livery (each
 * opens in 3D), its roof board and its classroom's banner and posters, with
 * the same gallery its owner sees on "Your cars". The pictures of the cars
 * are taken in the visitor's browser; the roof board, banner and posters are
 * plain images in the page, so search engines see them too.
 */
import { MDX } from "~/components/brand/mdx-components";
import { CarStillsHost, FleetGallery } from "~/components/livery/fleet-gallery";
import type { ListedSchool } from "~/lib/school-pages";

export function SchoolCars({ school }: { school: ListedSchool }) {
  return (
    <>
      <MDX.h2 id="cars">{school.name} cars on our Model Town Board</MDX.h2>
      <MDX.p>
        Learners at {school.name} practise on our{" "}
        <MDX.a href="/model-town-board">Model Town Board simulator</MDX.a> in
        the school's own colours: every car, van and lorry on the board wears
        its livery, copied from its real fleet. Tap a car to turn it round in
        3D.
      </MDX.p>
      <div className="not-prose my-6">
        <CarStillsHost />
        <FleetGallery livery={school.livery} name={school.name} />
      </div>
    </>
  );
}

/** How a learner of the school gets their pass, on any of its pages. */
export function LearnWithSchool({ school }: { school: ListedSchool }) {
  return (
    <>
      <MDX.h2 id="learn-with">Learn with {school.name} on DriveRush</MDX.h2>
      <MDX.p>
        {school.name} is on DriveRush. Its learners get the full course (the
        Model Town Board, theory, road signs and mock tests) through the
        school's own pass, at the school's price, and practise on the board in
        its colours. Already a learner there? Ask the school for its invite, or
        find it on{" "}
        <MDX.a href="/pass">
          the pass page under "I go to a driving school"
        </MDX.a>
        .
      </MDX.p>
    </>
  );
}
