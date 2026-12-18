import { describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: { role: "manager" } as { role: string } | null }));
vi.mock("../../stores/auth", () => ({ useAuthStore: () => auth }));

const { userFormFields } = await import("./userForm");

/** The role values the Edit user form offers an acting user, for a user whose current role is `current`. */
function offered(actingRole: string, current: string): string[] {
  auth.user = { role: actingRole };
  const field = userFormFields.find((f) => f.key === "role")!;
  const options = (field.options ?? []) as { value: string }[];
  return options.filter((o) => field.optionFilter!(o as never, { role: current })).map((o) => o.value);
}

describe("user form — role options (NEO-310)", () => {
  it("@NEO-310 AC4 a manager does not see Doctor unless the user already is one", () => {
    expect(offered("manager", "rep")).not.toContain("doctor");
    expect(offered("manager", "doctor")).toContain("doctor");
  });

  it("@NEO-310 AC4 an admin sees Doctor", () => {
    expect(offered("admin", "rep")).toContain("doctor");
  });
});
