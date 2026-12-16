import { expect, Page, test } from "@playwright/test";
import {
  freezeTime,
  gotoApp,
  makeLeagueCharge,
  makeLeaguePlan,
  makePlans,
  mockMyPlansApi,
  MockLeagueCharge,
  MockLeaguePlan,
} from "./support";

const UPCOMING = "/dashboard/mi-facturacion/proximos-cobros";

const [PLAN] = makePlans(1);

const PLANS: MockLeaguePlan[] = [
  {
    ...makeLeaguePlan(PLAN, 1, 3, 1),
    discount: {
      id: 1,
      name: "Primer torneo",
      percentage: 50,
      duration_type: "months",
      duration_months: 2,
    },
    discount_uses: 1,
    discount_available: true,
  },
  makeLeaguePlan(PLAN, 2, 2, 2),
];

async function open(
  page: Page,
  {
    plans = PLANS,
    charges = [makeLeagueCharge(1, 50), makeLeagueCharge(2)],
    role = "league_admin",
    path = "/dashboard/mis-planes",
    leagues,
  }: {
    plans?: MockLeaguePlan[];
    charges?: MockLeagueCharge[];
    role?: "superadmin" | "league_admin";
    path?: string;
    leagues?: { id: number; name: string }[];
  } = {},
) {
  await freezeTime(page);
  await mockMyPlansApi(page, { plans, charges });
  await gotoApp(page, path, { role, leagues });
}

test.describe("my plans", () => {
  test("shows the plans, with and without discount", async ({ page }) => {
    await open(page);
    const cards = page.locator("app-my-plan-card");

    await expect(cards).toHaveCount(2);
    await expect(cards.first()).toContainText(PLAN.name);
    await expect(cards.first()).toContainText(
      `Hasta ${PLAN.max_teams} equipos`,
    );
    await expect(cards.first()).toContainText("1 de 3 torneos en uso");
    await expect(cards.first()).toContainText("2 disponibles");
    await expect(cards.first()).toContainText("50% los primeros 2 meses");
    await expect(cards.first()).toContainText(
      /Primer torneo\s*·\s*Aplicado en 1 de 3 torneos/,
    );
    await expect(cards.nth(1)).toContainText("Sin descuento");
    await expect(page.locator("app-my-plans-page button")).toHaveCount(0);
  });

  test("says once the cap of a plan named after it", async ({ page }) => {
    const name = `Hasta ${PLAN.max_teams} equipos`;
    await open(page, {
      plans: [{ ...makeLeaguePlan(PLAN, 1, 2), plan_name: name }],
    });

    await expect(
      page.locator("app-my-plan-card").getByText(name, { exact: true }),
    ).toHaveCount(1);
  });

  test("dates each plan and leads to the next charges", async ({ page }) => {
    await open(page);
    const card = page.locator("app-next-charge-card");

    await expect(page.locator("app-my-plan-card").first()).toContainText(
      /Asignado el \d{1,2} [a-z]{3} \d{4}/,
    );
    await expect(card).toContainText(/Próximo cobro estimado\s*\$598\.50/);
    await expect(card).toContainText("2 torneos con cobro");

    await card.getByRole("link", { name: "Ver próximos cobros" }).click();
    await expect(page).toHaveURL(new RegExp(`${UPCOMING}$`));
  });

  test("leaves the charges to their own screen", async ({ page }) => {
    await open(page);

    await expect(page.locator("app-my-plan-card")).toHaveCount(2);
    await expect(page.locator("app-billing-periods")).toHaveCount(0);
    await expect(page.locator("app-billing-stat")).toHaveCount(0);
    await expect(page.locator("mat-paginator")).toHaveCount(0);
  });

  test("shows the empty state", async ({ page }) => {
    await open(page, { plans: [] });

    await expect(
      page.getByText("Aún no tienes planes asignados"),
    ).toBeVisible();
  });

  test("is in the menu of the league admin", async ({ page }) => {
    await open(page);

    await expect(
      page.locator("app-sidenav").getByText("Mis planes"),
    ).toBeVisible();
  });

  test("is not for the superadmin", async ({ page }) => {
    await open(page, { role: "superadmin" });

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(
      page.locator("app-sidenav").getByText("Mis planes"),
    ).toHaveCount(0);
  });

  for (const [width, columns] of [
    [800, 2],
    [1440, 3],
    [1920, 4],
  ]) {
    test(`fits ${columns} cards per row at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, {
        plans: [1, 2, 3, 4, 5].map((id) => makeLeaguePlan(PLAN, id, 2)),
      });
      const cards = page.locator("app-my-plan-card");
      await expect(cards).toHaveCount(5);

      const tops = await cards.evaluateAll((all) =>
        all.map((card) => card.getBoundingClientRect().top),
      );
      expect(tops.filter((top) => top === tops[0])).toHaveLength(columns);
    });
  }

  test.describe("on a 360px phone", () => {
    test.use({ viewport: { width: 360, height: 640 } });

    test("stacks the cards without scrolling sideways", async ({ page }) => {
      await open(page);
      await expect(page.locator("app-my-plan-card")).toHaveCount(2);

      const cards = page.locator("app-my-plan-card");
      const first = (await cards.first().boundingBox())!;
      const second = (await cards.nth(1).boundingBox())!;
      expect(second.y).toBeGreaterThan(first.y + first.height);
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

test.describe("my upcoming charges", () => {
  test("lists the next charges with their total and the note", async ({
    page,
  }) => {
    await open(page, { path: UPCOMING });
    const content = page.locator("app-my-upcoming-page");
    const rows = page.locator("tr[mat-row]");

    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText("Torneo 01");
    await expect(rows.first()).toContainText("50%");
    await expect(rows.nth(1)).toContainText("—");
    await expect(content).toContainText("Siguiente periodo");
    await expect(content).toContainText(/Total esperado\s*\$598\.50/);
    await expect(content).toContainText("no se cobra ese periodo");
  });

  const SEVEN = Array.from({ length: 7 }, (_, i) => makeLeagueCharge(i + 1));
  const TOTAL = /Total esperado\s*\$2,793\.00/;

  test("pages the charges under the total of all of them", async ({ page }) => {
    await open(page, { path: UPCOMING, charges: SEVEN });
    const content = page.locator("app-my-upcoming-page");
    const rows = page.locator("tr[mat-row]");

    await expect(rows).toHaveCount(5);
    await expect(content).toContainText(TOTAL);

    await page.getByRole("button", { name: "Página siguiente" }).click();
    await expect(rows).toHaveCount(2);
    await expect(content).toContainText(TOTAL);

    // Material's touch target sits over the select
    await page.locator(".mat-mdc-paginator-touch-target").click();
    await page.getByRole("option", { name: "10" }).click();
    await expect(rows).toHaveCount(7);
    await expect(content).toContainText(TOTAL);
  });

  test("goes back to page 1 with another league", async ({ page }) => {
    await open(page, {
      path: UPCOMING,
      charges: SEVEN,
      leagues: [
        { id: 1, name: "Liga 01" },
        { id: 2, name: "Liga 02" },
      ],
    });
    const toolbar = page.locator("app-league-selector");
    const rows = page.locator("tr[mat-row]");

    await toolbar.getByRole("combobox").click();
    await page.getByRole("option", { name: "Liga 01" }).click();
    // The list must finish closing: reopened mid-close, the old close shuts it
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await page.getByRole("button", { name: "Página siguiente" }).click();
    await expect(rows).toHaveCount(2);

    await toolbar.getByRole("combobox", { name: /Cambiar de liga/ }).click();
    await page.getByRole("option", { name: "Liga 02" }).click();

    await expect(rows).toHaveCount(5);
    await expect(rows.first()).toContainText("Torneo 01");
  });

  test("says what is charged", async ({ page }) => {
    await open(page, { path: UPCOMING });

    await expect(
      page.getByText(
        "Lo que se cobrará en el siguiente periodo de cada torneo activo",
      ),
    ).toBeVisible();
  });

  test("tells the duration of each discount, in the table and the cards", async ({
    page,
  }) => {
    const charges = [
      makeLeagueCharge(1, 20),
      makeLeagueCharge(2, 50, { type: "months", months: 3 }),
      makeLeagueCharge(3),
    ];
    await open(page, { path: UPCOMING, charges });
    const rows = page.locator("tr[mat-row]");

    await expect(rows.first()).toContainText("20% todo el torneo");
    await expect(rows.nth(1)).toContainText("50% los primeros 3 meses");
    await expect(rows.nth(2)).toContainText("—");
    await expect(rows.nth(2)).not.toContainText("%");
  });

  test("counts the tournaments that pay, leaving out the free ones", async ({
    page,
  }) => {
    await open(page, {
      path: UPCOMING,
      charges: [
        makeLeagueCharge(1),
        makeLeagueCharge(2, 20),
        makeLeagueCharge(3, 100),
      ],
    });

    await expect(page.locator("app-billing-stat")).toContainText(
      "2 de 3 torneos con cobro",
    );
  });

  test("with plans but no active tournament, leads to Torneos", async ({
    page,
  }) => {
    await open(page, { path: UPCOMING, charges: [] });

    await expect(page.getByText("No hay cobros próximos")).toBeVisible();
    await expect(page.locator("app-billing-stat")).toHaveCount(0);
    await expect(page.locator("mat-paginator")).toHaveCount(0);
    await expect(page.getByText("Importes informativos.")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /siguiente cobro/ }),
    ).toHaveCount(0);

    await page.getByRole("link", { name: "Ir a Torneos" }).click();
    await expect(page).toHaveURL(/\/dashboard\/torneos$/);
  });

  test("without plans, asks to contact Velto instead of the table", async ({
    page,
  }) => {
    await open(page, { path: UPCOMING, plans: [], charges: [] });

    await expect(
      page.getByText("Aún no tienes planes asignados"),
    ).toBeVisible();
    await expect(
      page.getByText("Contacta al administrador de Velto"),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Ir a Torneos" })).toHaveCount(
      0,
    );
    await expect(page.locator("app-billing-periods")).toHaveCount(0);
    await expect(page.locator("mat-paginator")).toHaveCount(0);
  });

  test("is under Facturación in the menu", async ({ page }) => {
    await open(page);
    const sidenav = page.locator("app-sidenav");

    await sidenav.getByText("Facturación").click();
    await sidenav.getByText("Próximos cobros").click();

    await expect(page).toHaveURL(new RegExp(`${UPCOMING}$`));
  });

  test("marks a menu only for the page being shown, not for opening it", async ({
    page,
  }) => {
    await open(page);
    const sidenav = page.locator("app-sidenav");
    const billing = sidenav.getByRole("button", { name: "Facturación" });
    const active = /app-sidenav-item--active/;

    await billing.click();
    await expect(billing).toHaveAttribute("aria-expanded", "true");
    await expect(billing).not.toHaveClass(active);

    await sidenav.getByText("Próximos cobros").click();
    await expect(billing).toHaveClass(active);
  });

  test("is not where /mi-facturacion goes: the management is", async ({
    page,
  }) => {
    await open(page, { path: "/dashboard/mi-facturacion" });

    await expect(page).toHaveURL(/mi-facturacion\/gestion$/);
  });

  test("is not for the superadmin", async ({ page }) => {
    await open(page, { path: UPCOMING, role: "superadmin" });

    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test.describe("on a 360px phone", () => {
    test.use({ viewport: { width: 360, height: 640 } });

    test("keeps the note in a help menu instead of a paragraph", async ({
      page,
    }) => {
      await open(page, { path: UPCOMING });
      const note = "El siguiente cobro solo aplica si el torneo sigue activo";

      await expect(page.getByText(note)).toHaveCount(0);
      await page.getByRole("button", { name: new RegExp(note) }).click();
      await expect(page.locator(".mat-mdc-tooltip")).toContainText(note);
    });

    test("tells the duration on the cards too", async ({ page }) => {
      await open(page, {
        path: UPCOMING,
        charges: [
          makeLeagueCharge(1, 20),
          makeLeagueCharge(2, 50, { type: "months", months: 3 }),
        ],
      });
      const cards = page.locator("app-billing-periods li");

      await expect(cards.first()).toContainText("20% todo el torneo");
      await expect(cards.nth(1)).toContainText("50% los primeros 3 meses");
    });

    test("does not scroll sideways", async ({ page }) => {
      await open(page, { path: UPCOMING });
      await expect(page.locator("app-billing-periods li")).toHaveCount(2);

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
