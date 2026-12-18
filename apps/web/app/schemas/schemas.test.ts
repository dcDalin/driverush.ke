import { describe, expect, it } from "vitest";

import {
  PasswordResetRequestSchema,
  SignUpSchema,
  VerifyEmailCodeSchema,
} from "./auth";
import { DealActionSchema, SetDealSchema } from "./billing";
import { CreateSchoolSchema } from "./console";
import { AddAdminSchema, StudentActionSchema } from "./school";

const ID = "8a8d6f0e-6d3b-4a7e-9a55-1f0f1c2b3d4e";

describe("form schemas", () => {
  it("normalise an email and explain a bad one", () => {
    expect(
      PasswordResetRequestSchema.parse({ email: "  Wanjiru@Mail.COM " }).email,
    ).toBe("wanjiru@mail.com");
    const bad = PasswordResetRequestSchema.safeParse({ email: "wanjiru" });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.message).toMatch(/full email address/);
  });

  it("keep six digits from a pasted code", () => {
    expect(VerifyEmailCodeSchema.parse({ code: "674 911" }).code).toBe(
      "674911",
    );
    expect(VerifyEmailCodeSchema.safeParse({ code: "12345" }).success).toBe(
      false,
    );
  });

  it("ask a new password for 8 characters with letters and numbers", () => {
    const email = "wanjiru@mail.com";
    expect(
      SignUpSchema.safeParse({ email, password: "rafiki2026" }).success,
    ).toBe(true);
    for (const password of ["rafiki1", "rafikirafiki", "12345678"]) {
      expect(SignUpSchema.safeParse({ email, password }).success).toBe(false);
    }
  });

  it("need a branch for an admin", () => {
    expect(
      AddAdminSchema.safeParse({
        intent: "add-admin",
        email: "a@b.co",
        branchIds: [],
      }).success,
    ).toBe(false);
    expect(
      AddAdminSchema.safeParse({
        intent: "add-admin",
        email: "a@b.co",
        branchIds: [ID],
      }).success,
    ).toBe(true);
  });

  it("tell inline actions apart by intent", () => {
    expect(
      StudentActionSchema.parse({
        intent: "move-student",
        linkId: ID,
        branchId: ID,
      }).intent,
    ).toBe("move-student");
    expect(
      StudentActionSchema.safeParse({ intent: "explode", linkId: ID }).success,
    ).toBe(false);
  });

  it("check a school's short name", () => {
    const base = {
      intent: "create-school",
      name: "Rafiki School",
      ownerEmail: "o@r.co",
    } as const;
    expect(
      CreateSchoolSchema.safeParse({ ...base, slug: "Rafiki School" }).success,
    ).toBe(false);
    expect(CreateSchoolSchema.parse({ ...base, slug: "Rafiki" }).slug).toBe(
      "rafiki",
    );
  });

  it("take a new school's deal, 40% for 6 months unless given", () => {
    const base = {
      intent: "create-school",
      name: "Rafiki School",
      slug: "rafiki",
      ownerEmail: "",
    } as const;
    expect(CreateSchoolSchema.parse(base)).toMatchObject({
      percent: 40,
      months: 6,
    });
    expect(CreateSchoolSchema.parse({ ...base, percent: "30" }).percent).toBe(
      30,
    );
    expect(CreateSchoolSchema.safeParse({ ...base, percent: 9 }).success).toBe(
      false,
    );
    expect(CreateSchoolSchema.safeParse({ ...base, percent: 51 }).success).toBe(
      false,
    );
  });

  it("hold a deal to 10% to 50% and its term to 1 to 24 months", () => {
    const deal = {
      intent: "set-deal",
      schoolId: ID,
      percent: 25,
      months: 6,
      startsOn: "",
    } as const;
    expect(SetDealSchema.parse(deal)).toMatchObject({ startsOn: "", note: "" });
    expect(SetDealSchema.safeParse({ ...deal, percent: 10 }).success).toBe(
      true,
    );
    expect(SetDealSchema.safeParse({ ...deal, percent: 50 }).success).toBe(
      true,
    );
    const low = SetDealSchema.safeParse({ ...deal, percent: 9 });
    expect(low.error?.issues[0]?.message).toBe("At least 10%.");
    expect(SetDealSchema.safeParse({ ...deal, percent: 51 }).success).toBe(
      false,
    );
    expect(SetDealSchema.safeParse({ ...deal, percent: 12.5 }).success).toBe(
      false,
    );
    expect(SetDealSchema.safeParse({ ...deal, months: 0 }).success).toBe(false);
    expect(SetDealSchema.safeParse({ ...deal, months: 25 }).success).toBe(
      false,
    );
    expect(SetDealSchema.safeParse({ ...deal, startsOn: "soon" }).success).toBe(
      false,
    );
    expect(
      DealActionSchema.safeParse({ intent: "acknowledge-deal", dealId: ID })
        .success,
    ).toBe(true);
  });

  it("never explain with an em dash", () => {
    const issues =
      PasswordResetRequestSchema.safeParse({ email: "x" }).error?.issues ?? [];
    for (const issue of issues) expect(issue.message).not.toContain("—");
  });
});
