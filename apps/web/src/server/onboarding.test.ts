import { describe, expect, it } from "vitest";
import { ageOn, decideAge } from "./age";
import { onboardingSchema } from "./onboarding-schema";

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe("age", () => {
  it("counts a birthday only once it has happened", () => {
    expect(ageOn(d("2013-12-21"), d("2026-12-20"))).toBe(12);
    expect(ageOn(d("2013-12-20"), d("2026-12-20"))).toBe(13);
  });

  it("blocks under 13, restricts 13-17, allows 18+", () => {
    const today = d("2026-12-20");
    expect(decideAge(d("2013-12-21"), today)).toBe("BLOCKED");
    expect(decideAge(d("2013-12-20"), today)).toBe("TEEN");
    expect(decideAge(d("2008-12-21"), today)).toBe("TEEN");
    expect(decideAge(d("2008-12-20"), today)).toBe("ADULT");
  });

  it("handles 29 February birthdays", () => {
    expect(ageOn(d("2008-02-29"), d("2026-02-28"))).toBe(17);
    expect(ageOn(d("2008-02-29"), d("2026-03-01"))).toBe(18);
  });
});

const valid = {
  handle: "  Amara-O ",
  displayName: "Amara Okafor",
  headline: "",
  birthDate: "1995-04-02",
  roles: "Backend, data,  backend ,",
};

describe("onboardingSchema", () => {
  it("normalises handle, roles and empty headline", () => {
    const out = onboardingSchema.parse(valid);
    expect(out.handle).toBe("amara-o");
    expect(out.roles).toEqual(["backend", "data"]);
    expect(out.headline).toBeNull();
    expect(out.birthDate.toISOString()).toBe("1995-04-02T00:00:00.000Z");
  });

  it.each(["ab", "-amara", "amara-", "am--ara", "amara_o", "a".repeat(31)])(
    "rejects handle %j",
    (handle) => {
      expect(onboardingSchema.safeParse({ ...valid, handle }).success).toBe(false);
    },
  );

  it("rejects reserved handles", () => {
    expect(onboardingSchema.safeParse({ ...valid, handle: "admin" }).success).toBe(false);
  });

  it("requires at least one role and a real date", () => {
    expect(onboardingSchema.safeParse({ ...valid, roles: " , " }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, birthDate: "2999-01-01" }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, birthDate: "not a date" }).success).toBe(false);
  });
});
