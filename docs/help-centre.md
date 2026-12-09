# The help centre for schools

`/help` is public, prerendered help for driving school owners and admins
(owner, 2026-12-09): step-by-step guides to every page of the school
dashboard, what their students see, and the problems schools call about
most, so a school can unblock itself without a call.

## Where it lives

| Piece                                  | Path                          |
| -------------------------------------- | ----------------------------- |
| The guides, one MDX file each          | `app/help/<slug>.mdx`         |
| Sections, roles, the Help button's map | `app/lib/help-sections.ts`    |
| The list of guides (server only)       | `app/lib/help.ts`             |
| Each guide's text, loaded on its page  | `app/lib/help-page.ts`        |
| The index, with its search             | `app/routes/help.tsx`         |
| One guide                              | `app/routes/help-article.tsx` |
| Article chrome, contact card, Help     | `app/components/help/`        |
| The checks                             | `app/lib/help.test.ts`        |

Guides are prerendered (`helpPaths` in `app/lib/prerender-paths.ts`) and
listed in the sitemap and `llms.txt`. The footer links to `/help`, and the
school dashboard's top bar has a **Help** button that opens, in a new tab,
the guide for the page on screen (`HELP_FOR_PAGE`).

## Writing a guide

Each file starts with frontmatter:

```yaml
---
title: "Add a student" # fits a search result (60 with the suffix)
description: "One or two plain sentences." # at most 160 characters
section: students # an id in HELP_SECTIONS
order: 1 # its place in the section
role: team # owner, or team (owner and admins)
updated: "2026-12-09" # the day the steps were checked
keywords: [invite, enrol] # words a school might search with
---
```

Then plain markdown, and the pieces in `app/components/help/help-mdx.tsx`:
`<Where path="Students > Add student" />` for where it is in the
dashboard, `<Tip>`, `<Note>` and `<Careful>`.

House rules for the words:

- Buttons, menu items and labels in **bold**, spelled exactly as the
  dashboard shows them; messages the dashboard shows in _italics_.
- Numbered steps for anything done in order. Short sentences. No em dash.
- Say what the reader sees when it worked, and what to do when it did not.
- Link other guides as `/help/<slug>`; the test fails on a guide that does
  not exist.

## Keeping it true

A guide is only useful while it matches the dashboard. When a change to a
school page, its buttons, its limits or its rules lands, update the guide
that `HELP_FOR_PAGE` names for that page (and any other that mentions it),
and its `updated` date. The limits worth searching for: 7-day invites, 5
sends 10 minutes apart, 200 per "Add many", 500 new students a day, 50
admins, KES 100 lowest price, the KES 200 self-enrolment fee, 30 days to
"Past students", 80% readiness.
