import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  freezeTime,
  gotoApp,
  makeReferees,
  makeTournaments,
  makeUsers,
  mockRefereesApi,
  mockTournamentsApi,
  mockUsersApi,
} from "./support";

const pages = [
  { name: "login", path: "/" },
  { name: "dashboard", path: "/dashboard" },
  { name: "users", path: "/dashboard/usuarios" },
  { name: "tournaments", path: "/dashboard/torneos" },
  { name: "referees", path: "/dashboard/arbitros" },
  { name: "not found", path: "/dashboard/nowhere" },
];

test.describe("accessibility (axe)", () => {
  test.beforeEach(async ({ page }) => {
    await freezeTime(page);
    await mockUsersApi(page, { users: makeUsers(12) });
    await mockTournamentsApi(page, { tournaments: makeTournaments(12) });
    await mockRefereesApi(page, { referees: makeReferees(12) });
  });

  for (const { name, path } of pages) {
    test(`${name} has no detectable violations`, async ({ page }) => {
      await gotoApp(page, path);
      await page.waitForLoadState("networkidle");

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();

      expect(
        results.violations.flatMap((violation) =>
          violation.nodes.map(
            (node) =>
              `${violation.id}: ${node.target.join(" ")} — ${node.failureSummary?.split("\n")[1]?.trim()}`,
          ),
        ),
      ).toEqual([]);
    });
  }

  test("dashboard in dark mode has no detectable violations", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        "app.preferences.v1",
        JSON.stringify({
          id: "poseidon",
          direction: "ltr",
          style: {
            themeClassName: "app-theme-default",
            colorSchemePreference: "dark",
            borderRadius: { value: 0.5, unit: "rem" },
            buttonBorderRadius: null,
          },
          toolbarFixed: true,
          footer: { visible: true, fixed: false },
        }),
      ),
    );
    await gotoApp(page, "/dashboard");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("body")).toHaveClass(/\bdark\b/);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();

    expect(
      results.violations.flatMap((violation) =>
        violation.nodes.map(
          (node) => `${violation.id}: ${node.target.join(" ")}`,
        ),
      ),
    ).toEqual([]);
  });
});
