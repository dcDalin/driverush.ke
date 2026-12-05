/**
 * Every change a school's dashboard makes, shared by its frame and each page
 * under it (`/school/:schoolId/...`): a form posts to the page it is on, and
 * each route's action opens with `requireUser`, then hands over to this.
 *
 * It validates each intent with its zod schema and calls the matching
 * `~/database/schools` function as the signed-in person, so row level
 * security and the functions' guards decide what they may do.
 */
import { isStaffRole } from "~/database/auth/roles";
import { bankWaiting, requestSchoolBank } from "~/database/billing/bank.server";
import { acknowledgeDeal } from "~/database/billing/deals";
import { setPassPrice } from "~/database/billing/school";
import { inviteDeclined } from "~/database/learner/declines.server";
import { reasonFor, type Result } from "~/database/result";
import { uploadSchoolLogo } from "~/database/schools/logo.server";
import * as schools from "~/database/schools/mutations";
import {
  getMySchoolRole,
  getSchool,
  getStudentLink,
  listBranches,
  listPendingMemberInvites,
  listSchoolMembers,
} from "~/database/schools/queries";
import type { SignedIn } from "~/lib/auth/require.server";
import {
  originOf,
  tellAdmin,
  tellAdminRemoved,
  tellInviteWithdrawn,
  tellOwner,
  tellStudent,
  tellStudentReleased,
} from "~/lib/email/notify.server";
import { formFields, readFormIntent } from "~/lib/forms/form-intent";
import { checkHoneypot } from "~/lib/forms/honeypot.server";
import {
  dataWithError,
  dataWithSuccess,
  redirectWithSuccess,
} from "~/lib/forms/toast.server";
import { validateForm } from "~/lib/forms/validate-form.server";
import {
  makeSubaccount,
  switchOffSubaccount,
} from "~/lib/payments/subaccounts.server";
import { INVITE_DAYS } from "~/lib/school/invites";
import { afterResponse } from "~/lib/server/after-response.server";
import {
  DealActionSchema,
  RequestBankSchema,
  SetPassPriceSchema,
} from "~/schemas/billing";
import {
  AddAdminSchema,
  AddBranchSchema,
  AddStudentSchema,
  AddStudentsSchema,
  emailsFrom,
  hoursFromForm,
  LOGO_MAX_BYTES,
  MemberActionSchema,
  SetAdminBranchesSchema,
  StudentActionSchema,
  UpdateBranchDetailsSchema,
  UpdateBranchSchema,
  UpdateProfileSchema,
  UploadLogoSchema,
} from "~/schemas/school";

/** A 5 MB logo and its form fields. */
const MAX_BODY_BYTES = LOGO_MAX_BYTES + 512 * 1024;

/**
 * What DriveRush staff may change for a school: never students, the price,
 * the bank, or the owner's word that they read their deal
 * (`acknowledge-deal`; staff set the deal itself in the console).
 */
const STAFF_INTENTS = new Set([
  "add-branch",
  "update-branch",
  "update-branch-details",
  "add-admin",
  "set-admin-branches",
  "remove-admin",
  "cancel-invite",
  "resend-invite",
  "update-profile",
  "upload-logo",
]);

const DONE = {
  "add-student": "Invite sent. They join by getting their pass through you.",
  "leave-school": "You have left the school.",
  "add-admin": "Admin added.",
  "add-branch": "Branch added.",
  "update-branch": "Branch saved.",
  "set-admin-branches": "Branches saved.",
  "release-student": "Student released. We told them.",
  "enrol-student":
    "Enrolled as your student. Their next pass is your price, and we told them.",
  "cancel-student": "Withdrawn.",
  "move-student": "Moved.",
  "remove-admin": "Admin removed.",
  "cancel-invite": "Invite withdrawn.",
  "update-profile": "Profile saved. The site shows it within a few minutes.",
  "update-branch-details": "Branch details saved.",
  "upload-logo": "Logo saved.",
  "set-pass-price": "Price saved. New payments use it.",
  "acknowledge-deal": "Thank you. DriveRush sees that you have read it.",
  "request-bank":
    "Bank sent to DriveRush. We check it with you, then your learners can pay.",
  "resend-student": `Sent again. The invite is open for another ${INVITE_DAYS} days.`,
  "resend-invite": `Sent again. The invite is open for another ${INVITE_DAYS} days.`,
} as const;

export async function schoolAction(
  { supabase, headers, caller }: SignedIn,
  schoolId: string,
  request: Request,
) {
  // The school's own people, or DriveRush staff helping it set up (owner,
  // 2026-11-28): staff may add and change branches, the team, the profile
  // and the logo, from the console. Students, the price and the bank stay
  // the school's alone (the database refuses staff on students too).
  // No form of the dashboard comes near this; a bigger body is not read.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return dataWithError({ ok: false as const }, "At most 5 MB.", {
      status: 413,
      headers,
    });
  }
  // The caller's place, the form and the school, read at once.
  const [myRole, formData, school] = await Promise.all([
    getMySchoolRole(supabase, schoolId, caller.userId),
    request.formData(),
    getSchool(supabase, schoolId),
  ]);
  const asStaff = !myRole && isStaffRole(caller.role);
  if (!myRole && !asStaff) {
    return dataWithError(
      { ok: false as const },
      "Only the school's owner and admins can change it.",
      { status: 403, headers },
    );
  }
  const intent = readFormIntent(formData);
  if (!intent) return notSentProperly(headers);
  // A paused school is read, never changed, until DriveRush opens it again
  // (the database refuses too: private.owns_open_school).
  if (
    !asStaff &&
    (school?.status === "suspended" || school?.status === "archived")
  ) {
    return dataWithError(
      { ok: false as const },
      "This school is paused, so nothing can change. Ask DriveRush why.",
      { status: 403, headers },
    );
  }
  if (asStaff && !STAFF_INTENTS.has(intent)) {
    return dataWithError(
      { ok: false as const },
      "Students, the price and the bank are for the school to change.",
      { status: 403, headers },
    );
  }
  // While a school is being set up, nobody is emailed: its admins hear
  // about it when it is handed over (`emailHeldInvites`).
  const inSetup = school?.status === "setup";
  const origin = originOf(request);
  const schoolName = async () => school?.name ?? "Your driving school";

  const reply = (result: Result<unknown>, message: string) =>
    result.error
      ? dataWithError({ ok: false as const }, result.error, {
          status: 400,
          headers,
        })
      : dataWithSuccess({ ok: true as const }, message, { headers });

  // Forms with fields: the honeypot, then the same schema the browser used.
  const form = async <T>(
    validated: { errors?: unknown; data?: T },
    run: (values: T) => Promise<Result<unknown>>,
    message: string,
  ) => {
    if (validated.errors || !validated.data) {
      return dataWithError(
        { ok: false as const, errors: validated.errors },
        "Check the highlighted fields.",
        { status: 400, headers },
      );
    }
    return reply(await run(validated.data), message);
  };

  switch (intent) {
    case "add-student":
      return form(
        await validateForm(formData, AddStudentSchema),
        async (v) => {
          const added = await schools.addStudent(supabase, v.branchId, v.email);
          const linkId = added.data;
          if (linkId) await afterResponse(() => emailStudent(linkId));
          return added;
        },
        DONE[intent],
      );
    case "add-students": {
      const validated = await validateForm(formData, AddStudentsSchema);
      if (validated.errors || !validated.data) {
        return dataWithError(
          { ok: false as const, errors: validated.errors },
          "Check the highlighted fields.",
          { status: 400, headers },
        );
      }
      const v = validated.data;
      const added = await schools.addStudents(
        supabase,
        v.branchId,
        emailsFrom(v.emails),
      );
      if (added.error !== null) {
        return dataWithError({ ok: false as const }, added.error, {
          status: 400,
          headers,
        });
      }
      const rows = added.data.map((row) => ({
        email: row.email,
        outcome: row.outcome,
        reason:
          row.outcome === "invited"
            ? null
            : row.outcome === "bad_email"
              ? "Not an email address."
              : reasonFor({ message: row.outcome }),
      }));
      const invited = added.data.filter((row) => row.linkId);
      if (invited.length) {
        await afterResponse(() =>
          Promise.all(invited.map((row) => emailStudent(row.linkId!))),
        );
      }
      const refused = rows.length - invited.length;
      return dataWithSuccess(
        { ok: true as const, rows },
        refused
          ? `${invited.length} invited, ${refused} not: see the list.`
          : `${invited.length} invited. They join by getting their pass through you.`,
        { headers },
      );
    }
    case "leave-school": {
      if (myRole !== "admin") {
        return dataWithError(
          { ok: false as const },
          "Only an admin can leave. A school's owner changes only when DriveRush hands it over.",
          { status: 400, headers },
        );
      }
      const left = await schools.leaveSchoolAsAdmin(supabase, schoolId);
      if (left.error !== null) return reply(left, "");
      return redirectWithSuccess("/school", DONE["leave-school"], {
        headers,
      });
    }
    case "add-admin":
      return form(
        await validateForm(formData, AddAdminSchema),
        async (v) => {
          const added = await schools.addAdmin(
            supabase,
            schoolId,
            v.email,
            v.branchIds,
          );
          // "updated": on the team already, branches changed; nothing to
          // send. Otherwise an invite they accept (owner, 2026-11-30).
          if (!inSetup && added.data === "invited") {
            await afterResponse(async () => {
              const branches = await listBranches(supabase, schoolId);
              await tellAdmin(v.email, {
                school: await schoolName(),
                branches: branches
                  .filter((b) => v.branchIds.includes(b.id))
                  .map((b) => b.name),
                origin,
              });
            });
          }
          return added;
        },
        DONE[intent],
      );
    case "add-branch":
      return form(
        await validateForm(formData, AddBranchSchema),
        (v) => schools.createBranch(supabase, schoolId, v.name, v.town),
        DONE[intent],
      );
    case "update-branch":
      return form(
        await validateForm(formData, UpdateBranchSchema),
        (v) =>
          schools.updateBranch(supabase, {
            id: v.branchId,
            name: v.name,
            town: v.town,
            isActive: v.isActive,
          }),
        DONE[intent],
      );
    case "set-admin-branches":
      return form(
        await validateForm(formData, SetAdminBranchesSchema),
        (v) => schools.setAdminBranches(supabase, v.memberId, v.branchIds),
        DONE[intent],
      );
    case "update-profile":
      return form(
        await validateForm(formData, UpdateProfileSchema),
        (v) =>
          schools.updateProfile(supabase, schoolId, {
            ...v,
            socials: Object.fromEntries(
              (["facebook", "instagram", "tiktok", "x", "youtube"] as const)
                .filter((network) => v[network])
                .map((network) => [network, v[network]]),
            ),
          }),
        DONE[intent],
      );
    case "update-branch-details":
      return form(
        await validateForm(formData, UpdateBranchDetailsSchema),
        (v) =>
          schools.updateBranchDetails(supabase, {
            id: v.branchId,
            address: v.address,
            lat: v.lat === "" ? null : Number(v.lat),
            lng: v.lng === "" ? null : Number(v.lng),
            phone: v.phone,
            hours: hoursFromForm(v),
          }),
        DONE[intent],
      );
    case "set-pass-price":
      return form(
        await validateForm(formData, SetPassPriceSchema),
        (v) => setPassPrice(supabase, schoolId, v.priceKes),
        DONE[intent],
      );
    case "request-bank": {
      const validated = await validateForm(formData, RequestBankSchema);
      if (validated.errors || !validated.data) {
        return dataWithError(
          { ok: false as const, errors: validated.errors },
          "Check the highlighted fields.",
          { status: 400, headers },
        );
      }
      const v = validated.data;
      // The owner gate first: the service role records the request.
      if (!(await canManageSchool(supabase, schoolId, caller))) {
        return dataWithError(
          { ok: false as const },
          "Only the school's owner can send its bank.",
          { status: 403, headers },
        );
      }
      // One bank waits at a time (each try is a Paystack subaccount): said
      // before Paystack is asked. The database refuses it too.
      if (await bankWaiting(supabase, schoolId)) {
        return dataWithError(
          { ok: false as const },
          reasonFor({ message: "bank_waiting" }),
          { status: 400, headers },
        );
      }
      const made = await makeSubaccount(v);
      if (!made.ok) {
        return dataWithError({ ok: false as const }, made.message, {
          status: 400,
          headers,
        });
      }
      const recorded = await requestSchoolBank({
        schoolId,
        actorId: caller.userId,
        subaccountCode: made.code,
        bankLabel: made.label,
        accountName: v.accountName,
      });
      if (recorded.error) {
        await switchOffSubaccount(made.code);
        return dataWithError({ ok: false as const }, recorded.error, {
          headers,
        });
      }
      await switchOffSubaccount(recorded.data);
      // Staff hear through the `bank_to_check` notification (audited above).
      return dataWithSuccess({ ok: true as const }, DONE[intent], { headers });
    }
    case "upload-logo": {
      // A file, so a plain multipart form: the honeypot, the same checks
      // the browser made, then the owner gate before the service role acts.
      await checkHoneypot(formData);
      const parsed = UploadLogoSchema.safeParse({
        intent,
        kind: formData.get("kind"),
        file: formData.get("file"),
      });
      if (!parsed.success) {
        return dataWithError(
          { ok: false as const },
          parsed.error.issues[0]?.message ?? "Choose a picture.",
          { status: 400, headers },
        );
      }
      if (
        !(await canManageSchool(supabase, schoolId, caller, { staffToo: true }))
      ) {
        return dataWithError(
          { ok: false as const },
          "Only the school's owner can change its logo.",
          { status: 403, headers },
        );
      }
      return reply(
        await uploadSchoolLogo({
          schoolId,
          kind: parsed.data.kind,
          file: parsed.data.file,
          actorId: caller.userId,
        }),
        DONE[intent],
      );
    }
  }

  // Inline actions from keyed fetchers (buttons, no fields to show).
  // The inline schemas read the same single intent the checks above read.
  const fields = formFields(formData);
  if (!fields || fields.intent !== intent) return notSentProperly(headers);
  const student = StudentActionSchema.safeParse(fields);
  if (student.success) {
    const v = student.data;
    if (v.intent === "release-student") {
      const link = await getStudentLink(supabase, v.linkId);
      const released = await schools.releaseStudent(supabase, v.linkId);
      if (!released.error && link) {
        await afterResponse(async () =>
          tellStudentReleased(link.email, {
            school: await schoolName(),
            origin,
          }),
        );
      }
      return reply(released, DONE[v.intent]);
    }
    if (v.intent === "enrol-student") {
      // The database checks the branch and that they joined by themselves;
      // the learner hears through the notification (enrolled_by_school).
      return reply(
        await schools.enrolSelfJoined(supabase, v.linkId),
        DONE[v.intent],
      );
    }
    if (v.intent === "cancel-student") {
      const link = await getStudentLink(supabase, v.linkId);
      const cancelled = await schools.cancelStudentInvite(supabase, v.linkId);
      if (!cancelled.error && link) {
        await afterResponse(async () =>
          tellInviteWithdrawn(link.email, {
            school: await schoolName(),
            origin,
          }),
        );
      }
      return reply(cancelled, DONE[v.intent]);
    }
    if (v.intent === "resend-student") {
      // The database checks the branch, the 10 minutes and the 5 sends, and
      // renews the invite for INVITE_DAYS; then the email goes.
      const sent = await schools.resendStudentInvite(supabase, v.linkId);
      const invite = sent.data;
      if (invite) {
        // A learner who said no is not emailed; to the school it was sent.
        await afterResponse(async () => {
          if (await inviteDeclined(v.linkId).catch(() => false)) return;
          await tellStudent(invite.email, {
            school: invite.school_name,
            branch: invite.branch_name,
            linkId: v.linkId,
            origin,
          });
        });
      }
      return reply(sent, DONE[v.intent]);
    }
    return reply(
      await schools.moveStudent(supabase, v.linkId, v.branchId),
      DONE[v.intent],
    );
  }
  // The owner says they read their deal (the database checks the owner).
  const deal = DealActionSchema.safeParse(fields);
  if (deal.success) {
    return reply(
      await acknowledgeDeal(supabase, deal.data.dealId),
      DONE["acknowledge-deal"],
    );
  }
  const member = MemberActionSchema.safeParse(fields);
  if (member.success) {
    const v = member.data;
    if (v.intent === "remove-admin") {
      const members = await listSchoolMembers(supabase, schoolId);
      const gone = members.find((m) => m.member_id === v.memberId);
      const removed = await schools.removeAdmin(supabase, v.memberId);
      if (!removed.error && !inSetup && gone?.email) {
        await afterResponse(async () =>
          tellAdminRemoved(gone.email!, { school: await schoolName(), origin }),
        );
      }
      return reply(removed, DONE[v.intent]);
    }
    if (v.intent === "resend-invite") {
      if (inSetup) {
        return dataWithError(
          { ok: false as const },
          "Nothing is sent while the school is being set up: invites go out when it is handed over.",
          { status: 400, headers },
        );
      }
      const sent = await schools.resendMemberInvite(supabase, v.inviteId);
      if (sent.data) {
        const { email, role, branch_ids, school_name } = sent.data;
        // Sent again, never joined: they accept it themselves.
        await afterResponse(async () => {
          if (role === "owner") {
            await tellOwner(email, { school: school_name, origin });
          } else {
            const branches = await listBranches(supabase, schoolId);
            await tellAdmin(email, {
              school: school_name,
              branches: branches
                .filter((b) => branch_ids.includes(b.id))
                .map((b) => b.name),
              origin,
            });
          }
        });
      }
      return reply(sent, DONE[v.intent]);
    }
    // Withdrawing an invite: its person is told, unless it was never sent
    // (held while the school was being set up).
    const invites = inSetup
      ? []
      : await listPendingMemberInvites(supabase, schoolId);
    const withdrawn = invites.find((i) => i.id === v.inviteId);
    const cancelled = await schools.cancelMemberInvite(supabase, v.inviteId);
    if (!cancelled.error && withdrawn) {
      await afterResponse(async () =>
        tellInviteWithdrawn(withdrawn.email, {
          school: await schoolName(),
          origin,
        }),
      );
    }
    return reply(cancelled, DONE[v.intent]);
  }

  return dataWithError(
    { ok: false as const },
    "Something is missing. Reload and try again.",
    { status: 400, headers },
  );

  /** Tells a student their school added them; false if the link is gone. */
  async function emailStudent(linkId: string) {
    const link = await getStudentLink(supabase, linkId);
    if (!link || link.school_id !== schoolId || link.status !== "pending") {
      return false;
    }
    // A learner who said no is not emailed again; the school is not told.
    if (await inviteDeclined(linkId).catch(() => false)) return false;
    await tellStudent(link.email, {
      school: await schoolName(),
      branch: link.school_branches?.name ?? null,
      linkId,
      origin,
    });
    return true;
  }
}

/** A form the app did not send: two intents, a field twice, none at all. */
export function notSentProperly(headers: Headers) {
  return dataWithError(
    { ok: false as const },
    "That form was not sent properly. Reload and try again.",
    { status: 400, headers },
  );
}

/**
 * Who may change the school's logo (the server writes it with the service
 * role): its owner, or DriveRush staff helping it set up. The bank is
 * checked separately: the owner only.
 */
async function canManageSchool(
  supabase: SignedIn["supabase"],
  schoolId: string,
  caller: SignedIn["caller"],
  { staffToo = false } = {},
) {
  if (staffToo && isStaffRole(caller.role)) return true;
  return (await getMySchoolRole(supabase, schoolId, caller.userId)) === "owner";
}

/**
 * At hand-over of a school that was being set up: email the admins staff
 * added meanwhile (held until now), each with their branches.
 */
export async function emailHeldInvites(
  supabase: SignedIn["supabase"],
  schoolId: string,
  origin: string,
) {
  const [school, branches, members, invites] = await Promise.all([
    getSchool(supabase, schoolId),
    listBranches(supabase, schoolId),
    listSchoolMembers(supabase, schoolId),
    listPendingMemberInvites(supabase, schoolId),
  ]);
  const name = school?.name ?? "your driving school";
  const names = (ids: string[]) =>
    branches.filter((b) => ids.includes(b.id)).map((b) => b.name);
  const sends = [
    ...members
      .filter((m) => m.role === "admin" && m.email)
      .map((m) =>
        tellAdmin(m.email!, {
          school: name,
          branches: names(m.branch_ids),
          origin,
        }),
      ),
    ...invites
      .filter((i) => i.role === "admin")
      .map((i) =>
        tellAdmin(i.email, {
          school: name,
          branches: names(i.branch_ids),
          origin,
        }),
      ),
  ];
  await Promise.all(sends);
  return sends.length;
}
