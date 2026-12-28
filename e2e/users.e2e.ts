import { expect, test } from "@playwright/test";
import {
  freezeTime,
  gotoApp,
  makeLeagues,
  makeUsers,
  mockLeaguesApi,
  mockUsersApi,
} from "./support";

test.describe("users", () => {
  test.beforeEach(async ({ page }) => {
    await freezeTime(page);
  });

  test("the list can be searched, sorted and paginated", async ({ page }) => {
    const api = await mockUsersApi(page, { users: makeUsers(12) });
    await gotoApp(page, "/dashboard/usuarios");

    const rows = page.locator("tr[mat-row]");
    const range = page.locator(".mat-mdc-paginator-range-label");

    await expect(rows).toHaveCount(5);
    await expect(range).toHaveText("1 – 5 de 12");

    await page.getByRole("button", { name: "Página siguiente" }).click();
    await expect(range).toHaveText("6 – 10 de 12");

    await page.getByRole("button", { name: "Nombre" }).first().click();
    await expect(range).toHaveText("1 – 5 de 12");
    await expect(rows.first()).toContainText("Ana");
    expect(api.queries.at(-1)?.get("sort")).toBe("first_name");

    await page.getByRole("searchbox").fill("Carla");
    await expect(range).toHaveText("1 – 1 de 1");
    await expect(rows.first()).toContainText("Carla");
  });

  test("an empty list and an empty search say different things", async ({
    page,
  }) => {
    await mockUsersApi(page, { users: [] });
    await gotoApp(page, "/dashboard/usuarios");
    await expect(page.getByText("Aún no hay registros.")).toBeVisible();

    await page.getByRole("searchbox").fill("zzzz");
    await expect(
      page.getByText("Ningún resultado coincide con tu búsqueda."),
    ).toBeVisible();
  });

  test("a long table scrolls inside the card at its max height", async ({
    page,
  }) => {
    await mockUsersApi(page, { users: makeUsers(25) });
    await gotoApp(page, "/dashboard/usuarios");

    // Material's touch target sits over the select, so a plain click is intercepted
    await page
      .getByRole("combobox", { name: "Elementos por página" })
      .click({ force: true });
    await page.getByRole("option", { name: "25" }).click();
    await expect(page.locator("tr[mat-row]")).toHaveCount(25);

    const { height, tableScrolls } = await page
      .locator(".app-table-scroll")
      .evaluate((table) => ({
        height: table.clientHeight,
        tableScrolls: table.scrollHeight > table.clientHeight,
      }));

    // 30rem (--app-table-max-height)
    expect(height).toBeLessThanOrEqual(480);
    expect(tableScrolls).toBe(true);

    await page.locator("mat-paginator").scrollIntoViewIfNeeded();
    await expect(page.locator("mat-paginator")).toBeInViewport({ ratio: 1 });
  });

  test("an account can be deleted for good after seeing what it implies", async ({
    page,
  }) => {
    const api = await mockUsersApi(page, {
      users: makeUsers(3),
      deletionPreview: {
        retained_rosters: [
          {
            tournament: "Apertura",
            league: "Liga Norte",
            team: "Águilas",
            jersey_number: 9,
          },
        ],
      },
    });
    await gotoApp(page, "/dashboard/usuarios");

    const rows = page.locator("tr[mat-row]");
    await rows.first().getByRole("button", { name: "Eliminar cuenta" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Águilas, dorsal 9");
    await expect(dialog).toContainText("Apertura · Liga Norte");

    const confirm = dialog.getByRole("button", {
      name: "Eliminar definitivamente",
    });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("textbox").fill(makeUsers(1)[0].email.toUpperCase());
    await confirm.click();

    await expect(page.getByText("Cuenta eliminada")).toBeVisible();
    expect(api.accountsDeleted).toEqual([1]);
    await expect(rows).toHaveCount(2);
  });

  test("an admin who still runs a league cannot be deleted", async ({
    page,
  }) => {
    await mockUsersApi(page, {
      users: makeUsers(1),
      deletionPreview: {
        can_delete: false,
        administered_leagues: [{ id: 1, name: "Liga Norte" }],
      },
    });
    await mockLeaguesApi(page, { leagues: makeLeagues(3) });
    await gotoApp(page, "/dashboard/usuarios");

    await page.getByRole("button", { name: "Eliminar cuenta" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Liga Norte");
    await expect(
      dialog.getByRole("button", { name: "Eliminar definitivamente" }),
    ).toHaveCount(0);
    await expect(
      dialog.getByRole("link", { name: "Ir a Ligas" }),
    ).toHaveAttribute("href", "/dashboard/ligas");
    await expect(dialog).toContainText("Liga por reasignar");
    await dialog.getByRole("link", { name: "Ir a Ligas" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/dashboard\/ligas$/);
    // Only the leagues they run, with their name in the filter
    await expect(page.getByLabel("Filtrar por encargado")).toHaveValue(
      `${makeUsers(1)[0].first_name} ${makeUsers(1)[0].last_name}`,
    );
    await expect(page.locator("tr[mat-row]")).toHaveCount(1);
  });

  test("the server's field errors show up under their fields", async ({
    page,
  }) => {
    await mockUsersApi(page, {
      users: [],
      create: {
        status: 422,
        body: { code: 422, error: { email: ["El correo ya existe."] } },
      },
    });
    await gotoApp(page, "/dashboard/usuarios");

    await page.getByRole("button", { name: "Nuevo usuario" }).click();
    const dialog = page.getByRole("dialog");
    // The dialog moves the focus to its first field once open: typing earlier races with it
    await expect(dialog.getByLabel("Nombre")).toBeFocused();
    await dialog.getByLabel("Nombre").fill("Ana Pérez");
    await dialog.getByLabel("Apellido").fill("López");
    await dialog.getByLabel("Correo").fill("ana@example.com");
    await dialog.getByRole("combobox").click();
    await page.getByRole("option", { name: "Administrador de liga" }).click();
    await page.keyboard.press("Escape");
    await dialog.getByRole("button", { name: "Guardar" }).click();

    await expect(dialog.getByText("El correo ya existe.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Guardar" })).toBeEnabled();
  });
});
