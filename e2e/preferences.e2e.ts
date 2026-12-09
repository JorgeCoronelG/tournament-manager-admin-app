import { expect, Page, test } from "@playwright/test";
import { gotoApp } from "./support";

const DARK = /\bdark\b/;
const LIGHT = /\blight\b/;

const themeButton = (page: Page) =>
  page.getByRole("button", { name: /^Tema:/ });

const option = (page: Page, name: string) =>
  page.getByRole("menuitemradio", { name });

async function pick(page: Page, name: string): Promise<void> {
  await themeButton(page).click();
  await option(page, name).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** The button shows the picked option: its name and its icon */
async function expectSelected(page: Page, name: string, icon: string) {
  await expect(themeButton(page)).toHaveAccessibleName(`Tema: ${name}`);
  await expect(themeButton(page).locator("mat-icon")).toHaveAttribute(
    "data-mat-icon-name",
    icon,
  );
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`color scheme, ${colorScheme} system`, () => {
    test.use({ colorScheme });

    const expected = colorScheme === "dark" ? DARK : LIGHT;

    test("without a saved preference follows the system", async ({ page }) => {
      await gotoApp(page);

      await expect(page.locator("body")).toHaveClass(expected);
      await expectSelected(page, "Automático", "brightness_auto");
    });

    for (const path of ["/", "/recuperar-contrasena", "/activar-cuenta"]) {
      test(`public page ${path} follows the system`, async ({ page }) => {
        await gotoApp(page, path);

        await expect(page.locator("body")).toHaveClass(expected);
      });
    }

    test("the class is set before Angular loads", async ({ page }) => {
      await page.route(/\/main[^/]*\.js/, (route) => route.abort());
      await page.goto("/");

      await expect(page.locator("body")).toHaveClass(expected);
    });
  });
}

const SPLASH = {
  light: { background: "rgb(243, 244, 246)", loader: "rgb(14, 122, 61)" },
  dark: { background: "rgb(17, 24, 39)", loader: "rgb(111, 168, 125)" },
};

for (const system of ["light", "dark"] as const) {
  test.describe(`splash screen, ${system} system`, () => {
    test.use({ colorScheme: system });

    for (const saved of [null, "light", "dark"] as const) {
      test(`saved preference: ${saved ?? "none"}`, async ({ page }) => {
        if (saved) {
          await page.addInitScript((colorSchemePreference) => {
            localStorage.setItem(
              "app.preferences.v1",
              JSON.stringify({ style: { colorSchemePreference } }),
            );
          }, saved);
        }
        // Without Angular the splash screen stays
        await page.route(/\/main[^/]*\.js/, (route) => route.abort());
        await page.goto("/");

        const expected = SPLASH[saved ?? system];
        await expect(page.locator("#app-splash-screen")).toHaveCSS(
          "background-color",
          expected.background,
        );
        await expect(page.locator(".app-splash-screen-loader")).toHaveCSS(
          "color",
          expected.loader,
        );
      });
    }
  });
}

test.describe("color scheme menu", () => {
  test.use({ colorScheme: "dark" });

  test("fixes a mode, keeps it after a reload and goes back to automatic", async ({
    page,
  }) => {
    const body = page.locator("body");
    await gotoApp(page);

    await pick(page, "Claro");
    await expect(body).toHaveClass(LIGHT);
    await expect(body).not.toHaveClass(DARK);
    await expectSelected(page, "Claro", "light_mode");

    await page.reload();
    await page.locator("app-sidenav").waitFor();
    await expect(body).toHaveClass(LIGHT);
    await expectSelected(page, "Claro", "light_mode");

    await pick(page, "Oscuro");
    await expect(body).toHaveClass(DARK);
    await expectSelected(page, "Oscuro", "dark_mode");
    await page.emulateMedia({ colorScheme: "light" });
    await expect(body).toHaveClass(DARK);

    await pick(page, "Automático");
    await expect(body).toHaveClass(LIGHT);
    await expectSelected(page, "Automático", "brightness_auto");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(body).toHaveClass(DARK);
    await expectSelected(page, "Automático", "brightness_auto");
  });

  test("marks the selected option and works with the keyboard", async ({
    page,
  }) => {
    await gotoApp(page);

    await themeButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(option(page, "Automático")).toBeFocused();
    await expect(option(page, "Automático")).toBeChecked();
    await expect(option(page, "Claro")).not.toBeChecked();

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");

    await expect(page.locator("body")).toHaveClass(LIGHT);
    await expect(themeButton(page)).toBeFocused();
  });

  for (const viewport of [
    { width: 375, height: 667 },
    { width: 360, height: 640 },
  ]) {
    test(`fits in a ${viewport.width}x${viewport.height} screen`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await gotoApp(page, "/dashboard", {
        leagues: [
          { id: 1, name: "Liga municipal de fútbol amateur" },
          { id: 2, name: "Otra liga" },
        ],
      });

      const button = (await themeButton(page).boundingBox())!;
      expect(button.x + button.width).toBeLessThanOrEqual(viewport.width);
      const selector = (await page
        .locator("app-league-selector")
        .boundingBox())!;
      expect(selector.x + selector.width).toBeLessThanOrEqual(button.x);

      await themeButton(page).click();
      for (const name of ["Automático", "Claro", "Oscuro"]) {
        await expect(option(page, name)).toBeInViewport({ ratio: 1 });
      }
    });
  }
});
