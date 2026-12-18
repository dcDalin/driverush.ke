import { describe, expect, it } from "vitest";

import { lastSchoolFrom, rememberSchool } from "./last-school.server";

const id = "3f8d7ce4-4f15-41de-b225-38f4071af31b";
const request = (cookie?: string) =>
  new Request("http://localhost/school", {
    headers: cookie ? { Cookie: cookie } : {},
  });

describe("the last school", () => {
  it("reads the school id from the cookie", () => {
    expect(lastSchoolFrom(request(`a=1; dr_school=${id}; b=2`))).toBe(id);
  });

  it("ignores anything that is not an id", () => {
    expect(lastSchoolFrom(request("dr_school=../../console"))).toBeNull();
    expect(lastSchoolFrom(request())).toBeNull();
  });

  it("is kept for /school only, out of reach of scripts", () => {
    const cookie = rememberSchool(id);
    expect(cookie).toContain(`dr_school=${id}`);
    expect(cookie).toContain("Path=/school");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
  });
});
