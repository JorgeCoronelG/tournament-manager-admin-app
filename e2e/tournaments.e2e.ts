import { expect, Locator, Page, test } from "@playwright/test";
import {
  freezeTime,
  gotoApp,
  makeTournaments,
  mockTournamentsApi,
  mockActivationPlans,
} from "./support";

/**
 * Opens the new tournament dialog and waits until it has finished opening: it
 * then moves the focus to the name. Typing earlier races with that move.
 */
async function openNewTournament(page: Page) {
  await page.getByRole("button", { name: "Nuevo torneo" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Nombre")).toBeFocused();

  return dialog;
}

/** Picks the 20th in the calendar and waits for it to close, so it blocks nothing */
async function pickStartDate(page: Page, field: Locator) {
  await field.click();
  const day = page.getByRole("button", { name: "20 de septiembre de 2026" });
  await expect(page.locator("mat-datepicker-content")).toHaveCSS(
    "opacity",
    "1",
  );
  await day.click();
  await expect(field).toHaveValue("20/09/2026");
  await expect(page.locator("mat-datepicker-content")).toHaveCount(0);
}

test.describe("tournaments", () => {
  test.beforeEach(async ({ page }) => {
    await freezeTime(page);
  });

  test("the list can be searched, filtered and paginated", async ({ page }) => {
    const api = await mockTournamentsApi(page, {
      tournaments: makeTournaments(12),
    });
    await gotoApp(page, "/dashboard/torneos");

    const rows = page.locator("tr[mat-row]");
    const range = page.locator(".mat-mdc-paginator-range-label");

    await expect(rows).toHaveCount(5);
    await expect(range).toHaveText("1 – 5 de 12");
    expect(api.queries[0].get("sort")).toBe("-created_at");

    await page.getByRole("button", { name: "Página siguiente" }).click();
    await expect(range).toHaveText("6 – 10 de 12");

    await page.getByRole("combobox", { name: "Género" }).click();
    await page.getByRole("option", { name: "Femenil" }).click();
    await expect(range).toHaveText("1 – 4 de 4");
    expect(api.queries.at(-1)?.get("gender")).toBe("female");

    await page.getByRole("searchbox").fill("Torneo 02");
    await expect(range).toHaveText("1 – 1 de 1");
  });

  test("shows the actions that fit each status", async ({ page }) => {
    await mockTournamentsApi(page, { tournaments: makeTournaments(3) });
    await gotoApp(page, "/dashboard/torneos");

    const rows = page.locator("tr[mat-row]");
    // makeTournaments cycles planning, in progress, finished; newest first
    await expect(rows.first().getByRole("button")).toHaveCount(3);
    await expect(rows.nth(1).getByRole("button")).toHaveCount(2);
    await expect(rows.nth(2).getByRole("button")).toHaveCount(0);
  });

  test("shows the Liguilla status and offers it in the status filter", async ({
    page,
  }) => {
    await mockTournamentsApi(page, {
      tournaments: makeTournaments(1).map((t) => ({
        ...t,
        status: "playoffs" as const,
      })),
    });
    await gotoApp(page, "/dashboard/torneos");

    await expect(page.locator("tr[mat-row]").first()).toContainText("Liguilla");
    await page.getByRole("combobox", { name: "Estado" }).click();
    await expect(page.getByRole("option", { name: "Liguilla" })).toBeVisible();
  });

  test("a tournament starts only after confirming", async ({ page }) => {
    const api = await mockTournamentsApi(page, {
      tournaments: makeTournaments(1),
    });
    await mockActivationPlans(page);
    await gotoApp(page, "/dashboard/torneos");

    await page
      .locator("tr[mat-row]")
      .first()
      .getByRole("button", { name: "Iniciar torneo" })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("no podrás cambiar el plan");
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toBeHidden();
    expect(api.statusChanges).toEqual([]);

    await page
      .locator("tr[mat-row]")
      .first()
      .getByRole("button", { name: "Iniciar torneo" })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Iniciar torneo" })
      .click();
    await expect(page.locator("tr[mat-row]").first()).toContainText("En curso");
    expect(api.statusChanges).toEqual([
      { id: 1, status: "in_progress", league_plan_id: 1 },
    ]);
  });

  test("a planned tournament can be deleted after confirming", async ({
    page,
  }) => {
    const api = await mockTournamentsApi(page, {
      tournaments: makeTournaments(1),
    });
    await gotoApp(page, "/dashboard/torneos");

    await page
      .locator("tr[mat-row]")
      .first()
      .getByRole("button", { name: "Eliminar" })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Eliminar" })
      .click();

    await expect(page.getByText("Aún no hay registros.")).toBeVisible();
    expect(api.deleted).toEqual([1]);
  });

  test("creating a tournament validates the ages and sends a Y-m-d date", async ({
    page,
  }) => {
    const api = await mockTournamentsApi(page);
    await gotoApp(page, "/dashboard/torneos");

    const dialog = await openNewTournament(page);
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog.getByText("Este campo es obligatorio")).toHaveCount(3);

    await dialog.getByLabel("Nombre").fill("Apertura");
    await dialog.getByRole("combobox", { name: "Género" }).click();
    await page.getByRole("option", { name: "Mixto" }).click();
    // Read only: the date comes from the calendar (in Spanish), opened by clicking the field
    const date = dialog.getByLabel("Fecha de inicio");
    await pickStartDate(page, date);

    // Typing or erasing does nothing
    await date.press("Backspace");
    await date.pressSequentially("1");
    await expect(date).toHaveValue("20/09/2026");

    await dialog.getByRole("tab", { name: "Configuración" }).click();
    await dialog.getByLabel("Edad mínima").fill("40");
    await dialog.getByLabel("Edad máxima").fill("30");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(
      dialog.getByText("La edad máxima no puede ser menor que la mínima"),
    ).toBeVisible();

    await dialog.getByLabel("Edad máxima").fill("45");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
    expect(api.created).toEqual([
      {
        name: "Apertura",
        gender: "mixed",
        min_age: 40,
        max_age: 45,
        start_date: "2026-09-20",
        max_roster_size: null,
        min_matches_for_playoffs: null,
        yellow_card_limit: 5,
        rounds: 1,
        match_duration_minutes: 60,
        walkover_goals: 3,
        tiebreakers: ["points", "goal_difference", "goals_for", "head_to_head"],
      },
    ]);
  });

  test("the rules fields validate the duration and the tiebreakers", async ({
    page,
  }) => {
    const api = await mockTournamentsApi(page);
    await gotoApp(page, "/dashboard/torneos");

    const dialog = await openNewTournament(page);

    await dialog.getByLabel("Duración del partido (minutos)").fill("10");
    // The error shows once the field is left
    await dialog.getByLabel("Duración del partido (minutos)").blur();
    await expect(
      dialog.getByText("Ingresa un valor entre 20 y 180"),
    ).toBeVisible();
    await dialog.getByLabel("Duración del partido (minutos)").fill("90");

    await dialog.getByRole("tab", { name: "Configuración" }).click();
    await dialog.getByRole("combobox", { name: "Vueltas" }).click();
    await page.getByRole("option", { name: /Doble vuelta/ }).click();

    await dialog
      .getByRole("button", { name: "Subir Diferencia de goles" })
      .click();
    await dialog
      .getByRole("button", { name: "Agregar Partidos ganados" })
      .click();
    for (let i = 0; i < 5; i++) {
      await dialog
        .getByRole("button", { name: /^Quitar / })
        .first()
        .click();
    }
    await expect(
      dialog.getByText("Selecciona al menos un criterio"),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Agregar Puntos" }).click();

    await dialog.getByRole("tab", { name: "General" }).click();
    await dialog.getByLabel("Nombre").fill("Apertura");
    await dialog.getByRole("combobox", { name: "Género" }).click();
    await page.getByRole("option", { name: "Mixto" }).click();
    const date = dialog.getByLabel("Fecha de inicio");
    await pickStartDate(page, date);
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();

    expect(api.created[0]).toMatchObject({
      rounds: 2,
      match_duration_minutes: 90,
      tiebreakers: ["points"],
    });
  });

  test("saving with no tiebreakers goes to the settings tab", async ({
    page,
  }) => {
    const api = await mockTournamentsApi(page);
    await gotoApp(page, "/dashboard/torneos");

    const dialog = await openNewTournament(page);
    await dialog.getByLabel("Nombre").fill("Apertura");
    await dialog.getByRole("combobox", { name: "Género" }).click();
    await page.getByRole("option", { name: "Mixto" }).click();
    await pickStartDate(page, dialog.getByLabel("Fecha de inicio"));
    await dialog.getByLabel("Duración del partido (minutos)").fill("");

    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(
      dialog.getByText("Ingresa un valor entre 20 y 180"),
    ).toBeVisible();

    await dialog.getByLabel("Duración del partido (minutos)").fill("60");
    await dialog.getByRole("tab", { name: "Configuración" }).click();
    for (let i = 0; i < 4; i++) {
      await dialog
        .getByRole("button", { name: /^Quitar / })
        .first()
        .click();
    }
    await dialog.getByRole("tab", { name: "General" }).click();
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(
      dialog.getByText("Selecciona al menos un criterio"),
    ).toBeInViewport();
    expect(api.created).toEqual([]);
  });
});

test.describe("tournament start date", () => {
  test.beforeEach(async ({ page }) => {
    await freezeTime(page);
  });

  const past = () =>
    makeTournaments(1).map((t) => ({ ...t, start_date: "2026-09-10" }));

  test("a past date is shown but past days cannot be picked", async ({
    page,
  }) => {
    await mockTournamentsApi(page, { tournaments: past() });
    await gotoApp(page, "/dashboard/torneos");

    await page.getByRole("button", { name: "Editar" }).click();
    const dialog = page.getByRole("dialog");
    const date = dialog.getByLabel("Fecha de inicio");
    await expect(date).toHaveValue("10/09/2026");
    await expect(
      dialog.getByRole("button", {
        name: /Desde esta fecha se cuenta tu mensualidad/,
      }),
    ).toBeVisible();

    await date.click();
    await expect(page.locator("mat-datepicker-content")).toHaveCSS(
      "opacity",
      "1",
    );
    await expect(
      page.getByRole("button", { name: "18 de septiembre de 2026" }),
    ).toHaveAttribute("aria-disabled", "true");
    await expect(
      page.getByRole("button", { name: "19 de septiembre de 2026" }),
    ).not.toHaveAttribute("aria-disabled", "true");

    // The saved past date does not block saving another change
    await page.keyboard.press("Escape");
    await expect(page.locator("mat-datepicker-content")).toHaveCount(0);
    await dialog.getByLabel("Nombre").fill("Apertura");
    await dialog.getByLabel("Nombre").blur();
    await expect(dialog.locator("mat-error")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
  });

  test("starting with a past date warns and offers to edit, without asking the backend", async ({
    page,
  }) => {
    const api = await mockTournamentsApi(page, { tournaments: past() });
    await gotoApp(page, "/dashboard/torneos");

    await page.getByRole("button", { name: "Iniciar torneo" }).click();
    await expect(page.getByRole("dialog")).toContainText(
      "La fecha de inicio no puede ser anterior a hoy. Cámbiala para poder iniciar el torneo.",
    );
    await page.getByRole("button", { name: "Editar fecha" }).click();

    await expect(page.getByRole("dialog")).toContainText("Editar torneo");
    expect(api.statusChanges).toEqual([]);
  });

  test("shows the backend's message when it rejects the start", async ({
    page,
  }) => {
    const message =
      "La fecha de inicio no puede ser anterior a hoy. Actualízala para poder iniciar el torneo.";
    await mockTournamentsApi(page, { tournaments: makeTournaments(1) });
    await mockActivationPlans(page);
    await page.route(/\/tournaments\/\d+\/status$/, (route) =>
      route.fulfill({ status: 422, json: { code: 422, error: message } }),
    );
    await gotoApp(page, "/dashboard/torneos");

    await page.getByRole("button", { name: "Iniciar torneo" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Iniciar torneo" })
      .click();

    await expect(page.getByText(message)).toBeVisible();
  });
});
