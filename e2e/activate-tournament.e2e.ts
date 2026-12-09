import { expect, Page, test } from "@playwright/test";
import {
  freezeTime,
  gotoApp,
  makeDiscounts,
  makeLeaguePlan,
  makeLeagues,
  makePlans,
  makeTournaments,
  makeUsers,
  mockLeaguePlansApi,
  MockLeaguePlan,
  mockLeaguesApi,
  mockTournamentsApi,
  mockUsersApi,
} from "./support";

const plans = makePlans(2);

/** Opens the start dialog for a tournament with `teams` registrations */
async function open(page: Page, leaguePlans: MockLeaguePlan[], teams = 4) {
  // The tournaments of the mock start after this date
  await freezeTime(page);
  const tournaments = await mockTournamentsApi(page, {
    tournaments: makeTournaments(1),
  });
  await mockLeaguePlansApi(page, { leaguePlans, plans });
  await gotoApp(page, "/dashboard/torneos");
  // After the one `gotoApp` registers: the last route wins
  await page.route(/\/leagues\/\d+\/limits$/, (route) =>
    route.fulfill({
      json: {
        plans: [],
        totals: { quantity_total: 3, occupied_total: 1, available_total: 2 },
        usage: {
          active_tournaments: 1,
          tournaments: [{ id: 1, active_registrations: teams }],
        },
      },
    }),
  );
  await page.getByRole("button", { name: "Iniciar torneo" }).click();

  return { tournaments, dialog: page.getByRole("dialog") };
}

test.describe("activating a tournament", () => {
  test("chooses among several plans and sends the one picked", async ({
    page,
  }) => {
    const { tournaments, dialog } = await open(page, [
      makeLeaguePlan(plans[0], 1, 2),
      makeLeaguePlan(plans[1], 2, 1),
    ]);
    const confirm = dialog.getByRole("button", { name: "Iniciar torneo" });

    await expect(dialog.getByRole("radio")).toHaveCount(2);
    await expect(confirm).toBeDisabled();
    // The card is the control: its radio is only for the keyboard
    await dialog.locator("label").nth(1).click();
    await confirm.click();

    await expect(dialog).toBeHidden();
    expect(tournaments.statusChanges).toEqual([
      { id: 1, status: "in_progress", league_plan_id: 2 },
    ]);
  });

  test("shows the discount only where it is still available", async ({
    page,
  }) => {
    const [discount] = makeDiscounts();
    const { dialog } = await open(page, [
      {
        ...makeLeaguePlan(plans[0], 1, 2),
        discount,
        discount_available: true,
      },
      {
        ...makeLeaguePlan(plans[1], 2, 1),
        discount,
        discount_available: false,
      },
    ]);
    const cards = dialog.locator("label");

    await expect(cards.first()).toContainText(
      "Primer torneo · 50% el primer mes",
    );
    await expect(cards.nth(1)).not.toContainText("Primer torneo");
  });

  test("disables a plan whose cap is under the teams", async ({ page }) => {
    const { dialog } = await open(
      page,
      [makeLeaguePlan(plans[0], 1, 2), makeLeaguePlan(plans[1], 2, 1)],
      plans[0].max_teams + 1,
    );

    await expect(dialog.getByRole("radio").first()).toBeDisabled();
    await expect(dialog.getByRole("radio").nth(1)).toBeChecked();
    await expect(dialog).toContainText(
      `Este plan permite ${plans[0].max_teams} equipos y el torneo tiene ${plans[0].max_teams + 1}.`,
    );
  });

  test("explains a league without plans", async ({ page }) => {
    const { dialog } = await open(page, []);

    await expect(dialog).toContainText("Tu liga no tiene planes asignados.");
    await expect(
      dialog.getByRole("button", { name: "Iniciar torneo" }),
    ).toHaveCount(0);
  });

  test("explains a league with no room left", async ({ page }) => {
    const { dialog } = await open(page, [makeLeaguePlan(plans[0], 1, 1, 1)]);

    await expect(dialog).toContainText("No tienes lugares disponibles.");
  });

  test("the league form no longer asks for limits", async ({ page }) => {
    await mockUsersApi(page, { users: makeUsers(3) });
    await mockLeaguesApi(page, { leagues: makeLeagues(2) });
    await gotoApp(page, "/dashboard/ligas");
    await page.getByRole("button", { name: "Nueva liga" }).click();

    await expect(page.getByRole("dialog").getByLabel("Nombre")).toBeVisible();
    await expect(page.getByRole("dialog")).not.toContainText("Torneos activos");
  });
});
