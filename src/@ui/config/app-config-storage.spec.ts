import { appConfigs } from "./app-configs";
import {
  AppColorSchemePreference,
  AppConfigName,
} from "./app-config.interface";
import {
  applyPreferences,
  readPreferences,
  toPreferences,
  writePreferences,
} from "./app-config-storage";

describe("app config storage", () => {
  const themes = ["app-theme-default", "app-theme-teal"];

  beforeEach(() => localStorage.clear());

  it("round-trips the preferences that the config panel can change", () => {
    const config = {
      ...appConfigs.hermes,
      direction: "rtl" as const,
      style: {
        ...appConfigs.hermes.style,
        themeClassName: "app-theme-teal",
        colorSchemePreference: AppColorSchemePreference.DARK,
        button: { borderRadius: undefined },
      },
    };

    writePreferences(toPreferences(config));
    const restored = readPreferences(themes);

    expect(restored).not.toBeNull();

    const applied = applyPreferences(appConfigs.hermes, restored!);
    expect(applied.direction).toBe("rtl");
    expect(applied.style.themeClassName).toBe("app-theme-teal");
    expect(applied.style.colorSchemePreference).toBe(
      AppColorSchemePreference.DARK,
    );
    expect(applied.style.button.borderRadius).toBeUndefined();
    expect(applied.id).toBe(AppConfigName.hermes);
  });

  it("ignores the old color scheme and keeps the other preferences", () => {
    const current = toPreferences(appConfigs.hermes);
    localStorage.setItem(
      "app.preferences.v1",
      JSON.stringify({
        ...current,
        style: {
          themeClassName: "app-theme-teal",
          colorScheme: "dark",
          borderRadius: { value: 1, unit: "rem" },
          buttonBorderRadius: null,
        },
        footer: { visible: false, fixed: false },
      }),
    );

    const restored = readPreferences(themes);

    expect(restored?.style).toEqual({
      themeClassName: "app-theme-teal",
      colorSchemePreference: AppColorSchemePreference.SYSTEM,
      borderRadius: { value: 1, unit: "rem" },
      buttonBorderRadius: null,
    });
    expect(restored?.footer).toEqual({ visible: false, fixed: false });
  });

  it("keeps everything else coming from the code", () => {
    const stored = toPreferences(appConfigs.zeus);
    const applied = applyPreferences(appConfigs.zeus, stored);

    expect(applied.sidenav).toEqual(appConfigs.zeus.sidenav);
    expect(applied.bodyClass).toBe(appConfigs.zeus.bodyClass);
  });

  it("ignores missing, corrupt or unknown values", () => {
    expect(readPreferences(themes)).toBeNull();

    localStorage.setItem("app.preferences.v1", "{not json");
    expect(readPreferences(themes)).toBeNull();

    const unknownTheme = toPreferences(appConfigs.apollo);
    unknownTheme.style.themeClassName = "app-theme-removed";
    writePreferences(unknownTheme);
    expect(readPreferences(themes)).toBeNull();
  });
});
