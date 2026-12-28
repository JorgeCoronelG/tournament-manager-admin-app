import { expect, test } from "@playwright/test";
import { freezeTime, gotoApp, makeUsers, mockUsersApi } from "./support";

const viewports = [
  { width: 375, height: 667 },
  { width: 360, height: 640 },
];

for (const viewport of viewports) {
  test.describe(`users on a ${viewport.width}x${viewport.height} phone`, () => {
    test.use({ viewport });

    test.beforeEach(async ({ page }) => {
      await freezeTime(page);
    });

    test("the page fits, the table does not scroll inside and filters fold", async ({
      page,
    }) => {
      await mockUsersApi(page, { users: makeUsers(30) });
      await gotoApp(page, "/dashboard/usuarios");
      await expect(page.locator("tr[mat-row]")).toHaveCount(10);

      const sizes = await page.evaluate(() => {
        const scroll = document.querySelector(".app-table-scroll");

        return {
          pageX:
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
          tableY: scroll ? scroll.scrollHeight - scroll.clientHeight : 0,
        };
      });
      expect(sizes.pageX).toBeLessThanOrEqual(0);
      expect(sizes.tableY).toBeLessThanOrEqual(0);

      await expect(page.locator("mat-select")).toHaveCount(0);
      await page.getByRole("button", { name: "Filtros" }).click();
      await expect(page.locator("mat-select")).toHaveCount(2);
      await page.getByRole("button", { name: "Filtros" }).click();
      await expect(page.locator("mat-select")).toHaveCount(0);
    });

    test("the row menu edits and deletes (with confirmation)", async ({
      page,
    }) => {
      const api = await mockUsersApi(page, { users: makeUsers(3) });
      await gotoApp(page, "/dashboard/usuarios");

      const rows = page.locator("tr[mat-row]");
      await expect(rows).toHaveCount(3);

      await rows.first().getByRole("button", { name: "Acciones" }).click();
      await page.getByRole("menuitem", { name: "Editar" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "Cancelar" }).click();
      await expect(dialog).toBeHidden();

      await rows.first().getByRole("button", { name: "Acciones" }).click();
      await page.getByRole("menuitem", { name: "Eliminar cuenta" }).click();
      await expect(page.getByRole("dialog")).toContainText(
        "Se elimina de inmediato y no se puede deshacer.",
      );
      await page
        .getByRole("dialog")
        .getByRole("textbox")
        .fill(makeUsers(1)[0].email);
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Eliminar definitivamente" })
        .click();

      await expect(page.getByText("Cuenta eliminada")).toBeVisible();
      expect(api.accountsDeleted).toEqual([1]);
      await expect(rows).toHaveCount(2);
    });

    test("deleting an account keeps the user and the buttons in view", async ({
      page,
    }) => {
      await mockUsersApi(page, {
        users: makeUsers(1),
        deletionPreview: {
          released_rosters: Array.from({ length: 12 }, (_, i) => ({
            tournament: "Clausura",
            league: `Liga ${i + 1}`,
            team: "Tigres",
            jersey_number: i + 1,
          })),
        },
      });
      await gotoApp(page, "/dashboard/usuarios");
      await page.getByRole("button", { name: "Acciones" }).click();
      await page.getByRole("menuitem", { name: "Eliminar cuenta" }).click();

      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: "Ver los 12" }).click();
      // The email is asked for at the end of what scrolls
      await expect(dialog.getByRole("textbox")).not.toBeInViewport();
      await expect(dialog.getByText("Confirma al final")).toBeVisible();
      await dialog.getByRole("textbox").scrollIntoViewIfNeeded();

      await expect(dialog.getByText("Confirma al final")).toBeHidden();
      await expect(dialog.getByText("Ana Pérez")).toBeInViewport({ ratio: 1 });
      await expect(dialog.getByRole("textbox")).toBeInViewport({ ratio: 1 });
      await expect(
        dialog.getByRole("button", { name: "Eliminar definitivamente" }),
      ).toBeInViewport({ ratio: 1 });
    });
  });
}
