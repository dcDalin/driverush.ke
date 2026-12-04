import { describe, expect, it } from "vitest";

import {
  PasswordResetRequestSchema,
  SignUpSchema,
  VerifyEmailCodeSchema,
} from "./auth";
import { DealActionSchema, SetDealSchema } from "./billing";
import { ConsoleActionSchema, CreateSchoolSchema } from "./console";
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

  it("take a livery's board pictures only as paths in a school's livery folder", () => {
    const path = (name: string) => `${ID}/livery/${name}`;
    const stills = {
      intent: "save-livery-stills",
      liveryId: ID,
      poster: path("0123456789abcdef.webp"),
      poster_2400: path("fedcba9876543210.webp"),
      og: path("00112233445566aa.jpg"),
    } as const;
    expect(ConsoleActionSchema.parse(stills).intent).toBe("save-livery-stills");
    // Not named by content, another kind of file, or missing one.
    for (const bad of [
      { ...stills, poster: path("poster.webp") },
      { ...stills, og: path("00112233445566aa.svg") },
      { ...stills, og: "https://example.com/og.jpg" },
      { ...stills, poster_2400: undefined },
    ]) {
      expect(ConsoleActionSchema.safeParse(bad).success).toBe(false);
    }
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

  it("take a new school's deal, KES 300 for 6 months unless given", () => {
    const base = {
      intent: "create-school",
      name: "Rafiki School",
      slug: "rafiki",
      ownerEmail: "",
    } as const;
    expect(CreateSchoolSchema.parse(base)).toMatchObject({
      shareKes: 300,
      months: 6,
    });
    expect(
      CreateSchoolSchema.parse({ ...base, shareKes: "450" }).shareKes,
    ).toBe(450);
    expect(
      CreateSchoolSchema.safeParse({ ...base, shareKes: 49 }).success,
    ).toBe(false);
    expect(
      CreateSchoolSchema.safeParse({ ...base, shareKes: 801 }).success,
    ).toBe(false);
  });

  it("hold a deal's share to KES 50 to 800 and its term to 1 to 24 months", () => {
    const deal = {
      intent: "set-deal",
      schoolId: ID,
      shareKes: 300,
      months: 6,
      startsOn: "",
    } as const;
    expect(SetDealSchema.parse(deal)).toMatchObject({ startsOn: "", note: "" });
    expect(SetDealSchema.safeParse({ ...deal, shareKes: 50 }).success).toBe(
      true,
    );
    expect(SetDealSchema.safeParse({ ...deal, shareKes: 800 }).success).toBe(
      true,
    );
    const low = SetDealSchema.safeParse({ ...deal, shareKes: 20 });
    expect(low.error?.issues[0]?.message).toBe("At least KES 50.");
    expect(SetDealSchema.safeParse({ ...deal, shareKes: 900 }).success).toBe(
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
