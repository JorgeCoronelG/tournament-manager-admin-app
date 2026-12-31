import { expect, Page, test } from "@playwright/test";
import {
  freezeTime,
  gotoApp,
  makeRegistrations,
  makeSanctionableTeams,
  makeSanctions,
  makeTournaments,
  mockMatchesApi,
  mockRegistrationsApi,
  mockSanctionsApi,
  mockTournamentsApi,
} from "./support";

const pick = async (page: Page, tournament: string) => {
  await page.getByRole("combobox", { name: "Torneo" }).click();
  await page.getByRole("option", { name: tournament }).click();
};

/** Opens the sanctions of a tournament in progress ("Torneo 03" is finished) */
async function open(
  page: Page,
  options: Parameters<typeof mockSanctionsApi>[1] = {
    sanctions: makeSanctions(),
  },
  tournament = "Torneo 02",
) {
  await mockTournamentsApi(page, { tournaments: makeTournaments(3) });
  await mockRegistrationsApi(page, {
    registrations: makeRegistrations(4, { withdrawn: false }),
  });
  const api = await mockSanctionsApi(page, options);
  await gotoApp(page, "/dashboard/torneos/sanciones");
  await pick(page, tournament);

  return api;
}

/** Opens the calendar of a tournament whose first match can have sanctions */
async function openCalendar(
  page: Page,
  options: Parameters<typeof mockSanctionsApi>[1] = {},
) {
  await mockTournamentsApi(page, { tournaments: makeTournaments(3) });
  await mockRegistrationsApi(page, {
    registrations: makeRegistrations(4, { withdrawn: false }),
  });
  await mockMatchesApi(page, {
    generated: true,
    played: true,
    extras: { 1: { can_sanction: true, sanctions_count: 1 } },
  });
  const api = await mockSanctionsApi(page, options);
  await gotoApp(page, "/dashboard/torneos/calendario");
  await pick(page, "Torneo 02");
  const matchday = page.getByRole("button", { name: "Jornada 1" });
  if ((await matchday.getAttribute("aria-expanded")) !== "true") {
    await matchday.click();
  }

  return api;
}

const row = (page: Page, name: string) =>
  page.getByRole("row", { name: new RegExp(name) });

const pageOverflow = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

test.beforeEach(async ({ page }) => {
  await freezeTime(page);
});

test.describe("sanctions page", () => {
  test("lists the active ones and the history of a tournament", async ({
    page,
  }) => {
    const api = await open(page);

    await expect(row(page, "Luis Ramírez")).toContainText("Cumplió 2 de 4");
    await expect(row(page, "Óscar Peña")).toContainText("Hasta el 13 nov 2026");
    await expect(row(page, "Iván Cordero")).toContainText("Hasta que termine");
    expect(api.queries.at(-1)?.get("view")).toBe("active");

    await page.getByRole("tab", { name: "Historial" }).click();
    await expect(row(page, "Raúl Gómez")).toContainText("Cumplida");
    await expect(row(page, "Jaime Mora")).toContainText(
      "Se revisó el video · 15 sep 2026",
    );
    await expect(row(page, "Tomás Vega")).toContainText("Sin cumplir");
    await expect(page.getByRole("button", { name: /^Editar/ })).toHaveCount(0);
    expect(api.queries.at(-1)?.get("view")).toBe("history");
  });

  test("filters by player, team and origin", async ({ page }) => {
    const api = await open(page);

    await page.getByRole("combobox", { name: "Origen" }).click();
    await page.getByRole("option", { name: "Tarjeta roja" }).click();
    await expect(row(page, "Diego Salas")).toBeVisible();
    await expect(row(page, "Luis Ramírez")).toBeHidden();
    expect(api.queries.at(-1)?.get("origin")).toBe("red_card");

    await page.getByLabel("Buscar por nombre o clave").fill("nadie");
    await expect(row(page, "Diego Salas")).toBeHidden();
    await expect.poll(() => api.queries.at(-1)?.get("search")).toBe("nadie");
  });

  test("edits a sanction, never below what was served", async ({ page }) => {
    const api = await open(page);

    await row(page, "Luis Ramírez")
      .getByRole("button", { name: /^Editar/ })
      .click();
    const dialog = page.getByRole("dialog", { name: "Editar sanción" });
    await dialog.getByRole("spinbutton", { name: "Partidos" }).fill("1");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(
      dialog.getByText("Debe ser 2 o más: ya cumplió 2 partidos"),
    ).toBeVisible();

    await dialog.getByRole("spinbutton", { name: "Partidos" }).fill("6");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText("Sanción actualizada")).toBeVisible();
    await expect(row(page, "Luis Ramírez")).toContainText("Cumplió 2 de 6");
    expect(api.writes).toEqual([
      [
        "PUT",
        "/sanctions/1",
        {
          duration_type: "matches",
          matches: 6,
          reason: "Insultos al árbitro",
        },
      ],
    ]);
  });

  test("lifts a sanction with a reason and keeps it in the history", async ({
    page,
  }) => {
    const api = await open(page);

    await row(page, "Luis Ramírez")
      .getByRole("button", { name: /^Quitar/ })
      .click();
    const dialog = page.getByRole("dialog", { name: "¿Quitar sanción?" });
    await expect(
      dialog.getByText("podrá jugar desde el siguiente partido."),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Quitar" }).click();
    await expect(dialog.getByText("Este campo es obligatorio")).toBeVisible();

    await dialog.getByLabel("Motivo").fill("Se apeló");
    await dialog.getByRole("button", { name: "Quitar" }).click();
    await expect(page.getByText("Sanción quitada")).toBeVisible();
    await expect(row(page, "Luis Ramírez")).toBeHidden();
    expect(api.writes).toEqual([
      ["POST", "/sanctions/1/lift", { reason: "Se apeló" }],
    ]);

    await page.getByRole("tab", { name: "Historial" }).click();
    await expect(row(page, "Luis Ramírez")).toContainText("Se apeló");
  });

  test("shows the refusal of the backend in the dialog", async ({ page }) => {
    await open(page, {
      sanctions: makeSanctions(),
      refuse: "Esta sanción ya terminó.",
    });

    await row(page, "Luis Ramírez")
      .getByRole("button", { name: /^Quitar/ })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Motivo").fill("Se apeló");
    await dialog.getByRole("button", { name: "Quitar" }).click();

    await expect(dialog.getByRole("alert")).toContainText(
      "Esta sanción ya terminó.",
    );
  });

  test("a finished tournament has no actions", async ({ page }) => {
    await open(page, { sanctions: makeSanctions() }, "Torneo 03");

    await expect(row(page, "Luis Ramírez")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Quitar/ })).toHaveCount(0);
  });

  test("says when there is nothing", async ({ page }) => {
    await open(page, {});

    await expect(
      page.getByText("No hay sanciones activas en este torneo."),
    ).toBeVisible();
    await page.getByRole("tab", { name: "Historial" }).click();
    await expect(
      page.getByText(
        "Todavía no hay sanciones en el historial de este torneo.",
      ),
    ).toBeVisible();
  });
});

test.describe("sanction a player from a match", () => {
  test("in two steps, from the calendar", async ({ page }) => {
    const api = await openCalendar(page);

    await page
      .getByRole("button", { name: "Sancionar jugador, 1 sanción" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Sancionar jugador" });
    await expect(
      dialog.getByRole("button", { name: /Iván Cordero/ }),
    ).toBeDisabled();
    await dialog.getByLabel("Buscar por nombre o dorsal").fill("rios");
    await expect(
      dialog.getByRole("button", { name: /Emilio Sosa/ }),
    ).toBeHidden();
    await dialog.getByRole("button", { name: /Bruno Lara/ }).click();

    await dialog.getByRole("radio", { name: "Meses" }).check();
    await dialog.getByRole("spinbutton", { name: "Meses" }).fill("2");
    await expect(dialog.getByText(/^Hasta el/)).toBeVisible();
    await dialog.getByLabel("Motivo").fill("Agresión");
    await dialog.getByRole("button", { name: "Sancionar" }).click();

    await expect(page.getByText("Sanción guardada")).toBeVisible();
    expect(api.writes).toEqual([
      [
        "POST",
        "/matches/1/sanctions",
        {
          player_id: 201,
          duration_type: "months",
          months: 2,
          reason: "Agresión",
        },
      ],
    ]);
  });

  test("a suspended player gets one that waits", async ({ page }) => {
    await openCalendar(page);

    await page.getByRole("button", { name: /^Sancionar jugador/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: /Luis Ramírez/ }).click();
    await dialog.getByRole("radio", { name: "Meses" }).check();

    await expect(
      dialog.getByText(
        "Suspendido. Esta sanción empieza al cumplir las anteriores.",
      ),
    ).toBeVisible();
    await expect(dialog.getByText(/^Hasta el/)).toHaveCount(0);
  });

  test("leaves out the team that no longer plays", async ({ page }) => {
    await openCalendar(page, { teams: makeSanctionableTeams(true) });

    await page.getByRole("button", { name: /^Sancionar jugador/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("tab")).toHaveCount(1);
    await expect(
      dialog.getByRole("button", { name: /^Búhos ya no juega/ }),
    ).toBeVisible();
  });
});

for (const viewport of [
  { width: 375, height: 667 },
  { width: 360, height: 640 },
]) {
  test.describe(`sanctions on a ${viewport.width}x${viewport.height} phone`, () => {
    test.use({ viewport });

    test("has the filters in the panel and the actions in the menu", async ({
      page,
    }) => {
      await open(page);

      await expect(page.getByRole("combobox", { name: "Origen" })).toBeHidden();
      await page.getByRole("button", { name: "Filtros" }).click();
      await expect(
        page.getByRole("combobox", { name: "Origen" }),
      ).toBeVisible();
      expect(await pageOverflow(page)).toBe(0);

      await row(page, "Luis Ramírez")
        .getByRole("button", { name: "Acciones" })
        .click();
      await page.getByRole("menuitem", { name: "Editar" }).click();
      const dialog = page.getByRole("dialog", { name: "Editar sanción" });
      await expect(dialog).toBeVisible();
      const box = await dialog.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
    });

    test("sanctions from the menu of the match", async ({ page }) => {
      await openCalendar(page);

      await page
        .getByRole("button", { name: "Acciones del partido" })
        .first()
        .click();
      await page.getByRole("menuitem", { name: /Sancionar jugador/ }).click();
      const dialog = page.getByRole("dialog", { name: "Sancionar jugador" });
      await dialog.getByRole("button", { name: /Bruno Lara/ }).click();

      await expect(
        dialog.getByRole("button", { name: "Cambiar" }),
      ).toBeVisible();
      expect(await pageOverflow(page)).toBe(0);
    });
  });
}
