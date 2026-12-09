import { expect, Page, test } from "@playwright/test";
import {
  freezeTime,
  gotoApp,
  GRACE,
  makeBillingRow,
  makeFields,
  mockAgendaApi,
  mockBillingHistory,
  mockFieldsApi,
  mockOverdueDetail,
  mockRefereesApi,
  mockSuspendedMatchWrites,
  SUSPENDED_MESSAGE,
  makeTournaments,
  mockActivationPlans,
  mockBillingAccess,
  mockBillingApi,
  mockGroupsApi,
  mockLeagueBillingApi,
  mockTournamentsApi,
  MockTournament,
  SUSPENDED,
} from "./support";

const TOURNAMENTS = (): MockTournament[] => {
  const [first, second, third] = makeTournaments(3);

  return [
    { ...first, status: "planning" },
    { ...second, status: "in_progress", billing_access: GRACE },
    { ...third, status: "in_progress", billing_access: SUSPENDED },
  ];
};

const PENDING = [
  { id: 3, name: "Torneo 03", access: SUSPENDED },
  { id: 2, name: "Torneo 02", access: GRACE },
];

const SUSPENDED_TEXT =
  "Tiene pagos pendientes. Contacta a Velto para reactivarlo.";

async function open(page: Page, path: string, role = "league_admin") {
  await freezeTime(page);
  await mockTournamentsApi(page, { tournaments: TOURNAMENTS() });
  await mockBillingAccess(page, PENDING);
  await mockGroupsApi(page);
  await gotoApp(page, path, { role });
}

async function pick(page: Page, name: RegExp) {
  await page.getByRole("combobox", { name: "Torneo" }).click();
  await page.getByRole("option", { name }).click();
}

test.describe("billing access of a tournament", () => {
  test("labels the options and warns during the grace days", async ({
    page,
  }) => {
    await open(page, "/dashboard/torneos/grupos");
    await page.getByRole("combobox", { name: "Torneo" }).click();
    await expect(
      page.getByRole("option", { name: /Torneo 02.*Pago pendiente/ }),
    ).toBeVisible();
    await page.getByRole("option", { name: /Torneo 02/ }).click();

    await expect(page.getByText("Se bloqueará el 25 sep 2026")).toBeVisible();
    await expect(page.getByText("cobranza@velto.test")).toBeVisible();
    await expect(page.getByText(SUSPENDED_TEXT)).toHaveCount(0);
  });

  test("replaces a suspended tournament, keeping the selector", async ({
    page,
  }) => {
    await open(page, "/dashboard/torneos/grupos");
    await pick(page, /Torneo 03.*Suspendido/);

    await expect(page.getByText(SUSPENDED_TEXT)).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "Torneo" })).toBeVisible();
  });

  test("reloads and suspends on billing_overdue, without a snackbar", async ({
    page,
  }) => {
    let suspended = false;
    await open(page, "/dashboard/torneos/grupos");
    // Suspended while the screen is open
    await page.route(/\/tournaments(\?.*)?$/, (route) =>
      route.fulfill({
        json: {
          data: TOURNAMENTS().map((t) =>
            t.id === 1 && suspended ? { ...t, billing_access: SUSPENDED } : t,
          ),
        },
      }),
    );
    await page.reload();
    await page.route(/\/tournaments\/1\/groups/, (route) => {
      suspended = true;

      return route.fulfill({
        status: 403,
        json: {
          code: 403,
          error: { code: "billing_overdue", message: "Rechazado por pagos" },
        },
      });
    });
    await pick(page, /Torneo 01/);

    await expect(page.getByText(SUSPENDED_TEXT)).toBeVisible();
    await expect(page.getByText("Rechazado por pagos")).toHaveCount(0);
  });

  test("leaves only finishing on a suspended tournament", async ({ page }) => {
    await open(page, "/dashboard/torneos");
    const row = page.getByRole("row", { name: /Torneo 03/ });

    await expect(row).toContainText("Suspendido");
    await row.getByRole("button", { name: /Solo puedes finalizarlo/ }).click();
    await expect(page.locator(".mat-mdc-tooltip")).toContainText(
      "Suspendido por pagos pendientes",
    );
    await expect(
      row.getByRole("button", { name: "Finalizar torneo" }),
    ).toBeVisible();
    await expect(row.getByRole("button", { name: "Editar" })).toHaveCount(0);
    await expect(page.getByRole("row", { name: /Torneo 02/ })).toContainText(
      "Pago pendiente",
    );
  });

  test("does not let activate with a suspended tournament", async ({
    page,
  }) => {
    await open(page, "/dashboard/torneos");
    await mockActivationPlans(page);
    await page
      .getByRole("row", { name: /Torneo 01/ })
      .getByRole("button", { name: "Iniciar torneo" })
      .click();
    const dialog = page.getByRole("dialog");

    await expect(dialog).toContainText("mientras el torneo Torneo 03");
    await expect(
      dialog.getByRole("button", { name: "Iniciar torneo" }),
    ).toBeDisabled();
  });

  test("warns on the dashboard, apart by state, and links to the billing", async ({
    page,
  }) => {
    await open(page, "/dashboard");
    const notices = page.locator("app-league-billing-banner [role=status]");

    await expect(notices).toHaveCount(2);
    await expect(notices.first()).toContainText(
      "“Torneo 03” está suspendido por pagos pendientes",
    );
    await expect(notices.last()).toContainText(
      "Se bloqueará el 25 sep 2026 (quedan 6 días)",
    );
    await notices
      .first()
      .getByRole("link", { name: "Ver facturación" })
      .click();
    await expect(page).toHaveURL(/gestion\?torneo=3&mes=2026-08$/);
  });

  test("groups three tournaments in the same state", async ({ page }) => {
    await open(page, "/dashboard/torneos");
    await mockBillingAccess(
      page,
      [1, 2, 3].map((id) => ({ id, name: `Copa ${id}`, access: SUSPENDED })),
    );
    await page.goto("/dashboard");

    await expect(
      page.getByText("3 torneos suspendidos por pagos pendientes"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Ver torneos" }).click();
    await page.getByRole("link", { name: /Copa 2/ }).click();
    await expect(page).toHaveURL(/gestion\?torneo=2&mes=/);
  });

  test("opens WhatsApp with a message when the contact is a phone", async ({
    page,
  }) => {
    await open(page, "/dashboard/torneos");
    await mockBillingAccess(page, PENDING, "4423178052");
    await page.goto("/dashboard");

    const chat = page.getByRole("link", { name: "Velto" }).first();
    await expect(chat).toHaveAttribute(
      "href",
      /^https:\/\/wa\.me\/524423178052\?text=Hola/,
    );
    await expect(page.getByText("4423178052")).toHaveCount(0);
  });

  test("never blocks nor warns the superadmin", async ({ page }) => {
    await open(page, "/dashboard/torneos", "superadmin");
    const row = page.getByRole("row", { name: /Torneo 03/ });

    await expect(row).toContainText("Suspendido");
    await expect(row.getByRole("button", { name: "Editar" })).toBeVisible();
    await page.goto("/dashboard/torneos/grupos");
    await pick(page, /Torneo 03/);
    await expect(page.getByText(SUSPENDED_TEXT)).toHaveCount(0);
  });
});

test.describe("overdue periods in Gestión", () => {
  const ROWS = [
    makeBillingRow(1, { overdue: true, blocked_from: "2026-09-18" }),
    makeBillingRow(2),
  ];

  for (const [role, path] of [
    ["superadmin", "/dashboard/facturacion"],
    ["league_admin", "/dashboard/mi-facturacion/gestion"],
  ]) {
    test(`marks and filters them for the ${role}`, async ({ page }) => {
      await freezeTime(page);
      await mockBillingAccess(page, []);
      if (role === "superadmin") {
        await mockBillingApi(page, { months: { "2026-09": ROWS } });
      } else {
        await mockLeagueBillingApi(page, { rows: ROWS });
      }
      await gotoApp(page, path, { role });
      const rows = page.locator("app-billing-periods tbody tr");
      await expect(rows.first()).toContainText("Vencido");

      await page.getByRole("combobox", { name: "Estado" }).click();
      await page.getByRole("option", { name: "Vencido" }).click();
      await expect(rows).toHaveCount(1);
    });
  }
});

test.describe("refusals on screens without a panel", () => {
  const match = (id: number, home: string, away: string, hour: string) => ({
    id,
    tournament: { id: 3, name: "Torneo 03" },
    round_label: "Jornada 1",
    home_team: home,
    away_team: away,
    start: `2026-09-19T${hour}:00:00`,
    end: `2026-09-19T${hour}:50:00`,
    field: { id: 1, name: "Cancha 1" },
    referee: null,
  });

  test("says why a swap from the agenda is refused", async ({ page }) => {
    await open(page, "/dashboard/torneos/calendario");
    await mockFieldsApi(page, { fields: makeFields(2) });
    await mockRefereesApi(page, { referees: [] });
    await mockAgendaApi(page, {
      matches: [
        match(1, "Águilas", "Búhos", "09"),
        match(2, "Cóndores", "Delfines", "10"),
      ],
    });
    await mockSuspendedMatchWrites(page, 3);
    await page.getByRole("tab", { name: "Agenda de la liga" }).click();
    await page
      .getByRole("button", { name: /Programar Águilas vs Búhos/ })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("button", { name: /^Intercambiar/ })
      .first()
      .click();
    await dialog.getByRole("button", { name: /Cóndores/ }).click();
    await dialog
      .getByRole("button", { name: "Intercambiar", exact: true })
      .click();

    await expect(dialog).toContainText(SUSPENDED_MESSAGE);
  });

  test("labels the finished tournaments in the history", async ({ page }) => {
    await freezeTime(page);
    await mockBillingHistory(page);
    await gotoApp(page, "/dashboard/torneos/historial", {
      role: "league_admin",
    });

    await expect(page.getByRole("row", { name: /Copa 2/ })).toContainText(
      "Pago pendiente",
    );
    await expect(page.getByRole("row", { name: /Copa 3/ })).toContainText(
      "Suspendido",
    );
  });
});

test.describe("overdue periods in the detail of a tournament", () => {
  test("says when each pending period blocks", async ({ page }) => {
    await freezeTime(page);
    await mockBillingApi(page, { months: { "2026-09": [makeBillingRow(1)] } });
    await mockOverdueDetail(page);
    await gotoApp(page, "/dashboard/facturacion");
    await page
      .getByRole("button", { name: /^Ver torneo/ })
      .first()
      .click();
    const dialog = page.getByRole("dialog");

    await expect(dialog).toContainText("Vencido");
    await expect(dialog).toContainText("Bloqueado desde el 10 sep 2026");
    await expect(dialog).toContainText("Venció el 10 sep 2026");
    await expect(dialog).toContainText("Se bloquea el 25 sep 2026");
  });
});
