import { expect, test } from "@playwright/test";
import { freezeTime, gotoApp, makePlans, mockPlansApi } from "./support";

test.describe("plans", () => {
  test.beforeEach(async ({ page }) => {
    await freezeTime(page);
  });

  test("lists plans with their price, and filters them", async ({ page }) => {
    const api = await mockPlansApi(page, { plans: makePlans(8) });
    await gotoApp(page, "/dashboard/planes");

    const rows = page.locator("tr[mat-row]");
    await expect(rows).toHaveCount(5);
    await expect(rows.first()).toContainText("$299.00");
    await expect(rows.first()).toContainText(/2 ligas.*1 torneo/);

    await page.getByRole("combobox", { name: "Estado" }).click();
    await page.getByRole("option", { name: "Inactivo" }).click();
    await expect(rows).toHaveCount(2);
    expect(api.queries.at(-1)?.get("is_active")).toBe("false");

    await page.getByRole("searchbox").fill("64");
    await expect(rows).toHaveCount(1);
  });

  test("creates a plan", async ({ page }) => {
    const api = await mockPlansApi(page);
    await gotoApp(page, "/dashboard/planes");

    await page.getByRole("button", { name: "Nuevo plan" }).click();
    const dialog = page.getByRole("dialog");
    // The dialog moves the focus to its first field once open: typing earlier races with it
    await expect(dialog.getByLabel("Nombre")).toBeFocused();
    await dialog.getByLabel("Nombre").fill("Básico");
    await dialog.getByLabel("Tope de equipos por torneo").fill("12");
    await dialog.getByLabel("Precio mensual (MXN)").fill("329");
    await dialog.getByRole("button", { name: "Guardar" }).click();

    await expect(dialog).toBeHidden();
    expect(api.created).toEqual([
      { name: "Básico", max_teams: 12, monthly_price: 329 },
    ]);
    await expect(page.locator("tr[mat-row]")).toContainText("$329.00");
  });

  test("locks the terms of a plan in use and duplicates it from the dialog", async ({
    page,
  }) => {
    const api = await mockPlansApi(page, { plans: makePlans(1) });
    await gotoApp(page, "/dashboard/planes");

    await page.getByRole("button", { name: "Editar" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Este plan ya está en uso:");
    await expect(
      dialog.getByLabel("Tope de equipos por torneo"),
    ).toBeDisabled();
    await expect(dialog.getByLabel("Precio mensual (MXN)")).toBeDisabled();

    await dialog.getByRole("button", { name: "duplica este plan" }).click();

    await expect(page.getByText("Plan duplicado")).toBeVisible();
    await expect(dialog.getByLabel("Nombre")).toHaveValue(
      "Hasta 8 equipos (copia)",
    );
    await expect(dialog.getByLabel("Precio mensual (MXN)")).toBeEnabled();
    expect(api.duplicated).toEqual([1]);
  });

  test("asks before deactivating and activating", async ({ page }) => {
    const api = await mockPlansApi(page, { plans: makePlans(1) });
    await gotoApp(page, "/dashboard/planes");
    const row = page.locator("tr[mat-row]").first();

    await row.getByRole("button", { name: "Desactivar" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(
      "El plan dejará de poder asignarse a nuevas ligas. Los planes ya asignados no cambian.",
    );
    await dialog.getByRole("button", { name: "Desactivar" }).click();
    await expect(row).toContainText("Inactivo");

    await row.getByRole("button", { name: "Activar" }).click();
    await dialog.getByRole("button", { name: "Activar" }).click();
    await expect(row).toContainText("Activo");
    expect(api.statusChanges).toEqual([
      { id: 1, is_active: false },
      { id: 1, is_active: true },
    ]);
  });
});

for (const viewport of [
  { width: 375, height: 667 },
  { width: 360, height: 640 },
]) {
  test.describe(`plans on a ${viewport.width}x${viewport.height} phone`, () => {
    test.use({ viewport });

    test("the page does not scroll sideways and the row menu works", async ({
      page,
    }) => {
      await freezeTime(page);
      await mockPlansApi(page, { plans: makePlans(3) });
      await gotoApp(page, "/dashboard/planes");
      await expect(page.locator("tr[mat-row]")).toHaveCount(3);

      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBe(0);

      await page
        .locator("tr[mat-row]")
        .first()
        .getByRole("button", { name: "Acciones" })
        .click();
      await expect(page.getByRole("menuitem")).toHaveText([
        "Editar",
        "Duplicar",
        "Desactivar",
      ]);
    });
  });
}
