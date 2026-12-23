import { expect, Page, test } from "@playwright/test";
import {
  freezeTime,
  gotoApp,
  makeDiscounts,
  mockDiscountsApi,
} from "./support";

/**
 * Opens the new discount dialog and waits until it has finished opening: it
 * then moves the focus to the name. Typing earlier races with that move.
 */
async function openNewDiscount(page: Page) {
  await page.getByRole("button", { name: "Nuevo descuento" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Nombre")).toBeFocused();

  return dialog;
}

test.describe("discounts", () => {
  test.beforeEach(async ({ page }) => {
    await freezeTime(page);
  });

  test("lists discounts with their duration, and filters them", async ({
    page,
  }) => {
    const api = await mockDiscountsApi(page, { discounts: makeDiscounts() });
    await gotoApp(page, "/dashboard/descuentos");

    const rows = page.locator("tr[mat-row]");
    await expect(rows).toHaveCount(3);
    await expect(rows.filter({ hasText: "Primer torneo" })).toContainText(
      /50%.*Primer mes.*Activo.*2 planes.*1 torneo/,
    );
    await expect(rows.filter({ hasText: "Temporada" })).toContainText(
      "Primeros 3 meses",
    );
    await expect(rows.filter({ hasText: "fundadora" })).toContainText(
      "Todo el torneo",
    );
    await expect(rows.filter({ hasText: "fundadora" })).toContainText(
      /0 planes.*0 torneos/,
    );

    await page.getByRole("combobox", { name: "Estado" }).click();
    await page.getByRole("option", { name: "Inactivo" }).click();
    await expect(rows).toHaveCount(1);
    expect(api.queries.at(-1)?.get("is_active")).toBe("false");
  });

  test("creates discounts by months and for the whole tournament", async ({
    page,
  }) => {
    const api = await mockDiscountsApi(page);
    await gotoApp(page, "/dashboard/descuentos");

    const dialog = await openNewDiscount(page);
    await dialog.getByLabel("Nombre").fill("Arranque");
    await dialog.getByLabel("Descuento", { exact: true }).fill("50");
    await dialog.getByLabel("Número de meses").fill("2");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();

    await openNewDiscount(page);
    await dialog.getByLabel("Nombre").fill("Siempre");
    await dialog.getByLabel("Descuento", { exact: true }).fill("10");
    await dialog.getByRole("combobox", { name: "Duración" }).click();
    await page.getByRole("option", { name: "Todo el torneo" }).click();
    await expect(dialog.getByLabel("Número de meses")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();

    expect(api.created).toEqual([
      {
        name: "Arranque",
        percentage: 50,
        duration_type: "months",
        duration_months: 2,
      },
      { name: "Siempre", percentage: 10, duration_type: "whole_tournament" },
    ]);
  });

  test("locks the terms of a discount in use and duplicates it", async ({
    page,
  }) => {
    const api = await mockDiscountsApi(page, { discounts: makeDiscounts() });
    await gotoApp(page, "/dashboard/descuentos");

    await page
      .locator("tr[mat-row]")
      .filter({ hasText: "Primer torneo" })
      .getByRole("button", { name: "Editar" })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Este descuento ya está en uso,");
    await expect(
      dialog.getByLabel("Descuento", { exact: true }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole("combobox", { name: "Duración" }),
    ).toBeDisabled();
    await expect(dialog.getByLabel("Número de meses")).toBeDisabled();

    await dialog
      .getByRole("button", { name: "duplica este descuento" })
      .click();

    await expect(page.getByText("Descuento duplicado")).toBeVisible();
    await expect(dialog.getByLabel("Nombre")).toHaveValue(
      "Primer torneo (copia)",
    );
    await expect(dialog.getByLabel("Descuento", { exact: true })).toBeEnabled();
    expect(api.duplicated).toEqual([1]);
  });

  test("asks before deactivating and activating", async ({ page }) => {
    const api = await mockDiscountsApi(page, { discounts: makeDiscounts() });
    await gotoApp(page, "/dashboard/descuentos");
    const row = page.locator("tr[mat-row]").filter({ hasText: "fundadora" });
    const dialog = page.getByRole("dialog");

    await row.getByRole("button", { name: "Desactivar" }).click();
    await expect(dialog).toContainText(
      "El descuento dejará de poder asignarse. Los planes que ya lo tienen no cambian.",
    );
    await dialog.getByRole("button", { name: "Desactivar" }).click();
    await expect(row).toContainText("Inactivo");

    await row.getByRole("button", { name: "Activar" }).click();
    await dialog.getByRole("button", { name: "Activar" }).click();
    await expect(row).toContainText("Activo");
    expect(api.statusChanges).toEqual([
      { id: 2, is_active: false },
      { id: 2, is_active: true },
    ]);
  });
});

test.describe("discounts on a 360x640 phone", () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test("the page does not scroll sideways and the row menu works", async ({
    page,
  }) => {
    await freezeTime(page);
    await mockDiscountsApi(page, { discounts: makeDiscounts() });
    await gotoApp(page, "/dashboard/descuentos");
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
