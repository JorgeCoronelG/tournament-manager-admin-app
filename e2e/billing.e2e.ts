import { expect, Page, test } from "@playwright/test";
import {
  freezeTime,
  gotoApp,
  makeBillingRow,
  makeBillingRows,
  makeLeagues,
  makeUsers,
  mockBillingApi,
  mockLeaguesApi,
  mockUsersApi,
  MockBillingRow,
} from "./support";

const TWO_LEAGUES = [
  { id: 1, name: "Liga 01" },
  { id: 2, name: "Liga 02" },
];

/** Seven rows: tournaments 1-4 of league 1 and 5-7 of league 2 */
const MANY = Array.from({ length: 7 }, (_, i) =>
  makeBillingRow(i + 1, {}, i < 4 ? 1 : 2),
);

async function open(
  page: Page,
  {
    path = "",
    rows = makeBillingRows(),
    upcoming = rows,
    leagues = TWO_LEAGUES,
    options,
  }: {
    path?: string;
    rows?: MockBillingRow[];
    upcoming?: MockBillingRow[];
    leagues?: { id: number; name: string }[];
    options?: { id: number; name: string; is_active: boolean }[];
  } = {},
) {
  await freezeTime(page);
  await mockUsersApi(page, { users: makeUsers(3) });
  await mockLeaguesApi(page, { leagues: makeLeagues(2) });
  const api = await mockBillingApi(page, {
    months: { "2026-09": rows },
    upcoming,
    leagues: options,
  });
  await gotoApp(page, `/dashboard/facturacion${path}`, { leagues });

  return api;
}

const rowsOf = (page: Page) => page.locator("tr[mat-row]");

async function choose(page: Page, select: string, option: string | RegExp) {
  await page.getByRole("combobox", { name: select, exact: true }).click();
  await page.getByRole("option", { name: option }).click();
  await expect(page.getByRole("option")).toHaveCount(0);
}

async function nextPage(page: Page) {
  await page.getByRole("button", { name: "Página siguiente" }).click();
}

test.describe("billing", () => {
  test("shows the totals and the payment status of the month", async ({
    page,
  }) => {
    await open(page);

    await expect(page.getByText("Septiembre de 2026")).toBeVisible();
    const content = page.locator("app-billing-page");
    await expect(content).toContainText(/Total a facturar del mes\s*\$199\.50/);
    await expect(content).toContainText(/Subtotal\s*\$798\.00/);
    await expect(content).toContainText(/Descuentos\s*−\$598\.50/);
    await expect(content).toContainText("Los importes son informativos.");

    await expect(rowsOf(page)).toHaveCount(2);
    await expect(rowsOf(page).first()).toContainText("50%");
    await expect(rowsOf(page).first()).toContainText("3 sep 2026 – 2 oct 2026");
    await expect(rowsOf(page).first()).toContainText("Pendiente");
    await expect(rowsOf(page).nth(1)).toContainText("Sin cobro");
    await expect(content).not.toContainText("Por iniciar");
  });

  test("paginates in the backend, keeping the totals of the month", async ({
    page,
  }) => {
    const api = await open(page, { rows: MANY });
    const content = page.locator("app-billing-page");
    const total = /Total a facturar del mes\s*\$2,793\.00/;

    await expect(rowsOf(page)).toHaveCount(5);
    await expect(content).toContainText(total);

    await nextPage(page);
    await expect(rowsOf(page)).toHaveCount(2);
    await expect(content).toContainText(total);
    expect(api.queries.at(-1)?.get("page")).toBe("2");

    // Material's touch target sits over the select
    await page.locator(".mat-mdc-paginator-touch-target").click();
    await page.getByRole("option", { name: "10" }).click();
    await expect(rowsOf(page)).toHaveCount(7);
    expect(api.queries.at(-1)?.get("per_page")).toBe("10");
  });

  test("goes back to page 1 when the month changes", async ({ page }) => {
    const api = await open(page, { rows: MANY });
    await nextPage(page);
    await expect(rowsOf(page)).toHaveCount(2);

    await page.getByRole("button", { name: "Mes siguiente" }).click();

    await expect(
      page.getByText("No hay periodos de facturación en octubre de 2026."),
    ).toBeVisible();
    expect(api.queries.at(-1)?.get("page")).toBe("1");
    expect(api.queries.at(-1)?.get("month")).toBe("2026-10");
  });

  test("offers the tournament only with a league, and resets it", async ({
    page,
  }) => {
    const api = await open(page, { rows: MANY });
    const tournament = page.getByRole("combobox", { name: "Torneo" });
    await expect(rowsOf(page)).toHaveCount(5);
    await expect(tournament).toHaveCount(0);

    await choose(page, "Liga", "Liga 01");
    await choose(page, "Torneo", /^Torneo 02\s*En curso$/);
    await expect(rowsOf(page)).toHaveCount(1);
    expect(api.queries.at(-1)?.get("tournament_id")).toBe("2");

    await choose(page, "Liga", "Liga 02");
    await expect(tournament).toContainText("Todos los torneos");
    await expect(rowsOf(page)).toHaveCount(3);
    expect(api.queries.at(-1)?.has("tournament_id")).toBe(false);

    await choose(page, "Liga", "Todas las ligas");
    await expect(tournament).toHaveCount(0);
  });

  test("follows the toolbar league, one way", async ({ page }) => {
    await open(page, { rows: MANY });
    const league = page.getByRole("combobox", { name: "Liga", exact: true });
    const toolbar = page.locator("app-league-selector");
    await expect(league).toContainText("Todas las ligas");

    await toolbar.locator("button").click();
    await page.getByRole("menuitem", { name: "Liga 02" }).click();
    await expect(league).toContainText("Liga 02");
    await expect(rowsOf(page)).toHaveCount(3);

    await choose(page, "Liga", "Liga 01");
    await expect(rowsOf(page)).toHaveCount(4);
    await expect(toolbar).toContainText("Liga 02");

    await toolbar.getByRole("button", { name: "Limpiar liga" }).click();
    await expect(league).toContainText("Todas las ligas");
    await expect(rowsOf(page)).toHaveCount(5);
  });

  test("offers the leagues with billing, marking the inactive ones", async ({
    page,
  }) => {
    await open(page, {
      rows: MANY,
      options: [
        { id: 1, name: "Liga 01", is_active: true },
        { id: 2, name: "Liga 02", is_active: false },
      ],
    });

    await page.getByRole("combobox", { name: "Liga", exact: true }).click();

    await expect(page.getByRole("option")).toHaveText([
      "Todas las ligas",
      "Liga 01",
      "Liga 02 (inactiva)",
    ]);
  });

  test("stays in every league for a toolbar league without billing", async ({
    page,
  }) => {
    const api = await open(page, {
      rows: MANY,
      options: [{ id: 2, name: "Liga 02", is_active: true }],
    });
    const league = page.getByRole("combobox", { name: "Liga", exact: true });
    const toolbar = page.locator("app-league-selector");

    await toolbar.locator("button").click();
    await page.getByRole("menuitem", { name: "Liga 01" }).click();

    await expect(league).toContainText("Todas las ligas");
    await expect(page.getByRole("combobox", { name: "Torneo" })).toHaveCount(0);
    await expect(rowsOf(page)).toHaveCount(5);
    await expect(toolbar).toContainText("Liga 01");
    expect(api.queries.at(-1)?.has("league_id")).toBe(false);

    await toolbar.getByRole("button", { name: /Cambiar de liga/ }).click();
    await page.getByRole("menuitem", { name: "Liga 02" }).click();

    await expect(league).toContainText("Liga 02");
    await expect(rowsOf(page)).toHaveCount(3);
  });

  test("starts in the toolbar league when it is an option", async ({
    page,
  }) => {
    await open(page, { leagues: [{ id: 1, name: "Liga 01" }] });

    await expect(
      page.getByRole("combobox", { name: "Liga", exact: true }),
    ).toContainText("Liga 01");
    await expect(page.getByRole("combobox", { name: "Torneo" })).toBeVisible();
  });

  for (const [option, value, count] of [
    ["Pendiente", "pending", 1],
    ["Pagado", "paid", 0],
    ["Sin cobro", "no_charge", 1],
  ] as const) {
    test(`filters by the status ${option}`, async ({ page }) => {
      const api = await open(page);
      await expect(rowsOf(page)).toHaveCount(2);

      await choose(page, "Estado", option);

      await expect(rowsOf(page)).toHaveCount(count);
      expect(api.queries.at(-1)?.get("status")).toBe(value);
      if (count === 0) {
        await expect(
          page.getByText(
            "No hay periodos de facturación en septiembre de 2026.",
          ),
        ).toBeVisible();
      }
    });
  }

  test("drops the status with every status and goes back to page 1", async ({
    page,
  }) => {
    const api = await open(page, { rows: MANY });
    await nextPage(page);
    await expect(rowsOf(page)).toHaveCount(2);

    await choose(page, "Estado", "Pendiente");
    await expect(rowsOf(page)).toHaveCount(5);
    expect(api.queries.at(-1)?.get("page")).toBe("1");

    await choose(page, "Estado", "Todos los estados");
    expect(api.queries.at(-1)?.has("status")).toBe(false);
  });

  test("cycles a column through ascending, descending and default", async ({
    page,
  }) => {
    const api = await open(page, { rows: MANY });
    const header = (name: string) =>
      page.getByRole("columnheader", { name, exact: true });
    const sent = () => [
      api.queries.at(-1)?.get("sort"),
      api.queries.at(-1)?.get("direction"),
      api.queries.at(-1)?.get("page"),
    ];
    await expect(rowsOf(page)).toHaveCount(5);
    expect(sent()).toEqual([null, null, "1"]);

    await nextPage(page);
    await header("Torneo").click();
    await expect(header("Torneo")).toHaveAttribute("aria-sort", "ascending");
    await expect.poll(sent).toEqual(["tournament", "asc", "1"]);

    await header("Torneo").click();
    await expect(header("Torneo")).toHaveAttribute("aria-sort", "descending");
    await expect.poll(sent).toEqual(["tournament", "desc", "1"]);

    await header("Torneo").click();
    await expect(header("Torneo")).toHaveAttribute("aria-sort", "none");

    await header("Liga").click();
    await header("Estado").click();
    await expect(header("Liga")).toHaveAttribute("aria-sort", "none");
    await expect(header("Estado")).toHaveAttribute("aria-sort", "ascending");
    await expect.poll(sent).toEqual(["status", "asc", "1"]);
  });

  test("opens a tournament with a discount and its next billing", async ({
    page,
  }) => {
    await open(page);

    await page.getByRole("button", { name: "Ver torneo" }).first().click();
    const dialog = page.getByRole("dialog");

    await expect(dialog).toContainText("Torneo 01 · Liga 01");
    await expect(dialog).toContainText("50% el primer mes");
    await expect(dialog).toContainText(/Total a la fecha\s*\$199\.50/);
    await expect(dialog).toContainText("3 oct 2026");
    await expect(dialog).toContainText("Por iniciar");
  });

  test("says a finished tournament has no next billing", async ({ page }) => {
    await open(page);

    await page.getByRole("button", { name: "Ver torneo" }).nth(1).click();

    await expect(page.getByRole("dialog")).toContainText("Torneo finalizado");
  });
});

test.describe("upcoming charges", () => {
  test("paginates the list locally under its totals", async ({ page }) => {
    const api = await open(page, { path: "/proximos", upcoming: MANY });
    const content = page.locator("app-upcoming-page");

    await expect(content).toContainText(/Total esperado\s*\$2,793\.00/);
    await expect(content).toContainText(/Torneos con próximo cobro\s*7/);
    await expect(content).toContainText("no se cobra");
    await expect(content).toContainText("Importe esperado");
    await expect(content).not.toContainText("Pendiente");
    await expect(rowsOf(page)).toHaveCount(5);
    // Only its own menu entry is marked, not the one of the month
    await expect(
      page.locator("app-sidenav a.active", { hasText: "Gestión" }),
    ).toHaveCount(0);

    const requests = api.queries.length;
    await nextPage(page);
    await expect(rowsOf(page)).toHaveCount(2);
    expect(api.queries).toHaveLength(requests);

    await page.getByRole("button", { name: "Ver torneo" }).first().click();
    await expect(page.getByRole("dialog")).toContainText("Torneo 06 · Liga 02");
  });

  test("shows the empty state", async ({ page }) => {
    await open(page, { path: "/proximos", upcoming: [] });

    await expect(page.getByText("No hay cobros próximos.")).toBeVisible();
  });
});

test.describe("billing on a 360x640 phone", () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test("puts subtotal and discounts side by side, the total below", async ({
    page,
  }) => {
    await open(page);
    const stats = page.locator("app-billing-stat");
    await expect(stats.nth(2)).toContainText("$199.50");

    const [subtotal, discounts, total] = await Promise.all(
      [0, 1, 2].map(async (i) => (await stats.nth(i).boundingBox())!),
    );
    expect(discounts.y).toBe(subtotal.y);
    expect(total.y).toBeGreaterThan(subtotal.y + subtotal.height);
    expect(total.width).toBeGreaterThan(subtotal.width * 1.9);
  });

  for (const [name, path] of [
    ["the month", ""],
    ["the upcoming charges", "/proximos"],
  ]) {
    test(`shows ${name} as cards without scrolling sideways`, async ({
      page,
    }) => {
      const api = await open(page, { path });
      const cards = page.locator("app-billing-periods li");
      await expect(cards).toHaveCount(2);

      // The whole card opens the tournament
      await cards.first().click();
      await expect(page.getByRole("dialog")).toContainText("Torneo 01");
      await page.getByRole("button", { name: "Cerrar" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);

      // No way to order on a phone: the default one
      await expect(
        page.getByRole("combobox", { name: "Ordenar por" }),
      ).toHaveCount(0);
      expect(api.queries.at(-1)?.has("sort")).toBe(false);

      // Nothing spills past the padding of a card
      expect(
        await page
          .locator("app-billing-periods li dl")
          .evaluateAll((lists) =>
            lists.every((list) => list.scrollWidth <= list.clientWidth),
          ),
      ).toBe(true);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBe(0);
    });
  }
});
