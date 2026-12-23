import { expect, Page, test } from "@playwright/test";
import {
  freezeTime,
  gotoApp,
  makeBillingRow,
  makeBillingRows,
  makeLeagues,
  makeUsers,
  mockBillingApi,
  mockLeagueBillingApi,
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
    paidBehind,
  }: {
    path?: string;
    rows?: MockBillingRow[];
    upcoming?: MockBillingRow[];
    leagues?: { id: number; name: string }[];
    options?: { id: number; name: string; is_active: boolean }[];
    paidBehind?: number[];
  } = {},
) {
  await freezeTime(page);
  await mockUsersApi(page, { users: makeUsers(3) });
  await mockLeaguesApi(page, { leagues: makeLeagues(2) });
  const api = await mockBillingApi(page, {
    months: { "2026-09": rows },
    upcoming,
    leagues: options,
    paidBehind,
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

    await toolbar.getByRole("combobox").click();
    await page.getByRole("option", { name: "Liga 02" }).click();
    // The list must finish closing: reopened mid-close, the old close shuts it
    await expect(page.getByRole("listbox")).toHaveCount(0);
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

    await toolbar.getByRole("combobox").click();
    await page.getByRole("option", { name: "Liga 01" }).click();
    // The list must finish closing: reopened mid-close, the old close shuts it
    await expect(page.getByRole("listbox")).toHaveCount(0);

    await expect(league).toContainText("Todas las ligas");
    await expect(page.getByRole("combobox", { name: "Torneo" })).toHaveCount(0);
    await expect(rowsOf(page)).toHaveCount(5);
    await expect(toolbar).toContainText("Liga 01");
    expect(api.queries.at(-1)?.has("league_id")).toBe(false);

    await toolbar.getByRole("combobox", { name: /Cambiar de liga/ }).click();
    await page.getByRole("option", { name: "Liga 02" }).click();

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
      // The "select all" row is an item too: a card is the one with data
      const cards = page
        .locator("app-billing-periods li")
        .filter({ has: page.locator("dl") });
      await expect(cards).toHaveCount(2);

      // Only the arrow opens the tournament, not the rest of the card
      await cards.first().click({ position: { x: 120, y: 60 } });
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await cards
        .first()
        .getByRole("button", { name: /^Ver torneo/ })
        .click();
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

test.describe("manual adjustment of a period", () => {
  /** Pending with the plan's 50%, free, and one already paid */
  const ROWS = [
    ...makeBillingRows(),
    makeBillingRow(3, { payment_status: "paid" }),
  ];
  const adjust = (page: Page) =>
    page.getByRole("button", { name: "Ajustar descuento" });
  const percentage = (page: Page) => page.getByLabel("Porcentaje de descuento");
  const reason = (page: Page) => page.getByLabel("Motivo del ajuste");
  const save = (page: Page) =>
    page.getByRole("dialog").getByRole("button", { name: "Guardar" });
  const fill = async (page: Page, value: string, why = "Cortesía del club") => {
    await percentage(page).fill(value);
    await reason(page).fill(why);
  };

  test("offers the action only for the periods that are not paid", async ({
    page,
  }) => {
    await open(page, { rows: ROWS });

    await expect(rowsOf(page)).toHaveCount(3);
    await expect(adjust(page)).toHaveCount(2);
    await expect(
      rowsOf(page).nth(2).getByRole("button", { name: "Ajustar descuento" }),
    ).toHaveCount(0);
  });

  test("does not offer it in the upcoming charges", async ({ page }) => {
    await open(page, { path: "/proximos", rows: ROWS });

    await expect(adjust(page)).toHaveCount(0);
  });

  test("validates the percentage and the reason", async ({ page }) => {
    await open(page, { rows: ROWS });
    await adjust(page).first().click();
    const dialog = page.getByRole("dialog");

    await expect(dialog).toContainText("Torneo 01 · Liga 01");
    await expect(dialog).toContainText("Precio de lista");
    await expect(dialog).toContainText("$399.00");
    await expect(dialog).toContainText(/Descuento actual\s*50%/);
    await expect(save(page)).toBeDisabled();
    await expect(percentage(page)).toHaveAttribute("required", "");
    await expect(reason(page)).toHaveAttribute("required", "");

    await fill(page, "101");
    await expect(dialog).toContainText("Escribe un porcentaje de 0 a 100.");
    await expect(save(page)).toBeDisabled();

    await fill(page, "12.345");
    await expect(dialog).toContainText("Usa como máximo 2 decimales.");

    await fill(page, "10", "abc");
    await expect(dialog).toContainText("Debe tener al menos 5 caracteres");
    await expect(save(page)).toBeDisabled();

    await fill(page, "10", "Cortesía");
    await expect(save(page)).toBeEnabled();
    await expect(dialog).toContainText("8/500");
  });

  test("previews the amounts and says what the percentage does", async ({
    page,
  }) => {
    await open(page, { rows: ROWS });
    await adjust(page).first().click();
    const preview = page.getByTestId("preview");
    const dialog = page.getByRole("dialog");

    await percentage(page).fill("25");
    await expect(preview).toContainText(/Descuento\s*−\$99\.75/);
    await expect(preview).toContainText(/Importe final\s*\$299\.25/);
    await expect(page.getByTestId("info")).toContainText(
      /Solo aplica a este periodo\.\s*Queda registrado con tu usuario y la fecha\./,
    );

    await percentage(page).fill("100");
    await expect(preview).toContainText(/Importe final\s*\$0\.00/);
    await expect(dialog).toContainText("El periodo quedará sin cobro.");

    await percentage(page).fill("0");
    await expect(preview).toContainText(/Importe final\s*\$399\.00/);
    await expect(dialog).toContainText("Se cobrará el precio de lista.");
  });

  test("saves, shows the manual chip and updates the totals", async ({
    page,
  }) => {
    const api = await open(page, { rows: ROWS });
    const stats = page.locator("app-billing-stat");
    await expect(stats.nth(2)).toContainText("$598.50");

    await adjust(page).first().click();
    await fill(page, "25", "  Cortesía del club  ");
    await save(page).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText("Descuento ajustado.")).toBeVisible();
    expect(api.adjustments).toEqual([
      {
        tournamentId: 1,
        periodId: 11,
        body: { percentage: 25, reason: "Cortesía del club" },
      },
    ]);
    await expect(rowsOf(page).first()).toContainText("25% · Manual");
    // The reason is told in the dialogs, not in the table
    await expect(rowsOf(page).first()).not.toContainText("Cortesía del club");
    await expect(stats.nth(2)).toContainText("$698.25");
  });

  test("edits an adjusted period and says who adjusted it", async ({
    page,
  }) => {
    const api = await open(page, { rows: ROWS });
    await adjust(page).first().click();
    await fill(page, "25");
    await save(page).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await adjust(page).first().click();
    const dialog = page.getByRole("dialog");
    await expect(percentage(page)).toHaveValue("25");
    await expect(reason(page)).toHaveValue("Cortesía del club");
    await expect(dialog).toContainText("Ajustado por Ada Lovelace");
    await expect(dialog).toContainText(/Descuento del plan\s*50%/);
    await expect(dialog).toContainText(/Ajuste actual\s*25% · Manual/);
    await expect(save(page)).toBeDisabled();

    await percentage(page).fill("0");
    await save(page).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(rowsOf(page).first()).toContainText("0% · Manual");
    expect(api.adjustments).toHaveLength(2);
  });

  test("removes the adjustment after confirming", async ({ page }) => {
    const api = await open(page, { rows: ROWS });
    await adjust(page).first().click();
    await fill(page, "25");
    await save(page).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await adjust(page).first().click();
    await page
      .getByRole("dialog", { name: /Ajustar descuento del periodo/ })
      .getByRole("button", { name: "Quitar ajuste" })
      .click();
    const confirm = page.getByRole("dialog", { name: "¿Quitar el ajuste?" });
    await expect(confirm).toContainText("volverá al descuento del plan");
    await expect(confirm).toContainText("de $299.25 a $199.50");

    // Cancelling keeps it
    await confirm.getByRole("button", { name: "Cancelar" }).click();
    await expect(confirm).toHaveCount(0);
    expect(api.removed).toHaveLength(0);

    await page
      .getByRole("dialog", { name: /Ajustar descuento del periodo/ })
      .getByRole("button", { name: "Quitar ajuste" })
      .click();
    await page
      .getByRole("dialog", { name: "¿Quitar el ajuste?" })
      .getByRole("button", { name: "Quitar ajuste" })
      .click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText("Ajuste quitado.")).toBeVisible();
    expect(api.removed).toEqual([{ tournamentId: 1, periodId: 11 }]);
    await expect(rowsOf(page).first()).not.toContainText("· Manual");
    await expect(rowsOf(page).first()).toContainText("50%");
  });

  test("keeps the dialog open when the period was paid meanwhile", async ({
    page,
  }) => {
    await open(page, { rows: ROWS, paidBehind: [11] });
    await adjust(page).first().click();
    await fill(page, "25");
    await save(page).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Este periodo ya está pagado");
    await expect(save(page)).toBeVisible();
    await expect(page.getByText("Descuento ajustado.")).toHaveCount(0);
  });

  test("adjusts from the detail of the tournament, which reads it again", async ({
    page,
  }) => {
    await open(page, { rows: ROWS });
    await page.getByRole("button", { name: "Ver torneo" }).first().click();
    const detail = page.getByRole("dialog", {
      name: /Facturación del torneo/,
    });

    // The period still to start is not saved, so it cannot be adjusted
    await expect(
      detail.getByRole("button", { name: "Ajustar descuento" }),
    ).toHaveCount(1);
    await detail.getByRole("button", { name: "Ajustar descuento" }).click();
    await fill(page, "25");
    await page
      .getByRole("dialog", { name: /Ajustar descuento del periodo/ })
      .getByRole("button", { name: "Guardar" })
      .click();

    await expect(page.getByText("Descuento ajustado.")).toBeVisible();
    await expect(detail).toContainText("25% · Manual");
    // Here the reason is visible as text
    await expect(detail).toContainText("Motivo: Cortesía del club");
    // And the month behind it was read again
    await detail.getByRole("button", { name: "Cerrar" }).last().click();
    await expect(rowsOf(page).first()).toContainText("25% · Manual");
  });

  test.describe("on a 360x640 phone", () => {
    test.use({ viewport: { width: 360, height: 640 } });

    test("adjusts from a card next to its payment button", async ({ page }) => {
      await open(page, { rows: ROWS });
      // The "select all" row is an item too: a card is the one with data
      const cards = page
        .locator("app-billing-periods li")
        .filter({ has: page.locator("dl") });
      await expect(cards).toHaveCount(3);
      await expect(
        cards.nth(2).getByRole("button", { name: "Ajustar descuento" }),
      ).toHaveCount(0);

      // Pending: paying has the text and adjusting is its icon
      await expect(
        cards.first().getByRole("button", { name: "Marcar como pagado" }),
      ).toContainText("Marcar como pagado");
      await expect(
        cards.first().getByRole("button", { name: "Ajustar descuento" }),
      ).toHaveText("");
      await cards
        .first()
        .getByRole("button", { name: "Ajustar descuento" })
        .click();
      // It opens the adjustment, not the tournament
      await expect(page.getByRole("dialog")).toContainText(
        "Ajustar descuento del periodo",
      );
      await fill(page, "25");
      await save(page).click();

      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(cards.first()).toContainText("25% · Manual");
      await expect(cards.first().getByTestId("adjusted-dot")).toBeVisible();
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBe(0);
    });
  });
});

const PAID = {
  paid_on: "2026-09-05",
  paid_at: "2026-09-05T15:30:00.000Z",
  paid_by: { id: 1, name: "Ada Lovelace" },
  method: "transfer" as const,
  note: "Folio 123",
};
/** Two pending, one paid and one without charge */
const TO_PAY = [
  makeBillingRow(1),
  makeBillingRow(2),
  makeBillingRow(3, { payment_status: "paid", payment: PAID }),
  makeBillingRow(4, { amount: 0, payment_status: "no_charge" }),
];

test.describe("payments", () => {
  const dialogOf = (page: Page) =>
    page.getByRole("dialog", { name: "Registrar pago" });
  const confirmButton = (page: Page) =>
    dialogOf(page).getByRole("button", { name: "Confirmar" });
  const bar = (page: Page) =>
    page.getByRole("region", { name: "Periodos seleccionados" });

  async function chooseMethod(page: Page) {
    await dialogOf(page)
      .getByRole("combobox", { name: "Método de pago" })
      .click();
    await page.getByRole("option", { name: "Transferencia" }).click();
  }

  test("selects only pending periods and adds them up", async ({ page }) => {
    await open(page, { rows: TO_PAY });

    await expect(rowsOf(page).getByRole("checkbox")).toHaveCount(2);
    await expect(bar(page)).toHaveCount(0);
    await page
      .getByRole("checkbox", { name: "Seleccionar pendientes" })
      .check();
    await expect(bar(page)).toContainText("2 seleccionados · Total $798.00");

    await bar(page).getByRole("button", { name: "Cancelar selección" }).click();
    await expect(bar(page)).toHaveCount(0);
  });

  test("drops the selection when the month changes", async ({ page }) => {
    await open(page, { rows: TO_PAY });
    await rowsOf(page).first().getByRole("checkbox").check();
    await page.getByRole("button", { name: "Mes siguiente" }).click();

    await expect(bar(page)).toHaveCount(0);
  });

  test("pays several periods at once", async ({ page }) => {
    const api = await open(page, { rows: TO_PAY });
    await page
      .getByRole("checkbox", { name: "Seleccionar pendientes" })
      .check();
    await bar(page)
      .getByRole("button", { name: "Marcar como pagados" })
      .click();

    await expect(dialogOf(page)).toContainText("2 periodos");
    await dialogOf(page).getByText("Ver periodos").click();
    await expect(dialogOf(page).getByRole("listitem")).toHaveCount(2);
    await expect(confirmButton(page)).toBeDisabled();
    await chooseMethod(page);
    await confirmButton(page).click();

    await expect(page.getByText("Pagos registrados.")).toBeVisible();
    expect(api.payments[0]).toMatchObject({
      period_ids: [11, 21],
      method: "transfer",
      note: null,
    });
    await expect(bar(page)).toHaveCount(0);
    await expect(rowsOf(page).first()).toContainText("Pagado");
    // Paid: no longer adjustable
    await expect(
      rowsOf(page).first().getByRole("button", { name: "Ajustar descuento" }),
    ).toHaveCount(0);
  });

  test("takes the payment date only from the calendar, never a future one", async ({
    page,
  }) => {
    await open(page, { rows: TO_PAY });
    await rowsOf(page)
      .first()
      .getByRole("button", { name: "Marcar como pagado" })
      .click();
    const date = dialogOf(page).getByRole("textbox", { name: "Fecha de pago" });
    const today = await date.inputValue();

    await date.press("1");
    await expect(date).toHaveValue(today);
    await date.click();
    await expect(page.locator(".mat-calendar-next-button")).toBeDisabled();
  });

  test("keeps the dialog and names the periods no longer pending", async ({
    page,
  }) => {
    await open(page, { rows: TO_PAY, paidBehind: [11] });
    await rowsOf(page)
      .first()
      .getByRole("button", { name: "Marcar como pagado" })
      .click();
    await chooseMethod(page);
    await confirmButton(page).click();

    await expect(dialogOf(page).getByRole("alert")).toContainText(
      "No se marcó ninguno.",
    );
    await expect(dialogOf(page).getByRole("alert")).toContainText(
      "Torneo 01 · Periodo 1",
    );
  });

  test("undoes a payment after confirming", async ({ page }) => {
    const api = await open(page, { rows: TO_PAY });
    const row = rowsOf(page).nth(2);
    await expect(row).toContainText("5 sep 2026");
    await row.getByRole("button", { name: "Deshacer pago" }).click();
    const confirm = page.getByRole("dialog", { name: "¿Deshacer el pago?" });
    await expect(confirm).toContainText("Torneo 03");
    await expect(confirm).toContainText("$399.00");
    await expect(confirm).toContainText("5 sep 2026");
    await expect(confirm).toContainText("se borrará el registro del pago");
    await confirm.getByRole("button", { name: "Deshacer pago" }).click();

    await expect(page.getByText("Pago deshecho.")).toBeVisible();
    expect(api.undone).toEqual([{ tournamentId: 3, periodId: 31 }]);
    await expect(
      row.getByRole("button", { name: "Ajustar descuento" }),
    ).toBeVisible();
  });
});

test.describe("the league's own billing", () => {
  async function openLeague(page: Page) {
    await freezeTime(page);
    await mockLeagueBillingApi(page, { rows: TO_PAY });
    await gotoApp(page, "/dashboard/mi-facturacion", {
      role: "league_admin",
      leagues: [{ id: 1, name: "Liga 01" }],
    });
  }

  test("opens on Gestión, read only", async ({ page }) => {
    await openLeague(page);

    await expect(page).toHaveURL(/mi-facturacion\/gestion$/);
    await expect(rowsOf(page)).toHaveCount(4);
    await expect(rowsOf(page).nth(2)).toContainText("5 sep 2026");
    await expect(rowsOf(page).getByRole("checkbox")).toHaveCount(0);
    await expect(rowsOf(page).getByRole("button")).toHaveCount(4);
    await expect(
      page.getByRole("combobox", { name: "Liga", exact: true }),
    ).toHaveCount(0);
  });

  test("details a tournament without internal data", async ({ page }) => {
    await openLeague(page);
    await rowsOf(page)
      .nth(2)
      .getByRole("button", { name: "Ver torneo" })
      .click();
    const detail = page.getByRole("dialog");

    await expect(detail).toContainText("Pagado");
    await expect(detail).toContainText("5 sep 2026");
    await expect(detail).not.toContainText("Transferencia");
    await expect(detail).not.toContainText("Folio 123");
    await expect(detail).not.toContainText("Ada Lovelace");
    await expect(
      detail.getByRole("button", { name: /pago|Ajustar/ }),
    ).toHaveCount(0);
  });
});
