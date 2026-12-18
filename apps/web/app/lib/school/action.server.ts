/**
 * Every change a school's dashboard makes, shared by its frame and each page
 * under it (`/school/:schoolId/...`): a form posts to the page it is on, and
 * each route's action opens with `requireUser`, then hands over to this.
 *
 * It validates each intent with its zod schema and calls the matching
 * `~/database/schools` function as the signed-in person, so row level
 * security and the functions' guards decide what they may do. The emails a
 * change causes (invites, removals, withdrawals) are queued by that same
 * function in its own transaction (owner, 2026-12-09; `private.queue_email`)
 * and sent by Supabase: nothing here sends one.
 */
import { isStaffRole } from "~/database/auth/roles";
import { acknowledgeDeal } from "~/database/billing/deals";
import { sendSchoolBank } from "~/database/billing/paystack-changes";
import { setPassPrice, withdrawBank } from "~/database/billing/school";
import { setSchoolLive } from "~/database/live/deal";
import { reasonFor, type Result } from "~/database/result";
import { uploadSchoolLogo } from "~/database/schools/logo.server";
import * as schools from "~/database/schools/mutations";
import { getMySchoolRole, getSchool } from "~/database/schools/queries";
import type { SignedIn } from "~/lib/auth/require.server";
import { formFields, readFormIntent } from "~/lib/forms/form-intent";
import { checkHoneypot } from "~/lib/forms/honeypot.server";
import {
  dataWithError,
  dataWithSuccess,
  redirectWithSuccess,
} from "~/lib/forms/toast.server";
import { validateForm } from "~/lib/forms/validate-form.server";
import { INVITE_DAYS } from "~/lib/school/invites";
import {
  DealActionSchema,
  RequestBankSchema,
  SetPassPriceSchema,
  WithdrawBankSchema,
} from "~/schemas/billing";
import { SetLiveSchema } from "~/schemas/live";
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
 * the bank, or the owner's acceptance of their deal (`acknowledge-deal`;
 * staff set the deal itself in the console).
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
  "acknowledge-deal": "Accepted. You can add and take new students.",
  "request-bank":
    "Bank sent to DriveRush. We check it with you, then your learners can pay.",
  "withdraw-bank": "Withdrawn. DriveRush will not check it.",
  "live-on":
    "Live classes are on. We emailed you your new agreement with DriveRush.",
  "live-off":
    "Live classes are off. We emailed you your new agreement with DriveRush.",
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
  // about it when it is handed over (`private.admin_hand_over_school`).
  const inSetup = school?.status === "setup";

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
        (v) => schools.addStudent(supabase, v.branchId, v.email),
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
        // "updated": on the team already, branches changed; nothing to
        // send. Otherwise an invite they accept (owner, 2026-11-30).
        (v) => schools.addAdmin(supabase, schoolId, v.email, v.branchIds),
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
      // The owner gate first, for its own words; Supabase checks it again,
      // and that one bank waits at a time, before Paystack is asked.
      if (!(await canManageSchool(supabase, schoolId, caller))) {
        return dataWithError(
          { ok: false as const },
          "Only the school's owner can send its bank.",
          { status: 403, headers },
        );
      }
      const sent = await sendSchoolBank(supabase, {
        schoolId,
        bankCode: v.bankCode,
        accountNumber: v.accountNumber,
        accountName: v.accountName,
      });
      if (sent.error !== null) {
        return dataWithError({ ok: false as const }, sent.error, {
          status: 400,
          headers,
        });
      }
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
    // Each tells the learner by email, queued by the database (the release,
    // a withdrawn invite, an invite sent again unless the learner said no).
    if (v.intent === "release-student") {
      return reply(
        await schools.releaseStudent(supabase, v.linkId),
        DONE[v.intent],
      );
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
      return reply(
        await schools.cancelStudentInvite(supabase, v.linkId),
        DONE[v.intent],
      );
    }
    if (v.intent === "resend-student") {
      // The database checks the branch, the 10 minutes and the 5 sends, and
      // renews the invite for INVITE_DAYS; then the email goes.
      return reply(
        await schools.resendStudentInvite(supabase, v.linkId),
        DONE[v.intent],
      );
    }
    return reply(
      await schools.moveStudent(supabase, v.linkId, v.branchId),
      DONE[v.intent],
    );
  }
  // The owner takes back a bank still waiting (the database checks the owner).
  if (WithdrawBankSchema.safeParse(fields).success) {
    return reply(await withdrawBank(supabase, schoolId), DONE["withdraw-bank"]);
  }
  // The owner accepts their deal (the database checks the owner).
  const deal = DealActionSchema.safeParse(fields);
  if (deal.success) {
    return reply(
      await acknowledgeDeal(supabase, deal.data.dealId),
      DONE["acknowledge-deal"],
    );
  }
  // The owner switches live classes on or off (owner, 2026-12-18): a new
  // deal, accepted at once, the agreement emailed and Paystack's split
  // brought in step, all by the database (`school_set_live`), which checks
  // the owner, the bank, the deal accepted and the ceiling again. Staff
  // switch them from the console (`admin_set_school_live`).
  const live = SetLiveSchema.safeParse(fields);
  if (live.success) {
    if (myRole !== "owner") {
      return dataWithError(
        { ok: false as const },
        "Only the school's owner can switch live classes on or off.",
        { status: 403, headers },
      );
    }
    const on = live.data.on === "on";
    return reply(
      await setSchoolLive(supabase, { schoolId, on }),
      DONE[on ? "live-on" : "live-off"],
    );
  }
  // The person is told by email, queued by the database (never while the
  // school is being set up: its invites go out at the hand-over).
  const member = MemberActionSchema.safeParse(fields);
  if (member.success) {
    const v = member.data;
    if (v.intent === "remove-admin") {
      return reply(
        await schools.removeAdmin(supabase, v.memberId),
        DONE[v.intent],
      );
    }
    if (v.intent === "resend-invite") {
      if (inSetup) {
        return dataWithError(
          { ok: false as const },
          "Nothing is sent while the school is being set up: invites go out when it is handed over.",
          { status: 400, headers },
        );
      }
      return reply(
        await schools.resendMemberInvite(supabase, v.inviteId),
        DONE[v.intent],
      );
    }
    return reply(
      await schools.cancelMemberInvite(supabase, v.inviteId),
      DONE[v.intent],
    );
  }

  return dataWithError(
    { ok: false as const },
    "Something is missing. Reload and try again.",
    { status: 400, headers },
  );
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
