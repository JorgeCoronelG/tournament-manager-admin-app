import { capabilitiesFor } from "./role-capabilities";

describe("capabilitiesFor", () => {
  it("gives the superadmin everything, including user management", () => {
    expect(capabilitiesFor(["superadmin"]).has("users.manage")).toBe(true);
    expect(capabilitiesFor(["superadmin"]).has("leagues.manage")).toBe(true);
  });

  it("lets the superadmin and the league admin pick the active league", () => {
    expect(capabilitiesFor(["superadmin"]).has("leagues.select")).toBe(true);
    expect(capabilitiesFor(["league_admin"]).has("leagues.select")).toBe(true);
    expect(
      capabilitiesFor(["referee", "manager", "player"]).has("leagues.select"),
    ).toBe(false);
  });

  it("keeps the league admin out of users and leagues", () => {
    const capabilities = capabilitiesFor(["league_admin"]);

    expect(capabilities.has("tournaments.manage")).toBe(true);
    expect(capabilities.has("users.manage")).toBe(false);
    expect(capabilities.has("leagues.manage")).toBe(false);
  });

  it.each(["myPlans.view", "myBilling.view"] as const)(
    "gives %s to the league admin, never to a superadmin",
    (capability) => {
      expect(capabilitiesFor(["league_admin"]).has(capability)).toBe(true);
      expect(capabilitiesFor(["superadmin"]).has(capability)).toBe(false);
      expect(
        capabilitiesFor(["superadmin", "league_admin"]).has(capability),
      ).toBe(false);
    },
  );

  it("lets the superadmin and the league admin manage sanctions", () => {
    expect(capabilitiesFor(["superadmin"]).has("sanctions.manage")).toBe(true);
    expect(capabilitiesFor(["league_admin"]).has("sanctions.manage")).toBe(
      true,
    );
    expect(
      capabilitiesFor(["referee", "manager", "player"]).has("sanctions.manage"),
    ).toBe(false);
  });

  it("keeps the billing for the superadmin only", () => {
    expect(capabilitiesFor(["superadmin"]).has("billing.view")).toBe(true);
    expect(capabilitiesFor(["league_admin"]).has("billing.view")).toBe(false);
  });

  it("keeps the discounts catalog for the superadmin only", () => {
    expect(capabilitiesFor(["superadmin"]).has("discounts.manage")).toBe(true);
    expect(capabilitiesFor(["league_admin"]).has("discounts.manage")).toBe(
      false,
    );
  });

  it("keeps the plans catalog for the superadmin only", () => {
    expect(capabilitiesFor(["superadmin"]).has("plans.manage")).toBe(true);
    expect(capabilitiesFor(["league_admin"]).has("plans.manage")).toBe(false);
  });

  it("lets the superadmin and the league admin manage fields", () => {
    expect(capabilitiesFor(["superadmin"]).has("fields.manage")).toBe(true);
    expect(capabilitiesFor(["league_admin"]).has("fields.manage")).toBe(true);
    expect(capabilitiesFor(["referee", "manager"]).has("fields.manage")).toBe(
      false,
    );
  });

  it("lets the superadmin and the league admin manage teams", () => {
    expect(capabilitiesFor(["superadmin"]).has("teams.manage")).toBe(true);
    expect(capabilitiesFor(["league_admin"]).has("teams.manage")).toBe(true);
    expect(capabilitiesFor(["referee", "manager"]).has("teams.manage")).toBe(
      false,
    );
  });

  it("gives the roles used from the mobile app no panel capabilities", () => {
    expect(capabilitiesFor(["referee", "manager", "player"]).size).toBe(0);
  });

  it("merges the capabilities of several roles", () => {
    const capabilities = capabilitiesFor(["player", "league_admin"]);

    expect(capabilities.has("matches.manage")).toBe(true);
  });

  it("lets the superadmin and the league admin manage registrations", () => {
    expect(capabilitiesFor(["superadmin"]).has("registrations.manage")).toBe(
      true,
    );
    expect(capabilitiesFor(["league_admin"]).has("registrations.manage")).toBe(
      true,
    );
    expect(
      capabilitiesFor(["referee", "manager", "player"]).has(
        "registrations.manage",
      ),
    ).toBe(false);
  });

  it("lets the superadmin and the league admin manage rosters", () => {
    expect(capabilitiesFor(["superadmin"]).has("rosters.manage")).toBe(true);
    expect(capabilitiesFor(["league_admin"]).has("rosters.manage")).toBe(true);
    expect(
      capabilitiesFor(["referee", "manager", "player"]).has("rosters.manage"),
    ).toBe(false);
  });
});
