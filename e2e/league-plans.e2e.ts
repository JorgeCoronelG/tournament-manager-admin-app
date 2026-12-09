import { expect, Page, test } from "@playwright/test";
import {
  freezeTime,
  gotoApp,
  makeDiscounts,
  makeLeagues,
  makePlans,
  makeLeaguePlan,
  mockLeaguesApi,
  mockPlansApi,
  mockLeaguePlansApi,
  MockLeaguePlan,
  makeUsers,
  mockUsersApi,
  mockDiscountsApi,
} from "./support";

// The fourth plan is inactive
const plans = makePlans(4);

async function open(page: Page, leaguePlans: MockLeaguePlan[], mobile = false) {
  await freezeTime(page);
  // The manager filter of the leagues list searches users
  await mockUsersApi(page, { users: makeUsers(3) });
  await mockLeaguesApi(page, { leagues: makeLeagues(2) });
  await mockPlansApi(page, { plans });
  const discounts = makeDiscounts();
  await mockDiscountsApi(page, { discounts });
  const api = await mockLeaguePlansApi(page, {
    leaguePlans,
    plans,
    discounts,
  });
  await gotoApp(page, "/dashboard/ligas");

  const row = page.locator("tr[mat-row]").first();

  if (mobile) {
    await row.getByRole("button", { name: "Acciones" }).click();
    await page.getByRole("menuitem", { name: "Planes" }).click();
  } else {
    await row.getByRole("button", { name: "Planes" }).click();
  }

  return { api, dialog: page.getByRole("dialog").first() };
}

test.describe("league plans", () => {
  test("lists the league plans, and blocks removing one in use", async ({
    page,
  }) => {
    const { dialog } = await open(page, [makeLeaguePlan(plans[0], 1, 3, 2)]);

    await expect(dialog).toContainText("Planes de Liga 01");
    await expect(dialog.getByRole("listitem")).toContainText("$299");
    await expect(dialog.getByRole("button", { name: "Quitar" })).toBeDisabled();
    await dialog.getByRole("button", { name: "Quitar" }).hover();
    await expect(page.locator(".mat-mdc-tooltip")).toContainText(
      "No se puede eliminar mientras tenga torneos en uso.",
    );

    await dialog.getByRole("button", { name: "Editar" }).click();
    const form = page.getByRole("dialog").last();
    await expect(
      form.getByRole("button", { name: /Mínimo 2, los que ya están en uso/ }),
    ).toBeVisible();
    await form.getByLabel("Torneos permitidos").fill("1");
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(form).toContainText(
      "No puede ser menor a los torneos en uso (2).",
    );
  });

  test("adds a league plan, offering only active plans", async ({ page }) => {
    const { api, dialog } = await open(page, []);
    await expect(dialog).toContainText(
      "Esta liga todavía no tiene planes asignados.",
    );

    await dialog.getByRole("button", { name: "Asignar plan" }).click();
    const form = page.getByRole("dialog").last();
    await form.getByRole("combobox", { name: "Plan" }).click();
    await expect(page.getByRole("option")).toHaveCount(3);
    await expect(
      page.getByRole("option", { name: /Hasta 32 equipos/ }),
    ).toHaveCount(0);
    await page.getByRole("option", { name: /Hasta 16 equipos/ }).click();
    await form.getByLabel("Torneos permitidos").fill("2");
    await expect(form).toContainText("Precio acordado");
    await form.getByRole("button", { name: "Agregar", exact: true }).click();

    await expect(dialog.getByRole("listitem")).toContainText(
      "Hasta 16 equipos",
    );
    expect(api.created).toEqual([
      { plan_id: 2, quantity: 2, discount_id: null },
    ]);
  });

  test("assigns a discount and shows it on the card", async ({ page }) => {
    const { api, dialog } = await open(page, [
      {
        ...makeLeaguePlan(plans[0], 1, 1),
        discount: makeDiscounts()[0],
        discount_uses: 1,
        discount_available: false,
      },
    ]);
    const card = dialog.getByRole("listitem");
    await expect(card).toContainText("Descuento ya utilizado");

    await dialog.getByRole("button", { name: "Editar" }).click();
    const form = page.getByRole("dialog").last();
    await form.getByRole("combobox", { name: "Descuento" }).click();
    // "Sin descuento" and the two active ones
    await expect(page.getByRole("option")).toHaveCount(3);
    await page.getByRole("option", { name: /Liga fundadora/ }).click();
    await expect(form).toContainText("se reinicia el conteo");
    await form.getByRole("button", { name: "Guardar" }).click();

    await expect(card).toContainText("Liga fundadora · 15% todo el torneo");
    await expect(card).not.toContainText("Descuento ya utilizado");
    expect(api.updated).toEqual([
      { id: 1, body: { quantity: 1, discount_id: 2 } },
    ]);
  });

  test("edits the quantity and removes after confirming", async ({ page }) => {
    const { api, dialog } = await open(page, [makeLeaguePlan(plans[0], 1, 3)]);

    await dialog.getByRole("button", { name: "Editar" }).click();
    const form = page.getByRole("dialog").last();
    await form.getByLabel("Torneos permitidos").fill("5");
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(1);
    expect(api.updated).toEqual([
      { id: 1, body: { quantity: 5, discount_id: null } },
    ]);

    await dialog.getByRole("button", { name: "Quitar" }).click();
    const confirm = page.getByRole("dialog").last();
    await expect(confirm).toContainText("Se quitará este plan de la liga.");
    await confirm.getByRole("button", { name: "Quitar" }).click();

    await expect(dialog).toContainText(
      "Esta liga todavía no tiene planes asignados.",
    );
    expect(api.deleted).toEqual([1]);
  });
});

for (const viewport of [
  { width: 375, height: 667 },
  { width: 360, height: 640 },
]) {
  test.describe(`league plans on a ${viewport.width}x${viewport.height} phone`, () => {
    test.use({ viewport });

    test("shows cards without scrolling sideways", async ({ page }) => {
      const { dialog } = await open(
        page,
        [makeLeaguePlan(plans[0], 1, 3, 1), makeLeaguePlan(plans[1], 2, 1)],
        true,
      );
      await expect(dialog.getByRole("listitem")).toHaveCount(2);

      const overflow = await dialog
        .locator("mat-dialog-content")
        .evaluate((element) => element.scrollWidth - element.clientWidth);
      expect(overflow).toBe(0);
    });
  });
}
